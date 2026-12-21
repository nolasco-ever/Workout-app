import { catalogName } from '../catalog/exerciseCatalog';
import {
  Exercise,
  ExerciseKind,
  Cycle,
  CycleSummary,
  Id,
  LocalDate,
  LoggedSet,
  Occurrence,
  PersonalRecord,
  Plan,
  PublicProfile,
  Session,
  UserProfile,
  WeightUnit,
  Workout,
} from '../models';
import { sameExercise } from '../catalog/exerciseIds';
import { isCardioItem } from '../engine/planItems';
import { addDays, today } from '../engine/dates';
import { newId } from '../engine/ids';
import {
  closeCycle,
  nextCycleStart,
  findWorkout,
  generateCycle,
  markOccurrence,
  moveDayToDate,
  moveOccurrenceToDate,
  unskipOccurrence,
  resolveMissed,
  nextCycleNumberAfter,
  pushDay,
  renumberCycles,
  restoreLostCompletions,
  skipOccurrence,
} from '../engine/schedule';
import { ExerciseProgression, progressPlan, roundWarmupKg, targetsForCycle, withGrownCardioGoals } from '../engine/progression';
import { renumberSets } from '../engine/sets';
import { healCycleReport, settleCycleReport } from '../engine/cycleReport';
import { withPrefDefaults } from '../engine/notifications';
import { countWorkingSets, findPersonalRecords, summarizeCycle, totalVolumeKg } from '../engine/stats';
import { cycleRepository } from '../repositories/cycleRepository';
import { planRepository } from '../repositories/planRepository';
import { sessionRepository } from '../repositories/sessionRepository';
import { userRepository } from '../repositories/userRepository';
import { buildSamplePlan } from './samplePlan';
import { activatePlan } from './planService';
import { afterCycleFinished, afterSessionFinished, afterWorkoutPushed, afterWorkoutSkipped } from './buddyService';
import { judgeAchievements } from './achievementService';
import { features } from '../../config/features';

/**
 * Use-case layer for the Workout tab. Screens call these; they compose the
 * pure engines with the repositories and keep the profile's active ids in
 * step. Nothing here holds state.
 */


/** Development helper: write and activate the sample plan for this user. */
export const seedSamplePlan = async (uid: Id): Promise<{ plan: Plan; cycle: Cycle }> => {
  const plan = buildSamplePlan(uid);
  const cycle = await activatePlan(uid, plan);
  return { plan, cycle };
};

/** What is still scheduled on a day: what moves or is skipped when the day does. */
const scheduledOn = (cycle: Cycle, date: LocalDate): Occurrence[] => cycle.occurrences.filter(o => o.date === date && o.status === 'scheduled');

const tellBuddiesMoved = (uid: Id, profile: UserProfile | null, before: Cycle, after: Cycle, ids: Id[]) => {
  if (after === before) return;
  for (const id of ids) {
    const moved = after.occurrences.find(o => o.id === id);
    if (moved) afterWorkoutPushed(uid, profile, moved, moved.date).catch(err => console.warn('buddy activity failed', err));
  }
};

/**
 * Push a day forward until it lands on `targetDate` (tomorrow for "Not
 * today", today for a missed day). The day moves, not one workout (v1 #10):
 * everything still scheduled on it goes together, and each step cascades
 * through the engine, so anything in the way moves too. Stops early if it
 * gets pushed out of a weekly cycle.
 */
export const pushDayTo = async (uid: Id, plan: Plan, cycle: Cycle, date: LocalDate, targetDate: LocalDate, profile: UserProfile | null = null): Promise<Cycle> => {
  let before = cycle;
  let ids: Id[] = [];
  const updated = await cycleRepository.change(uid, cycle, latest => {
    before = latest;
    ids = scheduledOn(latest, date).map(o => o.id);
    let next = latest;
    for (let guard = 0; guard < 60; guard++) {
      const occ = next.occurrences.find(o => o.id === ids[0]);
      if (!occ || occ.status !== 'scheduled' || occ.date >= targetDate) break;
      next = pushDay(next, plan, occ.date);
    }
    // A weekly plan can push the last item out of the cycle, which resolves it.
    return next === latest ? latest : settleCycleReport(next, Date.now(), withPrefDefaults(profile?.notifications).morningTime);
  });
  tellBuddiesMoved(uid, profile, before, updated, ids);
  return updated;
};

/** Skip everything still scheduled on a day, for this cycle ("Not today", the missed sheet). */
export const skipDay = async (uid: Id, cycle: Cycle, date: LocalDate, profile: UserProfile | null = null): Promise<Cycle> => {
  let items: Occurrence[] = [];
  const updated = await cycleRepository.change(uid, cycle, latest => {
    items = scheduledOn(latest, date);
    if (items.length === 0) return latest;
    const skipped = items.reduce((c, o) => skipOccurrence(c, o.id), latest);
    return settleCycleReport(skipped, Date.now(), withPrefDefaults(profile?.notifications).morningTime);
  });
  for (const o of items) {
    const occ = updated.occurrences.find(u => u.id === o.id);
    if (occ) afterWorkoutSkipped(uid, profile, occ).catch(err => console.warn('buddy activity failed', err));
  }
  return updated;
};

/**
 * Start a session for an occurrence. `unit` only affects how suggested and
 * warm-up weights are rounded; everything is stored in kilograms.
 */
export const startSession = async (uid: Id, plan: Plan, cycle: Cycle, occurrence: Occurrence, unit: WeightUnit = 'lb', swap?: PreviewSwap): Promise<{ session: Session; cycle: Cycle }> => {
  const workout = findWorkout(plan, occurrence.workoutId);
  if (!workout) throw new Error('Occurrence has no workout');
  // Targets are fixed for the cycle: what the previous cycle earned.
  const history = await sessionRepository.listCompleted(uid);
  const targets = targetsForCycle(plan, cycle, history, unit);
  const now = Date.now();
  const session: Session = {
    id: newId(),
    ownerId: uid,
    planId: plan.id,
    cycleId: cycle.id,
    occurrenceId: occurrence.id,
    workoutId: workout.id,
    workoutName: workout.name,
    date: today(),
    startedAt: now,
    finishedAt: null,
    status: 'in_progress',
    // Under the library's current names: an old plan's "Air Bike" starts today's session as "Bicycle Crunch".
    exercises: buildWorkoutExercises(workout, entry => targets.get(entry.id)?.target ?? null, [], { id: '' }, unit, newId, true).map(ex => ({ ...ex, exerciseName: catalogName(ex.exerciseId, ex.exerciseName) })),
    createdAt: now,
    updatedAt: now,
  };
  const started = swap ? swapAtStart(session, workout, plan, swap, history, unit) : session;
  await sessionRepository.save(uid, started);
  const updatedCycle = await cycleRepository.change(uid, cycle, latest => markOccurrence(latest, occurrence.id, 'in_progress', session.id));
  return { session: started, cycle: updatedCycle };
};

/** A stand-in picked on the preview for one of the workout's entries (build 22, B22-21). */
export interface PreviewSwap {
  entryId: Id;
  exercise: Exercise;
}

/**
 * The swap made on the preview, applied as a swap mid-workout would be. A
 * cardio item is its one exercise, so it takes the name of the one done
 * (owner, 2026-12-01). The plan and cycle are untouched.
 */
const swapAtStart = (session: Session, workout: Workout, plan: Plan, swap: PreviewSwap, history: Session[], unit: WeightUnit): Session => {
  const ex = session.exercises.find(e => e.workoutExerciseId === swap.entryId);
  if (!ex || sameExercise(ex.exerciseId, swap.exercise.id)) return session;
  const next = substituteInSession(session, ex.id, swap.exercise, plan, history, unit, newId);
  return isCardioItem(workout) ? { ...next, workoutName: swap.exercise.name } : next;
};

/**
 * Copy one of the plan's workouts into an empty quick workout. Targets are
 * the cycle's when one is running, else each exercise starts from the
 * user's last log of it. The session stays outside the plan.
 */
export const copyWorkoutIntoQuickSession = async (uid: Id, session: Session, plan: Plan, cycle: Cycle | null, workoutId: Id, unit: WeightUnit): Promise<Session> => {
  const workout = findWorkout(plan, workoutId);
  if (!workout) throw new Error('Unknown workout');
  const history = await sessionRepository.listCompleted(uid);
  const targets = cycle ? targetsForCycle(plan, cycle, history, unit) : null;
  const next = fillFromWorkout(session, workout, entry => targets?.get(entry.id)?.target ?? null, history, unit, newId);
  return sessionRepository.saveExercises(uid, next);
};

/** Start a workout outside the plan, empty; exercises are added as it goes. `kind`, picked first (v1 #10), limits what can be added; the Watch starts one without. */
export const startQuickSession = async (uid: Id, kind?: ExerciseKind): Promise<Session> => {
  const session = newQuickSession(uid, today(), newId, Date.now(), kind);
  await sessionRepository.save(uid, session);
  return session;
};

/**
 * Reschedule a day to a chosen date (the missed sheet). Everything still
 * scheduled on it moves together. A rest day there swaps into the vacated
 * day; scheduled items already there are pushed forward first (cascading,
 * like a missed day), so nothing lands in the past. Buddies see each as moved.
 */
export const moveDayTo = async (uid: Id, plan: Plan, cycle: Cycle, date: LocalDate, targetDate: LocalDate, profile: UserProfile | null = null): Promise<Cycle> => {
  let before = cycle;
  let ids: Id[] = [];
  const current = await cycleRepository.change(uid, cycle, latest => {
    before = latest;
    ids = scheduledOn(latest, date).map(o => o.id);
    return settleCycleReport(moveDayToDate(latest, plan, date, targetDate), Date.now(), withPrefDefaults(profile?.notifications).morningTime);
  });
  tellBuddiesMoved(uid, profile, before, current, ids);
  return current;
};

/** What a day holds for the move picker: its scheduled items, or a rest day, or nothing. */
export const occupantsOn = (cycle: Cycle, date: LocalDate): { items: Occurrence[]; rest: boolean } => ({
  items: scheduledOn(cycle, date),
  rest: cycle.occurrences.some(o => o.date === date && o.status === 'rest'),
});

/**
 * The missed-workout sheet's first step: skip everything on the older
 * missed days, flag the latest missed day as asked, save, and hand that
 * day's items back. Null when there is nothing new to ask about.
 */
export const beginMissedPrompt = async (uid: Id, cycle: Cycle, todayDate: LocalDate): Promise<{ cycle: Cycle; ask: Occurrence[]; skipped: Occurrence[] } | null> => {
  let result: ReturnType<typeof resolveMissed> | null = null;
  const updated = await cycleRepository.change(uid, cycle, latest => {
    result = resolveMissed(latest, todayDate);
    return result.ask ? result.cycle : latest;
  });
  const resolved = result as ReturnType<typeof resolveMissed> | null;
  if (!resolved?.ask) return null;
  return { cycle: updated, ask: resolved.ask, skipped: resolved.skipped };
};

/**
 * Start a workout regardless of the day it was scheduled for. A future one
 * moves to today on its own; the rest of its day stays put (owner,
 * 2026-11-08). A missed one brings its whole day forward to today,
 * cascading anything in its way. Today's just starts. A skipped one is
 * scheduled again on today, nothing else moving (build 22 feedback).
 */
export const startWorkoutNow = async (uid: Id, plan: Plan, cycle: Cycle, occurrence: Occurrence, unit: WeightUnit = 'lb', swap?: PreviewSwap): Promise<{ session: Session; cycle: Cycle }> => {
  const todayDate = today();
  // Decided on the stored cycle: the screen's copy may be out of date.
  const stored = (await cycleRepository.get(uid, cycle.id).catch(() => null)) ?? cycle;
  const held = stored.occurrences.find(o => o.id === occurrence.id) ?? occurrence;
  let current = stored;
  if (held.status === 'skipped') {
    current = await cycleRepository.change(uid, stored, latest => unskipOccurrence(latest, occurrence.id, todayDate));
  } else if (held.status === 'scheduled' && held.date > todayDate) {
    current = await cycleRepository.change(uid, stored, latest => moveOccurrenceToDate(latest, occurrence.id, todayDate));
  } else if (held.status === 'scheduled' && held.date < todayDate) {
    current = await pushDayTo(uid, plan, stored, held.date, todayDate);
  }
  const moved = current.occurrences.find(o => o.id === occurrence.id);
  if (!moved || moved.status !== 'scheduled') throw new Error('Workout could not be scheduled for today');
  return startSession(uid, plan, current, moved, unit, swap);
};

export const logSet = (uid: Id, session: Session, sessionExerciseId: Id, set: LoggedSet): Promise<Session> =>
  sessionRepository.logSet(uid, session, sessionExerciseId, set);

/** Append a set to an exercise mid-session, copied from the last one. Working sets number on from the last working set. */
export const addSetTo = (session: Session, sessionExerciseId: Id, makeId: () => Id): { session: Session; set: LoggedSet } => {
  const ex = session.exercises.find(e => e.id === sessionExerciseId);
  if (!ex) throw new Error('Unknown session exercise');
  const last = ex.sets[ex.sets.length - 1];
  const base: LoggedSet = last ?? { id: '', setNumber: 0, weightKg: ex.target.weightKg, reps: ex.target.reps, durationSec: ex.target.durationSec, distanceM: ex.target.distanceM, completed: false, completedAt: null };
  const set: LoggedSet = { ...base, id: makeId(), warmup: false, completed: false, completedAt: null };
  const sets = renumberSets([...ex.sets, set]);
  return {
    session: { ...session, exercises: session.exercises.map(e => (e.id === ex.id ? { ...e, sets } : e)) },
    set: sets[sets.length - 1],
  };
};

/**
 * Add a warm-up set below the existing warm-ups: a copy of the last one, or
 * half the first working weight for eight reps when there are none yet.
 */
export const addWarmupSetTo = (session: Session, sessionExerciseId: Id, unit: WeightUnit, makeId: () => Id): { session: Session; set: LoggedSet } => {
  const ex = session.exercises.find(e => e.id === sessionExerciseId);
  if (!ex) throw new Error('Unknown session exercise');
  const warmups = ex.sets.filter(s => s.warmup);
  const lastWarmup = warmups[warmups.length - 1];
  const working = ex.sets.find(s => !s.warmup);
  const weightKg = lastWarmup ? lastWarmup.weightKg : working?.weightKg ? roundWarmupKg(working.weightKg * 0.5, unit) : null;
  const set: LoggedSet = { id: makeId(), setNumber: 0, weightKg, reps: lastWarmup?.reps ?? 8, durationSec: null, distanceM: null, completed: false, completedAt: null, warmup: true };
  const sets = renumberSets([...warmups, set, ...ex.sets.filter(s => !s.warmup)]);
  return {
    session: { ...session, exercises: session.exercises.map(e => (e.id === ex.id ? { ...e, sets } : e)) },
    set: sets[warmups.length],
  };
};


export { addExerciseTo, removeExerciseFrom, isQuickSession, skipExercise, substituteExercise, unskipExercise } from '../engine/sessionExtras';
import { buildWorkoutExercises, fillFromWorkout, newQuickSession, substituteExercise as substituteInSession } from '../engine/sessionExtras';

export const saveExercises = (uid: Id, session: Session): Promise<Session> => sessionRepository.saveExercises(uid, session);

/** Drop a set from an exercise mid-session; the remaining sets close the gap in their numbering. */
export const removeSetFrom = (session: Session, sessionExerciseId: Id, setId: Id): Session => ({
  ...session,
  exercises: session.exercises.map(e => (e.id === sessionExerciseId ? { ...e, sets: renumberSets(e.sets.filter(s => s.id !== setId)) } : e)),
});

export const saveSets = (uid: Id, session: Session, sessionExerciseId: Id): Promise<Session> => {
  const ex = session.exercises.find(e => e.id === sessionExerciseId);
  if (!ex) throw new Error('Unknown session exercise');
  return sessionRepository.saveSets(uid, session, sessionExerciseId, ex.sets);
};

export interface SessionResult {
  session: Session;
  /** Null for a quick workout, which has no cycle. */
  cycle: Cycle | null;
  durationSec: number;
  volumeKg: number;
  setsCompleted: number;
  personalRecords: PersonalRecord[];
}

export const finishSession = async (uid: Id, profile: UserProfile | null, session: Session, cycle: Cycle | null): Promise<SessionResult> => {
  const finished = await sessionRepository.finish(uid, session, 'completed');
  const occurrenceId = session.occurrenceId;
  // Marked on the stored cycle, not the copy the workout opened with. The last workout of the cycle also sets when its report lands.
  const updatedCycle =
    cycle && occurrenceId
      ? await cycleRepository.change(uid, cycle, latest =>
          settleCycleReport(markOccurrence(latest, occurrenceId, 'completed', session.id), Date.now(), withPrefDefaults(profile?.notifications).morningTime),
        )
      : cycle;

  const completed = await sessionRepository.listCompleted(uid);
  const history = completed.filter(s => s.id !== session.id);
  const personalRecords = findPersonalRecords([finished], history);
  afterSessionFinished(uid, profile, finished, personalRecords, profile?.weightUnit ?? 'lb')
    .catch(err => console.warn('buddy update failed', err))
    // Badges are judged once the workout is in the books, never mid-session.
    .then(() => (features.achievements ? judgeAchievements(uid, profile, { sessionId: session.id }) : undefined))
    .catch(err => console.warn('achievement judging failed', err));

  return {
    session: finished,
    cycle: updatedCycle,
    durationSec: Math.round(((finished.finishedAt ?? Date.now()) - finished.startedAt) / 1000),
    volumeKg: totalVolumeKg([finished]),
    setsCompleted: countWorkingSets([finished]),
    personalRecords,
  };
};

export const abandonSession = async (uid: Id, session: Session, cycle: Cycle | null): Promise<Cycle | null> => {
  await sessionRepository.finish(uid, session, 'abandoned');
  if (!cycle || !session.occurrenceId) return cycle;
  return cycleRepository.change(uid, cycle, latest => ({
    ...latest,
    occurrences: latest.occurrences.map(o => (o.id === session.occurrenceId && o.sessionId === session.id ? { ...o, status: 'scheduled' as const, sessionId: null } : o)),
    updatedAt: Date.now(),
  }));
};

export interface CycleReview {
  summary: CycleSummary;
  /** Completed sessions logged in the cycle, oldest first. */
  sessions: Session[];
  volumeKg: number;
  durationSec: number;
  setsCompleted: number;
  /** What each exercise's target becomes next cycle, judged from this one. */
  nextTargets: ExerciseProgression[];
}

export const getCycleReview = async (uid: Id, plan: Plan, cycle: Cycle, unit: WeightUnit = 'lb'): Promise<CycleReview> => {
  const all = await sessionRepository.listCompleted(uid);
  const inCycle = all.filter(s => s.cycleId === cycle.id);
  const before = all.filter(s => s.cycleId !== cycle.id && s.date < cycle.startDate);
  return {
    summary: summarizeCycle(cycle, inCycle, before),
    sessions: inCycle,
    volumeKg: totalVolumeKg(inCycle),
    durationSec: inCycle.reduce((n, s) => n + Math.max(0, Math.round(((s.finishedAt ?? s.startedAt) - s.startedAt) / 1000)), 0),
    setsCompleted: countWorkingSets(inCycle),
    nextTargets: progressPlan(plan, all, cycle.id, unit),
  };
};

/** The cycle and its plan by id, for a review opened from a notification or the feed. */
export const loadCycleForReview = async (uid: Id, cycleId: Id): Promise<{ plan: Plan; cycle: Cycle } | null> => {
  const cycle = await cycleRepository.get(uid, cycleId);
  if (!cycle) return null;
  const plan = await planRepository.get(uid, cycle.planId);
  return plan ? { plan, cycle } : null;
};

/** Close the finished cycle and generate the next one, starting no earlier than today. */
/**
 * Cycle numbers used to go up on every restart; bring stored cycles in line
 * with the rule in `renumberCycles`. Cheap when nothing changes.
 */
export const repairCycleNumbers = async (uid: Id): Promise<void> => {
  const all = await cycleRepository.listAll(uid);
  const byPlan = new Map<Id, Cycle[]>();
  for (const c of all) byPlan.set(c.planId, [...(byPlan.get(c.planId) ?? []), c]);
  for (const cycles of byPlan.values()) {
    for (const fixed of renumberCycles(cycles)) await cycleRepository.save(uid, fixed);
  }
};

/** Stamp a report time on a cycle that resolved without one (see healCycleReport); a no-op otherwise. */
/** Finished workouts a stale save took off the cycle are marked done again (build 23 feedback). */
export const restoreFinishedWorkouts = async (uid: Id, cycle: Cycle, sessions: Session[], profile: UserProfile | null): Promise<void> => {
  if (restoreLostCompletions(cycle, sessions) === cycle) return;
  await cycleRepository.change(uid, cycle, latest => {
    const restored = restoreLostCompletions(latest, sessions);
    return restored === latest ? latest : settleCycleReport(restored, Date.now(), withPrefDefaults(profile?.notifications).morningTime);
  });
};

export const healStuckCycleReport = async (uid: Id, cycle: Cycle): Promise<void> => {
  if (healCycleReport(cycle, Date.now()) !== cycle) await cycleRepository.change(uid, cycle, latest => healCycleReport(latest, Date.now()));
};

/** The owner opened the report: the next cycle may start. Stamped once. */
export const markCycleReportReviewed = async (uid: Id, cycle: Cycle): Promise<Cycle> => {
  if (cycle.reportReviewedAt) return cycle;
  const updated = await cycleRepository.change(uid, cycle, latest => (latest.reportReviewedAt ? latest : { ...latest, reportReviewedAt: Date.now() }));
  // A reviewed cycle counts towards the cycle badges.
  if (features.achievements) judgeAchievements(uid, null, { cycleId: cycle.id }).catch(err => console.warn('achievement judging failed', err));
  return updated;
};

/** The "report is ready" modal was shown; it won't show again for this cycle. */
export const markCycleReportPrompted = async (uid: Id, cycle: Cycle): Promise<Cycle> => {
  if (cycle.reportPromptedAt) return cycle;
  return cycleRepository.change(uid, cycle, latest => (latest.reportPromptedAt ? latest : { ...latest, reportPromptedAt: Date.now() }));
};

export const startNextCycle = async (uid: Id, given: Plan, cycle: Cycle): Promise<Cycle> => {
  // The plan as saved now, not as the caller last saw it: the cycle review hands in the plan it opened with, and its
  // "Adjust plan" can change the schedule before Start next cycle (build 22: a workout added to a day was missing
  // from the new cycle).
  const plan = (await planRepository.get(uid, given.id).catch(() => null)) ?? given;
  const closed = await cycleRepository.change(uid, cycle, latest => closeCycle(latest).cycle);
  // Cardio goals that grew are written into the plan, so it shows (and edits from) the goal as it is now (B23-2).
  const grownPlan = withGrownCardioGoals(plan, progressPlan(plan, await sessionRepository.listCompleted(uid), closed.id, 'lb'), Date.now());
  if (grownPlan !== plan) await planRepository.save(uid, grownPlan);
  afterCycleFinished(uid, closed.id, closed.number, summarizeCycle(closed, [], []).completionRate).catch(err => console.warn('buddy activity failed', err));
  const next = generateCycle(plan, uid, nextCycleNumberAfter(closed), nextCycleStart(plan, closed, today()));
  await cycleRepository.save(uid, next);
  await userRepository.update(uid, { activeCycleId: next.id });
  return next;
};

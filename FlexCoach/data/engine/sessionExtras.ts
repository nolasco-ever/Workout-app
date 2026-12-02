import { canonicalExerciseId, sameExercise } from '../catalog/exerciseIds';
import { getCatalogExercise } from '../catalog/exerciseCatalog';
import { Exercise, ExerciseKind, Id, LoggedSet, Plan, Session, SessionExercise, SetTarget, wantsWarmup, WeightUnit, Workout, WorkoutExercise } from '../models';
import { newEntry } from './planDefaults';
import { buildPlannedSets, buildWarmupSets, progressExercise } from './progression';
import { findWorkout } from './schedule';

/** Exercises added to a running session on the spot, outside the plan. */

/** The most recent completed log of an exercise before `session`, for a starting target. */
const lastLogOf = (exerciseId: Id, history: Session[], session: Pick<Session, 'id'>): SessionExercise | null => {
  const completed = history.filter(s => s.status === 'completed' && s.id !== session.id).sort((a, b) => a.startedAt - b.startedAt);
  for (let i = completed.length - 1; i >= 0; i--) {
    const found = completed[i].exercises.find(e => sameExercise(e.exerciseId, exerciseId));
    if (found) return found;
  }
  return null;
};

/**
 * Add an exercise to the running session only; the plan is untouched. It
 * goes on the end, with its target from the user's last log of it when
 * there is one, else the plan-editor defaults for its kind (and the plan's
 * goal when the session came from a plan), with warm-ups if it wants them.
 */
export const addExerciseTo = (session: Session, exercise: Exercise, plan: Plan | null, history: Session[], unit: WeightUnit, makeId: () => Id): { session: Session; exercise: SessionExercise } => {
  const order = session.exercises.reduce((n, e) => Math.max(n, e.order), -1) + 1;
  const entry: WorkoutExercise = { ...newEntry(exercise, order, plan?.goal ?? null, unit), id: makeId() };
  const target = progressExercise(entry, [], lastLogOf(exercise.id, history, session), unit).target;
  const warmups = wantsWarmup(entry) ? buildWarmupSets(target, unit, makeId) : [];
  const added: SessionExercise = {
    id: makeId(),
    workoutExerciseId: null,
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    measurement: exercise.measurement,
    order,
    target,
    sets: [...warmups, ...buildPlannedSets(target, makeId)],
    notes: null,
  };
  return { session: { ...session, exercises: [...session.exercises, added] }, exercise: added };
};

/**
 * What a stand-in starts from (see substituteExercise below): its own entry,
 * with the plan entry's rest and progression, and its sets and rep range
 * when both are measured the same way; its target from the user's last log
 * of it. Also used by the workout preview, where a cardio item can be
 * swapped before it starts (build 22, B22-21).
 */
export const replacementTarget = (
  replacement: Exercise,
  ex: Pick<SessionExercise, 'measurement' | 'order' | 'target' | 'workoutExerciseId'>,
  planEntry: WorkoutExercise | undefined,
  plan: Plan | null,
  history: Session[],
  session: Pick<Session, 'id'>,
  unit: WeightUnit,
  makeId: () => Id,
): { entry: WorkoutExercise; target: SetTarget } => {
  const fresh = newEntry(replacement, ex.order, plan?.goal ?? null, unit);
  const sameKind = replacement.measurement === ex.measurement;
  const entry: WorkoutExercise = {
    ...fresh,
    id: ex.workoutExerciseId ?? makeId(),
    restSec: planEntry?.restSec ?? fresh.restSec,
    progression: planEntry?.progression ?? fresh.progression,
    ...(sameKind && planEntry ? { sets: planEntry.sets, repRangeMin: planEntry.repRangeMin, repRangeMax: planEntry.repRangeMax } : {}),
    ...(sameKind && !planEntry ? { sets: ex.target.sets, repRangeMax: ex.target.reps } : {}),
  };
  return { entry, target: progressExercise(entry, [], lastLogOf(replacement.id, history, session), unit).target };
};

/**
 * Replace an exercise for the rest of this session only; the plan is
 * untouched. Sets logged for the old one are dropped. The replacement
 * starts from the user's last log of it when there is one. Without one it
 * starts like a freshly added exercise: the old exercise's weight is no
 * guide to a lift never done, so weight stays blank and only the plan
 * entry's sets, rep range and rest carry over (when both are measured the
 * same way).
 */
export const substituteExercise = (session: Session, sessionExerciseId: Id, replacement: Exercise, plan: Plan | null, history: Session[], unit: WeightUnit, makeId: () => Id): Session => {
  const ex = session.exercises.find(e => e.id === sessionExerciseId);
  if (!ex) throw new Error('Unknown session exercise');
  const planEntry = plan ? findWorkout(plan, session.workoutId)?.exercises.find(e => e.id === ex.workoutExerciseId) : undefined;
  const { entry, target } = replacementTarget(replacement, ex, planEntry, plan, history, session, unit, makeId);
  const warmups = wantsWarmup(entry) ? buildWarmupSets(target, unit, makeId) : [];
  const swapped: SessionExercise = {
    ...ex,
    exerciseId: replacement.id,
    exerciseName: replacement.name,
    measurement: replacement.measurement,
    target,
    sets: [...warmups, ...buildPlannedSets(target, makeId)],
    substitutedFor: ex.substitutedFor ?? { exerciseId: ex.exerciseId, exerciseName: ex.exerciseName },
  };
  return { ...session, exercises: session.exercises.map(e => (e.id === ex.id ? swapped : e)) };
};

/**
 * The session exercises for a plan workout, in order, each with its target
 * and the empty sets to log. `targetFor` is the cycle's fixed target for an
 * entry, or null to start it from the user's last log (or from scratch).
 * `linked` ties each one to its plan entry; a copy into a quick workout
 * leaves them free-standing, since no cycle will judge them.
 */
export const buildWorkoutExercises = (
  workout: Workout,
  targetFor: (entry: WorkoutExercise) => SetTarget | null,
  history: Session[],
  session: Pick<Session, 'id'>,
  unit: WeightUnit,
  makeId: () => Id,
  linked: boolean,
): SessionExercise[] =>
  [...workout.exercises]
    .sort((a, b) => a.order - b.order)
    .map((entry, i) => {
      const target = targetFor(entry) ?? progressExercise(entry, [], lastLogOf(entry.exerciseId, history, session as Session), unit).target;
      const warmups = wantsWarmup(entry) ? buildWarmupSets(target, unit, makeId) : [];
      return {
        id: makeId(),
        workoutExerciseId: linked ? entry.id : null,
        exerciseId: entry.exerciseId,
        exerciseName: entry.exerciseName,
        measurement: entry.measurement,
        order: i,
        target,
        sets: [...warmups, ...buildPlannedSets(target, makeId)],
        notes: null,
      };
    });

/**
 * Fill an empty quick workout with a copy of one of the plan's workouts.
 * It takes the workout's name and exercises but stays outside the plan: no
 * cycle, no occurrence, and nothing it logs moves the plan's targets.
 */
export const fillFromWorkout = (session: Session, workout: Workout, targetFor: (entry: WorkoutExercise) => SetTarget | null, history: Session[], unit: WeightUnit, makeId: () => Id): Session => ({
  ...session,
  workoutName: workout.name,
  exercises: buildWorkoutExercises(workout, targetFor, history, session, unit, makeId, false),
});

/**
 * Skip an exercise mid-workout (build 22). Skipping means it won't be done,
 * so anything typed or logged for it is cleared (owner, 2026-11-25): its
 * sets go back to how the session started them, warm-ups included.
 */
export const skipExercise = (session: Session, sessionExerciseId: Id, unit: WeightUnit, makeId: () => Id): Session => ({
  ...session,
  exercises: session.exercises.map(e =>
    e.id === sessionExerciseId
      ? { ...e, skipped: true, sets: [...(e.sets.some(st => st.warmup) ? buildWarmupSets(e.target, unit, makeId) : []), ...buildPlannedSets(e.target, makeId)] }
      : e,
  ),
});

/** Bring a skipped exercise back; it returns to its place with the fresh sets the skip left. */
export const unskipExercise = (session: Session, sessionExerciseId: Id): Session => ({
  ...session,
  exercises: session.exercises.map(e => (e.id === sessionExerciseId ? { ...e, skipped: false } : e)),
});

/** The exercises still to do or done: every one not skipped. */
export const activeExercises = (session: Session): SessionExercise[] => session.exercises.filter(e => !e.skipped);

/** Take an exercise back out of the session, e.g. one added by mistake. The last exercise stays. */
export const removeExerciseFrom = (session: Session, sessionExerciseId: Id): Session =>
  session.exercises.length <= 1 ? session : { ...session, exercises: session.exercises.filter(e => e.id !== sessionExerciseId) };

/**
 * A workout with no plan behind it: nothing planned today, but something
 * is going in. Starts empty; the session screen opens the picker at once.
 * Counts like any other session (history, streak, records, buddies).
 */
export const newQuickSession = (uid: Id, date: string, makeId: () => Id, now: number = Date.now(), kind?: ExerciseKind): Session => ({
  id: makeId(),
  ownerId: uid,
  planId: null,
  cycleId: null,
  occurrenceId: null,
  workoutId: null,
  workoutName: 'Quick workout',
  date,
  startedAt: now,
  finishedAt: null,
  status: 'in_progress',
  exercises: [],
  ...(kind ? { kind } : {}),
  createdAt: now,
  updatedAt: now,
});

/** A session that stands on its own, outside any plan. */
export const isQuickSession = (session: Pick<Session, 'planId' | 'cycleId'>): boolean => session.planId === null && session.cycleId === null;

const QUICK_NAMES: Record<ExerciseKind, string> = { strength: 'Quick strength workout', stretching: 'Quick stretch workout', cardio: 'Quick cardio workout' };

/**
 * What to call a logged workout: its plan workout's name, or for one done
 * outside the plan, what kind it was ("Quick cardio workout"). Older quick
 * sessions have no kind and stay "Quick workout" (build 22 feedback).
 */
export const sessionDisplayName = (session: Pick<Session, 'planId' | 'cycleId' | 'workoutName' | 'kind'>): string =>
  isQuickSession(session) && session.kind ? QUICK_NAMES[session.kind] : session.workoutName;

/** An exercise the lifter has logged before that could stand in for another, with what they did last time. */
export interface PastExercise {
  exercise: Exercise;
  /** The day of the last log, ISO. */
  date: string;
  /** The completed working sets of that last log, in order. */
  lastSets: LoggedSet[];
}

/**
 * For the swap sheet: exercises in the lifter's history that hit one of
 * `like`'s primary muscles and are measured the same way, most recently done
 * first, each with its last log. Never `like` itself, nothing already in the
 * workout, no stretches. Only exercises with a completed working set count:
 * one that was planned and skipped was never done.
 */
export const pastExercisesLike = (like: Exercise, history: Session[], exclude: Set<Id> = new Set(), limit = 10): PastExercise[] => {
  const primary = new Set(like.primaryMuscles);
  const excluded = new Set([...exclude].map(canonicalExerciseId));
  const seen = new Set<Id>([canonicalExerciseId(like.id)]);
  const found: PastExercise[] = [];
  const completed = history.filter(s => s.status === 'completed').sort((a, b) => b.startedAt - a.startedAt);
  for (const session of completed) {
    for (const logged of session.exercises) {
      const id = canonicalExerciseId(logged.exerciseId);
      if (seen.has(id) || excluded.has(id)) continue;
      const working = logged.sets.filter(st => st.completed && !st.warmup);
      if (working.length === 0) continue;
      const exercise = getCatalogExercise(logged.exerciseId);
      if (!exercise || exercise.category === 'stretching' || exercise.measurement !== like.measurement) continue;
      if (!exercise.primaryMuscles.some(m => primary.has(m))) continue;
      seen.add(id);
      found.push({ exercise, date: session.date, lastSets: working });
      if (found.length >= limit) return found;
    }
  }
  return found;
};

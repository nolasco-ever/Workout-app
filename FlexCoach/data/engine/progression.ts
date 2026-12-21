import { sameExercise } from '../catalog/exerciseIds';
import { CardioGoal, Cycle, Id, LoggedSet, MeasurementType, Plan, Session, SessionExercise, SetGoal, SetTarget, WeightUnit, WorkoutExercise } from '../models';
import { workingSets } from './sets';
import { KG_PER_LB } from './units';
import { grownGoal, isRide, judgeGoal, legacyGoal, planGoal, resolveGoal } from './cardioGoal';

/**
 * Double progression, judged once per cycle.
 *
 * Targets are fixed for a whole cycle. When the cycle ends, every session
 * of an exercise in it is looked at together and the next cycle's target
 * comes out of that. The reps target is one number for the whole exercise,
 * judged across every set of every session. A set hits when it reaches
 * both its reps and its weight; a lighter set is a miss (owner, 2026-11-07),
 * and a hold puts it back at the weight it was asked for. A set done heavier
 * than asked with fewer reps, but still inside the rep range, also hits
 * (build 22 feedback: fewer reps because the weight went up): the next
 * target keeps the heavier weight and builds reps from what was done at it.
 *
 * - Every set of every session hit the target reps, and the target was
 *   already the top of the range: weight goes up by the increment on every
 *   set and the reps target drops to the bottom of the range. A heavier
 *   weight is not expected at the same reps straight away.
 * - Every set hit, target below the top: reps climb, to at least one step
 *   up and to whatever was managed on every set.
 * - A near miss, every set of every session within NEAR_MISS_REPS of what it
 *   asked, or most sets hitting: the target holds, reps and weight (owner,
 *   2026-10-24: one set at 11 of 12 used to drop the target to the fewest
 *   reps managed; build 22: hitting 11 on most sets held nothing).
 * - A bigger miss: the reps target drops MISS_DROP_REPS below the ask
 *   (never below the bottom of the range), weight stays (build 22: it used
 *   to fall to the fewest reps managed, often the bottom of the range).
 *   A set that went heavier than asked and fell below the range goes back
 *   to the weight it was asked for (owner, 2026-11-25).
 * - Not trained in the cycle: everything stays.
 *
 * Weights still belong to each set, so someone who ramps 25, 30, 35 keeps
 * ramping instead of being pushed to 40 on every set. Bodyweight reps grow
 * past the top of the range instead of adding weight. Timed holds add a
 * step when every set of every session reached the target. A cardio target
 * never moves on its own: it stays where it was set (owner, 2026-11-07).
 */

export type ProgressionChange = 'start' | 'hold' | 'increase' | 'climb' | 'drop';

/**
 * How the cycle went against the target: every session did more than it
 * asked (beat), every session did what it asked (hit), or at least one
 * session fell short (missed). Null when there was no target to judge
 * against: the first cycle, an untrained exercise, or cardio.
 */
export type ProgressionVerdict = 'beat' | 'hit' | 'missed';

export interface ExerciseProgression {
  workoutExerciseId: Id;
  exerciseId: Id;
  exerciseName: string;
  measurement: MeasurementType;
  /** The target the last cycle's sessions were judged against, if any. */
  from: SetTarget | null;
  /** The target for the coming cycle. */
  target: SetTarget;
  change: ProgressionChange;
  /** Sessions of this exercise in the judged cycle. */
  sessions: number;
  /** Of those, sessions where every working set hit its target. */
  hits: number;
  verdict: ProgressionVerdict | null;
  /**
   * What was actually done over the cycle, shaped like a target so it reads
   * the same way: per set, the fewest reps it reached in any session at the
   * weight it was last done at; for a hold, the shortest hold; for cardio,
   * the last distance and time. Null when nothing was done.
   */
  did: SetTarget | null;
  /** For a missed lift, which part of the target fell short: the reps, the weight, or both. Null otherwise. */
  missed: { reps: boolean; weight: boolean } | null;
}

const minOf = (values: (number | null | undefined)[]): number | null => {
  const nums = values.filter((v): v is number => typeof v === 'number');
  return nums.length ? Math.min(...nums) : null;
};

const maxOf = (values: (number | null | undefined)[]): number | null => {
  const nums = values.filter((v): v is number => typeof v === 'number');
  return nums.length ? Math.max(...nums) : null;
};

const roundTo = (value: number, step: number): number => Math.round(value / step) * step;

/** How many reps short of its ask a set may fall and still count as a near miss, which holds the target. */
export const NEAR_MISS_REPS = 2;

/** How far the reps target drops after a miss that wasn't near and where most sets fell short. */
export const MISS_DROP_REPS = 1;

/** Slack when comparing a logged weight to its target, for unit round trips (kg stored, lb shown). */
const WEIGHT_TOLERANCE_KG = 0.01;

/**
 * Snap a stored weight to something that can actually be loaded in the
 * user's unit: 2.5 lb or 1.25 kg. Suggestions are computed in kilograms,
 * so without this a 5 lb increment lands on 55.5 lb.
 */
export const roundToLoadableKg = (kg: number, unit: WeightUnit): number => {
  if (unit === 'lb') return roundTo(kg / KG_PER_LB, 2.5) * KG_PER_LB;
  return roundTo(kg, 1.25);
};

/** Timed holds and cardio are logged as one effort, never as sets. */
export const isTimed = (entry: Pick<WorkoutExercise, 'measurement'>): boolean => entry.measurement === 'time' || entry.measurement === 'distance_time';

/** The goal for working set `i`, falling back to the headline for older targets. */
export const goalFor = (target: SetTarget, i: number): SetGoal => target.perSet?.[i] ?? { weightKg: target.weightKg, reps: target.reps };

/** Collapse per-set goals into a target; the first set is the headline. */
const withPerSet = (sets: number, goals: SetGoal[]): SetTarget => {
  const uniform = goals.every(g => g.weightKg === goals[0].weightKg && g.reps === goals[0].reps);
  return {
    sets,
    reps: goals[0]?.reps ?? null,
    weightKg: goals[0]?.weightKg ?? null,
    durationSec: null,
    distanceM: null,
    ...(uniform ? {} : { perSet: goals }),
  };
};

const initialTarget = (entry: WorkoutExercise): SetTarget => ({
  sets: entry.sets,
  reps: entry.repRangeMax,
  weightKg: entry.startingWeightKg,
  durationSec: entry.startingDurationSec,
  distanceM: entry.startingDistanceM,
});

/**
 * An earlier log's target, with any weight or reps it never set filled in
 * from what was done in it, set by set. An exercise added to a quick
 * workout starts with no weight, so its target alone would carry "—" into
 * the next workout even though the sets were logged (build 22 feedback).
 */
const filledFromDone = (log: SessionExercise): SetTarget => {
  const done = workingSets(log.sets);
  const t = log.target;
  if (done.length === 0) return t;
  const goals = Array.from({ length: t.sets }, (_, i) => {
    const goal = goalFor(t, i);
    const did = done[Math.min(i, done.length - 1)];
    return { weightKg: goal.weightKg ?? did.weightKg, reps: goal.reps ?? did.reps };
  });
  if (goals.every((g, i) => g.weightKg === goalFor(t, i).weightKg && g.reps === goalFor(t, i).reps)) return t;
  return { ...withPerSet(t.sets, goals), durationSec: t.durationSec, distanceM: t.distanceM };
};

/** Carry a target forward unchanged, sized to the plan's current set count. */
const carry = (target: SetTarget, sets: number): SetTarget => {
  const goals = Array.from({ length: sets }, (_, i) => goalFor(target, Math.min(i, Math.max(0, (target.perSet?.length ?? target.sets) - 1))));
  return { ...withPerSet(sets, goals), durationSec: target.durationSec, distanceM: target.distanceM };
};

const summary = (entry: WorkoutExercise, from: SetTarget | null, target: SetTarget, change: ProgressionChange, sessions: number, hits: number, verdict: ProgressionVerdict | null = null, did: SetTarget | null = null, missed: ExerciseProgression['missed'] = null): ExerciseProgression => ({
  workoutExerciseId: entry.id,
  exerciseId: entry.exerciseId,
  exerciseName: entry.exerciseName,
  measurement: entry.measurement,
  from,
  target,
  change,
  sessions,
  hits,
  verdict,
  did,
  missed,
});

/**
 * Next cycle's target for one exercise.
 *
 * @param entry    the plan prescription
 * @param logs     this exercise's completed logs from the cycle being judged, oldest first
 * @param fallback the most recent earlier log of the exercise (any cycle or plan), when the cycle had none
 * @param unit     the user's weight unit, so an increase lands on a loadable number
 */
export const progressExercise = (prescribed: WorkoutExercise, logs: SessionExercise[], fallback: SessionExercise | null, unit: WeightUnit): ExerciseProgression => {
  // A timed hold or a cardio effort is one go, not sets, whatever an older plan entry says.
  const entry = isTimed(prescribed) ? { ...prescribed, sets: 1 } : prescribed;
  const judged = logs.filter(l => workingSets(l.sets).length > 0);
  if (entry.measurement === 'distance_time') return progressCardio(entry, judged, logs[logs.length - 1] ?? fallback);
  if (judged.length === 0) {
    const base = logs[logs.length - 1] ?? fallback;
    if (!base) return summary(entry, null, initialTarget(entry), 'start', 0, 0);
    const from = filledFromDone(base);
    return summary(entry, from, carry(from, entry.sets), 'hold', 0, 0);
  }

  const latest = judged[judged.length - 1];
  const from = latest.target;
  const p = entry.progression;
  const done = judged.map(l => workingSets(l.sets));

  switch (entry.measurement) {
    case 'weight_reps':
    case 'reps': {
      const rangeMin = entry.repRangeMin ?? 1;
      const rangeMax = entry.repRangeMax ?? rangeMin;
      const indices = Array.from({ length: entry.sets }, (_, i) => i);
      // Each set is judged against what it was asked for (older targets may differ per set);
      // the exercise's own target is the lowest ask, so a legacy 15/13/13 climbs from 13.
      const asked = indices.map(i => goalFor(from, i).reps ?? rangeMax);
      const askedWeight = indices.map(i => goalFor(from, i).weightKg ?? 0);
      const targetReps = Math.min(...asked);
      // The target is the whole thing (owner, 2026-11-07): every set at its reps AND its weight. A lighter set is a miss.
      const repsOk = (s: LoggedSet | undefined, i: number) => s !== undefined && (s.reps ?? 0) >= asked[i];
      const weightOk = (s: LoggedSet | undefined, i: number) => s !== undefined && (s.weightKg ?? 0) >= askedWeight[i] - WEIGHT_TOLERANCE_KG;
      // Heavier than asked with fewer reps, still in the range, is a hit too (build 22 feedback).
      const heavierOk = (s: LoggedSet | undefined, i: number) => s !== undefined && askedWeight[i] > 0 && (s.weightKg ?? 0) > askedWeight[i] + WEIGHT_TOLERANCE_KG && (s.reps ?? 0) >= rangeMin;
      const setOk = (s: LoggedSet | undefined, i: number) => (repsOk(s, i) && weightOk(s, i)) || heavierOk(s, i);
      const sessionHit = (sets: LoggedSet[]) => indices.every(i => setOk(sets[i], i));
      const hits = done.filter(sessionHit).length;
      const hitAll = hits === done.length;
      // A set never done counts as zero reps: the exercise missed.
      const minReps = Math.min(...done.flatMap(sets => indices.map(i => sets[i]?.reps ?? 0)));
      // Weights stay with their set: the last weight each set was done at.
      const lastWeights = indices.map(i => {
        const attempts = done.map(sets => sets[i]);
        return maxOf([[...attempts].reverse().find(s => s !== undefined)?.weightKg]) ?? goalFor(from, i).weightKg ?? entry.startingWeightKg;
      });
      // What was done, set by set: the fewest reps the set reached in any session, at its last weight.
      const did = withPerSet(entry.sets, indices.map(i => ({ weightKg: lastWeights[i], reps: Math.min(...done.map(sets => sets[i]?.reps ?? 0)) })));
      // Beaten: every set of every session did at least what it was asked in both reps and weight, and more of one.
      // More reps at a lighter weight is not a beat (build 20: 3 x 8 @ 95 lb against 3 x 8 @ 120 lb read "Beat"),
      // and neither is more weight for fewer reps: that is a hit.
      const beatAll = hitAll && done.every(sets => indices.every(i => repsOk(sets[i], i) && weightOk(sets[i], i) && ((sets[i].reps ?? 0) > asked[i] || (sets[i].weightKg ?? 0) > askedWeight[i] + WEIGHT_TOLERANCE_KG)));
      const verdict: ProgressionVerdict = beatAll ? 'beat' : hitAll ? 'hit' : 'missed';
      const missed = hitAll
        ? null
        : {
            reps: done.some(sets => indices.some(i => !setOk(sets[i], i) && !repsOk(sets[i], i))),
            weight: done.some(sets => indices.some(i => sets[i] !== undefined && !setOk(sets[i], i) && !weightOk(sets[i], i))),
          };

      const changeFor = (reps: number): ProgressionChange => (reps > targetReps ? 'climb' : reps < targetReps ? 'drop' : 'hold');
      const nearMiss = done.every(sets => indices.every(i => (sets[i]?.reps ?? 0) >= asked[i] - NEAR_MISS_REPS));
      const setsHit = done.reduce((n, sets) => n + indices.filter(i => setOk(sets[i], i)).length, 0);
      const mostHit = setsHit * 2 > done.length * indices.length;
      // A set last done heavier than asked that fell below the rep range goes back to the weight it was asked for (owner, 2026-11-25).
      const lastAttempt = (i: number) => [...done].reverse().map(sets => sets[i]).find(s => s !== undefined);
      const overreached = indices.map(i => {
        const s = lastAttempt(i);
        return s !== undefined && askedWeight[i] > 0 && (s.weightKg ?? 0) > askedWeight[i] + WEIGHT_TOLERANCE_KG && (s.reps ?? 0) < rangeMin;
      });
      const missWeights = lastWeights.map((w, i) => (overreached[i] ? goalFor(from, i).weightKg : w));
      if (!hitAll && (nearMiss || mostHit)) {
        // Same target again: a set done lighter goes back to the weight it was asked for.
        const holdWeights = missWeights.map((w, i) => (askedWeight[i] > 0 && (w ?? 0) < askedWeight[i] ? goalFor(from, i).weightKg : w));
        return summary(entry, from, withPerSet(entry.sets, holdWeights.map((weightKg, i) => ({ weightKg, reps: asked[i] }))), 'hold', judged.length, hits, verdict, did, missed);
      }
      if (!hitAll) {
        const reps = Math.max(rangeMin, Math.min(targetReps - MISS_DROP_REPS, rangeMax));
        return summary(entry, from, withPerSet(entry.sets, missWeights.map(weightKg => ({ weightKg, reps }))), changeFor(reps), judged.length, hits, verdict, did, missed);
      }
      // A set last done heavier than asked starts from the reps it managed at that weight, not from the old ask.
      const heavier = indices.map(i => askedWeight[i] > 0 && (lastWeights[i] ?? 0) > askedWeight[i] + WEIGHT_TOLERANCE_KG);
      const wentHeavier = heavier.some(Boolean);
      const baseReps = wentHeavier
        ? Math.min(...indices.map(i => (heavier[i] ? Math.min(...done.filter(sets => Math.abs((sets[i]?.weightKg ?? 0) - (lastWeights[i] ?? 0)) <= WEIGHT_TOLERANCE_KG).map(sets => sets[i]?.reps ?? 0)) : asked[i])))
        : targetReps;
      if (baseReps < rangeMax) {
        const reps = Math.max(rangeMin, Math.min(rangeMax, Math.max(baseReps + p.repStep, minReps)));
        return summary(entry, from, withPerSet(entry.sets, lastWeights.map(weightKg => ({ weightKg, reps }))), wentHeavier ? 'increase' : changeFor(reps), judged.length, hits, verdict, did);
      }
      const canAddWeight = entry.measurement === 'weight_reps' || lastWeights.every(w => w !== null && w > 0);
      if (canAddWeight) {
        const goals = lastWeights.map(w => ({ weightKg: w !== null ? roundToLoadableKg(w + p.weightIncrementKg, unit) : null, reps: rangeMin }));
        return summary(entry, from, withPerSet(entry.sets, goals), 'increase', judged.length, hits, verdict, did);
      }
      return summary(entry, from, withPerSet(entry.sets, lastWeights.map(weightKg => ({ weightKg, reps: rangeMax + p.repStep }))), 'climb', judged.length, hits, verdict, did);
    }

    case 'time': {
      const minSec = minOf(done.flatMap(sets => sets.map(s => s.durationSec))) ?? 0;
      // With no target yet, the shortest hold done is the bar: the next cycle asks for a step more.
      const targetSec = from.durationSec ?? entry.startingDurationSec ?? minSec;
      const hitAll = done.every(sets => sets.length >= entry.sets && (minOf(sets.map(s => s.durationSec)) ?? 0) >= targetSec);
      const hits = done.filter(sets => sets.length >= entry.sets && (minOf(sets.map(s => s.durationSec)) ?? 0) >= targetSec).length;
      const weight = maxOf(done[done.length - 1].map(s => s.weightKg)) ?? from.weightKg;
      const durationSec = hitAll ? targetSec + p.durationStepSec : Math.max(5, minSec);
      const target: SetTarget = { sets: entry.sets, reps: null, weightKg: weight, durationSec, distanceM: null };
      const did: SetTarget = { sets: entry.sets, reps: null, weightKg: weight, durationSec: minSec, distanceM: null };
      // No target yet (the first hold sets the bar) means nothing to beat or miss.
      const judgedAgainst = from.durationSec !== null || entry.startingDurationSec !== null;
      const verdict: ProgressionVerdict | null = !judgedAgainst ? null : hitAll && minSec > targetSec ? 'beat' : hitAll ? 'hit' : 'missed';
      return summary(entry, from, target, hitAll ? 'increase' : durationSec < targetSec ? 'drop' : 'hold', judged.length, hits, verdict, did);
    }

  }
};

/**
 * The cycle whose sessions decide this cycle's targets: the one this plan
 * trained most recently before this cycle began. Null for a plan's first
 * cycle (or when nothing was logged before).
 */
export const previousCycleId = (sessions: Session[], plan: Plan, cycle: Pick<Cycle, 'id' | 'createdAt'>): Id | null => {
  let latest: Session | null = null;
  for (const s of sessions) {
    if (s.status !== 'completed' || s.planId !== plan.id || !s.cycleId || s.cycleId === cycle.id || s.startedAt >= cycle.createdAt) continue;
    if (!latest || s.startedAt > latest.startedAt) latest = s;
  }
  return latest?.cycleId ?? null;
};

/**
 * Targets for every exercise in the plan, judged from the sessions of
 * `judgedCycleId`. With null, exercises start from the plan's values or
 * carry their last logged target forward.
 */
export const progressPlan = (plan: Plan, sessions: Session[], judgedCycleId: Id | null, unit: WeightUnit, before: number = Number.POSITIVE_INFINITY): ExerciseProgression[] => {
  const completed = sessions.filter(s => s.status === 'completed' && s.startedAt < before).sort((a, b) => a.startedAt - b.startedAt);
  const out: ExerciseProgression[] = [];
  for (const workout of plan.workouts) {
    for (const entry of workout.exercises) {
      const logs = judgedCycleId === null ? [] : completed.filter(s => s.cycleId === judgedCycleId).flatMap(s => s.exercises.filter(ex => sameExercise(ex.exerciseId, entry.exerciseId)));
      let fallback: SessionExercise | null = null;
      for (let i = completed.length - 1; i >= 0 && !fallback; i--) {
        if (completed[i].cycleId === judgedCycleId) continue;
        fallback = completed[i].exercises.find(ex => sameExercise(ex.exerciseId, entry.exerciseId)) ?? null;
      }
      out.push(progressExercise(entry, logs, fallback, unit));
    }
  }
  return out;
};

/** A cardio target: the goal's distance and time (the third worked out), with the goal itself. */
const cardioTarget = (entry: WorkoutExercise, goal: CardioGoal): SetTarget => {
  const g = resolveGoal(goal);
  return { sets: entry.sets, reps: null, weightKg: null, durationSec: g.durationSec, distanceM: g.distanceM, goal };
};

/**
 * Next cycle's cardio goal (build 23, B23-2). Each session of the judged
 * cycle is held to the goal it was asked; when every one met it, the part
 * the user picked grows by its step, and otherwise the goal holds. A goal
 * the user set (or the app grew into the plan) since then is taken as it
 * is. Goals from before B23-2 grow nothing until a part is picked.
 */
const progressCardio = (entry: WorkoutExercise, judged: SessionExercise[], base: SessionExercise | null): ExerciseProgression => {
  const inPlan = planGoal(entry);
  const prior = judged[judged.length - 1]?.target ?? base?.target ?? null;
  // Before B23-2 a target had no goal: the plan's own time and distance when it has them, else the ones it had.
  const asked = prior?.goal ?? (inPlan.by.length || !prior ? inPlan : legacyGoal(prior.distanceM, prior.durationSec));
  const lastDone = judged.length ? workingSets(judged[judged.length - 1].sets) : [];
  const most = (vals: (number | null)[]) => (vals.some(v => v !== null) ? Math.max(...vals.map(v => v ?? 0)) : null);
  const did: SetTarget | null = lastDone.length ? { sets: entry.sets, reps: null, weightKg: null, durationSec: most(lastDone.map(st => st.durationSec)), distanceM: most(lastDone.map(st => st.distanceM)) } : null;
  if ((inPlan.setAt ?? 0) > (asked.setAt ?? 0) || judged.length === 0) {
    return summary(entry, prior, cardioTarget(entry, (inPlan.setAt ?? 0) > (asked.setAt ?? 0) ? inPlan : asked), prior ? 'hold' : 'start', judged.length, 0, null, did);
  }
  const verdicts = judged.map(l => {
    const sets = workingSets(l.sets);
    return judgeGoal(l.target.goal ?? asked, { distanceM: most(sets.map(st => st.distanceM)), durationSec: most(sets.map(st => st.durationSec)) }).hit;
  });
  const hits = verdicts.filter(v => v === true).length;
  const hit = asked.by.length > 0 && hits === verdicts.length;
  const next = hit ? grownGoal(asked, isRide(entry.exerciseId)) : asked;
  // A goal that can't be judged (no distance measured) has no verdict and holds.
  const verdict: ProgressionVerdict | null = asked.by.length === 0 ? null : hit ? 'hit' : verdicts.some(v => v === false) ? 'missed' : null;
  return summary(entry, prior, cardioTarget(entry, next), next !== asked ? 'increase' : 'hold', judged.length, hits, verdict, did);
};

/**
 * The plan with each cardio goal that grew in the judged cycle written in,
 * so the exercise sheet shows the goal as it is now and an edit starts from
 * it. Stamped `now`, which also makes it the base for the cycle starting.
 * The same plan back when nothing grew.
 */
export const withGrownCardioGoals = (plan: Plan, progressions: ExerciseProgression[], now: number): Plan => {
  const grown = new Map(progressions.filter(p => p.measurement === 'distance_time' && p.change === 'increase' && p.target.goal).map(p => [p.workoutExerciseId, p.target.goal!]));
  if (grown.size === 0) return plan;
  return {
    ...plan,
    workouts: plan.workouts.map(w => ({ ...w, exercises: w.exercises.map(e => (grown.has(e.id) ? { ...e, cardioGoal: { ...grown.get(e.id)!, setAt: now } } : e)) })),
  };
};

/** Targets for the sessions of `cycle`: what its previous cycle earned. */
export const targetsForCycle = (plan: Plan, cycle: Cycle, sessions: Session[], unit: WeightUnit): Map<Id, ExerciseProgression> =>
  new Map(progressPlan(plan, sessions, previousCycleId(sessions, plan, cycle), unit, cycle.createdAt).map(p => [p.workoutExerciseId, p]));

/**
 * Build the empty set rows the logger shows when a session starts. Time is
 * left blank: the stopwatch fills it, and the target shows as a hint.
 */
export const buildPlannedSets = (target: SetTarget, makeId: () => string): LoggedSet[] =>
  Array.from({ length: target.sets }, (_, i) => {
    const goal = goalFor(target, i);
    return {
      id: makeId(),
      setNumber: i + 1,
      weightKg: goal.weightKg,
      reps: goal.reps,
      durationSec: null,
      distanceM: target.distanceM,
      completed: false,
      completedAt: null,
    };
  });

/** "8" or "8–12": the reps a target asks for across its sets. */
export const targetRepsLabel = (target: SetTarget): string => {
  const reps = Array.from({ length: target.sets }, (_, i) => goalFor(target, i).reps).filter((r): r is number => r !== null);
  if (reps.length === 0) return '—';
  const lo = Math.min(...reps);
  const hi = Math.max(...reps);
  return lo === hi ? String(lo) : `${lo}–${hi}`;
};

/** The lightest and heaviest working-set weight a target asks for. */
export const targetWeightRange = (target: SetTarget): { min: number; max: number } | null => {
  const weights = Array.from({ length: target.sets }, (_, i) => goalFor(target, i).weightKg).filter((w): w is number => w !== null);
  if (weights.length === 0) return null;
  return { min: Math.min(...weights), max: Math.max(...weights) };
};

/**
 * Warm-up ramp for a weighted lift, as fractions of the first working
 * weight with the reps to do at each. Heavier working weights get a longer
 * ramp; anything under 20 kg (about 45 lb) is light enough to start cold.
 */
export const warmupRamp = (workingKg: number): { fraction: number; reps: number }[] => {
  if (workingKg >= 80) return [{ fraction: 0.4, reps: 8 }, { fraction: 0.6, reps: 5 }, { fraction: 0.8, reps: 3 }];
  if (workingKg >= 40) return [{ fraction: 0.5, reps: 8 }, { fraction: 0.75, reps: 4 }];
  if (workingKg >= 20) return [{ fraction: 0.5, reps: 8 }];
  return [];
};

/** Rest after a warm-up set: half the working rest, at most a minute. */
export const warmupRestSec = (workingRestSec: number): number => Math.max(15, Math.min(60, Math.round(workingRestSec / 2)));

/** Round a warm-up weight to what can actually be loaded in the user's unit: 5 lb or 2.5 kg. */
export const roundWarmupKg = (kg: number, unit: WeightUnit): number => {
  if (unit === 'lb') return roundTo(kg / KG_PER_LB, 5) * KG_PER_LB;
  return roundTo(kg, 2.5);
};

/**
 * Warm-up sets to log before the working sets of a weighted lift, built
 * from the target's first working weight. Empty when there is no weight to
 * scale from or the working weight is light. Set numbers restart from 1
 * within the warm-ups.
 */
export const buildWarmupSets = (target: SetTarget, unit: WeightUnit, makeId: () => string): LoggedSet[] => {
  const w = goalFor(target, 0).weightKg;
  if (w === null || w <= 0) return [];
  return warmupRamp(w)
    .map(step => ({ kg: roundWarmupKg(w * step.fraction, unit), reps: step.reps }))
    // Rounding a light ramp can land on the working weight itself; no point warming up with it.
    .filter(step => step.kg > 0 && step.kg < w)
    .map((step, i) => ({
      id: makeId(),
      setNumber: i + 1,
      weightKg: step.kg,
      reps: step.reps,
      durationSec: null,
      distanceM: null,
      completed: false,
      completedAt: null,
      warmup: true,
    }));
};

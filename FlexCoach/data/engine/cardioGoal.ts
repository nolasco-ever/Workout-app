import { CardioGoal, CardioGoalPart, DistanceUnit, WorkoutExercise } from '../models';
import { cardioScreenKind } from './cardioScreen';
import { M_PER_MI } from './units';

/**
 * Cardio goals (build 23, B23-2; the B23Goal* boards). A goal is up to two
 * of distance, time and pace; the third follows, so 3 mi in 36:00 is 12:00
 * a mile and 3 mi, 36:00 and 10:00 a mile together can never be set. One
 * chosen part may grow each cycle the goal is hit.
 */

export const GOAL_PARTS: CardioGoalPart[] = ['distance', 'time', 'pace'];

/** Default steps (owner, 2026-12-20). Distance: 0.25 mi or 0.5 km. */
export const GOAL_STEP_DISTANCE_M: Record<DistanceUnit, number> = { mi: M_PER_MI / 4, km: 500 };
/** Time on its own or with a pace grows by this. */
export const GOAL_STEP_TIME_SEC = 120;
/** Time paired with a distance shrinks by this: the same distance in less time. */
export const GOAL_STEP_TIME_WITH_DISTANCE_SEC = 30;
/** Pace gets this much faster: 10 s a mile, or 6 s a km. Stored per km. */
export const GOAL_STEP_PACE_SEC_PER_KM: Record<DistanceUnit, number> = { mi: 10 / (M_PER_MI / 1000), km: 6 };
/** A ride's speed: 0.5 mph or 1 km/h, in metres per second. */
export const GOAL_STEP_SPEED_MPS: Record<DistanceUnit, number> = { mi: (0.5 * M_PER_MI) / 3600, km: 1000 / 3600 };
/** Shrinking time never goes below this. */
export const GOAL_MIN_DURATION_SEC = 60;

export const emptyGoal = (): CardioGoal => ({ by: [], distanceM: null, durationSec: null, paceSecPerKm: null, grows: null, step: null });

const valueOf = (goal: Pick<CardioGoal, 'distanceM' | 'durationSec' | 'paceSecPerKm'>, part: CardioGoalPart): number | null =>
  part === 'distance' ? goal.distanceM : part === 'time' ? goal.durationSec : goal.paceSecPerKm;

const withValue = (goal: CardioGoal, part: CardioGoalPart, value: number | null): CardioGoal =>
  part === 'distance' ? { ...goal, distanceM: value } : part === 'time' ? { ...goal, durationSec: value } : { ...goal, paceSecPerKm: value };

/** A goal set before B23-2: its time and distance, held until a part is picked to grow. */
export const legacyGoal = (startingDistanceM: number | null, startingDurationSec: number | null): CardioGoal => {
  const by: CardioGoalPart[] = [];
  if (startingDistanceM) by.push('distance');
  if (startingDurationSec) by.push('time');
  return { ...emptyGoal(), by, distanceM: startingDistanceM || null, durationSec: startingDurationSec || null };
};

/** An exercise's goal as the plan has it: its own, or one set before B23-2 read as held. */
export const planGoal = (entry: Pick<WorkoutExercise, 'cardioGoal' | 'startingDistanceM' | 'startingDurationSec'>): CardioGoal =>
  entry.cardioGoal ?? legacyGoal(entry.startingDistanceM, entry.startingDurationSec);

/** An outdoor ride, whose pace shows (and grows) as speed. */
export const isRide = (exerciseId: string): boolean => cardioScreenKind(exerciseId).stats.includes('speed');

/** All three parts: the chosen ones as set, the third worked out when two are set and have values. */
export const resolveGoal = (goal: CardioGoal): { distanceM: number | null; durationSec: number | null; paceSecPerKm: number | null } => {
  const set = (part: CardioGoalPart) => (goal.by.includes(part) ? valueOf(goal, part) : null);
  let distanceM = set('distance');
  let durationSec = set('time');
  let paceSecPerKm = set('pace');
  if (distanceM && durationSec && paceSecPerKm === null) paceSecPerKm = durationSec / (distanceM / 1000);
  else if (distanceM && paceSecPerKm && durationSec === null) durationSec = Math.round(paceSecPerKm * (distanceM / 1000));
  else if (durationSec && paceSecPerKm && distanceM === null) distanceM = (durationSec / paceSecPerKm) * 1000;
  return { distanceM, durationSec, paceSecPerKm };
};

/** The part worked out from the other two, or null when fewer than two are set. */
export const workedOutPart = (goal: CardioGoal): CardioGoalPart | null => (goal.by.length === 2 ? GOAL_PARTS.find(p => !goal.by.includes(p)) ?? null : null);

/** The default step for a part, given what it is paired with and whether it is a ride (speed). */
export const defaultStep = (goal: CardioGoal, part: CardioGoalPart, unit: DistanceUnit, ride = false): number => {
  if (part === 'distance') return GOAL_STEP_DISTANCE_M[unit];
  if (part === 'pace') return ride ? GOAL_STEP_SPEED_MPS[unit] : GOAL_STEP_PACE_SEC_PER_KM[unit];
  return goal.by.includes('distance') ? GOAL_STEP_TIME_WITH_DISTANCE_SEC : GOAL_STEP_TIME_SEC;
};

/**
 * Turn a chip on or off. A third chip turned on drops the one chosen first,
 * keeping its value as the worked-out one shows it; a part turned off
 * clears its value and, if it was the one growing, stops the growth.
 */
export const toggleGoalPart = (goal: CardioGoal, part: CardioGoalPart, on: boolean, unit: DistanceUnit, ride = false): CardioGoal => {
  if (on === goal.by.includes(part)) return goal;
  if (!on) {
    const next = withValue({ ...goal, by: goal.by.filter(p => p !== part) }, part, null);
    return goal.grows === part ? { ...next, grows: null, step: null } : next;
  }
  const dropped = goal.by.length >= 2 ? goal.by[0] : null;
  // The part coming in starts from the value the other two give it, so nothing jumps.
  const resolved = resolveGoal(goal);
  let next = withValue({ ...goal, by: [...goal.by.filter(p => p !== dropped), part] }, part, valueOf(resolved, part));
  if (dropped) next = withValue(next, dropped, null);
  if (dropped && goal.grows === dropped) next = { ...next, grows: null, step: null };
  // A time that grows changes direction (and default step) when a distance joins or leaves it.
  if (next.grows === 'time' && (dropped === 'distance' || part === 'distance')) next = { ...next, step: defaultStep(next, 'time', unit, ride) };
  return next;
};

/** Set a chosen part's value. */
export const setGoalValue = (goal: CardioGoal, part: CardioGoalPart, value: number | null): CardioGoal => (goal.by.includes(part) ? withValue(goal, part, value) : goal);

/** Pick which chosen part grows, with its default step; null holds the goal. */
export const setGoalGrows = (goal: CardioGoal, part: CardioGoalPart | null, unit: DistanceUnit, ride = false): CardioGoal =>
  part === null ? { ...goal, grows: null, step: null } : goal.by.includes(part) ? { ...goal, grows: part, step: defaultStep(goal, part, unit, ride) } : goal;

/** Time grows longer on its own or with a pace; paired with a distance it shrinks, since longer would be easier. */
export const timeShrinks = (goal: CardioGoal): boolean => goal.by.includes('distance');

/** Next cycle's goal after a hit: the growing part moves by its step, the rest stays. A miss holds the goal (call it only on a hit). */
export const grownGoal = (goal: CardioGoal, ride = false): CardioGoal => {
  const { grows, step } = goal;
  if (!grows || !step || !goal.by.includes(grows)) return goal;
  switch (grows) {
    case 'distance':
      return goal.distanceM ? { ...goal, distanceM: goal.distanceM + step } : goal;
    case 'time':
      if (!goal.durationSec) return goal;
      return { ...goal, durationSec: timeShrinks(goal) ? Math.max(GOAL_MIN_DURATION_SEC, goal.durationSec - step) : goal.durationSec + step };
    case 'pace': {
      const pace = goal.paceSecPerKm;
      if (!pace) return goal;
      if (ride) return { ...goal, paceSecPerKm: 1000 / (1000 / pace + step) };
      return { ...goal, paceSecPerKm: Math.max(60, pace - step) };
    }
  }
};

export type PartVerdict = { part: CardioGoalPart; goal: number; did: number | null; hit: boolean | null; chosen: boolean };

/**
 * How a finished session did against the goal. Distance: at least as far.
 * Pace: as fast or faster. Time on its own or with a pace: at least as
 * long. Time with a distance: covered at the pace the two give, or faster
 * (3.5 mi in 40:00 meets 3 mi in 36:00). A part that can't be judged
 * (no distance measured) is null. `hit` needs every chosen part met.
 */
export const judgeGoal = (goal: CardioGoal, did: { distanceM: number | null; durationSec: number | null }): { parts: PartVerdict[]; hit: boolean | null } => {
  const g = resolveGoal(goal);
  const didPace = did.distanceM && did.distanceM >= 10 && did.durationSec ? did.durationSec / (did.distanceM / 1000) : null;
  const parts: PartVerdict[] = [];
  for (const part of GOAL_PARTS) {
    const target = valueOf(g, part);
    if (target === null) continue;
    let hit: boolean | null;
    let value: number | null;
    if (part === 'distance') {
      value = did.distanceM;
      hit = value === null ? null : value >= target - 0.5;
    } else if (part === 'pace') {
      value = didPace;
      hit = value === null ? null : value <= target + 0.5;
    } else {
      value = did.durationSec;
      if (g.distanceM && goal.by.includes('distance')) hit = didPace === null || did.distanceM === null ? null : didPace <= (g.paceSecPerKm ?? Infinity) + 0.5 && did.distanceM >= g.distanceM - 0.5;
      else hit = value === null ? null : value >= target;
    }
    parts.push({ part, goal: target, did: value, hit, chosen: goal.by.includes(part) });
  }
  const chosen = parts.filter(p => p.chosen);
  const hit = chosen.length === 0 ? null : chosen.some(p => p.hit === false) ? false : chosen.some(p => p.hit === null) ? null : true;
  return { parts, hit };
};

/**
 * What the cardio screen shows against the goal mid-run: time left on a
 * time goal, how much of a distance goal is done, and the pace against the
 * goal's (negative is ahead). Each is null when it doesn't apply or can't
 * be measured (a treadmill without a Watch has no live distance).
 */
export const goalProgress = (goal: CardioGoal, elapsedSec: number, distanceM: number | null): { timeGoalSec: number | null; timeLeftSec: number | null; distanceGoalM: number | null; distanceFraction: number | null; paceDeltaSecPerKm: number | null } => {
  const g = resolveGoal(goal);
  const timeGoalSec = g.durationSec;
  const distanceGoalM = g.distanceM;
  const livePace = distanceM && distanceM >= 50 && elapsedSec > 0 ? elapsedSec / (distanceM / 1000) : null;
  return {
    timeGoalSec,
    timeLeftSec: timeGoalSec === null ? null : Math.max(0, timeGoalSec - elapsedSec),
    distanceGoalM,
    distanceFraction: distanceGoalM && distanceM !== null ? Math.min(1, distanceM / distanceGoalM) : null,
    paceDeltaSecPerKm: g.paceSecPerKm !== null && livePace !== null ? livePace - g.paceSecPerKm : null,
  };
};

/** Pace per km to per the shown unit. */
export const pacePerUnit = (secPerKm: number, unit: DistanceUnit): number => (unit === 'mi' ? secPerKm * (M_PER_MI / 1000) : secPerKm);
export const paceFromUnit = (secPerUnit: number, unit: DistanceUnit): number => (unit === 'mi' ? secPerUnit / (M_PER_MI / 1000) : secPerUnit);
/** Speed in mph or km/h from a pace per km, and back. */
export const speedFromPace = (secPerKm: number, unit: DistanceUnit): number => (3600 / secPerKm) * (unit === 'mi' ? 1000 / M_PER_MI : 1);
export const paceFromSpeed = (speed: number, unit: DistanceUnit): number => 3600 / (speed * (unit === 'mi' ? M_PER_MI / 1000 : 1));

/** A pace for people: "12:00 per mi", or a ride's speed, "15.0 mph". */
export const formatPace = (secPerKm: number, unit: DistanceUnit, ride = false): string => {
  if (ride) return `${speedFromPace(secPerKm, unit).toFixed(1)} ${unit === 'mi' ? 'mph' : 'km/h'}`;
  const s = Math.round(pacePerUnit(secPerKm, unit));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} per ${unit}`;
};

const clock = (sec: number): string => {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
};

const distanceText = (m: number, unit: DistanceUnit): string => `${(m / (unit === 'mi' ? M_PER_MI : 1000)).toFixed(2)} ${unit}`;

/**
 * The goal in one line: "3.00 mi in 36:00 (12:00 per mi)", "3.00 mi at
 * 10:00 per mi (30:00)", "30:00 at 10:00 per mi (3.00 mi)", or a single
 * part. Null without a goal.
 */
export const goalLine = (goal: CardioGoal, unit: DistanceUnit, ride = false): string | null => {
  const g = resolveGoal(goal);
  const d = g.distanceM ? distanceText(g.distanceM, unit) : null;
  const t = g.durationSec ? clock(g.durationSec) : null;
  const p = g.paceSecPerKm ? formatPace(g.paceSecPerKm, unit, ride) : null;
  const has = (part: CardioGoalPart) => goal.by.includes(part);
  if (has('distance') && has('time') && d && t) return p ? `${d} in ${t} (${p})` : `${d} in ${t}`;
  if (has('distance') && has('pace') && d && p) return t ? `${d} at ${p} (${t})` : `${d} at ${p}`;
  if (has('time') && has('pace') && t && p) return d ? `${t} at ${p} (${d})` : `${t} at ${p}`;
  if (has('distance') && d) return d;
  if (has('time') && t) return t;
  if (has('pace') && p) return p;
  return null;
};

/** The exercise sheet's goal fields as typed: whole seconds for time, step-as-time and pace (per the shown unit); decimals for distance, speed and a distance step. */
export interface GoalDraft {
  goal: CardioGoal;
  distance: string;
  duration: string;
  /** Pace as seconds per mi or km; a ride's speed in mph or km/h. */
  pace: string;
  step: string;
}

const num = (text: string): number | null => {
  const n = Number(text.replace(',', '.'));
  return text.trim() === '' || !Number.isFinite(n) || n <= 0 ? null : n;
};
const fixed = (n: number, places: number) => String(Number(n.toFixed(places)));

/** The text for the step field from a goal's step, in the unit its part is shown in. */
export const stepText = (goal: CardioGoal, unit: DistanceUnit, ride = false): string => {
  if (!goal.grows || !goal.step) return '';
  if (goal.grows === 'distance') return fixed(goal.step / (unit === 'mi' ? M_PER_MI : 1000), 2);
  if (goal.grows === 'time') return String(Math.round(goal.step));
  return ride ? fixed(goal.step * (unit === 'mi' ? 3600 / M_PER_MI : 3.6), 1) : String(Math.round(pacePerUnit(goal.step, unit)));
};

/** The fields' text from a goal: what the sheet starts with, and shows again after a chip changes the goal. */
export const draftFromGoal = (goal: CardioGoal, unit: DistanceUnit, ride = false): GoalDraft => {
  const g = resolveGoal(goal);
  return {
    goal,
    distance: goal.by.includes('distance') && g.distanceM ? fixed(g.distanceM / (unit === 'mi' ? M_PER_MI : 1000), 2) : '',
    duration: goal.by.includes('time') && g.durationSec ? String(Math.round(g.durationSec)) : '',
    pace: goal.by.includes('pace') && g.paceSecPerKm ? (ride ? fixed(speedFromPace(g.paceSecPerKm, unit), 1) : String(Math.round(pacePerUnit(g.paceSecPerKm, unit)))) : '',
    step: stepText(goal, unit, ride),
  };
};

/**
 * The goal the fields describe, with every problem at once: a chosen part
 * left empty, or a step that isn't a number. Errors are keyed by field.
 */
export const goalFromDraft = (draft: GoalDraft, unit: DistanceUnit, ride = false): { goal: CardioGoal; errors: Partial<Record<CardioGoalPart | 'step', string>> } => {
  const errors: Partial<Record<CardioGoalPart | 'step', string>> = {};
  let goal = draft.goal;
  const has = (part: CardioGoalPart) => goal.by.includes(part);
  const distance = num(draft.distance);
  const duration = num(draft.duration);
  const pace = num(draft.pace);
  if (has('distance') && distance === null) errors.distance = 'Enter a distance, or turn Distance off.';
  if (has('time') && duration === null) errors.time = 'Enter a time, or turn Time off.';
  if (has('pace') && pace === null) errors.pace = ride ? 'Enter a speed, or turn Speed off.' : 'Enter a pace, or turn Pace off.';
  goal = setGoalValue(goal, 'distance', distance === null ? null : distance * (unit === 'mi' ? M_PER_MI : 1000));
  goal = setGoalValue(goal, 'time', duration);
  goal = setGoalValue(goal, 'pace', pace === null ? null : ride ? paceFromSpeed(pace, unit) : paceFromUnit(pace, unit));
  if (goal.grows) {
    const step = num(draft.step);
    if (step === null) errors.step = 'Enter how much it grows each cycle.';
    else if (goal.grows === 'distance') goal = { ...goal, step: step * (unit === 'mi' ? M_PER_MI : 1000) };
    else if (goal.grows === 'time') goal = { ...goal, step };
    else goal = { ...goal, step: ride ? step / (unit === 'mi' ? 3600 / M_PER_MI : 3.6) : paceFromUnit(step, unit) };
  }
  return { goal, errors };
};

/** Whether two goals ask the same thing (the stamp aside), so saving an untouched sheet doesn't reset its growth. */
export const sameGoal = (a: CardioGoal, b: CardioGoal): boolean => {
  const near = (x: number | null, y: number | null) => (x === null || y === null ? x === y : Math.abs(x - y) < 0.01);
  return a.by.join() === b.by.join() && a.grows === b.grows && near(a.distanceM, b.distanceM) && near(a.durationSec, b.durationSec) && near(a.paceSecPerKm, b.paceSecPerKm) && near(a.step, b.step);
};

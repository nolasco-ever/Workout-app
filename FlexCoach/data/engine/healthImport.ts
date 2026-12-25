import { Cycle, DistanceUnit, Id, LocalDate, Occurrence, Plan, Session, SessionExercise, Workout } from '../models';
import { CardioActivity, CardioKind, cardioKind } from '../liveActivity/cardioKind';
import { isCardioItem } from './planItems';
import { toLocalDate } from './dates';
import { formatDistance, formatDuration } from './units';
import { formatPace } from './cardioGoal';

/**
 * Cardio from Apple Health (B22-19, boards B24Health*). Workouts recorded
 * outside FlexCoach are offered on the Workout tab, each confirmed by hand.
 * One that is the same kind as a planned cardio item still to do that same
 * day marks it done; the rest come in as extra workouts. FlexCoach's own
 * Watch workouts are skipped so nothing counts twice.
 */

/** The first look goes back this far. */
export const HEALTH_FIRST_LOOK_DAYS = 14;
/** Later looks start this long before the last Import, for workouts Health received late (a Watch syncing after the fact). */
export const HEALTH_LOOK_OVERLAP_HOURS = 48;
/** Shorter than this is a mis-tap, not a workout. */
export const HEALTH_MIN_DURATION_SEC = 60;

const DAY_MS = 24 * 60 * 60 * 1000;

/** A Health workout, read into plain values. `activity` is null for anything that isn't cardio FlexCoach has. */
export interface HealthWorkout {
  externalId: string;
  activity: CardioActivity | null;
  /** Health's indoor flag; null when the recording app didn't say. */
  indoor: boolean | null;
  startedAt: number;
  endedAt: number;
  durationSec: number;
  distanceM: number | null;
  kcal: number | null;
  avgBpm: number | null;
  maxBpm: number | null;
  /** The app that saved it ("Workout", "Strava") and its bundle id. */
  sourceName: string;
  bundleId: string;
  /** The device that recorded it ("Apple Watch"), when Health knows. */
  deviceName: string | null;
  /** Recorded from a gym machine the Watch was tapped on (GymKit). */
  machine: boolean;
}

/** What has been decided about a Health workout: brought in (with its session), or put away. Stored by Health's id. */
export interface HealthImportRecord {
  id: string;
  status: 'imported' | 'putAway';
  sessionId: Id | null;
  /** The workout's start, so Look again knows how far back to read. */
  startedAt: number;
  decidedAt: number;
}

/** Where the next look starts: two weeks back the first time, else a little before the last Import. */
export const lookFrom = (from: number | null | undefined, now: number): number => from ?? now - HEALTH_FIRST_LOOK_DAYS * DAY_MS;

/** After an Import: the next look starts a little before now. */
export const nextLookFrom = (now: number): number => now - HEALTH_LOOK_OVERLAP_HOURS * 60 * 60 * 1000;

/** Look again: back far enough to find every workout that was put away, which then come back. */
export const lookAgainFrom = (from: number | null | undefined, putAway: Pick<HealthImportRecord, 'startedAt'>[], now: number): number =>
  Math.min(lookFrom(from, now), ...putAway.map(r => r.startedAt));

/** Saved by FlexCoach itself (the phone app or its Watch app). */
export const isOwnWorkout = (w: Pick<HealthWorkout, 'bundleId'>, appBundleId: string): boolean =>
  !!appBundleId && (w.bundleId === appBundleId || w.bundleId.startsWith(`${appBundleId}.`));

/** The workouts to offer: cardio FlexCoach has, not its own, not decided yet, long enough to count. Newest first. */
export const workoutsToOffer = (workouts: HealthWorkout[], decided: ReadonlySet<string>, appBundleId: string): HealthWorkout[] =>
  workouts
    .filter(w => w.activity !== null && !isOwnWorkout(w, appBundleId) && !decided.has(w.externalId) && w.durationSec >= HEALTH_MIN_DURATION_SEC)
    .sort((a, b) => b.startedAt - a.startedAt);

/** The same kind: the same activity, and indoors or out when Health says which. */
export const sameKind = (kind: CardioKind, w: Pick<HealthWorkout, 'activity' | 'indoor'>): boolean =>
  kind.activity === w.activity && (w.indoor === null || w.indoor === !kind.outdoor);

/** The planned cardio item a workout would mark done, if any. */
export interface HealthMatch {
  occurrence: Occurrence;
  workout: Workout;
}

/**
 * Pairs each workout with a planned cardio item still to do on the same day
 * and of the same kind (owner: "why would a workout done on a different day
 * count towards one on another day"). Oldest first, so two runs on one day
 * take two planned runs in order; an item is taken once.
 */
export const matchWorkouts = (workouts: HealthWorkout[], plan: Plan | null, cycle: Cycle | null): Map<string, HealthMatch> => {
  const matches = new Map<string, HealthMatch>();
  if (!plan || !cycle || cycle.planId !== plan.id) return matches;
  const taken = new Set<Id>();
  for (const w of [...workouts].sort((a, b) => a.startedAt - b.startedAt)) {
    const date = toLocalDate(new Date(w.startedAt));
    for (const o of cycle.occurrences) {
      if (o.date !== date || o.status !== 'scheduled' || taken.has(o.id)) continue;
      const workout = plan.workouts.find(x => x.id === o.workoutId);
      const entry = workout && isCardioItem(workout) ? workout.exercises[0] : undefined;
      if (!workout || !entry || !sameKind(cardioKind(entry.exerciseId), w)) continue;
      matches.set(w.externalId, { occurrence: o, workout });
      taken.add(o.id);
      break;
    }
  }
  return matches;
};

/** What an extra workout is logged as, by kind. Jump rope and Health's "Other" have no FlexCoach exercise and aren't offered. */
const EXTRA: Partial<Record<CardioActivity, { outdoor: string; indoor: string }>> = {
  running: { outdoor: '0685', indoor: '0684' },
  walking: { outdoor: 'x_Walking_Outdoor', indoor: 'legacy:Walking_Treadmill' },
  cycling: { outdoor: 'Bicycling', indoor: '2138' },
  elliptical: { outdoor: '2141', indoor: '2141' },
  stairClimbing: { outdoor: '2311', indoor: '2311' },
  rowing: { outdoor: 'Rowing_Stationary', indoor: 'Rowing_Stationary' },
  crossCountrySkiing: { outdoor: '2142', indoor: '2142' },
  handCycling: { outdoor: '2139', indoor: '2139' },
  swimming: { outdoor: 'x_Swimming', indoor: 'x_Swimming' },
};

/** The kinds that can come in; the Health reader drops the rest. */
export const IMPORTABLE_ACTIVITIES = Object.keys(EXTRA) as CardioActivity[];

/** The exercise an extra workout is logged as. Running and walking with no indoor flag count as outdoors; cycling as an outdoor ride. */
export const extraExerciseId = (w: Pick<HealthWorkout, 'activity' | 'indoor'>): string | null => {
  const e = w.activity ? EXTRA[w.activity] : undefined;
  return e ? (w.indoor ? e.indoor : e.outdoor) : null;
};

/** Health's name for the kind, as the sheet and the card say it: "Indoor Run", "Outdoor Cycle", "Elliptical". */
export const healthKindName = (w: Pick<HealthWorkout, 'activity' | 'indoor'>): string => {
  const where = w.indoor === null ? '' : w.indoor ? 'Indoor ' : 'Outdoor ';
  switch (w.activity) {
    case 'running': return `${where}Run`;
    case 'walking': return `${where}Walk`;
    case 'cycling': return `${where}Cycle`;
    case 'elliptical': return 'Elliptical';
    case 'stairClimbing': return 'Stair Stepper';
    case 'rowing': return 'Rower';
    case 'crossCountrySkiing': return 'Cross Country Skiing';
    case 'handCycling': return 'Hand Cycling';
    case 'swimming': return 'Swim';
    default: return 'Workout';
  }
};

/** What recorded it, in a line: "Gym machine, via Apple Watch", "Workout · Apple Watch", "Strava". */
export const sourceLine = (w: Pick<HealthWorkout, 'sourceName' | 'deviceName' | 'machine'>): string => {
  if (w.machine) return w.deviceName ? `Gym machine, via ${w.deviceName}` : 'Gym machine';
  return w.deviceName && w.deviceName !== w.sourceName ? `${w.sourceName} · ${w.deviceName}` : w.sourceName;
};

/**
 * A finished session made from a Health workout. `exercise` is the one
 * cardio exercise, carrying its target (the cycle's, when it matched a
 * planned item, so the goal is judged as usual); its one set is filled
 * with what Health measured.
 */
export const healthSession = (
  w: HealthWorkout,
  uid: Id,
  exercise: SessionExercise,
  match: { planId: Id; cycleId: Id; occurrenceId: Id; workoutId: Id; workoutName: string } | null,
  makeId: () => Id,
  now: number,
): Session => {
  const date: LocalDate = toLocalDate(new Date(w.startedAt));
  const set = {
    id: makeId(),
    setNumber: 1,
    weightKg: null,
    reps: null,
    durationSec: Math.round(w.durationSec),
    distanceM: w.distanceM,
    completed: true,
    completedAt: w.endedAt,
  };
  const watch = w.kcal !== null || w.avgBpm !== null ? { watch: { kcal: Math.round(w.kcal ?? 0), avgBpm: w.avgBpm === null ? null : Math.round(w.avgBpm), maxBpm: w.maxBpm === null ? null : Math.round(w.maxBpm) } } : {};
  return {
    id: makeId(),
    ownerId: uid,
    planId: match?.planId ?? null,
    cycleId: match?.cycleId ?? null,
    occurrenceId: match?.occurrenceId ?? null,
    workoutId: match?.workoutId ?? null,
    workoutName: match?.workoutName ?? exercise.exerciseName,
    date,
    startedAt: w.startedAt,
    finishedAt: w.endedAt,
    status: 'completed',
    exercises: [{ ...exercise, order: 0, sets: [set] }],
    ...(match ? {} : { kind: 'cardio' as const }),
    ...watch,
    health: { externalId: w.externalId, source: sourceLine(w) },
    createdAt: now,
    updatedAt: now,
  };
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const clock = (d: Date) => `${d.getHours() % 12 === 0 ? 12 : d.getHours() % 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'am' : 'pm'}`;
const daysAgo = (d: Date, now: Date) => Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / DAY_MS);

/** When, short (the card, the Apple Health screen): "Today 7:10 am", "Yesterday 6:02 pm", "Thu 6:02 pm", "Dec 9 6:02 pm". */
export const healthWhen = (ms: number, nowMs: number): string => {
  const d = new Date(ms);
  const ago = daysAgo(d, new Date(nowMs));
  const day = ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : ago > 1 && ago < 7 ? WEEKDAYS[d.getDay()] : `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  return `${day} ${clock(d)}`;
};

/** When, in full (the sheet): "Today, 7:10 am", "Thu, Dec 18, 6:02 pm". */
export const healthWhenLong = (ms: number, nowMs: number): string => {
  const d = new Date(ms);
  const ago = daysAgo(d, new Date(nowMs));
  const day = ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
  return `${day}, ${clock(d)}`;
};

/** What Health measured, in a line. In full for the sheet ("35:40 · 3.05 mi · 11:42 per mi · 148 bpm"); short for the card ("35:40 · 3.05 mi"). Calories stand in for a distance that wasn't measured. */
export const healthStatsLine = (w: HealthWorkout, unit: DistanceUnit, short = false): string => {
  const parts = [formatDuration(w.durationSec)];
  const distance = w.distanceM !== null && w.distanceM >= 10;
  if (distance) parts.push(formatDistance(w.distanceM, unit));
  else if (w.kcal !== null) parts.push(`${Math.round(w.kcal)} kcal`);
  if (short) return parts.join(' · ');
  if (distance && w.durationSec > 0 && (w.activity === 'running' || w.activity === 'walking' || (w.activity === 'cycling' && w.indoor !== true)))
    parts.push(formatPace(w.durationSec / (w.distanceM! / 1000), unit, w.activity === 'cycling'));
  if (w.avgBpm !== null) parts.push(`${Math.round(w.avgBpm)} bpm`);
  return parts.join(' · ');
};

const FULL_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** What importing it will do, in words: "Marks today's Treadmill Running done", "Marks Thursday's Run done", or "Comes in as an extra workout". */
export const healthDoesLine = (w: Pick<HealthWorkout, 'startedAt'>, matchName: string | null, nowMs: number): string => {
  if (!matchName) return 'Comes in as an extra workout';
  const d = new Date(w.startedAt);
  const ago = daysAgo(d, new Date(nowMs));
  const day = ago === 0 ? 'today' : ago === 1 ? 'yesterday' : ago < 7 ? FULL_WEEKDAYS[d.getDay()] : `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  return `Marks ${day}'s ${matchName} done`;
};

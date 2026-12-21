import { canonicalExerciseId } from '../catalog/exerciseIds';
import { Cycle, CycleSummary, DistanceUnit, Id, LoggedSet, PersonalRecord, Session, SessionExercise, WeightUnit } from '../models';
import { isWorkingSet, workingSets } from './sets';
import { formatDistance, formatDuration, formatRecordValue, toDisplayDistance, toDisplayWeight } from './units';

/**
 * Cardio (a run, a row, the bike) is logged as one entry, not as sets (owner, 2026-10-25): it never counts as a set,
 * and summaries name the exercise instead. Timed holds (a plank) are still sets.
 */
export const isCardio = (ex: Pick<SessionExercise, 'measurement'>): boolean => ex.measurement === 'distance_time';

/** The cardio a workout logged, one per exercise: its name, time and distance. */
export const cardioDone = (sessions: Session[]): { name: string; durationSec: number | null; distanceM: number | null }[] =>
  sessions.flatMap(s =>
    s.exercises.filter(isCardio).flatMap(ex => {
      const done = workingSets(ex.sets);
      if (done.length === 0) return [];
      const sum = (pick: (set: LoggedSet) => number | null) => (done.some(set => pick(set) !== null) ? done.reduce((n, set) => n + (pick(set) ?? 0), 0) : null);
      return [{ name: ex.exerciseName, durationSec: sum(set => set.durationSec), distanceM: sum(set => set.distanceM) }];
    }),
  );

/** "12 sets · Running": what a workout logged, the lifting as sets and each cardio exercise by its name. */
export const describeLogged = (sessions: Session[]): string[] => {
  const parts: string[] = [];
  const sets = countWorkingSets(sessions);
  if (sets > 0) parts.push(`${sets} set${sets === 1 ? '' : 's'}`);
  const names = [...new Set(cardioDone(sessions).map(c => c.name))];
  if (names.length) parts.push(names.join(', '));
  return parts;
};

/** The done screen's cardio tiles: the exercise's name over "2.1 mi · 20:00". */
export const cardioStats = (session: Session, unit: DistanceUnit): { label: string; value: string }[] =>
  cardioDone([session]).map(c => ({
    label: c.name,
    value: [c.distanceM ? formatDistance(c.distanceM, unit) : null, c.durationSec ? formatDuration(c.durationSec) : null].filter(Boolean).join(' · ') || 'Logged',
  }));

/** A cardio pace only counts toward the fastest-pace record over at least a mile (owner, 2026-12-20), so a short burst doesn't. */
export const PACE_RECORD_MIN_M = 1609.344;

type RecordKind = PersonalRecord['kind'];

/** Pace is the one record where lower is better. */
const beats = (kind: RecordKind, a: number, b: number): boolean => (kind === 'pace' ? a < b : a > b);
const reaches = (kind: RecordKind, a: number, b: number): boolean => (kind === 'pace' ? a <= b : a >= b);

/** A set's value by the kind of record. */
const valueOf = (kind: RecordKind, set: LoggedSet): number | null => {
  switch (kind) {
    case 'weight':
      return set.weightKg;
    case 'reps':
      return set.reps;
    case 'duration':
      return set.durationSec;
    case 'distance':
      return set.distanceM;
    case 'pace':
      return set.distanceM && set.distanceM >= PACE_RECORD_MIN_M && set.durationSec ? set.durationSec / (set.distanceM / 1000) : null;
  }
};

/**
 * The records an exercise's log can set, best first by the measure that
 * matters for its type. Cardio has three (build 23, B23-2): farthest,
 * longest, and fastest pace (seconds per km, lower is better).
 */
const bestValues = (ex: SessionExercise): { kind: RecordKind; value: number }[] => {
  const done = workingSets(ex.sets);
  if (done.length === 0) return [];
  const best = (kind: RecordKind): { kind: RecordKind; value: number }[] => {
    const vals = done.map(st => valueOf(kind, st)).filter((v): v is number => v !== null);
    if (vals.length === 0) return [];
    return [{ kind, value: kind === 'pace' ? Math.min(...vals) : Math.max(...vals) }];
  };
  switch (ex.measurement) {
    case 'weight_reps':
      return best('weight');
    case 'reps': {
      const w = best('weight');
      return w.length && w[0].value > 0 ? w : best('reps');
    }
    case 'time':
      return best('duration');
    case 'distance_time':
      return [...best('distance'), ...best('duration'), ...best('pace')];
  }
};

const recordKey = (id: Id, kind: RecordKind) => `${id}|${kind}`;

/** Best-ever value per exercise and kind of record. */
const computeAllRecords = (sessions: Session[]): Map<string, number> => {
  const records = new Map<string, number>();
  for (const s of sessions) {
    for (const ex of s.exercises) {
      const id = canonicalExerciseId(ex.exerciseId);
      for (const best of bestValues(ex)) {
        const key = recordKey(id, best.kind);
        const prev = records.get(key);
        if (prev === undefined || beats(best.kind, best.value, prev)) records.set(key, best.value);
      }
    }
  }
  return records;
};

/** Best-ever value per exercise id, by its main measure (a cardio exercise's farthest distance). */
export const computeRecords = (sessions: Session[]): Map<Id, { kind: RecordKind; value: number }> => {
  const records = new Map<Id, { kind: RecordKind; value: number }>();
  for (const s of sessions) {
    for (const ex of s.exercises) {
      const best = bestValues(ex)[0];
      if (!best) continue;
      const id = canonicalExerciseId(ex.exerciseId);
      const prev = records.get(id);
      if (!prev || beats(best.kind, best.value, prev.value)) records.set(id, best);
    }
  }
  return records;
};

/**
 * Personal records set during `sessions`, judged against everything in
 * `history` that came before. Used both for achievements and the cycle summary.
 *
 * The first set ever logged of an exercise is the starting point, not a
 * record: it has nothing to beat. A later set that beats it is one, in that
 * same session or any after.
 */
export const findPersonalRecords = (sessions: Session[], history: Session[]): PersonalRecord[] => {
  const prior = computeAllRecords(history);
  const seen = new Map<string, number>();
  const prs: PersonalRecord[] = [];
  const ordered = [...sessions].sort((a, b) => a.startedAt - b.startedAt);
  for (const s of ordered) {
    for (const ex of s.exercises) {
      const id = canonicalExerciseId(ex.exerciseId);
      for (const best of bestValues(ex)) {
        const key = recordKey(id, best.kind);
        const candidates = [prior.get(key), seen.get(key)].filter((v): v is number => v !== undefined);
        let previous: number | undefined = candidates.length ? candidates.reduce((a, b) => (beats(best.kind, a, b) ? a : b)) : undefined;
        if (previous === undefined) {
          const first = workingSets(ex.sets).map(st => valueOf(best.kind, st)).find((v): v is number => v !== null);
          if (first === undefined) continue;
          previous = first;
        }
        seen.set(key, beats(best.kind, best.value, previous) ? best.value : previous);
        if (beats(best.kind, best.value, previous)) {
          prs.push({ exerciseId: id, exerciseName: ex.exerciseName, kind: best.kind, value: best.value, previousValue: previous, sessionId: s.id, date: s.date });
        }
      }
    }
  }
  return prs;
};

/**
 * The sets in `session` that broke one of `records`: per record, the first
 * working set to reach its value. A later set at the same value did what
 * was already done, not a new record (owner, 2026-11-27).
 */
export const recordSetIds = (session: Session, records: PersonalRecord[]): Set<Id> => {
  const out = new Set<Id>();
  for (const pr of records) {
    if (pr.sessionId !== session.id) continue;
    const ex = session.exercises.find(e => canonicalExerciseId(e.exerciseId) === pr.exerciseId);
    const set = ex && workingSets(ex.sets).find(st => {
      const v = valueOf(pr.kind, st);
      return v !== null && reaches(pr.kind, v, pr.value);
    });
    if (set) out.add(set.id);
  }
  return out;
};

/**
 * How much a record beat the old best, as the workout done screen shows it
 * (v1 #8): "+5 lb" from "30 lb". Worked out on the numbers as shown, so the
 * gain always adds up with the two values on screen. Null when there is no
 * old best, or the gain rounds away in the user's unit.
 */
export const recordGain = (pr: Pick<PersonalRecord, 'kind' | 'value' | 'previousValue'>, weightUnit: WeightUnit, distanceUnit: DistanceUnit): { gain: string; from: string } | null => {
  if (pr.previousValue === null) return null;
  const prev = pr.previousValue;
  const from = formatRecordValue(pr.kind, prev, weightUnit, distanceUnit);
  // Float noise from the subtraction (35.5 - 33.1) is dropped the same way the units module does.
  const clean = (n: number) => Number(n.toPrecision(12));
  switch (pr.kind) {
    case 'weight': {
      const d = clean((toDisplayWeight(pr.value, weightUnit) ?? 0) - (toDisplayWeight(prev, weightUnit) ?? 0));
      return d > 0 ? { gain: `+${Number.isInteger(d) ? d : d.toFixed(d % 0.5 === 0 ? 1 : 2)} ${weightUnit}`, from } : null;
    }
    case 'reps': {
      const d = pr.value - prev;
      return d > 0 ? { gain: `+${d} ${d === 1 ? 'rep' : 'reps'}`, from } : null;
    }
    case 'duration': {
      const d = Math.round(pr.value) - Math.round(prev);
      return d > 0 ? { gain: `+${formatDuration(d)}`, from } : null;
    }
    case 'distance': {
      const d = clean((toDisplayDistance(pr.value, distanceUnit) ?? 0) - (toDisplayDistance(prev, distanceUnit) ?? 0));
      return d > 0 ? { gain: `+${d} ${distanceUnit}`, from } : null;
    }
    case 'pace': {
      // Faster is less time a mile (or km): the gain is the seconds saved, on the paces as shown.
      const perUnit = (secPerKm: number) => Math.round(distanceUnit === 'mi' ? secPerKm * 1.609344 : secPerKm);
      const d = perUnit(prev) - perUnit(pr.value);
      return d > 0 ? { gain: `${formatDuration(d)} faster`, from } : null;
    }
  }
};

export const summarizeCycle = (cycle: Cycle, cycleSessions: Session[], history: Session[]): CycleSummary => {
  const workouts = cycle.occurrences.filter(o => o.status !== 'rest');
  const completed = workouts.filter(o => o.status === 'completed');
  return {
    cycleId: cycle.id,
    planId: cycle.planId,
    number: cycle.number,
    startDate: cycle.startDate,
    endDate: cycle.endDate,
    totalWorkouts: workouts.length,
    completed: completed.length,
    completedOnTime: completed.filter(o => o.pushCount === 0).length,
    pushed: workouts.filter(o => o.pushCount > 0).length,
    skipped: workouts.filter(o => o.status === 'skipped').length,
    completionRate: workouts.length ? completed.length / workouts.length : 0,
    personalRecords: findPersonalRecords(cycleSessions, history),
  };
};

/** Total weight moved (kg × reps) for a session or list of sessions. Warm-ups don't count. */
export const totalVolumeKg = (sessions: Session[]): number =>
  sessions.reduce(
    (sum, s) =>
      sum +
      s.exercises.reduce(
        (exSum, ex) => exSum + ex.sets.reduce((setSum, set) => setSum + (isWorkingSet(set) ? (set.weightKg ?? 0) * (set.reps ?? 0) : 0), 0),
        0,
      ),
    0,
  );

/** Completed working sets across sessions, the number shown as "Sets" in summaries. Cardio is not a set. */
export const countWorkingSets = (sessions: Session[]): number =>
  sessions.reduce((n, s) => n + s.exercises.reduce((m, ex) => m + (isCardio(ex) ? 0 : workingSets(ex.sets).length), 0), 0);

/** Volume per primary muscle group, for the Home insights. */
export const volumeByMuscle = (
  sessions: Session[],
  primaryMusclesOf: (exerciseId: Id) => string[],
): Record<string, { volumeKg: number; sets: number; reps: number }> => {
  const out: Record<string, { volumeKg: number; sets: number; reps: number }> = {};
  for (const s of sessions) {
    for (const ex of s.exercises) {
      if (isCardio(ex)) continue;
      const muscles = primaryMusclesOf(ex.exerciseId);
      for (const set of ex.sets) {
        if (!isWorkingSet(set)) continue;
        for (const m of muscles) {
          const bucket = (out[m] ??= { volumeKg: 0, sets: 0, reps: 0 });
          bucket.sets += 1;
          bucket.reps += set.reps ?? 0;
          bucket.volumeKg += (set.weightKg ?? 0) * (set.reps ?? 0);
        }
      }
    }
  }
  return out;
};

/** Consecutive days ending today (or yesterday) with a completed session. */
export const currentStreakDays = (sessions: Session[], todayDate: string, addDays: (d: string, n: number) => string): number => {
  const days = new Set(sessions.filter(s => s.status === 'completed').map(s => s.date));
  let cursor = days.has(todayDate) ? todayDate : addDays(todayDate, -1);
  let streak = 0;
  while (days.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
};

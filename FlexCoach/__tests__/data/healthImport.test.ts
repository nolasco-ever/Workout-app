import {
  HEALTH_FIRST_LOOK_DAYS,
  HealthWorkout,
  extraExerciseId,
  healthKindName,
  healthDoesLine,
  healthSession,
  healthStatsLine,
  healthWhen,
  healthWhenLong,
  isOwnWorkout,
  lookAgainFrom,
  lookFrom,
  matchWorkouts,
  nextLookFrom,
  sameKind,
  sourceLine,
  workoutsToOffer,
} from '../../data/engine/healthImport';
import { generateCycle } from '../../data/engine/schedule';
import { cardioKind } from '../../data/liveActivity/cardioKind';
import { Plan, SessionExercise } from '../../data/models';
import { entry, rotationPlan } from './support/fixtures';

const APP = 'com.flexcoach.app';
const DAY = 24 * 60 * 60 * 1000;
/** Noon local time on a day, so the date doesn't slip across time zones. */
const at = (date: string, hour = 12) => new Date(`${date}T${String(hour).padStart(2, '0')}:00:00`).getTime();

const hw = (o: Partial<HealthWorkout> = {}): HealthWorkout => ({
  externalId: 'hk-1',
  activity: 'running',
  indoor: true,
  startedAt: at('2026-09-21', 7),
  endedAt: at('2026-09-21', 7) + 2140_000,
  durationSec: 2140,
  distanceM: 4908,
  kcal: 402,
  avgBpm: 148,
  maxBpm: 171,
  sourceName: 'Workout',
  bundleId: 'com.apple.health.workout',
  deviceName: 'Apple Watch',
  machine: false,
  ...o,
});

/** A rotation plan whose first day is a treadmill run, then a bike day, then rest. */
const cardioPlan = (): Plan => ({
  ...rotationPlan(),
  workouts: [
    { id: 'tread', name: 'Treadmill Running', order: 0, type: 'cardio', exercises: [entry({ exerciseId: '0684', exerciseName: 'Treadmill Running', measurement: 'distance_time', sets: 1 })] },
    { id: 'bike', name: 'Seated Indoor Cycling', order: 1, type: 'cardio', exercises: [entry({ exerciseId: '2138', exerciseName: 'Seated Indoor Cycling', measurement: 'distance_time', sets: 1 })] },
    { id: 'push', name: 'Push', order: 2, exercises: [entry()] },
  ],
  schedule: { mode: 'rotation', slots: [['tread'], ['bike', 'push'], []], passesPerCycle: 1 },
});

describe('health import: what is offered (B22-19)', () => {
  it('looks back two weeks the first time, then from where the last Import left it', () => {
    const now = at('2026-12-24');
    expect(lookFrom(null, now)).toBe(now - HEALTH_FIRST_LOOK_DAYS * DAY);
    expect(lookFrom(now - 3 * DAY, now)).toBe(now - 3 * DAY);
    expect(nextLookFrom(now)).toBe(now - 2 * DAY);
  });

  it('Look again goes back as far as the oldest workout put away', () => {
    const now = at('2026-12-24');
    expect(lookAgainFrom(now - DAY, [{ startedAt: now - 20 * DAY }, { startedAt: now - 5 * DAY }], now)).toBe(now - 20 * DAY);
    expect(lookAgainFrom(now - DAY, [], now)).toBe(now - DAY);
  });

  it('skips FlexCoach\'s own workouts, ones already decided, short ones and non-cardio, newest first', () => {
    const offered = workoutsToOffer(
      [
        hw({ externalId: 'old', startedAt: 1 }),
        hw({ externalId: 'new', startedAt: 2 }),
        hw({ externalId: 'own', bundleId: `${APP}.watchkitapp` }),
        hw({ externalId: 'done' }),
        hw({ externalId: 'tap', durationSec: 30 }),
        hw({ externalId: 'yoga', activity: null }),
      ],
      new Set(['done']),
      APP,
    );
    expect(offered.map(w => w.externalId)).toEqual(['new', 'old']);
  });

  it('tells its own app apart from one that only starts the same', () => {
    expect(isOwnWorkout({ bundleId: APP }, APP)).toBe(true);
    expect(isOwnWorkout({ bundleId: `${APP}.watchkitapp` }, APP)).toBe(true);
    expect(isOwnWorkout({ bundleId: `${APP}x` }, APP)).toBe(false);
  });
});

describe('health import: matching the plan', () => {
  it('counts the same activity as the same kind, indoors or out when Health says', () => {
    expect(sameKind(cardioKind('0684'), { activity: 'running', indoor: true })).toBe(true);
    expect(sameKind(cardioKind('0684'), { activity: 'running', indoor: false })).toBe(false);
    expect(sameKind(cardioKind('0684'), { activity: 'running', indoor: null })).toBe(true);
    expect(sameKind(cardioKind('0685'), { activity: 'running', indoor: false })).toBe(true);
    expect(sameKind(cardioKind('2138'), { activity: 'running', indoor: true })).toBe(false);
  });

  it('marks a planned item done only on the same day, once, and only while it is still to do', () => {
    const plan = cardioPlan();
    const cycle = generateCycle(plan, 'user-1', 1, '2026-09-21');
    const runDay = hw({ externalId: 'a' });
    const second = hw({ externalId: 'b', startedAt: runDay.startedAt + 3600_000 });
    const dayBefore = hw({ externalId: 'c', startedAt: at('2026-09-20') });
    const bike = hw({ externalId: 'd', activity: 'cycling', startedAt: at('2026-09-22') });
    const m = matchWorkouts([second, runDay, dayBefore, bike], plan, cycle);
    expect(m.get('a')?.workout.id).toBe('tread');
    expect(m.has('b')).toBe(false);
    expect(m.has('c')).toBe(false);
    expect(m.get('d')?.workout.id).toBe('bike');

    const done = { ...cycle, occurrences: cycle.occurrences.map(o => (o.workoutId === 'tread' ? { ...o, status: 'completed' as const } : o)) };
    expect(matchWorkouts([runDay], plan, done).size).toBe(0);
  });

  it('matches nothing without a running plan', () => {
    expect(matchWorkouts([hw()], null, null).size).toBe(0);
  });
});

describe('health import: what comes in', () => {
  it('logs an extra workout as the FlexCoach exercise of its kind', () => {
    expect(extraExerciseId({ activity: 'running', indoor: true })).toBe('0684');
    expect(extraExerciseId({ activity: 'running', indoor: null })).toBe('0685');
    expect(extraExerciseId({ activity: 'cycling', indoor: true })).toBe('2138');
    expect(extraExerciseId({ activity: 'jumpRope', indoor: true })).toBeNull();
  });

  it('says the kind and the source the way the sheet shows them', () => {
    expect(healthKindName({ activity: 'running', indoor: true })).toBe('Indoor Run');
    expect(healthKindName({ activity: 'cycling', indoor: false })).toBe('Outdoor Cycle');
    expect(sourceLine(hw())).toBe('Workout · Apple Watch');
    expect(sourceLine(hw({ machine: true }))).toBe('Gym machine, via Apple Watch');
    expect(sourceLine(hw({ sourceName: 'Strava', deviceName: null }))).toBe('Strava');
  });

  it('makes a finished session with Health\'s numbers in its one set', () => {
    let n = 0;
    const ex: SessionExercise = { id: 'se', workoutExerciseId: null, exerciseId: '0684', exerciseName: 'Treadmill Running', measurement: 'distance_time', order: 3, target: { sets: 1, reps: null, weightKg: null, durationSec: null, distanceM: null }, sets: [], notes: null };
    const extra = healthSession(hw(), 'user-1', ex, null, () => `id-${++n}`, 99);
    expect(extra).toMatchObject({ status: 'completed', planId: null, occurrenceId: null, kind: 'cardio', date: '2026-09-21', workoutName: 'Treadmill Running', watch: { kcal: 402, avgBpm: 148, maxBpm: 171 }, health: { externalId: 'hk-1', source: 'Workout · Apple Watch' } });
    expect(extra.exercises[0].sets).toMatchObject([{ durationSec: 2140, distanceM: 4908, completed: true }]);

    const planned = healthSession(hw(), 'user-1', ex, { planId: 'p', cycleId: 'c', occurrenceId: 'o', workoutId: 'w', workoutName: 'Treadmill Running' }, () => `id-${++n}`, 99);
    expect(planned).toMatchObject({ planId: 'p', cycleId: 'c', occurrenceId: 'o', workoutId: 'w' });
    expect(planned.kind).toBeUndefined();
  });
});

describe('health import: when, in words', () => {
  const now = at('2026-12-20', 9);
  it('says today, yesterday, a weekday this week, else the date', () => {
    expect(healthWhen(at('2026-12-20', 7) + 10 * 60_000, now)).toBe('Today 7:10 am');
    expect(healthWhen(at('2026-12-19', 18) + 2 * 60_000, now)).toBe('Yesterday 6:02 pm');
    expect(healthWhen(at('2026-12-18', 18), now)).toBe('Fri 6:00 pm');
    expect(healthWhen(at('2026-12-09', 12), now)).toBe('Dec 9 12:00 pm');
    expect(healthWhenLong(at('2026-12-18', 18) + 2 * 60_000, now)).toBe('Fri, Dec 18, 6:02 pm');
    expect(healthWhenLong(at('2026-12-20', 0) + 5 * 60_000, now)).toBe('Today, 12:05 am');
  });
});

describe('health import: the lines on the sheet', () => {
  it('says what Health measured, pace for a run and calories without a distance', () => {
    expect(healthStatsLine(hw(), 'mi')).toBe('35:40 · 3.05 mi · 11:42 per mi · 148 bpm');
    expect(healthStatsLine(hw(), 'mi', true)).toBe('35:40 · 3.05 mi');
    expect(healthStatsLine(hw({ activity: 'cycling', distanceM: null, durationSec: 1500, kcal: 210, avgBpm: 131 }), 'mi')).toBe('25:00 · 210 kcal · 131 bpm');
  });

  it('says what importing it will do', () => {
    const now = at('2026-12-20', 9);
    expect(healthDoesLine({ startedAt: at('2026-12-20', 7) }, 'Treadmill Running', now)).toBe("Marks today's Treadmill Running done");
    expect(healthDoesLine({ startedAt: at('2026-12-18', 7) }, 'Run', now)).toBe("Marks Friday's Run done");
    expect(healthDoesLine({ startedAt: at('2026-12-18', 7) }, null, now)).toBe('Comes in as an extra workout');
  });
});

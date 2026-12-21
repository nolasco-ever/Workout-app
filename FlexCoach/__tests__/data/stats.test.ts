import { currentStreakDays, findPersonalRecords, recordGain, recordSetIds, totalVolumeKg, volumeByMuscle } from '../../data/engine/stats';
import { addDays } from '../../data/engine/dates';
import { Session } from '../../data/models';
import { lastSession, set } from './support/fixtures';

const session = (id: string, date: string, exercises: Session['exercises'], startedAt = 0): Session => ({
  id,
  ownerId: 'user-1',
  planId: null,
  cycleId: null,
  occurrenceId: null,
  workoutId: null,
  workoutName: 'Push',
  date,
  startedAt,
  finishedAt: startedAt + 1,
  status: 'completed',
  exercises,
  createdAt: 0,
  updatedAt: 0,
});

describe('personal records', () => {
  it('flags a heavier top set than anything in history', () => {
    const history = [session('h1', '2026-09-01', [lastSession({}, [set({ weightKg: 60 })])])];
    const current = [session('c1', '2026-09-08', [lastSession({}, [set({ weightKg: 62.5 })])], 10)];
    const prs = findPersonalRecords(current, history);
    expect(prs).toHaveLength(1);
    expect(prs[0]).toMatchObject({ kind: 'weight', value: 62.5, previousValue: 60, sessionId: 'c1' });
  });

  it('does not flag a repeat of the existing record', () => {
    const history = [session('h1', '2026-09-01', [lastSession({}, [set({ weightKg: 60 })])])];
    const current = [session('c1', '2026-09-08', [lastSession({}, [set({ weightKg: 60 })])])];
    expect(findPersonalRecords(current, history)).toHaveLength(0);
  });

  it('first time ever: the first set is the starting point, not a record', () => {
    const current = [session('c1', '2026-09-08', [lastSession({}, [set({ weightKg: 60 }), set({ weightKg: 60 }), set({ weightKg: 60 })])])];
    expect(findPersonalRecords(current, [])).toHaveLength(0);
  });

  it('first time ever: a later set that beats the first one is a record', () => {
    const current = [session('c1', '2026-09-08', [lastSession({}, [set({ weightKg: 50 }), set({ weightKg: 80 }), set({ weightKg: 100 })])])];
    const prs = findPersonalRecords(current, []);
    expect(prs).toHaveLength(1);
    expect(prs[0]).toMatchObject({ kind: 'weight', value: 100, previousValue: 50 });
  });

  it('first time ever: the next session is judged against that first one', () => {
    const current = [
      session('c1', '2026-09-08', [lastSession({}, [set({ weightKg: 60 })])], 10),
      session('c2', '2026-09-15', [lastSession({}, [set({ weightKg: 62.5 })])], 20),
    ];
    const prs = findPersonalRecords(current, []);
    expect(prs).toHaveLength(1);
    expect(prs[0]).toMatchObject({ value: 62.5, previousValue: 60, sessionId: 'c2' });
  });
});

describe('volume and streaks', () => {
  it('sums weight times reps for completed sets only', () => {
    const s = session('s1', '2026-09-08', [lastSession({}, [set({ weightKg: 50, reps: 10 }), set({ weightKg: 50, reps: 10, completed: false })])]);
    expect(totalVolumeKg([s])).toBe(500);
  });

  it('buckets volume by primary muscle', () => {
    const s = session('s1', '2026-09-08', [lastSession({}, [set({ weightKg: 50, reps: 10 })])]);
    const out = volumeByMuscle([s], () => ['chest']);
    expect(out.chest).toEqual({ volumeKg: 500, sets: 1, reps: 10 });
  });

  it('counts consecutive completed days ending today or yesterday', () => {
    const s = (d: string) => session(d, d, []);
    expect(currentStreakDays([s('2026-09-19'), s('2026-09-20'), s('2026-09-21')], '2026-09-21', addDays)).toBe(3);
    expect(currentStreakDays([s('2026-09-19'), s('2026-09-20')], '2026-09-21', addDays)).toBe(2);
    expect(currentStreakDays([s('2026-09-18')], '2026-09-21', addDays)).toBe(0);
  });
});

describe('warm-up sets in stats', () => {
  it('count neither toward volume nor records', () => {
    const ex = lastSession({ reps: 10, weightKg: 100 }, [set({ reps: 8, weightKg: 120, warmup: true, completed: true }), set({ reps: 10, weightKg: 100 })]);
    const s = session('s1', '2026-09-25', [ex]);
    expect(totalVolumeKg([s])).toBe(1000);
    // Against a 90 kg record, the 120 kg warm-up is not the new one; the 100 kg working set is.
    const prs = findPersonalRecords([s], [session('h1', '2026-09-18', [lastSession({}, [set({ weightKg: 90 })])])]);
    expect(prs).toHaveLength(1);
    expect(prs[0].value).toBe(100);
  });
});

describe('the set that broke a record', () => {
  const history = [session('h1', '2026-09-01', [lastSession({}, [set({ weightKg: 60 })])])];
  it('is the first set to reach the record; the same weight again after it is not a new record', () => {
    const warm = set({ weightKg: 40, warmup: true });
    const a = set({ weightKg: 60 });
    const b = set({ weightKg: 62.5 });
    const c = set({ weightKg: 62.5 });
    const today = session('c1', '2026-09-08', [lastSession({}, [warm, a, b, c])], 10);
    expect([...recordSetIds(today, findPersonalRecords([today], history))]).toEqual([b.id]);
  });
  it('is none when nothing broke a record', () => {
    const today = session('c1', '2026-09-08', [lastSession({}, [set({ weightKg: 60 })])], 10);
    expect(recordSetIds(today, findPersonalRecords([today], history)).size).toBe(0);
  });
  it('ignores records from other workouts', () => {
    const today = session('c1', '2026-09-08', [lastSession({}, [set({ weightKg: 62.5 })])], 10);
    const other = { ...today, id: 'c2' };
    expect(recordSetIds(other, findPersonalRecords([today], history)).size).toBe(0);
  });
});

describe('cardio records (B23-2)', () => {
  const MI = 1609.344;
  const runLog = (distanceM: number, durationSec: number) =>
    lastSession({}, [set({ weightKg: null, reps: null, distanceM, durationSec })], { ...entryLike, measurement: 'distance_time' } as never);
  const entryLike = { id: 'run', exerciseId: 'Running_Treadmill', exerciseName: 'Treadmill Running', measurement: 'distance_time', sets: 1 };

  it('keeps three: farthest, longest, and fastest pace (lower is better)', () => {
    const history = [session('h1', '2026-12-01', [runLog(3 * MI, 36 * 60)])];
    const current = [session('c1', '2026-12-08', [runLog(3.1 * MI, 35 * 60)], 10)];
    const prs = findPersonalRecords(current, history);
    expect(prs.map(p => p.kind).sort()).toEqual(['distance', 'pace']);
    const pace = prs.find(p => p.kind === 'pace')!;
    expect(pace.value).toBeLessThan(pace.previousValue!);
    expect(recordSetIds(current[0], prs).size).toBe(1);
  });

  it('counts pace only over a mile', () => {
    const history = [session('h1', '2026-12-01', [runLog(0.5 * MI, 300)])];
    const current = [session('c1', '2026-12-08', [runLog(0.6 * MI, 300)], 10)];
    expect(findPersonalRecords(current, history).map(p => p.kind)).toEqual(['distance']);
  });

  it('says a faster pace as the seconds saved', () => {
    expect(recordGain({ kind: 'pace', value: 420, previousValue: 450 }, 'lb', 'mi')).toEqual({ gain: '0:48 faster', from: '12:04 per mi' });
  });
});

import { buildPlannedSets, buildWarmupSets, previousCycleId, progressExercise, progressPlan, warmupRamp, warmupRestSec, withGrownCardioGoals } from '../../data/engine/progression';
import { emptyGoal, setGoalGrows } from '../../data/engine/cardioGoal';
import { describeProgression } from '../../data/engine/progressionCopy';
import { kgToLb, lbToKg } from '../../data/engine/units';
import { Session, SetTarget } from '../../data/models';
import { entry, lastSession, rotationPlan, set } from './support/fixtures';

const three = (weightKg: number, reps: number) => [set({ weightKg, reps }), set({ weightKg, reps }), set({ weightKg, reps })];

describe('progressExercise: weighted lifts, judged per cycle', () => {
  it('starts from the plan when nothing has been logged', () => {
    const p = progressExercise(entry(), [], null, 'kg');
    expect(p.change).toBe('start');
    expect(p.target).toEqual({ sets: 3, reps: 10, weightKg: 30, durationSec: null, distanceM: null });
  });

  it('adds weight and restarts reps at the bottom when every session hit the top of the range', () => {
    const logs = [lastSession({ reps: 10, weightKg: 30 }, three(30, 10)), lastSession({ reps: 10, weightKg: 30 }, three(30, 10))];
    const p = progressExercise(entry(), logs, null, 'kg');
    expect(p.change).toBe('increase');
    expect(p.target).toMatchObject({ reps: 8, weightKg: 32.5 });
    expect(p.sessions).toBe(2);
    expect(p.hits).toBe(2);
  });

  it('holds the target after a near miss: every set within two reps', () => {
    const logs = [lastSession({ reps: 10, weightKg: 30 }, three(30, 10)), lastSession({ reps: 10, weightKg: 30 }, [set({ reps: 10 }), set({ reps: 9 }), set({ reps: 8 })])];
    const p = progressExercise(entry(), logs, null, 'kg');
    expect(p.change).toBe('hold');
    expect(p.verdict).toBe('missed');
    expect(p.target).toEqual({ sets: 3, reps: 10, weightKg: 30, durationSec: null, distanceM: null });
    expect(p.hits).toBe(1);
    expect(describeProgression(p, 'kg').reason).toBe('Missed your rep target in 1 of 2 sessions');
  });

  it('holds 12 after the last set fell one rep short every session (build 19)', () => {
    const e = { ...entry(), repRangeMin: 8, repRangeMax: 12 };
    const short = [set({ weightKg: 11.5, reps: 12 }), set({ weightKg: 11.5, reps: 12 }), set({ weightKg: 11.5, reps: 11 })];
    const logs = [lastSession({ reps: 12, weightKg: 11.5 }, short), lastSession({ reps: 12, weightKg: 11.5 }, short)];
    expect(progressExercise(e, logs, null, 'kg').target).toMatchObject({ reps: 12, weightKg: 11.5 });
  });

  it('eases the reps back one after a bigger miss on most sets (build 22)', () => {
    const logs = [lastSession({ reps: 10, weightKg: 30 }, [set({ reps: 10 }), set({ reps: 7 }), set({ reps: 6 })]), lastSession({ reps: 10, weightKg: 30 }, [set({ reps: 9 }), set({ reps: 7 }), set({ reps: 6 })])];
    const p = progressExercise(entry(), logs, null, 'kg');
    expect(p.change).toBe('drop');
    expect(p.target).toEqual({ sets: 3, reps: 9, weightKg: 30, durationSec: null, distanceM: null });
  });

  it('holds the target after a bigger miss when most sets hit (build 22)', () => {
    // Asked 11 in an 8-12 range; one session all 11s, the other 11, 8, 6: four sets of six hit.
    const e = { ...entry(), repRangeMin: 8, repRangeMax: 12 };
    const logs = [lastSession({ reps: 11, weightKg: 25 }, three(25, 11)), lastSession({ reps: 11, weightKg: 25 }, [set({ weightKg: 25, reps: 11 }), set({ weightKg: 25, reps: 8 }), set({ weightKg: 25, reps: 6 })])];
    const p = progressExercise(e, logs, null, 'kg');
    expect(p.verdict).toBe('missed');
    expect(p.change).toBe('hold');
    expect(p.target).toMatchObject({ reps: 11, weightKg: 25 });
  });

  it('judges a legacy per-set target set by set, then climbs from its lowest ask', () => {
    // Targets written before reps were uniform: 15, 13, 13. Every set hit what it was asked.
    const e = { ...entry(), repRangeMin: 12, repRangeMax: 15 };
    const logs = [lastSession({ reps: 15, weightKg: 7, perSet: [{ weightKg: 7, reps: 15 }, { weightKg: 7, reps: 13 }, { weightKg: 7, reps: 13 }] }, [set({ weightKg: 7, reps: 15 }), set({ weightKg: 7, reps: 13 }), set({ weightKg: 7, reps: 13 })])];
    const p = progressExercise(e, logs, null, 'kg');
    expect(p.hits).toBe(1);
    expect(p.change).toBe('climb');
    expect(p.target).toEqual({ sets: 3, reps: 14, weightKg: 7, durationSec: null, distanceM: null });
  });

  it('holds everything when every set fell a rep short in some session', () => {
    const logs = [lastSession({ reps: 10, weightKg: 30 }, three(30, 10)), lastSession({ reps: 10, weightKg: 30 }, three(30, 9))];
    const p = progressExercise(entry(), logs, null, 'kg');
    expect(p.change).toBe('hold');
    expect(p.target).toEqual({ sets: 3, reps: 10, weightKg: 30, durationSec: null, distanceM: null });
  });

  it('does not raise the weight after a single session (the cycle decides, not the session)', () => {
    // One log at the top of the range but it's the only one this cycle: still an increase, because the whole cycle was hit.
    // What must not happen is a mid-cycle change: startSession reads targetsForCycle, which only looks at earlier cycles.
    const sessions: Session[] = [
      { ...base('s1', 'c1', 100), exercises: [lastSession({ reps: 10, weightKg: 30 }, three(30, 10))] },
    ];
    const plan = planWith(entry());
    // Cycle c1 is still running: its own sessions are not judged.
    const targets = progressPlan(plan, sessions, previousCycleId(sessions, plan, { id: 'c1', createdAt: 50 }), 'kg', 50);
    expect(targets[0].change).toBe('start');
    expect(targets[0].target.weightKg).toBe(30);
  });

  it('never drops below the bottom of the range', () => {
    const logs = [lastSession({ reps: 8, weightKg: 35 }, [set({ weightKg: 35, reps: 5 }), set({ weightKg: 35, reps: 5 }), set({ weightKg: 35, reps: 4 })])];
    expect(progressExercise(entry(), logs, null, 'kg').target).toMatchObject({ reps: 8, weightKg: 35 });
  });

  it('climbs reps to what was managed every time, at least one step', () => {
    const logs = [lastSession({ reps: 8, weightKg: 35 }, three(35, 9)), lastSession({ reps: 8, weightKg: 35 }, three(35, 10))];
    const p = progressExercise(entry(), logs, null, 'kg');
    expect(p.change).toBe('climb');
    expect(p.target).toMatchObject({ reps: 9, weightKg: 35 });
  });

  it('keeps weights with their sets, so a ramp stays a ramp', () => {
    const ramp = { reps: 10, weightKg: 25, perSet: [{ weightKg: 25, reps: 10 }, { weightKg: 30, reps: 10 }, { weightKg: 35, reps: 10 }] };
    const missed = progressExercise(entry(), [lastSession(ramp, [set({ weightKg: 25, reps: 10 }), set({ weightKg: 30, reps: 6 }), set({ weightKg: 35, reps: 5 })])], null, 'kg');
    expect(missed.change).toBe('drop');
    expect(missed.target.perSet).toEqual([
      { weightKg: 25, reps: 9 },
      { weightKg: 30, reps: 9 },
      { weightKg: 35, reps: 9 },
    ]);
    const hit = progressExercise(entry(), [lastSession(ramp, [set({ weightKg: 25, reps: 10 }), set({ weightKg: 30, reps: 10 }), set({ weightKg: 35, reps: 10 })])], null, 'kg');
    expect(hit.change).toBe('increase');
    expect(hit.target.perSet).toEqual([
      { weightKg: 27.5, reps: 8 },
      { weightKg: 32.5, reps: 8 },
      { weightKg: 37.5, reps: 8 },
    ]);
  });

  it('treats a set that was never done as a miss', () => {
    const logs = [lastSession({ reps: 10, weightKg: 30 }, [set({ reps: 10 })])];
    const p = progressExercise(entry(), logs, null, 'kg');
    expect(p.change).toBe('drop');
    expect(p.target).toEqual({ sets: 3, reps: 9, weightKg: 30, durationSec: null, distanceM: null });
    expect(p.hits).toBe(0);
  });

  it('carries the last target forward when the exercise was not trained in the cycle', () => {
    const fallback = lastSession({ reps: 9, weightKg: 35 }, three(35, 9));
    const p = progressExercise(entry(), [], fallback, 'kg');
    expect(p.change).toBe('hold');
    expect(p.target).toMatchObject({ reps: 9, weightKg: 35 });
  });

  it('fills a weight the last log never set from what was lifted (an exercise added to a quick workout)', () => {
    const quick = lastSession({ reps: 8, weightKg: null }, three(43, 8));
    const p = progressExercise(entry(), [], quick, 'kg');
    expect(p.change).toBe('hold');
    expect(p.target).toMatchObject({ reps: 8, weightKg: 43 });
  });

  it('ignores warm-up sets when judging', () => {
    const logs = [lastSession({ reps: 10, weightKg: 30 }, [set({ reps: 8, weightKg: 15, warmup: true }), ...three(30, 10)])];
    expect(progressExercise(entry(), logs, null, 'kg').target.weightKg).toBe(32.5);
  });
});

describe('progressExercise: the verdict and what was done', () => {
  it('has no verdict before there is a target to judge against', () => {
    expect(progressExercise(entry(), [], null, 'kg').verdict).toBeNull();
    expect(progressExercise(entry(), [], null, 'kg').did).toBeNull();
  });

  it('calls it hit when every session did what was asked, and says what was done', () => {
    const logs = [lastSession({ reps: 10, weightKg: 30 }, three(30, 10)), lastSession({ reps: 10, weightKg: 30 }, [set({ weightKg: 30, reps: 11 }), set({ weightKg: 30, reps: 10 }), set({ weightKg: 30, reps: 10 })])];
    const p = progressExercise(entry(), logs, null, 'kg');
    expect(p.verdict).toBe('hit');
    expect(p.did).toMatchObject({ sets: 3, reps: 10, weightKg: 30 });
    expect(describeProgression(p, 'kg').did).toBe('3 × 10 reps @ 30 kg');
  });

  it('calls it beat when every set of every session did more than asked, in reps or weight', () => {
    const moreReps = [lastSession({ reps: 8, weightKg: 30 }, three(30, 10)), lastSession({ reps: 8, weightKg: 30 }, three(30, 9))];
    expect(progressExercise(entry(), moreReps, null, 'kg').verdict).toBe('beat');
    const moreWeight = [lastSession({ reps: 10, weightKg: 30 }, three(32.5, 10))];
    expect(progressExercise(entry(), moreWeight, null, 'kg').verdict).toBe('beat');
  });

  it('calls a lighter set a miss and holds the asked weight (owner, 2026-11-07)', () => {
    const logs = [lastSession({ reps: 8, weightKg: 30 }, three(30, 8)), lastSession({ reps: 8, weightKg: 30 }, three(25, 8))];
    const p = progressExercise(entry(), logs, null, 'kg');
    expect(p.verdict).toBe('missed');
    expect(p.hits).toBe(1);
    expect(p.change).toBe('hold');
    expect(p.target).toMatchObject({ reps: 8, weightKg: 30 });
    expect(describeProgression(p, 'kg').reason).toBe('Missed your weight target in 1 of 2 sessions');
  });

  it('counts more weight for fewer reps, still in the range, as a hit and keeps the weight (build 22)', () => {
    // Asked 3 x 11 @ 35, did 3 x 8 @ 40 in an 8-12 range.
    const e = { ...entry(), repRangeMin: 8, repRangeMax: 12 };
    const logs = [lastSession({ reps: 11, weightKg: 35 }, three(35, 11)), lastSession({ reps: 11, weightKg: 35 }, three(40, 8))];
    const p = progressExercise(e, logs, null, 'kg');
    expect(p.verdict).toBe('hit');
    expect(p.hits).toBe(2);
    expect(p.change).toBe('increase');
    expect(p.target).toMatchObject({ reps: 9, weightKg: 40 });
    expect(describeProgression(p, 'kg').reason).toBe('You went heavier, so reps build up from there');
  });

  it('misses a heavier set that fell below the rep range and goes back to the asked weight (owner, 2026-11-25)', () => {
    const e = { ...entry(), repRangeMin: 8, repRangeMax: 12 };
    const p = progressExercise(e, [lastSession({ reps: 11, weightKg: 35 }, three(40, 6))], null, 'kg');
    expect(p.verdict).toBe('missed');
    expect(p.target).toMatchObject({ reps: 10, weightKg: 35 });
  });

  it('names both parts when the reps and the weight fell short', () => {
    const logs = [lastSession({ reps: 8, weightKg: 30 }, [set({ weightKg: 25, reps: 8 }), set({ weightKg: 30, reps: 7 }), set({ weightKg: 30, reps: 8 })])];
    expect(describeProgression(progressExercise(entry(), logs, null, 'kg'), 'kg').reason).toBe('Missed your rep and weight target in 1 of 1 session');
  });

  it('never calls it beat when a set was lighter than asked (build 20)', () => {
    // Asked 3 x 8 @ 54.4 kg (120 lb); the first session went heavier, the last went lighter with more reps.
    const asked = { reps: 8, weightKg: 54.4 };
    const logs = [lastSession(asked, three(56.7, 8)), lastSession(asked, three(43.1, 9))];
    expect(progressExercise({ ...entry(), repRangeMin: 8, repRangeMax: 12 }, logs, null, 'lb').verdict).not.toBe('beat');
  });

  it('calls it missed when any session fell short, and shows the lowest the sets got', () => {
    const logs = [lastSession({ reps: 10, weightKg: 30 }, three(30, 10)), lastSession({ reps: 10, weightKg: 30 }, [set({ weightKg: 30, reps: 10 }), set({ weightKg: 30, reps: 9 }), set({ weightKg: 30, reps: 8 })])];
    const p = progressExercise(entry(), logs, null, 'kg');
    expect(p.verdict).toBe('missed');
    expect(p.did?.perSet?.map(g => g.reps)).toEqual([10, 9, 8]);
    expect(describeProgression(p, 'kg').did).toBe('3 × 8–10 reps @ 30 kg');
  });
});

describe('progressExercise: bodyweight reps', () => {
  const pullUps = () => entry({ measurement: 'reps', exerciseName: 'Pull Ups', startingWeightKg: null, repRangeMin: 6, repRangeMax: 10 });

  it('keeps growing reps past the top when no weight is added', () => {
    const logs = [lastSession({ reps: 10, weightKg: null }, [set({ weightKg: null, reps: 10 }), set({ weightKg: null, reps: 10 }), set({ weightKg: null, reps: 11 })], pullUps())];
    expect(progressExercise(pullUps(), logs, null, 'kg').target).toMatchObject({ reps: 11, weightKg: null });
  });

  it('adds weight when the lifter is already using added weight', () => {
    const logs = [lastSession({ reps: 10, weightKg: 10 }, three(10, 10), pullUps())];
    expect(progressExercise(pullUps(), logs, null, 'kg').target).toMatchObject({ reps: 6, weightKg: 12.5 });
  });
});

describe('progressExercise: timed and cardio', () => {
  it('adds the duration step when every set of every session reached the target', () => {
    const plank = entry({ measurement: 'time', sets: 2, repRangeMin: null, repRangeMax: null, startingWeightKg: null, startingDurationSec: 30 });
    const logs = [lastSession({ durationSec: 30 }, [set({ weightKg: null, reps: null, durationSec: 30 }), set({ weightKg: null, reps: null, durationSec: 35 })], plank)];
    expect(progressExercise(plank, logs, null, 'kg').target).toMatchObject({ durationSec: 40, reps: null });
  });

  it('falls back to the shortest completed hold after a miss', () => {
    const plank = entry({ measurement: 'time', sets: 2, startingDurationSec: 60 });
    const logs = [lastSession({ durationSec: 60 }, [set({ durationSec: 60 }), set({ durationSec: 45 })], plank)];
    expect(progressExercise(plank, logs, null, 'kg').target).toMatchObject({ durationSec: 45 });
  });

  it('treats a timed hold as one effort even when the plan entry says three sets', () => {
    const plank = entry({ measurement: 'time', sets: 3, repRangeMin: null, repRangeMax: null, startingWeightKg: null, startingDurationSec: 30 });
    expect(progressExercise(plank, [], null, 'kg').target.sets).toBe(1);
    const logs = [lastSession({ durationSec: 30 }, [set({ weightKg: null, reps: null, durationSec: 32 })], plank)];
    expect(progressExercise(plank, logs, null, 'kg').target).toMatchObject({ sets: 1, durationSec: 40 });
  });

  it('with no target, asks for a step more than the hold that was done', () => {
    const plank = entry({ measurement: 'time', sets: 1, repRangeMin: null, repRangeMax: null, startingWeightKg: null, startingDurationSec: null });
    expect(progressExercise(plank, [], null, 'kg').target.durationSec).toBeNull();
    const logs = [lastSession({ durationSec: null }, [set({ weightKg: null, reps: null, durationSec: 50 })], plank)];
    expect(progressExercise(plank, logs, null, 'kg').target).toMatchObject({ durationSec: 60, reps: null });
  });

  it('keeps a cardio target where it was set, whatever was done (owner, 2026-11-07)', () => {
    const run = entry({ measurement: 'distance_time', sets: 1, startingDistanceM: 3000, startingDurationSec: 1200, progression: { weightIncrementKg: 0, repStep: 0, durationStepSec: 0, distanceStepM: 200 } });
    const logs = [lastSession({ distanceM: 3000, durationSec: 1200 }, [set({ weightKg: null, reps: null, distanceM: 3200, durationSec: 1250 })], run)];
    const p = progressExercise(run, logs, null, 'kg');
    expect(p.target).toMatchObject({ distanceM: 3000, durationSec: 1200 });
    expect(p.change).toBe('hold');
    expect(p.did).toMatchObject({ distanceM: 3200, durationSec: 1250 });
  });
});

describe('progressExercise: loadable weights', () => {
  it('lands a pound-based increase on a 2.5 lb step', () => {
    const e = entry({ progression: { weightIncrementKg: lbToKg(5), repStep: 1, durationStepSec: 10, distanceStepM: 0 } });
    const fifty = lbToKg(50);
    const logs = [lastSession({ reps: 10, weightKg: fifty }, three(fifty, 10), e)];
    expect(kgToLb(progressExercise(e, logs, null, 'lb').target.weightKg!)).toBeCloseTo(55, 5);
  });

  it('rounds a 2.5 kg increment to the nearest 2.5 lb for pound users', () => {
    const fifty = lbToKg(50);
    const logs = [lastSession({ reps: 10, weightKg: fifty }, three(fifty, 10))];
    expect(kgToLb(progressExercise(entry(), logs, null, 'lb').target.weightKg!)).toBeCloseTo(55, 5);
  });

  it('keeps kilogram users on 1.25 kg steps', () => {
    const logs = [lastSession({ reps: 10, weightKg: 30 }, three(30, 10))];
    expect(progressExercise(entry(), logs, null, 'kg').target).toMatchObject({ weightKg: 32.5 });
  });
});

const base = (id: string, cycleId: string, startedAt: number): Session => ({
  id,
  ownerId: 'user-1',
  planId: 'plan-1',
  cycleId,
  occurrenceId: null,
  workoutId: 'push',
  workoutName: 'Push',
  date: '2026-09-01',
  startedAt,
  finishedAt: startedAt + 3600_000,
  status: 'completed',
  exercises: [],
  createdAt: startedAt,
  updatedAt: startedAt,
});

const planWith = (...entries: ReturnType<typeof entry>[]) => {
  const plan = rotationPlan();
  plan.workouts[0].exercises = entries;
  return plan;
};

describe('progressPlan across cycles', () => {
  it('judges the previous cycle and leaves the running one alone', () => {
    const e = entry();
    const plan = planWith(e);
    const sessions: Session[] = [
      { ...base('s1', 'c1', 100), exercises: [lastSession({ reps: 10, weightKg: 30 }, three(30, 10), e)] },
      { ...base('s2', 'c1', 200), exercises: [lastSession({ reps: 10, weightKg: 30 }, three(30, 10), e)] },
      { ...base('s3', 'c2', 400), exercises: [lastSession({ reps: 8, weightKg: 32.5 }, three(32.5, 12), e)] },
    ];
    const c2 = { id: 'c2', createdAt: 300 };
    expect(previousCycleId(sessions, plan, c2)).toBe('c1');
    const [p] = progressPlan(plan, sessions, 'c1', 'kg', c2.createdAt);
    expect(p.change).toBe('increase');
    expect(p.target).toMatchObject({ reps: 8, weightKg: 32.5 });
  });

  it('has no previous cycle for a plan\'s first cycle', () => {
    const plan = planWith(entry());
    expect(previousCycleId([], plan, { id: 'c1', createdAt: 10 })).toBeNull();
  });

  it('falls back to the last log from another plan or cycle when the exercise was not in the judged cycle', () => {
    const e = entry();
    const plan = planWith(e);
    const sessions: Session[] = [{ ...base('s0', 'old', 10), planId: 'other', exercises: [lastSession({ reps: 9, weightKg: 40 }, three(40, 9), e)] }];
    const [p] = progressPlan(plan, sessions, null, 'kg');
    expect(p.change).toBe('hold');
    expect(p.target).toMatchObject({ reps: 9, weightKg: 40 });
  });
});

describe('describeProgression', () => {
  it('explains a weight increase with the reason', () => {
    const logs = [lastSession({ reps: 10, weightKg: 30 }, three(30, 10)), lastSession({ reps: 10, weightKg: 30 }, three(30, 10))];
    const p = progressExercise(entry(), logs, null, 'kg');
    const { next, previous, reason } = describeProgression(p, 'kg');
    expect(next).toBe('3 × 8 reps @ 32.5 kg');
    expect(previous).toBe('3 × 10 reps @ 30 kg');
    expect(reason).toBe('You hit 10 reps on every set in 2 of 2 sessions');
  });
});

describe('buildPlannedSets', () => {
  it('uses per-set goals when the target has them', () => {
    let n = 0;
    const target: SetTarget = { sets: 2, reps: 8, weightKg: 25, durationSec: null, distanceM: null, perSet: [{ weightKg: 25, reps: 8 }, { weightKg: 30, reps: 8 }] };
    const sets = buildPlannedSets(target, () => `s${++n}`);
    expect(sets.map(s => s.weightKg)).toEqual([25, 30]);
  });
});

describe('warm-up sets', () => {
  let n = 0;
  const id = () => `w${++n}`;
  const target = (weightKg: number | null) => ({ sets: 3, reps: 10, weightKg, durationSec: null, distanceM: null });

  it('gives a longer ramp for heavier working weights and none for light ones', () => {
    expect(warmupRamp(100)).toHaveLength(3);
    expect(warmupRamp(60)).toHaveLength(2);
    expect(warmupRamp(25)).toHaveLength(1);
    expect(warmupRamp(15)).toHaveLength(0);
  });

  it('rounds to plates in the user\'s unit and flags every set as a warm-up', () => {
    const kg = buildWarmupSets(target(100), 'kg', id);
    expect(kg.map(s => s.weightKg)).toEqual([40, 60, 80]);
    expect(kg.map(s => s.reps)).toEqual([8, 5, 3]);
    expect(kg.every(s => s.warmup && !s.completed)).toBe(true);
    expect(kg.map(s => s.setNumber)).toEqual([1, 2, 3]);

    const lb = buildWarmupSets(target(45.36), 'lb', id); // 100 lb
    expect(lb.map(s => Math.round(s.weightKg! / 0.45359237))).toEqual([50, 75]);
  });

  it('returns nothing without a weight to scale from', () => {
    expect(buildWarmupSets(target(null), 'lb', id)).toEqual([]);
    expect(buildWarmupSets(target(0), 'lb', id)).toEqual([]);
  });

  it('never suggests a warm-up at or above the working weight', () => {
    for (const w of [20, 21, 22.5, 24, 39, 40, 41, 79, 80, 81]) {
      for (const unit of ['kg', 'lb'] as const) {
        expect(buildWarmupSets(target(w), unit, id).every(s => s.weightKg! < w)).toBe(true);
      }
    }
  });
});

describe('warmupRestSec', () => {
  it('is half the working rest, between 15 and 60 seconds', () => {
    expect(warmupRestSec(90)).toBe(45);
    expect(warmupRestSec(180)).toBe(60);
    expect(warmupRestSec(20)).toBe(15);
  });
});

describe('progressExercise: cardio goals (B23-2)', () => {
  const MI = 1609.344;
  // 3 mi in 36:00, growing distance by its default step.
  const goal = { ...setGoalGrows({ ...emptyGoal(), by: ['distance', 'time'], distanceM: 3 * MI, durationSec: 2160 }, 'distance', 'mi'), setAt: 100 };
  const run = entry({ measurement: 'distance_time', sets: 1, startingDistanceM: null, startingDurationSec: null, cardioGoal: goal });
  const ran = (distanceM: number, durationSec: number, asked = goal) =>
    lastSession({ distanceM: asked.distanceM, durationSec: asked.durationSec, goal: asked }, [set({ weightKg: null, reps: null, distanceM, durationSec })], run);

  it('grows the picked part when the goal is hit', () => {
    const p = progressExercise(run, [ran(3.02 * MI, 2050)], null, 'lb');
    expect(p.verdict).toBe('hit');
    expect(p.change).toBe('increase');
    expect(p.target.goal?.distanceM).toBeCloseTo(3.25 * MI);
    expect(p.target.distanceM).toBeCloseTo(3.25 * MI);
    expect(p.target.durationSec).toBe(2160);
    expect(describeProgression(p, 'lb').reason).toBe('You hit your goal in 1 of 1 session, so it grows');
  });

  it('holds the goal when it is missed', () => {
    const p = progressExercise(run, [ran(2.5 * MI, 2160)], null, 'lb');
    expect(p.verdict).toBe('missed');
    expect(p.change).toBe('hold');
    expect(p.target.goal?.distanceM).toBeCloseTo(3 * MI);
  });

  it('needs every session of the cycle to hit it', () => {
    expect(progressExercise(run, [ran(3.1 * MI, 2100), ran(2 * MI, 2160)], null, 'lb').change).toBe('hold');
  });

  it('takes a goal set since the cycle was judged as it is, without growing it', () => {
    const edited = entry({ ...run, cardioGoal: { ...goal, distanceM: 4 * MI, setAt: 200 } });
    const p = progressExercise(edited, [ran(3.1 * MI, 2100)], null, 'lb');
    expect(p.change).toBe('hold');
    expect(p.target.goal?.distanceM).toBeCloseTo(4 * MI);
  });

  it('holds an old goal, with nothing picked to grow, even when hit', () => {
    const old = entry({ measurement: 'distance_time', sets: 1, startingDistanceM: 3000, startingDurationSec: 1200 });
    const p = progressExercise(old, [lastSession({ distanceM: 3000, durationSec: 1200 }, [set({ weightKg: null, reps: null, distanceM: 3200, durationSec: 1150 })], old)], null, 'kg');
    expect(p.change).toBe('hold');
    expect(p.verdict).toBe('hit');
    expect(p.target).toMatchObject({ distanceM: 3000, durationSec: 1200 });
  });

  it('writes a grown goal into the plan, stamped, and leaves the plan alone otherwise', () => {
    const plan = { ...rotationPlan(), workouts: [{ id: 'w', name: 'Run', order: 0, exercises: [run] }] };
    const grown = progressExercise(run, [ran(3.02 * MI, 2050)], null, 'lb');
    const next = withGrownCardioGoals(plan, [grown], 500);
    expect(next.workouts[0].exercises[0].cardioGoal).toMatchObject({ setAt: 500 });
    expect(next.workouts[0].exercises[0].cardioGoal?.distanceM).toBeCloseTo(3.25 * MI);
    expect(withGrownCardioGoals(plan, [progressExercise(run, [ran(2 * MI, 2160)], null, 'lb')], 500)).toBe(plan);
    // The cycle after takes the written goal as it is.
    const after = progressExercise(next.workouts[0].exercises[0], [ran(3.02 * MI, 2050)], null, 'lb');
    expect(after.target.goal?.distanceM).toBeCloseTo(3.25 * MI);
  });
});

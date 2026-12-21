import {
  GOAL_STEP_DISTANCE_M,
  GOAL_STEP_PACE_SEC_PER_KM,
  emptyGoal,
  goalProgress,
  grownGoal,
  judgeGoal,
  legacyGoal,
  paceFromUnit,
  pacePerUnit,
  resolveGoal,
  setGoalGrows,
  setGoalValue,
  speedFromPace,
  toggleGoalPart,
  workedOutPart,
} from '../../data/engine/cardioGoal';
import { M_PER_MI } from '../../data/engine/units';
import { CardioGoal } from '../../data/models';

const MI = M_PER_MI;
/** 3 mi in 36:00: 12:00 a mile. */
const threeIn36 = (): CardioGoal => ({ ...emptyGoal(), by: ['distance', 'time'], distanceM: 3 * MI, durationSec: 36 * 60 });
const perMi = (secPerKm: number | null) => (secPerKm === null ? null : Math.round(pacePerUnit(secPerKm, 'mi')));

describe('cardio goal: the third part is worked out (B23-2)', () => {
  it('works out the pace from a distance and a time', () => {
    expect(perMi(resolveGoal(threeIn36()).paceSecPerKm)).toBe(12 * 60);
    expect(workedOutPart(threeIn36())).toBe('pace');
  });

  it('works out the time from a distance and a pace, and the distance from a time and a pace', () => {
    const pace = paceFromUnit(600, 'mi');
    expect(resolveGoal({ ...emptyGoal(), by: ['distance', 'pace'], distanceM: 3 * MI, paceSecPerKm: pace }).durationSec).toBe(1800);
    expect(resolveGoal({ ...emptyGoal(), by: ['time', 'pace'], durationSec: 1800, paceSecPerKm: pace }).distanceM).toBeCloseTo(3 * MI);
  });

  it('leaves a single part on its own', () => {
    const r = resolveGoal({ ...emptyGoal(), by: ['pace'], paceSecPerKm: 300 });
    expect(r).toEqual({ distanceM: null, durationSec: null, paceSecPerKm: 300 });
    expect(workedOutPart({ ...emptyGoal(), by: ['pace'], paceSecPerKm: 300 })).toBeNull();
  });

  it('turning on a third part drops the first, starting from its worked-out value, so nothing contradicts', () => {
    const next = toggleGoalPart(threeIn36(), 'pace', true, 'mi');
    expect(next.by).toEqual(['time', 'pace']);
    expect(next.distanceM).toBeNull();
    expect(perMi(next.paceSecPerKm)).toBe(720);
    expect(resolveGoal(next).distanceM).toBeCloseTo(3 * MI);
  });

  it('turning a part off clears it, and stops it growing', () => {
    const growing = setGoalGrows(threeIn36(), 'distance', 'mi');
    const next = toggleGoalPart(growing, 'distance', false, 'mi');
    expect(next).toMatchObject({ by: ['time'], distanceM: null, grows: null, step: null });
  });

  it('only sets values on chosen parts', () => {
    expect(setGoalValue(threeIn36(), 'pace', 500)).toEqual(threeIn36());
    expect(setGoalValue(threeIn36(), 'time', 2000).durationSec).toBe(2000);
  });

  it('reads an old goal as held: its time and distance, growing nothing', () => {
    expect(legacyGoal(5000, 1800)).toMatchObject({ by: ['distance', 'time'], distanceM: 5000, durationSec: 1800, grows: null });
    expect(legacyGoal(null, 0).by).toEqual([]);
  });
});

describe('cardio goal: growing each cycle', () => {
  it('fills in the default steps', () => {
    expect(setGoalGrows(threeIn36(), 'distance', 'mi').step).toBe(GOAL_STEP_DISTANCE_M.mi);
    expect(setGoalGrows(threeIn36(), 'time', 'mi').step).toBe(30);
    expect(setGoalGrows({ ...emptyGoal(), by: ['time'], durationSec: 1800 }, 'time', 'km').step).toBe(120);
    expect(setGoalGrows({ ...emptyGoal(), by: ['pace'], paceSecPerKm: 400 }, 'pace', 'km').step).toBe(6);
    // Only a chosen part can grow.
    expect(setGoalGrows(threeIn36(), 'pace', 'mi').grows).toBeNull();
  });

  it('grows distance further', () => {
    expect(grownGoal(setGoalGrows(threeIn36(), 'distance', 'mi')).distanceM).toBeCloseTo(3.25 * MI);
  });

  it('shrinks time paired with a distance, and lengthens it otherwise', () => {
    expect(grownGoal(setGoalGrows(threeIn36(), 'time', 'mi')).durationSec).toBe(36 * 60 - 30);
    expect(grownGoal(setGoalGrows({ ...emptyGoal(), by: ['time'], durationSec: 1800 }, 'time', 'mi')).durationSec).toBe(1920);
  });

  it('makes pace faster, or a ride faster by speed', () => {
    const pace = { ...emptyGoal(), by: ['pace' as const], paceSecPerKm: paceFromUnit(720, 'mi') };
    expect(perMi(grownGoal(setGoalGrows(pace, 'pace', 'mi')).paceSecPerKm)).toBe(710);
    const ride = setGoalGrows({ ...emptyGoal(), by: ['pace'], paceSecPerKm: 3600 / 20 }, 'pace', 'km', true);
    expect(speedFromPace(grownGoal(ride, true).paceSecPerKm!, 'km')).toBeCloseTo(21);
  });

  it('holds a goal with nothing growing', () => {
    const g = threeIn36();
    expect(grownGoal(g)).toBe(g);
  });

  it('changes a growing time\'s step when a distance joins it', () => {
    const t = setGoalGrows({ ...emptyGoal(), by: ['time'], durationSec: 1800 }, 'time', 'mi');
    expect(toggleGoalPart(t, 'distance', true, 'mi').step).toBe(30);
  });

  it('uses a pace step of 10 s a mile', () => {
    expect(pacePerUnit(GOAL_STEP_PACE_SEC_PER_KM.mi, 'mi')).toBeCloseTo(10);
  });
});

describe('cardio goal: judging a finished session', () => {
  it('hits when every chosen part is met', () => {
    const r = judgeGoal(threeIn36(), { distanceM: 3.02 * MI, durationSec: 34 * 60 + 10 });
    expect(r.hit).toBe(true);
    expect(r.parts.map(p => `${p.part}:${p.hit}:${p.chosen}`)).toEqual(['distance:true:true', 'time:true:true', 'pace:true:false']);
  });

  it('counts a longer run at the pace as meeting "3 mi in 36:00"', () => {
    expect(judgeGoal(threeIn36(), { distanceM: 3.5 * MI, durationSec: 40 * 60 }).hit).toBe(true);
  });

  it('misses when short or slow', () => {
    expect(judgeGoal(threeIn36(), { distanceM: 2.8 * MI, durationSec: 30 * 60 }).hit).toBe(false);
    expect(judgeGoal(threeIn36(), { distanceM: 3 * MI, durationSec: 38 * 60 }).hit).toBe(false);
  });

  it('judges a time goal on its own as long enough', () => {
    const t = { ...emptyGoal(), by: ['time' as const], durationSec: 1800 };
    expect(judgeGoal(t, { distanceM: null, durationSec: 1810 }).hit).toBe(true);
    expect(judgeGoal(t, { distanceM: null, durationSec: 1700 }).hit).toBe(false);
  });

  it('can\'t judge distance or pace without a measured distance', () => {
    expect(judgeGoal(threeIn36(), { distanceM: null, durationSec: 30 * 60 }).hit).toBeNull();
  });

  it('has nothing to judge without a goal', () => {
    expect(judgeGoal(emptyGoal(), { distanceM: 1000, durationSec: 300 })).toEqual({ parts: [], hit: null });
  });
});

describe('cardio goal: progress during the run', () => {
  it('gives time left, distance done and pace against the goal', () => {
    const p = goalProgress(threeIn36(), 14 * 60 + 5, 1.42 * MI);
    expect(p.timeLeftSec).toBe(21 * 60 + 55);
    expect(p.distanceFraction).toBeCloseTo(0.473, 2);
    // 1.42 mi in 14:05 is about 9:55 a mile: ahead of 12:00.
    expect(Math.round(pacePerUnit(p.paceDeltaSecPerKm!, 'mi'))).toBe(-125);
  });

  it('has no distance or pace without a live distance', () => {
    const p = goalProgress(threeIn36(), 600, null);
    expect(p.distanceFraction).toBeNull();
    expect(p.paceDeltaSecPerKm).toBeNull();
    expect(p.timeLeftSec).toBe(36 * 60 - 600);
  });
});

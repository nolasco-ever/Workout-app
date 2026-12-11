import { closeCycle, generateCycle, rebuildCycle, nextCycleStart, getOverdueOccurrences, moveDayToDate, moveOccurrenceToDate, resolveMissed, nextCycleNumber, nextCycleNumberAfter, pushDay, getOccurrencesForDate, focusOccurrence, cycleDayPosition, renumberCycles, skipOccurrence, unskipOccurrence, markOccurrence, restoreLostCompletions } from '../../data/engine/schedule';
import { summarizeCycle } from '../../data/engine/stats';
import { addDays } from '../../data/engine/dates';
import { Plan } from '../../data/models';
import { rotationPlan, weeklyPlan } from './support/fixtures';

const dates = (cycle: ReturnType<typeof generateCycle>) => cycle.occurrences.map(o => `${o.date}:${o.workoutId ?? 'rest'}:${o.status}`);

describe('generateCycle', () => {
  it('lays a rotation out on consecutive days starting on the given date', () => {
    const cycle = generateCycle(rotationPlan(), 'user-1', 1, '2026-09-21');
    expect(dates(cycle)).toEqual([
      '2026-09-21:push:scheduled',
      '2026-09-22:pull:scheduled',
      '2026-09-23:legs:scheduled',
      '2026-09-24:rest:rest',
    ]);
    expect(cycle.endDate).toBe('2026-09-24');
  });

  it('repeats the rotation passesPerCycle times', () => {
    const plan = rotationPlan();
    plan.schedule = { mode: 'rotation', slots: [['push'], ['pull']], passesPerCycle: 3 };
    const cycle = generateCycle(plan, 'user-1', 1, '2026-09-21');
    expect(cycle.occurrences).toHaveLength(6);
    expect(cycle.endDate).toBe('2026-09-26');
  });

  it('starts a weekly plan on the next start weekday and pins workouts to weekdays', () => {
    // 2026-09-23 is a Wednesday; start weekday is Monday.
    const cycle = generateCycle(weeklyPlan(), 'user-1', 1, '2026-09-23');
    expect(cycle.startDate).toBe('2026-09-28');
    expect(cycle.endDate).toBe('2026-10-04');
    expect(dates(cycle).filter(d => !d.includes('rest'))).toEqual([
      '2026-09-28:push:scheduled',
      '2026-09-30:pull:scheduled',
      '2026-10-02:legs:scheduled',
    ]);
  });
});

describe('nextCycleStart', () => {
  // Weekly plan, Monday start, one week per cycle. Previous cycle ran Sep 28 to Oct 4.
  const previous = { endDate: '2026-10-04' };

  it('keeps the block that follows when the next cycle is started inside it', () => {
    expect(nextCycleStart(weeklyPlan(), previous, '2026-10-05')).toBe('2026-10-05');
    expect(nextCycleStart(weeklyPlan(), previous, '2026-10-07')).toBe('2026-10-05');
    expect(nextCycleStart(weeklyPlan(), previous, '2026-10-11')).toBe('2026-10-05');
  });

  it('skips whole blocks that have already passed', () => {
    expect(nextCycleStart(weeklyPlan(), previous, '2026-10-12')).toBe('2026-10-12');
    expect(nextCycleStart(weeklyPlan(), previous, '2026-10-15')).toBe('2026-10-12');
    expect(nextCycleStart(weeklyPlan(), previous, '2026-10-28')).toBe('2026-10-26');
  });

  it('never starts before the previous cycle ended', () => {
    expect(nextCycleStart(weeklyPlan(), previous, '2026-10-01')).toBe('2026-10-05');
  });

  it('measures blocks in whole cycles for multi-week plans', () => {
    const plan = weeklyPlan();
    plan.schedule = { ...plan.schedule, mode: 'weekly', weeksPerCycle: 2 } as typeof plan.schedule;
    expect(nextCycleStart(plan, previous, '2026-10-16')).toBe('2026-10-05');
    expect(nextCycleStart(plan, previous, '2026-10-19')).toBe('2026-10-19');
  });

  it('realigns to the start weekday when the previous cycle ended off-grid', () => {
    expect(nextCycleStart(weeklyPlan(), { endDate: '2026-10-06' }, '2026-10-08')).toBe('2026-10-12');
  });

  it('starts a rotation plan on the later of the day after and today', () => {
    expect(nextCycleStart(rotationPlan(), previous, '2026-10-01')).toBe('2026-10-05');
    expect(nextCycleStart(rotationPlan(), previous, '2026-10-07')).toBe('2026-10-07');
  });

  it('feeds generateCycle a start the generator keeps as is', () => {
    const cycle = generateCycle(weeklyPlan(), 'user-1', 2, nextCycleStart(weeklyPlan(), previous, '2026-10-07'));
    expect(cycle.startDate).toBe('2026-10-05');
    expect(cycle.endDate).toBe('2026-10-11');
    expect(getOverdueOccurrences(cycle, '2026-10-07').map(o => o.date)).toEqual(['2026-10-05']);
  });
});

describe('pushDay', () => {
  it('cascades pushes through following workouts and grows a rotation cycle', () => {
    const plan = rotationPlan();
    const cycle = generateCycle(plan, 'user-1', 1, '2026-09-21');
    const pushed = pushDay(cycle, plan, '2026-09-21');
    expect(dates(pushed)).toEqual([
      '2026-09-21:rest:rest',
      '2026-09-22:push:scheduled',
      '2026-09-23:pull:scheduled',
      '2026-09-24:legs:scheduled',
    ]);
    expect(pushed.endDate).toBe('2026-09-24');
    expect(pushed.occurrences.find(o => o.workoutId === 'push')?.pushCount).toBe(1);
    expect(pushed.occurrences.find(o => o.workoutId === 'push')?.originalDate).toBe('2026-09-21');
  });

  it('extends a rotation cycle when the last workout is pushed', () => {
    const plan = rotationPlan();
    plan.schedule = { mode: 'rotation', slots: [['push'], ['pull']], passesPerCycle: 1 };
    const cycle = generateCycle(plan, 'user-1', 1, '2026-09-21');
    const pushed = pushDay(cycle, plan, '2026-09-22');
    expect(pushed.endDate).toBe('2026-09-23');
  });

  it('swaps with a rest day inside a weekly cycle and keeps the boundary fixed', () => {
    const plan = weeklyPlan();
    const cycle = generateCycle(plan, 'user-1', 1, '2026-09-28');
    const push = cycle.occurrences.find(o => o.workoutId === 'push')!;
    const pushed = pushDay(cycle, plan, push.date);
    expect(pushed.occurrences.find(o => o.workoutId === 'push')?.date).toBe('2026-09-29');
    expect(pushed.occurrences.find(o => o.workoutId === 'pull')?.date).toBe('2026-09-30');
    expect(pushed.endDate).toBe('2026-10-04');
  });

  it('marks a workout skipped when pushed past the end of a weekly cycle', () => {
    const plan = weeklyPlan();
    plan.schedule = { ...plan.schedule, weekdays: [[], ['push'], [], ['pull'], [], [], ['legs']] } as typeof plan.schedule;
    const cycle = generateCycle(plan, 'user-1', 1, '2026-09-28');
    const legs = cycle.occurrences.find(o => o.workoutId === 'legs')!;
    // Saturday -> Sunday is still inside the week; Sunday -> Monday is not.
    const once = pushDay(cycle, plan, legs.date);
    expect(once.occurrences.find(o => o.workoutId === 'legs')).toMatchObject({ date: '2026-10-04', status: 'scheduled' });
    const twice = pushDay(once, plan, '2026-10-04');
    const after = twice.occurrences.find(o => o.workoutId === 'legs')!;
    expect(after.status).toBe('skipped');
    expect(after.skipReason).toBe('pushed_out');
    expect(after.date).toBe('2026-10-04');
    expect(after.pushCount).toBe(2);
  });

  it('refuses to push a day with nothing left to do', () => {
    const plan = rotationPlan();
    const cycle = generateCycle(plan, 'user-1', 1, '2026-09-21');
    const done = markOccurrence(cycle, cycle.occurrences[0].id, 'completed', 'session-1');
    expect(() => pushDay(done, plan, '2026-09-21')).toThrow(/Nothing scheduled/);
  });

  // v1 #10: a day holds several items and moves as a group.
  const multi = (): Plan => ({
    ...rotationPlan(),
    workouts: [...rotationPlan().workouts, { id: 'run', name: 'Run', order: 3, exercises: [], type: 'cardio' }],
    schedule: { mode: 'rotation', slots: [['push', 'run'], ['pull'], [], ['legs', 'run']], passesPerCycle: 1 },
  });

  it('moves what is left of a day together and leaves what is done', () => {
    const plan = multi();
    let cycle = generateCycle(plan, 'user-1', 1, '2026-09-21');
    cycle = markOccurrence(cycle, cycle.occurrences[0].id, 'completed', 's1');
    const pushed = pushDay(cycle, plan, '2026-09-21');
    expect(dates(pushed)).toEqual([
      '2026-09-21:push:completed',
      '2026-09-22:run:scheduled',
      '2026-09-23:pull:scheduled',
      '2026-09-24:legs:scheduled',
      '2026-09-24:run:scheduled',
    ]);
    // The rest day had nowhere to go: Monday still holds the finished Push.
    expect(pushed.endDate).toBe('2026-09-24');
  });

  it('lets a rest day take an emptied day, and keeps a day\'s order', () => {
    const plan = multi();
    const cycle = generateCycle(plan, 'user-1', 1, '2026-09-21');
    const pushed = pushDay(cycle, plan, '2026-09-21');
    expect(dates(pushed)).toEqual([
      '2026-09-21:rest:rest',
      '2026-09-22:push:scheduled',
      '2026-09-22:run:scheduled',
      '2026-09-23:pull:scheduled',
      '2026-09-24:legs:scheduled',
      '2026-09-24:run:scheduled',
    ]);
    expect(pushed.occurrences.filter(o => o.status === 'scheduled').map(o => o.pushCount)).toEqual([1, 1, 1, 0, 0]);
  });

  it('skips a whole day pushed past the end of a weekly cycle', () => {
    // Monday start, so Sunday is the cycle's last day.
    const plan: Plan = { ...multi(), schedule: { mode: 'weekly', weekdays: [['legs', 'run'], ['push'], [], [], [], [], []], startWeekday: 1, weeksPerCycle: 1 } };
    const cycle = generateCycle(plan, 'user-1', 1, '2026-09-21');
    const pushed = pushDay(cycle, plan, '2026-09-27');
    expect(pushed.occurrences.filter(o => o.date === '2026-09-27').map(o => `${o.workoutId}:${o.status}:${o.skipReason}`)).toEqual(['legs:skipped:pushed_out', 'run:skipped:pushed_out']);
    expect(pushed.endDate).toBe('2026-09-27');
  });
});

describe('several items a day', () => {
  const plan = (): Plan => ({
    ...weeklyPlan(),
    workouts: [...weeklyPlan().workouts, { id: 'run', name: 'Run', order: 3, exercises: [], type: 'cardio' }, { id: 'yoga', name: 'Yoga', order: 4, exercises: [], type: 'stretching' }],
    schedule: { mode: 'weekly', weekdays: [[], ['push', 'run', 'yoga'], [], ['pull'], [], ['legs'], []], startWeekday: 1, weeksPerCycle: 1 },
  });

  it('lays each item of a day out on that date, in order', () => {
    const cycle = generateCycle(plan(), 'user-1', 1, '2026-09-21');
    expect(getOccurrencesForDate(cycle, '2026-09-21').map(o => o.workoutId)).toEqual(['push', 'run', 'yoga']);
    expect(getOccurrencesForDate(cycle, '2026-09-22')).toEqual([]);
  });

  it('points a single today card at the next item not done', () => {
    let cycle = generateCycle(plan(), 'user-1', 1, '2026-09-21');
    const [push, run, yoga] = getOccurrencesForDate(cycle, '2026-09-21');
    expect(focusOccurrence(getOccurrencesForDate(cycle, '2026-09-21'))?.id).toBe(push.id);
    cycle = markOccurrence(cycle, push.id, 'completed', 's1');
    expect(focusOccurrence(getOccurrencesForDate(cycle, '2026-09-21'))?.id).toBe(run.id);
    cycle = markOccurrence(cycle, yoga.id, 'in_progress', 's2');
    expect(focusOccurrence(getOccurrencesForDate(cycle, '2026-09-21'))?.id).toBe(yoga.id);
    cycle = markOccurrence(markOccurrence(cycle, run.id, 'completed', 's3'), yoga.id, 'completed', 's2');
    expect(focusOccurrence(getOccurrencesForDate(cycle, '2026-09-21'))?.id).toBe(yoga.id);
  });

  it('moves a missed day to a chosen date, pushing what is there', () => {
    const cycle = generateCycle(plan(), 'user-1', 1, '2026-09-21');
    const moved = moveDayToDate(cycle, plan(), '2026-09-21', '2026-09-23');
    expect(dates(moved).filter(d => !d.includes('rest'))).toEqual([
      '2026-09-23:push:scheduled',
      '2026-09-23:run:scheduled',
      '2026-09-23:yoga:scheduled',
      '2026-09-24:pull:scheduled',
      '2026-09-25:legs:scheduled',
    ]);
  });

  it('moves a rest day into the emptied date', () => {
    const cycle = generateCycle(plan(), 'user-1', 1, '2026-09-21');
    const moved = moveDayToDate(cycle, plan(), '2026-09-21', '2026-09-22');
    expect(dates(moved).slice(0, 4)).toEqual(['2026-09-21:rest:rest', '2026-09-22:push:scheduled', '2026-09-22:run:scheduled', '2026-09-22:yoga:scheduled']);
  });

  it('brings one future item to today and leaves the rest of its day (owner, 2026-11-08)', () => {
    const cycle = generateCycle(plan(), 'user-1', 1, '2026-09-21');
    const run = getOccurrencesForDate(cycle, '2026-09-21')[1];
    const moved = moveOccurrenceToDate(cycle, run.id, '2026-09-20');
    expect(getOccurrencesForDate(moved, '2026-09-20').map(o => o.workoutId)).toEqual(['run']);
    expect(getOccurrencesForDate(moved, '2026-09-21').map(o => o.workoutId)).toEqual(['push', 'yoga']);
  });

  it('asks about a missed day as a whole and skips the older days', () => {
    const cycle = generateCycle(plan(), 'user-1', 1, '2026-09-21');
    const { ask, skipped } = resolveMissed(cycle, '2026-09-24', 9);
    expect(ask?.map(o => o.workoutId)).toEqual(['pull']);
    expect(skipped.map(o => o.workoutId)).toEqual(['push', 'run', 'yoga']);
    const monday = resolveMissed(cycle, '2026-09-22', 9);
    expect(monday.ask?.map(o => `${o.workoutId}:${o.missedPromptedAt}`)).toEqual(['push:9', 'run:9', 'yoga:9']);
    expect(resolveMissed(monday.cycle, '2026-09-22', 10).ask).toBeNull();
  });

  it('adds the new schedule\'s other items to a day that keeps a finished one', () => {
    let cycle = generateCycle(plan(), 'user-1', 1, '2026-09-21');
    cycle = markOccurrence(cycle, cycle.occurrences[0].id, 'completed', 's1');
    const edited: Plan = { ...plan(), schedule: { ...(plan().schedule as Extract<Plan['schedule'], { mode: 'weekly' }>), weekdays: [[], ['run', 'push'], [], ['pull'], [], ['legs'], []] } };
    const rebuilt = rebuildCycle(cycle, edited, '2026-09-21');
    expect(dates(rebuilt).filter(d => d.startsWith('2026-09-21'))).toEqual(['2026-09-21:push:completed', '2026-09-21:run:scheduled']);
  });
});

describe('overdue detection, skipping, and closing', () => {
  it('lists scheduled workouts whose date has passed', () => {
    const cycle = generateCycle(rotationPlan(), 'user-1', 1, '2026-09-21');
    expect(getOverdueOccurrences(cycle, '2026-09-23').map(o => o.workoutId)).toEqual(['push', 'pull']);
  });

  it('closes a cycle by skipping whatever is left and reports the next start', () => {
    const cycle = generateCycle(rotationPlan(), 'user-1', 1, '2026-09-21');
    const { cycle: closed, nextStart } = closeCycle(cycle);
    expect(closed.status).toBe('completed');
    expect(closed.occurrences.filter(o => o.status === 'skipped')).toHaveLength(3);
    expect(nextStart).toBe('2026-09-25');
  });

  it('summarises completed, on-time, pushed, and skipped counts', () => {
    const plan = rotationPlan();
    let cycle = generateCycle(plan, 'user-1', 1, '2026-09-21');
    const [push, pull, legs] = cycle.occurrences;
    cycle = markOccurrence(cycle, push.id, 'completed', 's1');
    cycle = pushDay(cycle, plan, pull.date);
    cycle = markOccurrence(cycle, pull.id, 'completed', 's2');
    cycle = skipOccurrence(cycle, legs.id);
    const summary = summarizeCycle(cycle, [], []);
    expect(summary).toMatchObject({ totalWorkouts: 3, completed: 2, completedOnTime: 1, pushed: 2, skipped: 1 });
    expect(summary.completionRate).toBeCloseTo(2 / 3);
  });
});

describe('moveOccurrenceToDate', () => {
  it('swaps a future workout with the rest day sitting on today', () => {
    const plan = rotationPlan();
    const cycle = generateCycle(plan, 'user-1', 1, '2026-09-21');
    // Pretend today is the rest day (09-24) and the user wants to do Push (09-21 next pass) early.
    plan.schedule = { mode: 'rotation', slots: [['push'], ['pull'], ['legs'], []], passesPerCycle: 2 };
    const two = generateCycle(plan, 'user-1', 1, '2026-09-21');
    const secondPush = two.occurrences.filter(o => o.workoutId === 'push')[1];
    const moved = moveOccurrenceToDate(two, secondPush.id, '2026-09-24');
    expect(moved.occurrences.find(o => o.id === secondPush.id)?.date).toBe('2026-09-24');
    expect(moved.occurrences.filter(o => o.status === 'rest')[0].date).toBe('2026-09-25');
    expect(moved.occurrences).toHaveLength(8);
    expect(moved.endDate).toBe(two.endDate);
    expect(cycle.occurrences).toHaveLength(4);
  });

  it('joins what is already on the day instead of swapping it out', () => {
    const plan = rotationPlan();
    const cycle = generateCycle(plan, 'user-1', 1, '2026-09-21');
    const legs = cycle.occurrences.find(o => o.workoutId === 'legs')!;
    const moved = moveOccurrenceToDate(cycle, legs.id, '2026-09-21');
    expect(getOccurrencesForDate(moved, '2026-09-21').map(o => o.workoutId)).toEqual(['push', 'legs']);
    expect(getOccurrencesForDate(moved, '2026-09-23')).toEqual([]);
  });

  it('refuses to move a completed workout', () => {
    const plan = rotationPlan();
    const cycle = generateCycle(plan, 'user-1', 1, '2026-09-21');
    const done = markOccurrence(cycle, cycle.occurrences[1].id, 'completed', 's1');
    expect(() => moveOccurrenceToDate(done, cycle.occurrences[1].id, '2026-09-21')).toThrow(/Only scheduled/);
  });
});

describe('cycle numbering', () => {
  const plan = rotationPlan();
  const trained = (number: number, createdAt: number) => {
    const c = generateCycle(plan, 'user-1', number, '2026-09-21', createdAt);
    return closeCycle(markOccurrence(c, c.occurrences[0].id, 'completed', 's1')).cycle;
  };
  const untouched = (number: number, createdAt: number) => closeCycle(generateCycle(plan, 'user-1', number, '2026-09-21', createdAt)).cycle;

  it('starts at 1 and only counts cycles with a finished workout', () => {
    expect(nextCycleNumber([])).toBe(1);
    expect(nextCycleNumber([untouched(1, 1)])).toBe(1);
    expect(nextCycleNumber([untouched(1, 1), trained(1, 2)])).toBe(2);
    expect(nextCycleNumber([trained(1, 1), untouched(2, 2), trained(2, 3)])).toBe(3);
  });

  it('keeps the number after a restart with nothing done, moves on after training', () => {
    expect(nextCycleNumberAfter(untouched(3, 1))).toBe(3);
    expect(nextCycleNumberAfter(trained(3, 1))).toBe(4);
  });

  it('renumbers stored cycles by creation order and reports only the changed ones', () => {
    const cycles = [trained(5, 30), untouched(1, 10), trained(2, 20), untouched(3, 25)];
    const fixed = renumberCycles(cycles);
    expect(fixed.map(c => [c.createdAt, c.number])).toEqual([[20, 1], [25, 2], [30, 2]]);
    expect(renumberCycles([untouched(1, 10), trained(1, 20), trained(2, 30)])).toEqual([]);
  });
});

describe('resolveMissed', () => {
  it('skips every missed workout but the latest and flags that one as asked', () => {
    const cycle = generateCycle(rotationPlan(), 'user-1', 1, '2026-09-21');
    const workouts = cycle.occurrences.filter(o => o.workoutId);
    expect(workouts.length).toBeGreaterThanOrEqual(2);
    // Every workout of the cycle is behind us.
    const last = workouts[workouts.length - 1];
    const todayDate = addDays(last.date, 1);
    const { cycle: next, ask, skipped } = resolveMissed(cycle, todayDate, 123);
    expect(ask?.map(o => o.id)).toEqual([last.id]);
    expect(ask?.[0].missedPromptedAt).toBe(123);
    expect(ask?.[0].status).toBe('scheduled');
    expect(skipped.map(o => o.id)).toEqual(workouts.slice(0, -1).map(o => o.id));
    expect(skipped.every(o => o.status === 'skipped' && o.skipReason === 'missed')).toBe(true);
    expect(getOverdueOccurrences(next, todayDate).map(o => o.id)).toEqual([last.id]);
  });

  it('asks nothing when nothing is overdue or the latest was already asked about', () => {
    const cycle = generateCycle(rotationPlan(), 'user-1', 1, '2026-09-21');
    expect(resolveMissed(cycle, '2026-09-21').ask).toBeNull();
    const workouts = cycle.occurrences.filter(o => o.workoutId);
    const once = resolveMissed(cycle, workouts[1].date, 5);
    expect(once.ask?.map(o => o.id)).toEqual([workouts[0].id]);
    const again = resolveMissed(once.cycle, workouts[1].date, 6);
    expect(again.ask).toBeNull();
    expect(again.cycle).toBe(once.cycle);
  });
});

describe('rebuildCycle: a plan edited mid-cycle', () => {
  // 2026-09-21 is a Monday.
  const edited = (): Plan => {
    const plan = weeklyPlan();
    // Pull moves from Wednesday to Thursday; Legs is replaced by Arms.
    const schedule = { ...plan.schedule, weekdays: [[], ['push'], [], [], ['pull'], ['arms'], []] } as Plan['schedule'];
    return { ...plan, workouts: [...plan.workouts.filter(w => w.id !== 'legs'), { id: 'arms', name: 'Arms', order: 2, exercises: [] }], schedule };
  };

  it('keeps the days behind and lays the days ahead out from the new schedule', () => {
    const cycle = generateCycle(weeklyPlan(), 'user-1', 4, '2026-09-21');
    const started = { ...cycle, occurrences: cycle.occurrences.map((o, i) => (i === 0 ? { ...o, status: 'completed' as const, sessionId: 's1' } : o)) };
    const rebuilt = rebuildCycle(started, edited(), '2026-09-23');
    expect(dates(rebuilt)).toEqual([
      '2026-09-21:push:completed',
      '2026-09-22:rest:rest',
      '2026-09-23:rest:rest',
      '2026-09-24:pull:scheduled',
      '2026-09-25:arms:scheduled',
      '2026-09-26:rest:rest',
      '2026-09-27:rest:rest',
    ]);
    expect(rebuilt).toMatchObject({ id: started.id, number: 4, startDate: '2026-09-21', endDate: '2026-09-27' });
  });

  it('leaves a workout done today where it is', () => {
    const cycle = generateCycle(weeklyPlan(), 'user-1', 1, '2026-09-21');
    const doneWed = { ...cycle, occurrences: cycle.occurrences.map(o => (o.date === '2026-09-23' ? { ...o, status: 'completed' as const, sessionId: 's2' } : o)) };
    const rebuilt = rebuildCycle(doneWed, edited(), '2026-09-23');
    expect(dates(rebuilt).filter(d => d.startsWith('2026-09-23'))).toEqual(['2026-09-23:pull:completed']);
  });

  it('keeps a cycle that has not begun on its start date (build 19: it moved to today)', () => {
    const cycle = generateCycle(weeklyPlan(), 'user-1', 5, '2026-09-28');
    const rebuilt = rebuildCycle(cycle, edited(), '2026-09-26');
    expect(rebuilt.startDate).toBe('2026-09-28');
    expect(rebuilt.occurrences.some(o => o.date < '2026-09-28')).toBe(false);
    expect(dates(rebuilt)[0]).toBe('2026-09-28:push:scheduled');
  });

  it('leaves a finished cycle alone', () => {
    const cycle = generateCycle(weeklyPlan(), 'user-1', 1, '2026-09-21');
    const done = { ...cycle, occurrences: cycle.occurrences.map(o => (o.status === 'scheduled' ? { ...o, status: 'completed' as const } : o)) };
    expect(rebuildCycle(done, edited(), '2026-09-30')).toBe(done);
  });
});

describe('cycleDayPosition', () => {
  it('counts dates, not items', () => {
    const plan: Plan = {
      ...weeklyPlan(),
      workouts: [...weeklyPlan().workouts, { id: 'run', name: 'Run', order: 3, exercises: [], type: 'cardio' }],
      schedule: { mode: 'weekly', weekdays: [[], ['push', 'run'], [], ['pull'], [], ['legs', 'run'], []], startWeekday: 1, weeksPerCycle: 1 },
    };
    const cycle = generateCycle(plan, 'user-1', 1, '2026-09-21');
    expect(cycle.occurrences.length).toBe(9);
    expect(cycleDayPosition(cycle, '2026-09-21')).toEqual({ day: 1, of: 7 });
    expect(cycleDayPosition(cycle, '2026-09-25')).toEqual({ day: 5, of: 7 });
    expect(cycleDayPosition(cycle, '2026-09-20')).toEqual({ day: null, of: 7 });
    expect(cycleDayPosition(cycle, '2026-09-28')).toEqual({ day: null, of: 7 });
  });
});

describe('unskipOccurrence', () => {
  it('schedules a skipped workout again on the given day, leaving the rest alone', () => {
    const plan = rotationPlan();
    let cycle = generateCycle(plan, 'user-1', 1, '2026-09-21');
    const [push, pull] = cycle.occurrences;
    cycle = skipOccurrence(cycle, push.id);
    cycle = markOccurrence(cycle, pull.id, 'completed', 's1');
    cycle = { ...cycle, reportReadyAt: 123 };
    const back = unskipOccurrence(cycle, push.id, '2026-09-23');
    const again = back.occurrences.find(o => o.id === push.id)!;
    expect(again).toMatchObject({ status: 'scheduled', skipReason: null, date: '2026-09-23' });
    expect(back.occurrences.find(o => o.id === pull.id)).toMatchObject({ status: 'completed', date: pull.date });
    expect(back.reportReadyAt).toBeNull();
  });

  it('leaves a workout that was not skipped as it is', () => {
    const cycle = generateCycle(rotationPlan(), 'user-1', 1, '2026-09-21');
    expect(unskipOccurrence(cycle, cycle.occurrences[0].id, '2026-09-23')).toBe(cycle);
  });
});

describe('restoreLostCompletions', () => {
  // Rotation 09-21 push, 09-22 pull, 09-23 legs, 09-24 rest.
  const finished = (cycleId: string, occurrenceId: string, date: string, id = 'sess-1') => ({ id, cycleId, occurrenceId, status: 'completed' as const, date });

  it('marks a workout done again, on the day it was done, when a stale save put it back to scheduled (build 23 feedback)', () => {
    const cycle = generateCycle(rotationPlan(), 'user-1', 1, '2026-09-21');
    const legs = cycle.occurrences.find(o => o.workoutId === 'legs')!;
    // Done early on the rest day, then the cycle was overwritten with the old copy.
    const restored = restoreLostCompletions(cycle, [finished(cycle.id, legs.id, '2026-09-24')]);
    const back = restored.occurrences.find(o => o.id === legs.id)!;
    expect(back).toMatchObject({ status: 'completed', sessionId: 'sess-1', date: '2026-09-24' });
    expect(restored.occurrences.find(o => o.status === 'rest')?.date).toBe('2026-09-23');
  });

  it('restores two items done the same day', () => {
    const cycle = generateCycle(rotationPlan(), 'user-1', 1, '2026-09-21');
    const [push, pull] = cycle.occurrences;
    const restored = restoreLostCompletions(cycle, [finished(cycle.id, push.id, '2026-09-21', 'a'), finished(cycle.id, pull.id, '2026-09-21', 'b')]);
    expect(getOccurrencesForDate(restored, '2026-09-21').map(o => `${o.workoutId}:${o.status}`)).toEqual(['push:completed', 'pull:completed']);
  });

  it('marks an in-progress item whose finish was lost, and a skipped one', () => {
    const cycle = generateCycle(rotationPlan(), 'user-1', 1, '2026-09-21');
    const [push, pull] = cycle.occurrences;
    const lost = skipOccurrence(markOccurrence(cycle, push.id, 'in_progress', 'a'), pull.id);
    const restored = restoreLostCompletions(lost, [finished(cycle.id, push.id, '2026-09-21', 'a'), finished(cycle.id, pull.id, '2026-09-22', 'b')]);
    expect(restored.occurrences.find(o => o.id === push.id)).toMatchObject({ status: 'completed', sessionId: 'a' });
    expect(restored.occurrences.find(o => o.id === pull.id)).toMatchObject({ status: 'completed', sessionId: 'b', date: '2026-09-22' });
  });

  it('leaves alone done items, other cycles, unfinished sessions, and items another session has under way', () => {
    const cycle = generateCycle(rotationPlan(), 'user-1', 1, '2026-09-21');
    const [push, pull, legs] = cycle.occurrences;
    const held = markOccurrence(markOccurrence(cycle, push.id, 'completed', 'a'), legs.id, 'in_progress', 'newer');
    const sessions = [
      finished(cycle.id, push.id, '2026-09-21', 'old'),
      finished('other-cycle', pull.id, '2026-09-22'),
      { ...finished(cycle.id, pull.id, '2026-09-22'), status: 'abandoned' as const },
      finished(cycle.id, legs.id, '2026-09-23', 'older'),
    ];
    expect(restoreLostCompletions(held, sessions)).toBe(held);
  });
});

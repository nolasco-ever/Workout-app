import { Cycle, Id, LocalDate, Plan, Schedule, Workout, WorkoutType } from '../models';
import { newId } from '../engine/ids';
import { today } from '../engine/dates';
import { settleCycleReport } from '../engine/cycleReport';
import { withPrefDefaults } from '../engine/notifications';
import { closeCycle, generateCycle, nextCycleNumber, rebuildCycle } from '../engine/schedule';
import { mapScheduleDays, scheduledIds } from '../engine/scheduleDays';
import { applySource, detachFromSource } from '../engine/planSync';
import { planRepository } from '../repositories/planRepository';
import { cycleRepository } from '../repositories/cycleRepository';
import { userRepository } from '../repositories/userRepository';

/** A fresh, empty plan for the editor. */
export const newPlan = (ownerId: Id): Plan => {
  const now = Date.now();
  return {
    id: newId(),
    ownerId,
    name: '',
    description: null,
    status: 'draft',
    goal: 'hypertrophy',
    workouts: [],
    schedule: { mode: 'rotation', slots: [], passesPerCycle: 1 },
    sharedFrom: null,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };
};

export const newWorkout = (name: string, order: number, type: WorkoutType): Workout => ({ id: newId(), name, order, exercises: [], type });

export { defaultProgression, newEntry, swapEntry } from '../engine/planDefaults';

export interface PlanProblem {
  field: 'name' | 'workouts' | 'schedule';
  message: string;
}

export const validatePlan = (plan: Plan): PlanProblem[] => {
  const problems: PlanProblem[] = [];
  if (!plan.name.trim()) problems.push({ field: 'name', message: 'Give the plan a name.' });
  if (plan.workouts.length === 0) problems.push({ field: 'workouts', message: 'Add at least one workout.' });
  const empty = plan.workouts.filter(w => w.exercises.length === 0);
  if (empty.length) problems.push({ field: 'workouts', message: `${empty.map(w => w.name || 'Untitled').join(', ')} ${empty.length === 1 ? 'has' : 'have'} no exercises.` });
  const ids = new Set(plan.workouts.map(w => w.id));
  const scheduled = scheduledIds(plan.schedule).filter(id => ids.has(id));
  if (scheduled.length === 0) problems.push({ field: 'schedule', message: 'Put at least one workout on the schedule.' });
  return problems;
};

/** Drop schedule references to workouts that no longer exist. */
export const pruneSchedule = (plan: Plan): Plan => {
  const ids = new Set(plan.workouts.map(w => w.id));
  const schedule: Schedule = mapScheduleDays(plan.schedule, day => day.filter(id => ids.has(id)));
  return { ...plan, schedule };
};

/**
 * True when an edit to an active plan changes what the cycle is made of:
 * the schedule itself, or which workouts exist. Exercise edits inside a
 * workout don't count; sessions snapshot targets when they start.
 */
export const cycleNeedsRestart = (before: Plan, after: Plan): boolean => {
  const ids = (p: Plan) => p.workouts.map(w => w.id).sort().join('|');
  return JSON.stringify(before.schedule) !== JSON.stringify(after.schedule) || ids(before) !== ids(after);
};

export const savePlan = (uid: Id, plan: Plan): Promise<void> => planRepository.save(uid, pruneSchedule(plan));

/**
 * Save an edited active plan. A schedule or workout change lays the rest of the running cycle out again from the new
 * plan (rebuildCycle); nothing restarts. `rebuilt` says whether the cycle changed.
 */
export const saveActivePlan = async (uid: Id, before: Plan, after: Plan, activeCycle: Cycle | null): Promise<{ rebuilt: boolean }> => {
  const pruned = pruneSchedule(after);
  await planRepository.save(uid, pruned);
  if (!activeCycle || activeCycle.planId !== pruned.id || !cycleNeedsRestart(before, pruned)) return { rebuilt: false };
  let rebuilt = false;
  await cycleRepository.change(uid, activeCycle, latest => {
    const next = rebuildCycle(latest, pruned, today());
    rebuilt = next !== latest;
    // An edit can take away the last workouts still open; the report then follows as after any last workout.
    return rebuilt ? settleCycleReport(next, Date.now(), withPrefDefaults(undefined).morningTime) : latest;
  });
  return { rebuilt };
};

/**
 * Generate a fresh cycle for a plan, closing any of its cycles still open.
 * Also the repair path when a profile points at a plan with no live cycle.
 * `startDate` is the earliest day the cycle may begin; today by default.
 */
export const startFreshCycle = async (uid: Id, plan: Plan, startDate: LocalDate = today()): Promise<Cycle> => {
  const previous = await cycleRepository.listForPlan(uid, plan.id);
  const number = nextCycleNumber(previous);
  for (const c of previous.filter(c => c.status === 'active')) {
    await cycleRepository.change(uid, c, latest => closeCycle(latest).cycle);
  }
  const cycle = generateCycle(plan, uid, number, startDate);
  await cycleRepository.save(uid, cycle);
  await userRepository.update(uid, { activePlanId: plan.id, activeCycleId: cycle.id });
  return cycle;
};

/** Activate a plan with its first cycle starting no earlier than `startDate` (today by default). */
export const activatePlan = async (uid: Id, plan: Plan, startDate: LocalDate = today()): Promise<Cycle> => {
  const pruned = pruneSchedule(plan);
  await planRepository.save(uid, pruned);
  // Cycle first, then the status flip, so a failure never leaves an active
  // plan without a cycle.
  const cycle = await startFreshCycle(uid, pruned, startDate);
  await planRepository.activate(uid, plan.id);
  return cycle;
};

export const deactivatePlan = async (uid: Id, plan: Plan, activeCycle: Cycle | null): Promise<void> => {
  if (activeCycle) await cycleRepository.change(uid, activeCycle, latest => closeCycle(latest).cycle);
  await planRepository.save(uid, { ...plan, status: 'draft' });
  await userRepository.update(uid, { activePlanId: null, activeCycleId: null });
};

export const archivePlan = async (uid: Id, plan: Plan, activeCycle: Cycle | null): Promise<void> => {
  if (plan.status === 'active') await deactivatePlan(uid, plan, activeCycle);
  await planRepository.archive(uid, plan.id);
};

export const duplicatePlan = async (uid: Id, source: Plan): Promise<Plan> => {
  // A duplicate is always the user's own: it keeps the credit line but never follows the buddy's edits.
  const copy = { ...(await planRepository.copyTo(uid, { ...source, name: `${source.name} copy` }, { uid }, newId)), sharedFrom: source.sharedFrom ? { ...source.sharedFrom, synced: false } : null };
  await planRepository.save(uid, copy);
  return copy;
};

/**
 * Bring a synced copy up to the buddy's current plan. An active copy goes
 * through the same rules as editing your own active plan: exercise edits
 * apply from the next session, schedule or workout changes lay out the rest
 * of the cycle again.
 */
export const applySyncedSource = async (uid: Id, mine: Plan, source: Plan, activeCycle: Cycle | null): Promise<{ rebuilt: boolean }> => {
  const after = applySource(mine, source);
  if (mine.status === 'active') return saveActivePlan(uid, mine, after, activeCycle);
  await planRepository.save(uid, pruneSchedule(after));
  return { rebuilt: false };
};

/** Keep the plan as it is now, as a plain copy that no longer follows the buddy. */
export const stopSyncing = (uid: Id, plan: Plan): Promise<void> => planRepository.save(uid, detachFromSource(plan));

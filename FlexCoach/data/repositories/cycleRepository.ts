import { paths } from '../firebase/paths';
import { Cycle, Id } from '../models';
import { listDocs, orderBy, readDoc, touch, watchDoc, writeDoc, Unsubscribe } from './base';

export const cycleRepository = {
  get: (uid: Id, cycleId: Id) => readDoc<Cycle>(paths.cycle(uid, cycleId)),

  watch: (uid: Id, cycleId: Id, onChange: (cycle: Cycle | null) => void): Unsubscribe =>
    watchDoc<Cycle>(paths.cycle(uid, cycleId), onChange),

  listAll: (uid: Id) => listDocs<Cycle>(paths.cycles(uid), orderBy('number', 'asc')),

  /** Filtered client-side: where + orderBy on different fields needs a composite index. */
  listForPlan: async (uid: Id, planId: Id) => (await listDocs<Cycle>(paths.cycles(uid), orderBy('number', 'asc'))).filter(c => c.planId === planId),

  /** Writes the whole cycle. Only for a cycle this device just made; changes to a stored one go through `change`. */
  save: (uid: Id, cycle: Cycle) => writeDoc(paths.cycle(uid, cycle.id), touch(cycle)),

  /**
   * Apply `fn` to the stored cycle as it is now, not to a copy the caller has
   * held since a screen opened, and save the result (build 23 feedback: a
   * stale copy on another phone wrote back over two finished workouts).
   * Falls back to the caller's copy when the stored one can't be read. No
   * write when `fn` hands the cycle back unchanged.
   */
  change: async (uid: Id, held: Cycle, fn: (latest: Cycle) => Cycle): Promise<Cycle> => {
    const latest = (await readDoc<Cycle>(paths.cycle(uid, held.id)).catch(() => null)) ?? held;
    const next = fn(latest);
    if (next !== latest) await writeDoc(paths.cycle(uid, next.id), touch(next));
    return next;
  },
};

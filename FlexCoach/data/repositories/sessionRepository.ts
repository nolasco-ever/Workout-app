import { sameExercise } from '../catalog/exerciseIds';
import { paths } from '../firebase/paths';
import { Id, LoggedSet, Session, WatchMetrics } from '../models';
import { listDocs, orderBy, patchDoc, readDoc, removeDoc, touch, watchDocs, where, writeDoc, Unsubscribe } from './base';

export const sessionRepository = {
  get: (uid: Id, sessionId: Id) => readDoc<Session>(paths.session(uid, sessionId)),

  /** The Watch's numbers for a finished workout; they arrive a moment after Finish. */
  saveWatchMetrics: (uid: Id, sessionId: Id, watch: WatchMetrics): Promise<void> =>
    patchDoc<Session>(paths.session(uid, sessionId), { watch, updatedAt: Date.now() }),
  listAll: (uid: Id) => listDocs<Session>(paths.sessions(uid), orderBy('startedAt', 'asc')),

  /**
   * Filtered reads go through listAll and filter client-side. A `where` on
   * one field combined with `orderBy` on another needs a composite index in
   * Firestore; the session count per user is small enough that this is not
   * worth the index management yet.
   */
  listForCycle: async (uid: Id, cycleId: Id) =>
    (await listDocs<Session>(paths.sessions(uid), orderBy('startedAt', 'asc'))).filter(s => s.cycleId === cycleId),

  listCompleted: async (uid: Id) =>
    (await listDocs<Session>(paths.sessions(uid), orderBy('startedAt', 'asc'))).filter(s => s.status === 'completed'),

  listInProgress: (uid: Id) => listDocs<Session>(paths.sessions(uid), where('status', '==', 'in_progress')),

  watchInProgress: (uid: Id, onChange: (sessions: Session[]) => void): Unsubscribe =>
    watchDocs<Session>(paths.sessions(uid), onChange, where('status', '==', 'in_progress')),

  /** Sessions dated on or after a day, live (one-field range, no composite index needed). */
  watchFrom: (uid: Id, fromDate: string, onChange: (sessions: Session[]) => void): Unsubscribe =>
    watchDocs<Session>(paths.sessions(uid), onChange, where('date', '>=', fromDate)),

  save: (uid: Id, session: Session) => writeDoc(paths.session(uid, session.id), touch(session)),

  /** Only for a workout imported from Apple Health and then removed (B22-19); logged workouts are never deleted. */
  remove: (uid: Id, sessionId: Id) => removeDoc(paths.session(uid, sessionId)),

  /**
   * Persist a single set. The whole session document is rewritten because
   * sets are embedded, but Firestore diffs locally so this stays cheap and
   * works offline.
   */
  logSet: async (uid: Id, session: Session, exerciseId: Id, set: LoggedSet): Promise<Session> => {
    const updated: Session = {
      ...session,
      exercises: session.exercises.map(ex =>
        ex.id === exerciseId ? { ...ex, sets: ex.sets.map(s => (s.id === set.id ? set : s)) } : ex,
      ),
    };
    await patchDoc<Session>(paths.session(uid, session.id), { exercises: updated.exercises, updatedAt: Date.now() });
    return touch(updated);
  },

  /** Persist the whole exercise list, e.g. after one exercise was swapped for another. */
  saveExercises: async (uid: Id, session: Session): Promise<Session> => {
    await patchDoc<Session>(paths.session(uid, session.id), { exercises: session.exercises, workoutName: session.workoutName, updatedAt: Date.now() });
    return touch(session);
  },

  /** Persist the set list of one exercise after a set was added or removed. */
  saveSets: async (uid: Id, session: Session, exerciseId: Id, sets: LoggedSet[]): Promise<Session> => {
    const updated: Session = { ...session, exercises: session.exercises.map(ex => (ex.id === exerciseId ? { ...ex, sets } : ex)) };
    await patchDoc<Session>(paths.session(uid, session.id), { exercises: updated.exercises, updatedAt: Date.now() });
    return touch(updated);
  },

  finish: async (uid: Id, session: Session, status: 'completed' | 'abandoned'): Promise<Session> => {
    const now = Date.now();
    const finished: Session = { ...session, status, finishedAt: now, updatedAt: now };
    await patchDoc<Session>(paths.session(uid, session.id), { status, finishedAt: now, updatedAt: now });
    return finished;
  },

  /** Most recent completed session containing an exercise, for progression. */
  lastForExercise: async (uid: Id, exerciseId: Id): Promise<Session | null> => {
    const sessions = (await listDocs<Session>(paths.sessions(uid), orderBy('startedAt', 'desc'))).filter(s => s.status === 'completed');
    return sessions.find(s => s.exercises.some(ex => sameExercise(ex.exerciseId, exerciseId))) ?? null;
  },
};

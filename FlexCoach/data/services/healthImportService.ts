import { Cycle, Id, Plan, Session, SessionExercise, UserProfile } from '../models';
import { healthService } from '../health';
import { healthConfig } from '../../config/health';
import { features } from '../../config/features';
import { catalogName, getCatalogExercise } from '../catalog/exerciseCatalog';
import {
  HealthImportRecord,
  HealthMatch,
  HealthWorkout,
  extraExerciseId,
  healthSession,
  lookAgainFrom,
  lookFrom,
  matchWorkouts,
  nextLookFrom,
  workoutsToOffer,
} from '../engine/healthImport';
import { targetsForCycle } from '../engine/progression';
import { buildWorkoutExercises } from '../engine/sessionExtras';
import { settleCycleReport } from '../engine/cycleReport';
import { withPrefDefaults } from '../engine/notifications';
import { findPersonalRecords } from '../engine/stats';
import { newId } from '../engine/ids';
import { cycleRepository } from '../repositories/cycleRepository';
import { sessionRepository } from '../repositories/sessionRepository';
import { userRepository } from '../repositories/userRepository';
import { buddyRepository } from '../repositories/buddyRepository';
import { healthImportRepository } from '../repositories/healthImportRepository';
import { afterSessionFinished, refreshPublicProfile } from './buddyService';
import { judgeAchievements } from './achievementService';

/**
 * Apple Health workout import (B22-19). Each look reads Health from where
 * the last Import left off, offers what hasn't been decided, and Import
 * brings in the checked ones and puts the rest away for good.
 */

/** A workout offered on the sheet, with the planned item it would mark done. */
export interface HealthOffer {
  workout: HealthWorkout;
  match: HealthMatch | null;
  /** What it comes in as: the planned item's name, or the exercise an extra one is logged as. */
  name: string;
}

/** "Last checked" is stamped at most this often, so opening the tab doesn't rewrite the profile each time. */
const CHECKED_STAMP_MS = 10 * 60 * 1000;

const exerciseNameFor = (w: HealthWorkout): string | null => {
  const id = extraExerciseId(w);
  return id ? catalogName(id, getCatalogExercise(id)?.name ?? '') || null : null;
};

/** The workouts Health has that are waiting to be decided, newest first. Empty with the import off. */
export const lookForWorkouts = async (uid: Id, profile: UserProfile | null, plan: Plan | null, cycle: Cycle | null): Promise<HealthOffer[]> => {
  const prefs = profile?.healthWorkouts;
  if (!prefs?.on) return [];
  const now = Date.now();
  const [workouts, decided] = await Promise.all([healthService.getWorkouts(lookFrom(prefs.from, now)), healthImportRepository.list(uid)]);
  const offer = workoutsToOffer(workouts, new Set(decided.map(r => r.id)), healthConfig.appBundleId);
  if (!prefs.checkedAt || now - prefs.checkedAt > CHECKED_STAMP_MS) {
    userRepository.update(uid, { healthWorkouts: { ...prefs, checkedAt: now } }).catch(err => console.warn('health checked stamp failed', err));
  }
  const matches = matchWorkouts(offer, plan, cycle);
  return offer.flatMap(w => {
    const match = matches.get(w.externalId) ?? null;
    const name = match ? match.workout.name : exerciseNameFor(w);
    return name ? [{ workout: w, match, name }] : [];
  });
};

/** The one exercise an extra workout is logged as, with no target: it was done outside the plan. */
const extraExercise = (w: HealthWorkout): SessionExercise | null => {
  const id = extraExerciseId(w);
  const ex = id ? getCatalogExercise(id) : undefined;
  if (!id || !ex) return null;
  return { id: newId(), workoutExerciseId: null, exerciseId: id, exerciseName: ex.name, measurement: 'distance_time', order: 0, target: { sets: 1, reps: null, weightKg: null, durationSec: null, distanceM: null }, sets: [], notes: null };
};

/**
 * Import: the checked workouts become finished sessions (a matching one
 * marks its planned item done and is judged against the cycle's goal);
 * the unchecked ones are put away for good. Matches are worked out again
 * against the cycle as stored now, in case another phone moved on.
 */
export const importWorkouts = async (uid: Id, profile: UserProfile | null, plan: Plan | null, held: Cycle | null, offers: HealthOffer[], checked: ReadonlySet<string>): Promise<Session[]> => {
  const now = Date.now();
  const unit = profile?.weightUnit ?? 'lb';
  const chosen = offers.filter(o => checked.has(o.workout.externalId)).map(o => o.workout);
  const cycle = held ? (await cycleRepository.get(uid, held.id)) ?? held : null;
  const matches = matchWorkouts(chosen, plan, cycle);
  const history = await sessionRepository.listCompleted(uid);
  const targets = plan && cycle ? targetsForCycle(plan, cycle, history, unit) : null;

  const sessions: Session[] = [];
  for (const w of chosen) {
    const match = matches.get(w.externalId);
    if (match && plan && cycle) {
      const [planned] = buildWorkoutExercises(match.workout, e => targets?.get(e.id)?.target ?? null, history, { id: '' }, unit, newId, true);
      if (planned) {
        sessions.push(healthSession(w, uid, { ...planned, exerciseName: catalogName(planned.exerciseId, planned.exerciseName) }, { planId: plan.id, cycleId: cycle.id, occurrenceId: match.occurrence.id, workoutId: match.workout.id, workoutName: match.workout.name }, newId, now));
        continue;
      }
    }
    const extra = extraExercise(w);
    if (extra) sessions.push(healthSession(w, uid, extra, null, newId, now));
  }
  for (const s of sessions) await sessionRepository.save(uid, s);

  const planned = sessions.filter(s => s.occurrenceId);
  if (cycle && planned.length) {
    await cycleRepository.change(uid, cycle, latest => {
      const marked = {
        ...latest,
        occurrences: latest.occurrences.map(o => {
          const s = planned.find(p => p.occurrenceId === o.id);
          return s && o.status === 'scheduled' ? { ...o, status: 'completed' as const, sessionId: s.id } : o;
        }),
        updatedAt: Date.now(),
      };
      return settleCycleReport(marked, Date.now(), withPrefDefaults(profile?.notifications).morningTime);
    });
  }

  const bySource = new Map(sessions.map(s => [s.health!.externalId, s.id]));
  const records: HealthImportRecord[] = offers.map(o => ({
    id: o.workout.externalId,
    status: bySource.has(o.workout.externalId) ? 'imported' : 'putAway',
    sessionId: bySource.get(o.workout.externalId) ?? null,
    startedAt: o.workout.startedAt,
    decidedAt: now,
  }));
  await healthImportRepository.saveMany(uid, records);
  if (profile?.healthWorkouts) await userRepository.update(uid, { healthWorkouts: { ...profile.healthWorkouts, from: nextLookFrom(now), checkedAt: now } });

  // Imports count like any workout (owner, 2026-12-24): buddies, records and badges, oldest first.
  afterImport(uid, profile, [...sessions].sort((a, b) => a.startedAt - b.startedAt), history).catch(err => console.warn('after health import failed', err));
  return sessions;
};

const afterImport = async (uid: Id, profile: UserProfile | null, sessions: Session[], history: Session[]) => {
  if (!sessions.length) return;
  let before = history;
  for (const s of sessions) {
    const records = findPersonalRecords([s], before);
    await afterSessionFinished(uid, profile, s, records, profile?.weightUnit ?? 'lb').catch(err => console.warn('buddy update failed', err));
    before = [...before, s];
  }
  if (features.achievements) await judgeAchievements(uid, profile, { sessionId: sessions[sessions.length - 1].id });
};

/**
 * Remove from FlexCoach: the session goes, a planned item it marked done is
 * to do again, its lines leave the buddy feed, and the workout is put away
 * (Look again brings it back). Apple Health keeps it.
 */
export const removeImported = async (uid: Id, profile: UserProfile | null, session: Session): Promise<void> => {
  if (!session.health) return;
  await sessionRepository.remove(uid, session.id);
  if (session.cycleId && session.occurrenceId) {
    const cycle = await cycleRepository.get(uid, session.cycleId);
    if (cycle)
      await cycleRepository.change(uid, cycle, latest => ({
        ...latest,
        occurrences: latest.occurrences.map(o => (o.id === session.occurrenceId && o.sessionId === session.id ? { ...o, status: 'scheduled' as const, sessionId: null } : o)),
        updatedAt: Date.now(),
      }));
  }
  await healthImportRepository.saveMany(uid, [{ id: session.health.externalId, status: 'putAway', sessionId: null, startedAt: session.startedAt, decidedAt: Date.now() }]);
  const lines = await buddyRepository.listActivityForSession(uid, session.id).catch(() => []);
  await Promise.all(lines.map(l => buddyRepository.removeActivity(uid, l.id))).catch(err => console.warn('feed cleanup failed', err));
  refreshPublicProfile(uid, profile).catch(err => console.warn('card refresh failed', err));
};

/** Look again: every workout put away is offered again. */
export const lookAgain = async (uid: Id, profile: UserProfile | null): Promise<void> => {
  const prefs = profile?.healthWorkouts;
  if (!prefs) return;
  const putAway = (await healthImportRepository.list(uid)).filter(r => r.status === 'putAway');
  for (const r of putAway) await healthImportRepository.remove(uid, r.id);
  await userRepository.update(uid, { healthWorkouts: { ...prefs, from: lookAgainFrom(prefs.from, putAway, Date.now()) } });
};

/** The Import workouts switch, and Connect / Not now on the Workout tab. Turning it on asks iOS for workouts the first time. */
export const setWorkoutImport = async (uid: Id, profile: UserProfile | null, on: boolean): Promise<boolean> => {
  const prefs = profile?.healthWorkouts ?? { on: false, from: null, checkedAt: null };
  if (on) {
    if (!(await healthService.isAvailable())) return false;
    if (!(await healthService.requestAccess('workouts'))) return false;
  }
  await userRepository.update(uid, { healthWorkouts: { ...prefs, on } });
  return true;
};

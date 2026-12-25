import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useAuth } from '../auth/AuthProvider';
import { healthService } from '../health';
import { Cycle, Plan } from '../models';
import { HealthOffer, lookForWorkouts, setWorkoutImport } from '../services/healthImportService';

export interface HealthImportState {
  /** The first-time card: the import has never been turned on or put off. */
  offerConnect: boolean;
  /** Workouts waiting to be decided, newest first. */
  offers: HealthOffer[];
  connect: () => Promise<void>;
  notNow: () => Promise<void>;
  refresh: () => Promise<void>;
}

/**
 * The Workout tab's Apple Health cards (B22-19): Health is read each time
 * the tab comes into view. iPhone only for now. A failed read shows nothing;
 * iOS never says whether reading was denied.
 */
export const useHealthImport = (plan: Plan | null, cycle: Cycle | null): HealthImportState => {
  const { uid, profile } = useAuth();
  const focused = useIsFocused();
  const [available, setAvailable] = useState(false);
  const [offers, setOffers] = useState<HealthOffer[]>([]);
  const prefs = profile?.healthWorkouts;
  // The latest of each, for a look started by focus without re-looking on every profile change.
  const latest = useRef({ profile, plan, cycle });
  latest.current = { profile, plan, cycle };

  useEffect(() => {
    if (Platform.OS === 'ios') healthService.isAvailable().then(setAvailable);
  }, []);

  const refresh = useCallback(async () => {
    if (!uid || !available || !latest.current.profile?.healthWorkouts?.on) {
      setOffers([]);
      return;
    }
    try {
      setOffers(await lookForWorkouts(uid, latest.current.profile, latest.current.plan, latest.current.cycle));
    } catch (err) {
      console.warn('health workout look failed', err);
      setOffers([]);
    }
  }, [uid, available]);

  // On focus, and when the switch or the window changes (an Import, Look again). The plan's occurrences matter too: a
  // planned item done another way stops matching.
  const occurrenceKey = cycle?.occurrences.map(o => `${o.id}:${o.status}`).join(',') ?? '';
  useEffect(() => {
    if (focused) refresh();
  }, [focused, refresh, prefs?.on, prefs?.from, occurrenceKey]);

  const connect = useCallback(async () => {
    if (!uid) return;
    try {
      await setWorkoutImport(uid, latest.current.profile, true);
    } catch (err) {
      console.warn('health connect failed', err);
    }
  }, [uid]);

  const notNow = useCallback(async () => {
    if (!uid) return;
    await setWorkoutImport(uid, latest.current.profile, false).catch(err => console.warn('health not now failed', err));
  }, [uid]);

  return { offerConnect: available && !!profile && prefs == null, offers, connect, notNow, refresh };
};

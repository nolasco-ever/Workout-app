import {
  AuthorizationRequestStatus,
  getRequestStatusForAuthorization,
  isHealthDataAvailable,
  queryQuantitySamples,
  queryStatisticsCollectionForQuantity,
  queryWorkoutSamples,
  requestAuthorization,
  saveQuantitySample,
  WorkoutActivityType,
} from '@kingstinct/react-native-healthkit';
import { addDays, fromLocalDate, toLocalDate, today } from '../engine/dates';
import { HealthWorkout, IMPORTABLE_ACTIVITIES } from '../engine/healthImport';
import type { CardioActivity } from '../liveActivity/cardioKind';
import { HealthAccess, HealthService } from './types';

const STEPS = 'HKQuantityTypeIdentifierStepCount' as const;
const BODY_MASS = 'HKQuantityTypeIdentifierBodyMass' as const;

const WORKOUT = 'HKWorkoutTypeIdentifier' as const;
const HEART_RATE = 'HKQuantityTypeIdentifierHeartRate' as const;
const ACTIVE_ENERGY = 'HKQuantityTypeIdentifierActiveEnergyBurned' as const;

/** What each switch asks Apple Health for; the same set for asking and for checking. */
const SCOPES = {
  body: { toRead: [STEPS, BODY_MASS], toShare: [BODY_MASS] },
  workouts: { toRead: [WORKOUT, HEART_RATE, ACTIVE_ENERGY] },
} as const;
const scopeOf = (what: HealthAccess = 'body') => SCOPES[what];

/** Health's workout kinds that can come in, as FlexCoach's; a stair stepper and Apple's "Stairs" are both the stairs. */
const ACTIVITY: Partial<Record<WorkoutActivityType, CardioActivity>> = {
  [WorkoutActivityType.running]: 'running',
  [WorkoutActivityType.walking]: 'walking',
  [WorkoutActivityType.hiking]: 'walking',
  [WorkoutActivityType.cycling]: 'cycling',
  [WorkoutActivityType.elliptical]: 'elliptical',
  [WorkoutActivityType.stairClimbing]: 'stairClimbing',
  [WorkoutActivityType.stairs]: 'stairClimbing',
  [WorkoutActivityType.stepTraining]: 'stairClimbing',
  [WorkoutActivityType.rowing]: 'rowing',
  [WorkoutActivityType.crossCountrySkiing]: 'crossCountrySkiing',
  [WorkoutActivityType.handCycling]: 'handCycling',
  [WorkoutActivityType.swimming]: 'swimming',
};
const activityOf = (type: WorkoutActivityType): CardioActivity | null => {
  const a = ACTIVITY[type];
  return a && IMPORTABLE_ACTIVITIES.includes(a) ? a : null;
};

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Apple Health via HealthKit. Works on the simulator's Health app too. */
export const healthService: HealthService = {
  platformName: 'Apple Health',

  isAvailable: async () => {
    try {
      return isHealthDataAvailable();
    } catch {
      return false;
    }
  },

  requestAccess: async what => {
    try {
      return await requestAuthorization(scopeOf(what));
    } catch (err) {
      console.warn('HealthKit authorization failed', err);
      return false;
    }
  },

  // HealthKit never says whether reading was allowed (that would leak
  // health data), but it does say whether the sheet still needs showing.
  // That is the "Authorization not determined" case after a reinstall.
  needsAccessRequest: async what => {
    try {
      return (await getRequestStatusForAuthorization(scopeOf(what))) === AuthorizationRequestStatus.shouldRequest;
    } catch (err) {
      console.warn('HealthKit request status failed', err);
      return false;
    }
  },

  getDailySteps: async days => {
    const todayDate = today();
    const from = startOfDay(fromLocalDate(addDays(todayDate, -(days - 1))));
    const to = new Date();
    try {
      const buckets = await queryStatisticsCollectionForQuantity(STEPS, ['cumulativeSum'], from, { day: 1 }, {
        filter: { date: { startDate: from, endDate: to } },
        unit: 'count',
      });
      const byDate = new Map<string, number>();
      for (const b of buckets) {
        if (!b.startDate) continue;
        byDate.set(toLocalDate(new Date(b.startDate)), Math.round(b.sumQuantity?.quantity ?? 0));
      }
      return Array.from({ length: days }, (_, i) => {
        const date = addDays(todayDate, -(days - 1 - i));
        return { date, steps: byDate.get(date) ?? 0 };
      });
    } catch (err) {
      console.warn('HealthKit steps query failed', err);
      throw err;
    }
  },

  getWeightSamples: async sinceDate => {
    try {
      const samples = await queryQuantitySamples(BODY_MASS, {
        filter: { date: { startDate: startOfDay(fromLocalDate(sinceDate)) } },
        unit: 'kg',
        limit: 0,
        ascending: true,
      });
      return samples.map(s => ({
        externalId: s.uuid,
        date: toLocalDate(new Date(s.startDate)),
        weightKg: s.quantity,
        at: new Date(s.startDate).getTime(),
      }));
    } catch (err) {
      console.warn('HealthKit weight query failed', err);
      return [];
    }
  },

  saveWeight: async (weightKg, at) => {
    try {
      const sample = await saveQuantitySample(BODY_MASS, 'kg', weightKg, at, at);
      return sample?.uuid ?? null;
    } catch (err) {
      console.warn('HealthKit weight save failed', err);
      return null;
    }
  },

  getWorkouts: async since => {
    const found = await queryWorkoutSamples({ filter: { date: { startDate: new Date(since) } }, limit: 0, ascending: false });
    const out: HealthWorkout[] = [];
    for (const w of found) {
      const activity = activityOf(w.workoutActivityType);
      // Only cardio FlexCoach has is read further. Units are asked for, since Health otherwise answers in the user's own (kJ, say).
      const hr = activity ? await w.getStatistic(HEART_RATE, 'count/min').catch(() => undefined) : undefined;
      const energy = activity ? await w.getStatistic(ACTIVE_ENERGY, 'kcal').catch(() => undefined) : undefined;
      const metadata = (w.metadata ?? {}) as Record<string, unknown>;
      const indoor = typeof metadata.HKIndoorWorkout === 'boolean' ? metadata.HKIndoorWorkout : typeof metadata.HKIndoorWorkout === 'number' ? metadata.HKIndoorWorkout === 1 : null;
      out.push({
        externalId: w.uuid,
        activity,
        indoor,
        startedAt: new Date(w.startDate).getTime(),
        endedAt: new Date(w.endDate).getTime(),
        durationSec: w.duration.quantity,
        distanceM: w.totalDistance ? toMetres(w.totalDistance) : null,
        kcal: energy?.sumQuantity?.quantity ?? null,
        avgBpm: hr?.averageQuantity ? hr.averageQuantity.quantity : null,
        maxBpm: hr?.maximumQuantity ? hr.maximumQuantity.quantity : null,
        sourceName: w.sourceRevision.source.name,
        bundleId: w.sourceRevision.source.bundleIdentifier,
        deviceName: w.device?.name ?? null,
        // A Watch tapped on a gym machine (GymKit) stamps how long the machine ran.
        machine: 'HKFitnessMachineDuration' in metadata,
      });
    }
    return out;
  },
};

/** Health gives each total in the unit it was saved in. */
const toMetres = (q: { unit: string; quantity: number }): number =>
  q.unit === 'km' ? q.quantity * 1000 : q.unit === 'mi' ? q.quantity * 1609.344 : q.unit === 'yd' ? q.quantity * 0.9144 : q.unit === 'ft' ? q.quantity * 0.3048 : q.quantity;

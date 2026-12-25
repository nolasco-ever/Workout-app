import { LocalDate } from '../models';
import type { HealthWorkout } from '../engine/healthImport';

export type { HealthWorkout };

/** What a permission sheet asks for: steps and body weight (Home), or workouts (the import, B22-19). Each is turned on by itself. */
export type HealthAccess = 'body' | 'workouts';

export interface DailySteps {
  date: LocalDate;
  steps: number;
}

export interface HealthWeightSample {
  /** Stable id from the health store, used to avoid importing twice. */
  externalId: string;
  date: LocalDate;
  weightKg: number;
  /** Epoch ms of the sample. */
  at: number;
}

/**
 * Platform-neutral view of the phone's health store. iOS is HealthKit,
 * Android is Health Connect. Every call is best-effort: when the store is
 * unavailable or access was declined the reads return empty and the write
 * resolves false, so the app keeps working without it.
 */
export interface HealthService {
  readonly platformName: 'Apple Health' | 'Health Connect' | 'none';
  /** The store exists on this device and is usable. */
  isAvailable(): Promise<boolean>;
  /** Show the system permission sheet for one kind of data. Resolves true when the sheet completed. */
  requestAccess(what?: HealthAccess): Promise<boolean>;
  /**
   * The store has never shown this install its permission sheet, so reads
   * will fail until requestAccess runs again. True after a reinstall of an
   * app whose profile says it is connected. Resolves false on any doubt.
   */
  needsAccessRequest(what?: HealthAccess): Promise<boolean>;
  /** Step totals per day for the last `days` days, oldest first, today last. Rejects if the store can't be read. */
  getDailySteps(days: number): Promise<DailySteps[]>;
  /** Body weight samples on or after `sinceDate`. */
  getWeightSamples(sinceDate: LocalDate): Promise<HealthWeightSample[]>;
  /** Write a weigh-in. Resolves the created sample's id, or null if not written. */
  saveWeight(weightKg: number, at: Date): Promise<string | null>;
  /** Cardio workouts that started on or after `since` (epoch ms). Rejects if the store can't be read. */
  getWorkouts(since: number): Promise<HealthWorkout[]>;
}

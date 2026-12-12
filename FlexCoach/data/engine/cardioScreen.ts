import { DistanceUnit, LoggedSet, WatchMetrics } from '../models';
import { CardioActivity, CardioKind, cardioKind } from '../liveActivity/cardioKind';
import { formatDistance, formatDuration, M_PER_MI } from './units';

/**
 * What the cardio screen shows for an exercise (v1 #10.6, the "Cardio kinds"
 * board): only what a Watch measures, plus time. Distance and pace (speed on
 * a ride) where the Watch measures distance, distance on a swim, heart rate
 * and calories on every kind. Outdoor kinds put the map behind the panel
 * (10.8); the rest show the kind's icon in rings. Machines can have their
 * console scanned on the done screen (10.7).
 */
export type CardioStat = 'distance' | 'pace' | 'speed' | 'heartRate' | 'calories';

/** The kind's glyph, by name; the screen picks the icon. */
export type CardioGlyph = 'run' | 'walk' | 'bike' | 'elliptical' | 'stairs' | 'rower' | 'ski' | 'swim' | 'cardio';

export interface CardioScreenKind {
  stats: CardioStat[];
  behind: 'map' | 'graphic';
  glyph: CardioGlyph;
  scan: boolean;
}

const GLYPH: Record<CardioActivity, CardioGlyph> = {
  running: 'run',
  walking: 'walk',
  cycling: 'bike',
  handCycling: 'bike',
  elliptical: 'elliptical',
  stairClimbing: 'stairs',
  rowing: 'rower',
  crossCountrySkiing: 'ski',
  swimming: 'swim',
  jumpRope: 'cardio',
  mixedCardio: 'cardio',
};

/** Machines with a console to read; jump rope and general cardio have none. */
const MACHINE: CardioActivity[] = ['running', 'walking', 'cycling', 'handCycling', 'elliptical', 'stairClimbing', 'rowing', 'crossCountrySkiing'];

export const screenKindOf = (kind: CardioKind): CardioScreenKind => {
  const ride = kind.activity === 'cycling';
  const stats: CardioStat[] =
    kind.activity === 'swimming' ? ['distance'] : kind.distance ? ['distance', ride ? 'speed' : 'pace'] : [];
  return {
    stats: [...stats, 'heartRate', 'calories'],
    behind: kind.outdoor ? 'map' : 'graphic',
    glyph: GLYPH[kind.activity],
    scan: !kind.outdoor && MACHINE.includes(kind.activity),
  };
};

export const cardioScreenKind = (exerciseId: string): CardioScreenKind => screenKindOf(cardioKind(exerciseId));

const perUnit = (unit: DistanceUnit) => (unit === 'mi' ? M_PER_MI : 1000);

/** Seconds per mile or km, once there is enough distance for it to mean anything (10 m); null before. */
export const paceSecPer = (distanceM: number | null, elapsedSec: number, unit: DistanceUnit): number | null =>
  distanceM && distanceM >= 10 && elapsedSec > 0 ? elapsedSec / (distanceM / perUnit(unit)) : null;

/** Miles or km an hour; null without distance. */
export const speedPerHour = (distanceM: number | null, elapsedSec: number, unit: DistanceUnit): number | null =>
  distanceM && distanceM >= 10 && elapsedSec > 0 ? distanceM / perUnit(unit) / (elapsedSec / 3600) : null;

export interface DoneRow {
  /** Max heart rate rides with the average: the Watch measures both (build 22, B22-17). */
  key: CardioStat | 'maxHeartRate';
  label: string;
  value: string;
  /** Set when the number came from a console scan: it can be edited or removed. */
  scanned?: 'distance' | 'calories' | 'speed';
}

/**
 * The table on the cardio done screen (v1 #10.7, the "Cardio · done" boards):
 * the kind's stats with what was measured, scanned numbers in place of the
 * Watch's, and a scanned average speed even where the kind shows pace. A row
 * with nothing to show is left out.
 */
export const cardioDoneRows = (kind: CardioScreenKind, set: Pick<LoggedSet, 'distanceM' | 'durationSec' | 'scan'>, watch: WatchMetrics | null | undefined, unit: DistanceUnit): DoneRow[] => {
  const rows: DoneRow[] = [];
  const sec = set.durationSec ?? 0;
  const scan = set.scan;
  const speedLabel = unit === 'mi' ? 'mph' : 'km/h';
  const speedRow = (): DoneRow | null => {
    if (scan?.speedMps !== undefined) return { key: 'speed', label: 'Avg speed', value: `${(scan.speedMps * 3600 / (unit === 'mi' ? M_PER_MI : 1000)).toFixed(1)} ${speedLabel}`, scanned: 'speed' };
    const v = speedPerHour(set.distanceM, sec, unit);
    return v === null ? null : { key: 'speed', label: 'Avg speed', value: `${v.toFixed(1)} ${speedLabel}` };
  };
  const stats = kind.stats.includes('speed') || scan?.speedMps === undefined ? kind.stats : [...kind.stats, 'speed' as const];
  for (const stat of stats) {
    switch (stat) {
      case 'distance':
        if (set.distanceM) rows.push({ key: stat, label: 'Distance', value: formatDistance(set.distanceM, unit), ...(scan?.distanceM !== undefined ? { scanned: 'distance' as const } : {}) });
        break;
      case 'pace': {
        const p = paceSecPer(set.distanceM, sec, unit);
        if (p !== null) rows.push({ key: stat, label: 'Pace', value: `${formatDuration(p)} per ${unit}` });
        break;
      }
      case 'speed': {
        const r = speedRow();
        if (r) rows.push(r);
        break;
      }
      case 'heartRate':
        if (watch?.avgBpm) rows.push({ key: stat, label: 'Avg heart rate', value: `${watch.avgBpm} bpm` });
        if (watch?.maxBpm) rows.push({ key: 'maxHeartRate', label: 'Max heart rate', value: `${watch.maxBpm} bpm` });
        break;
      case 'calories':
        if (scan?.kcal !== undefined) rows.push({ key: stat, label: 'Calories', value: `${scan.kcal} kcal`, scanned: 'calories' });
        else if (watch?.kcal) rows.push({ key: stat, label: 'Calories', value: `${watch.kcal} kcal` });
        break;
    }
  }
  return rows;
};

/**
 * How the cardio screen is arranged for the window it has (build 23, B23-4,
 * the "B23-4 · Cardio screen on the iPhone Duo" boards). `phone`: every phone
 * and a folding phone closed, one column at full width. `upright`: the
 * inner display held upright, the phone layout larger. `tent`: closed and
 * on its side, rings left and panel right. `sideways`: the inner display on
 * its side (flat or as a book), two pages split at the crease. `flex`: half
 * folded and standing, watched above the fold and tapped below it.
 */
export type CardioArrangement =
  | { kind: 'phone' }
  | { kind: 'upright' }
  | { kind: 'tent' }
  | { kind: 'sideways'; split: number; gap: number }
  | { kind: 'flex'; split: number; gap: number };

/** Wider than this is the inner display on its side or a tablet; narrower on its side is a closed folding phone. */
export const CARDIO_SIDEWAYS_MIN = 700;
/** Upright and at least this wide is the inner display (669 pt) or a tablet. */
export const CARDIO_UPRIGHT_MIN = 560;
/** The gap left at the window's middle when no fold is reported (Android, tablets). */
export const CARDIO_SPLIT_GAP = 40;

export interface CardioWindow {
  width: number;
  height: number;
  foldable: boolean;
  /** The fold's band in window points, flat or folded; null when none is reported. */
  fold: { axis: 'vertical' | 'horizontal'; x: number; y: number; width: number; height: number } | null;
  /** Half folded with the hinge flat, standing like a laptop. */
  tabletop: boolean;
}

export const cardioArrangement = (w: CardioWindow): CardioArrangement => {
  const landscape = w.width > w.height;
  if (w.tabletop && w.fold?.axis === 'horizontal') return { kind: 'flex', split: w.fold.y, gap: w.fold.height };
  if (landscape && w.width >= CARDIO_SIDEWAYS_MIN) {
    // A reported crease near the middle is where the pages part; otherwise the window's middle.
    const f = w.fold;
    if (f && f.axis === 'vertical' && f.x > w.width * 0.3 && f.x < w.width * 0.7) return { kind: 'sideways', split: f.x, gap: f.width };
    return { kind: 'sideways', split: w.width / 2 - CARDIO_SPLIT_GAP / 2, gap: CARDIO_SPLIT_GAP };
  }
  if (landscape && w.foldable) return { kind: 'tent' };
  if (!landscape && w.width >= CARDIO_UPRIGHT_MIN) return { kind: 'upright' };
  return { kind: 'phone' };
};

/** The rings are drawn 340 pt across; this fits them into the room between the header and the panel, never larger than `max`. */
export const RINGS_SIZE = 340;
export const ringsScale = (room: number, max = 1, min = 0.55): number => Math.max(min, Math.min(max, room / RINGS_SIZE));

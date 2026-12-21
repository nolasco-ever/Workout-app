import { goalLine } from './cardioGoal';
import { WeightUnit } from '../models';
import { ExerciseProgression, targetRepsLabel, targetWeightRange } from './progression';
import { formatDistance, formatDuration, formatWeight } from './units';

/** "55 lb" or "25–35 lb" for a target's working weights. */
export const weightSpan = (p: ExerciseProgression['target'], unit: WeightUnit): string | null => {
  const range = targetWeightRange(p);
  if (!range) return null;
  return range.min === range.max ? formatWeight(range.max, unit) : `${formatWeight(range.min, unit).replace(` ${unit}`, '')}–${formatWeight(range.max, unit)}`;
};

/** "3 × 8–12 reps @ 70 lb", "0:45", "2.5 mi in 20:00": a target in one line. */
const targetLine = (t: ExerciseProgression['target'], measurement: ExerciseProgression['measurement'], unit: WeightUnit): string => {
  if (measurement === 'time') return formatDuration(t.durationSec);
  if (measurement === 'distance_time') {
    // A goal says itself (B23-2); the review has no exercise id to tell a ride, so pace stays pace.
    if (t.goal && t.goal.by.length) return goalLine(t.goal, unit === 'kg' ? 'km' : 'mi') ?? '—';
    const distance = t.distanceM !== null ? formatDistance(t.distanceM, unit === 'kg' ? 'km' : 'mi') : null;
    const time = t.durationSec !== null ? formatDuration(t.durationSec) : null;
    return distance && time ? `${distance} in ${time}` : distance ?? time ?? '—';
  }
  const weight = weightSpan(t, unit);
  return `${t.sets} × ${targetRepsLabel(t)} reps${weight ? ` @ ${weight}` : ''}`;
};

/** The lowest reps a target asks of any set. */
const fewestReps = (t: ExerciseProgression['target']): number => Math.min(...(t.perSet?.map(g => g.reps ?? 0) ?? [t.reps ?? 0]));

/** The chip on a cycle review row: how the cycle went against the target. */
export const verdictLabel = (verdict: ExerciseProgression['verdict']): string | null => (verdict === 'beat' ? 'Beat' : verdict === 'hit' ? 'Hit' : verdict === 'missed' ? 'Missed' : null);

/**
 * What changed for one exercise going into the next cycle, and why, for
 * the cycle review: the new target, the one it replaces (null the first
 * time), what was actually done against it (null when nothing was), and
 * the cause in one short sentence.
 */
export const describeProgression = (p: ExerciseProgression, unit: WeightUnit): { next: string; previous: string | null; did: string | null; reason: string } => {
  const sessionsWord = `${p.sessions} session${p.sessions === 1 ? '' : 's'}`;
  const next = targetLine(p.target, p.measurement, unit);
  const previous = p.from ? targetLine(p.from, p.measurement, unit) : null;
  const did = p.did && p.sessions > 0 ? targetLine(p.did, p.measurement, unit) : null;
  const missed = `${p.sessions - p.hits} of ${sessionsWord}`;
  const hit = `${p.hits} of ${sessionsWord}`;

  const reason = (() => {
    if (p.change === 'start') return 'First cycle for this exercise';
    if (p.sessions === 0) return 'Not trained last cycle';
    if (p.measurement === 'time') {
      const held = formatDuration(p.from?.durationSec ?? p.target.durationSec);
      return p.change === 'increase' ? `You held ${held} every time in ${hit}` : p.change === 'drop' ? `You fell short of ${held} in ${missed}` : 'Same target as last cycle';
    }
    // Cardio goals (B23-2): a hit grows the part the user picked; a miss holds; nothing picked holds too.
    if (p.measurement === 'distance_time') {
      if (p.change === 'increase') return `You hit your goal in ${hit}, so it grows`;
      if (p.verdict === 'missed') return `Missed your goal in ${missed}, so it stays`;
      if (p.verdict === 'hit') return 'Goal hit. Pick a part to grow on the exercise to make it progress';
      return 'Same goal as last cycle';
    }
    const reps = p.from ? targetRepsLabel(p.from) : targetRepsLabel(p.target);
    // Say just what was missed (owner, 2026-11-07): the reps, the weight, or both.
    if (p.verdict === 'missed' && (p.change === 'hold' || p.change === 'drop')) {
      const what = p.missed?.weight && p.missed.reps ? 'rep and weight' : p.missed?.weight ? 'weight' : 'rep';
      return `Missed your ${what} target in ${missed}`;
    }
    switch (p.change) {
      case 'increase':
        // Went heavier for fewer reps (build 22): reps build back up at the new weight.
        if (p.from && p.did && fewestReps(p.did) < fewestReps(p.from)) return 'You went heavier, so reps build up from there';
        return `You hit ${reps} reps on every set in ${hit}`;
      case 'climb':
        return `You hit every rep in ${hit}`;
      case 'drop':
        return `You missed the reps in ${missed}`;
      case 'hold':
        // A near miss: within a rep or two, so the target stays.
        return p.verdict === 'missed' ? `A rep or two short in ${missed}: same target again` : 'Same target as last cycle';
      default:
        return 'Same target as last cycle';
    }
  })();

  return { next, previous, did, reason };
};

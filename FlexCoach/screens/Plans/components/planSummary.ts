import { goalLine, isRide, planGoal } from '../../../data/engine/cardioGoal';
import { MuscleGroup, Plan, ScheduleDay, WorkoutExercise } from '../../../data/models';
import { getCatalogExercise } from '../../../data/catalog/exerciseCatalog';
import { formatDuration, formatWeight } from '../../../data/engine/units';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const workoutName = (plan: Plan, id: string | null): string => (id ? plan.workouts.find(w => w.id === id)?.name ?? 'Untitled' : 'Rest');

/** A day's items by name, "Lower Body, Treadmill Running"; null for a rest day. */
export const dayNames = (plan: Plan, day: ScheduleDay): string | null => (day.length ? day.map(id => workoutName(plan, id)).join(', ') : null);

/**
 * The schedule as rows for a two-column card: the day on the left, what
 * happens on it on the right. Weekly plans list the seven weekdays from
 * the cycle's start day; rotations list each slot as "Day n".
 */
export const scheduleRows = (plan: Plan): { day: string; items: string[] }[] => {
  const s = plan.schedule;
  const names = (day: ScheduleDay) => day.map(id => workoutName(plan, id));
  if (s.mode === 'rotation') return s.slots.map((day, i) => ({ day: `Day ${i + 1}`, items: names(day) }));
  return Array.from({ length: 7 }, (_, i) => {
    const weekday = (s.startWeekday + i) % 7;
    return { day: DAY[weekday], items: names(s.weekdays[weekday]) };
  });
};

export const describeSchedule = (plan: Plan): string => {
  const s = plan.schedule;
  if (s.mode === 'rotation') {
    if (s.slots.length === 0) return 'No schedule yet';
    const seq = s.slots.map(day => dayNames(plan, day) ?? 'Rest').join(' · ');
    return `${seq}${s.passesPerCycle > 1 ? ` · ${s.passesPerCycle}× per cycle` : ''}`;
  }
  const days = s.weekdays.map((day, i) => (day.length ? `${DAY[i]} ${dayNames(plan, day)}` : null)).filter(Boolean);
  if (days.length === 0) return 'No schedule yet';
  return `${days.join(', ')} · ${s.weeksPerCycle}-week cycle${s.weeksPerCycle > 1 ? 's' : ''}`;
};

/** The schedule in a few words for a list row: "7-day cycle", "2-week cycle". The day-by-day account is describeSchedule. */
export const describeCycle = (plan: Plan): string => {
  const s = plan.schedule;
  if (s.mode === 'rotation') return s.slots.length === 0 ? 'No schedule yet' : `${s.slots.length * s.passesPerCycle}-day cycle`;
  if (!s.weekdays.some(day => day.length > 0)) return 'No schedule yet';
  return `${s.weeksPerCycle}-week cycle`;
};

export const cycleLengthDays = (plan: Plan): number =>
  plan.schedule.mode === 'rotation' ? plan.schedule.slots.length * plan.schedule.passesPerCycle : 7 * plan.schedule.weeksPerCycle;

/** Primary and secondary muscles hit anywhere in the plan. */
export const muscleCoverage = (plan: Plan): { primary: MuscleGroup[]; secondary: MuscleGroup[] } => {
  const primary = new Set<MuscleGroup>();
  const secondary = new Set<MuscleGroup>();
  for (const w of plan.workouts) {
    for (const e of w.exercises) {
      const ex = getCatalogExercise(e.exerciseId);
      ex?.primaryMuscles.forEach(m => primary.add(m));
      ex?.secondaryMuscles.forEach(m => secondary.add(m));
    }
  }
  return { primary: [...primary], secondary: [...secondary].filter(m => !primary.has(m)) };
};

export const GOAL_LABEL = { strength: 'Strength', hypertrophy: 'Build muscle', endurance: 'Endurance' } as const;

/** One line for an exercise prescription, e.g. "3 × 8–12 @ 50 lb". */
export const describeEntry = (e: WorkoutExercise, unit: 'kg' | 'lb', dist: 'km' | 'mi'): string => {
  const w = e.startingWeightKg !== null ? ` @ ${formatWeight(e.startingWeightKg, unit)}` : '';
  switch (e.measurement) {
    case 'weight_reps':
      return `${e.sets} × ${e.repRangeMin}–${e.repRangeMax}${w}`;
    case 'reps':
      return `${e.sets} × ${e.repRangeMin}–${e.repRangeMax}${e.startingWeightKg ? ` +${formatWeight(e.startingWeightKg, unit)}` : ' bodyweight'}`;
    case 'time':
      return `${e.sets} × ${formatDuration(e.startingDurationSec)}${w}`;
    case 'distance_time':
      // The goal in one line (B23-2): "3.00 mi in 36:00 (12:00 per mi)", or "No goal".
      return goalLine(planGoal(e), dist, isRide(e.exerciseId)) ?? 'No goal';
  }
};

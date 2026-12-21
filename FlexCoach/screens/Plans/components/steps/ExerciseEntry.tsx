import React, { useState } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { KeyboardAvoiding } from '../../../../components/layout/KeyboardAvoiding';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../../../data/auth/AuthProvider';
import { WorkoutExercise, wantsWarmup } from '../../../../data/models';
import { fromDisplayWeight, parseNumber, toDisplayWeight } from '../../../../data/engine/units';
import { getCatalogExercise } from '../../../../data/catalog/exerciseCatalog';
import { CustomText } from '../../../../components/text/customText';
import { SurfaceCard } from '../../../../components/cards/SurfaceCard';
import { TextField } from '../../../../components/inputs/TextField';
import { Stepper } from '../../../../components/inputs/Stepper';
import { SwitchRow } from '../../../../components/inputs/SwitchRow';
import { DurationField } from '../../../../components/inputs/DurationInput';
import { PrimaryButton } from '../../../../components/buttons/PrimaryButton';
import { MuscleMap } from '../../../../components/anatomy/MuscleMap';
import { CardioGoalCards } from './CardioGoalCards';
import { GoalDraft, draftFromGoal, goalFromDraft, isRide, planGoal, resolveGoal, sameGoal } from '../../../../data/engine/cardioGoal';
import { cardioScreenKind } from '../../../../data/engine/cardioScreen';
import { CardioGoalPart } from '../../../../data/models';
import { Icon } from '../../../../components/icons/Icon';
import { generalIcons } from '../../../../components/icons/icon-library';
import { useTheme } from '../../../../theme';
import { StepRoot } from '../StepRoot';
import { PlansStackParams } from '../../routes';
import { usePlanEditor } from '../../PlanEditorContext';

const str = (n: number | null) => (n === null ? '' : String(n));

/** The exercise's prescription and starting point: a sheet on a phone, a column of the plan workspace on a wide window. */
export const ExerciseEntry = ({ workoutId, entryId, embedded = false, onDone }: { workoutId: string; entryId: string; embedded?: boolean; /** After Save when embedded: the column closes. */ onDone?: () => void }) => {
  const navigation = useNavigation<NativeStackNavigationProp<PlansStackParams>>();
  const params = { workoutId, entryId };
  const { colors, spacing } = useTheme();
  const { profile } = useAuth();
  const { draft, update } = usePlanEditor();
  const unit = profile?.weightUnit ?? 'lb';
  const dist = profile?.distanceUnit ?? 'mi';

  const initial = draft?.workouts.find(w => w.id === params.workoutId)?.exercises.find(e => e.id === params.entryId);
  const [entry, setEntry] = useState<WorkoutExercise | undefined>(initial);
  const [weight, setWeight] = useState(str(toDisplayWeight(initial?.startingWeightKg ?? null, unit)));
  const [increment, setIncrement] = useState(str(toDisplayWeight(initial?.progression.weightIncrementKg ?? null, unit)));
  const [duration, setDuration] = useState(str(initial?.startingDurationSec ?? null));
  // Cardio's goal (B23-2): its own fields, turned into a goal on Save.
  const ride = !!initial && isRide(initial.exerciseId);
  const timeOnly = !!initial && initial.measurement === 'distance_time' && !cardioScreenKind(initial.exerciseId).stats.includes('distance');
  const [goalDraft, setGoalDraft] = useState<GoalDraft>(() => draftFromGoal(planGoal(initial ?? { startingDistanceM: null, startingDurationSec: null }), dist, ride));
  const [goalErrors, setGoalErrors] = useState<Partial<Record<CardioGoalPart | 'step', string>>>({});

  if (!draft || !entry) return null;
  const catalog = getCatalogExercise(entry.exerciseId);
  const weighted = entry.measurement === 'weight_reps' || entry.measurement === 'reps' || entry.measurement === 'time';
  const repBased = entry.measurement === 'weight_reps' || entry.measurement === 'reps';
  // A timed hold or cardio is one effort: no set count, no rest between sets.
  const timed = entry.measurement === 'time' || entry.measurement === 'distance_time';

  const save = () => {
    if (entry.measurement === 'distance_time') return saveCardio();
    const next: WorkoutExercise = {
      ...entry,
      sets: timed ? 1 : entry.sets,
      startingWeightKg: weighted ? fromDisplayWeight(parseNumber(weight), unit) : null,
      startingDurationSec: entry.measurement === 'time' ? parseNumber(duration) : null,
      startingDistanceM: null,
      progression: { ...entry.progression, weightIncrementKg: fromDisplayWeight(parseNumber(increment), unit) ?? entry.progression.weightIncrementKg },
    };
    update(p => ({
      ...p,
      workouts: p.workouts.map(w => (w.id === params.workoutId ? { ...w, exercises: w.exercises.map(e => (e.id === next.id ? next : e)) } : w)),
    }));
    if (embedded) onDone?.();
    else navigation.goBack();
  };

  /** A cardio exercise saves its goal; only a changed one is stamped, so opening and saving the sheet doesn't reset its growth. */
  const saveCardio = () => {
    const { goal, errors } = goalFromDraft(goalDraft, dist, ride);
    setGoalErrors(errors);
    if (Object.keys(errors).length > 0) return;
    const before = planGoal(entry);
    const g = resolveGoal(goal);
    const { cardioGoal: _old, ...rest } = entry;
    const keep = sameGoal(goal, before) ? entry.cardioGoal : { ...goal, setAt: Date.now() };
    const next: WorkoutExercise = {
      ...rest,
      sets: 1,
      // Kept in step for whatever still reads the plain time and distance.
      startingDurationSec: g.durationSec,
      startingDistanceM: g.distanceM,
      ...(keep ? { cardioGoal: keep } : {}),
    };
    update(p => ({
      ...p,
      workouts: p.workouts.map(w => (w.id === params.workoutId ? { ...w, exercises: w.exercises.map(e => (e.id === next.id ? next : e)) } : w)),
    }));
    if (embedded) onDone?.();
    else navigation.goBack();
  };

  return (
    <StepRoot embedded={embedded}>
      <KeyboardAvoiding>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg}} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            {catalog && <MuscleMap primary={catalog.primaryMuscles} secondary={catalog.secondaryMuscles} height={80} views="auto" />}
            <View style={{ flex: 1 }}>
              {/* How to do it sits next to the name, not on the workout's rows, which were too crowded (build 23 feedback). */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                {embedded ? (
                  <CustomText variant="caption" color={colors.inkMuted} style={{ flexShrink: 1 }}>{catalog?.primaryMuscles.join(', ')}</CustomText>
                ) : (
                  <CustomText variant="title" style={{ flexShrink: 1 }}>{entry.exerciseName}</CustomText>
                )}
                {catalog && (
                  <TouchableOpacity onPress={() => navigation.navigate('ExerciseDetailScreen', { exerciseId: entry.exerciseId, knownAs: entry.exerciseName })} hitSlop={8} accessibilityRole="button" accessibilityLabel={`How to do ${entry.exerciseName}`} style={{ padding: spacing.xs }}>
                    <Icon icon={generalIcons.info} size={22} color={colors.inkMuted} />
                  </TouchableOpacity>
                )}
              </View>
              {!embedded && <CustomText variant="caption" color={colors.inkMuted}>{catalog?.primaryMuscles.join(', ')}</CustomText>}
            </View>
          </View>

          {!timed && (
          <SurfaceCard>
            <CustomText variant="heading" style={{ marginBottom: spacing.xs }}>Prescription</CustomText>
            <Stepper label="Sets" value={entry.sets} min={1} max={10} onChange={sets => setEntry({ ...entry, sets })} />
            {repBased && (
              <>
                <Stepper label="Reps, low end" value={entry.repRangeMin ?? 8} min={1} max={entry.repRangeMax ?? 30} onChange={v => setEntry({ ...entry, repRangeMin: v })} />
                <Stepper label="Reps, top end" value={entry.repRangeMax ?? 12} min={entry.repRangeMin ?? 1} max={50} onChange={v => setEntry({ ...entry, repRangeMax: v })} />
              </>
            )}
            <Stepper label="Rest between sets" value={entry.restSec} min={0} max={600} step={15} format={v => `${v}s`} onChange={restSec => setEntry({ ...entry, restSec })} />
          </SurfaceCard>
          )}

          {entry.measurement === 'distance_time' ? (
            <CardioGoalCards draft={goalDraft} onChange={d => { setGoalDraft(d); if (Object.keys(goalErrors).length) setGoalErrors(goalFromDraft(d, dist, ride).errors); }} unit={dist} ride={ride} timeOnly={timeOnly} errors={goalErrors} />
          ) : (
          <SurfaceCard style={{ gap: spacing.md }}>
            <CustomText variant="heading">Starting point</CustomText>
            {weighted && (
              <TextField
                id="entry-weight"
                label={entry.measurement === 'reps' ? 'Added weight (optional)' : 'Starting weight'}
                placeholder={entry.measurement === 'reps' ? 'Bodyweight' : 'Leave blank to enter on the day'}
                value={weight}
                onChangeText={setWeight}
                keyboardType="decimal-pad"
                suffix={unit}
              />
            )}
            {entry.measurement === 'time' && (
              <DurationField id="entry-duration" label="Target time (optional)" seconds={duration} onChange={setDuration} />
            )}
            {repBased && (
              <TextField
                id="entry-increment"
                label="Weight jump when you hit the top of the range"
                value={increment}
                onChangeText={setIncrement}
                keyboardType="decimal-pad"
                suffix={unit}
                hint="Small for dumbbells and isolation work, bigger for squats and deadlifts."
              />
            )}
          </SurfaceCard>
          )}

          {entry.measurement === 'weight_reps' && (
            <SurfaceCard style={{ padding: 0 }}>
              <SwitchRow
                title="Warm-up sets"
                description="Lighter sets before the first working set, scaled from its weight. They don't count toward volume or records."
                value={wantsWarmup(entry)}
                onChange={warmup => setEntry({ ...entry, warmup })}
              />
            </SurfaceCard>
          )}
        </ScrollView>
        <View style={{ padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.line }}>
          <PrimaryButton label="Save" onPress={save} />
        </View>
      </KeyboardAvoiding>
    </StepRoot>
  );
};

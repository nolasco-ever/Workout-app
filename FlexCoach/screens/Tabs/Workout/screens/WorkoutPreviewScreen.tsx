import React, { useEffect, useState } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from '../../../../components/layout/SafeAreaView';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../../../data/auth/AuthProvider';
import { Exercise, Session, SetTarget, WorkoutExercise, wantsWarmup } from '../../../../data/models';
import { findWorkout } from '../../../../data/engine/schedule';
import { goalFor, targetRepsLabel, targetWeightRange, targetsForCycle, warmupRamp } from '../../../../data/engine/progression';
import { formatDuration, formatWeight } from '../../../../data/engine/units';
import { getCatalogExercise } from '../../../../data/catalog/exerciseCatalog';
import { today } from '../../../../data/engine/dates';
import { sessionRepository } from '../../../../data/repositories/sessionRepository';
import { startWorkoutNow } from '../../../../data/services/workoutService';
import { replacementTarget } from '../../../../data/engine/sessionExtras';
import { isCardioItem } from '../../../../data/engine/planItems';
import { goalLine, isRide, legacyGoal } from '../../../../data/engine/cardioGoal';
import { newId } from '../../../../data/engine/ids';
import { subscribeSwap } from '../components/swapChannel';
import { CustomText } from '../../../../components/text/customText';
import { Icon } from '../../../../components/icons/Icon';
import { MuscleMap } from '../../../../components/anatomy/MuscleMap';
import { generalIcons } from '../../../../components/icons/icon-library';
import { useComfortableColumn } from '../../../../components/layout/useComfortableColumn';
import { useTheme } from '../../../../theme';
import { AppStackParams } from '../../../../appNavigators/AppStack';
import { useTabScrollInset } from '../../../../navigation/useTabBarInset';
import { SurfaceCard as Card } from '../../../../components/cards/SurfaceCard';
import { PrimaryButton } from '../../../../components/buttons/PrimaryButton';
import { askNotToday } from '../components/notToday';

/** "3 × 8–12 @ 25–35 lb" when the sets differ, "3 × 12 @ 55 lb" when they don't. */
const weightLabel = (t: SetTarget, unit: 'kg' | 'lb'): string => {
  const range = targetWeightRange(t);
  if (!range) return formatWeight(null, unit);
  return range.min === range.max ? formatWeight(range.max, unit) : `${formatWeight(range.min, unit).replace(` ${unit}`, '')}–${formatWeight(range.max, unit)}`;
};

const describeTarget = (entry: WorkoutExercise, t: SetTarget, unit: 'kg' | 'lb', dist: 'km' | 'mi'): string => {
  switch (entry.measurement) {
    case 'weight_reps': {
      const first = goalFor(t, 0).weightKg;
      const warmups = wantsWarmup(entry) && first ? warmupRamp(first).length : 0;
      return `${t.sets} × ${targetRepsLabel(t)} @ ${weightLabel(t, unit)}${warmups ? ` · ${warmups} warm-up${warmups === 1 ? '' : 's'}` : ''}`;
    }
    case 'reps':
      return `${t.sets} × ${targetRepsLabel(t)}${targetWeightRange(t)?.max ? ` +${weightLabel(t, unit)}` : ''}`;
    case 'time':
      return `${t.sets} × ${formatDuration(t.durationSec)}`;
    case 'distance_time':
      // The cycle's goal in one line (B23-2); a target from before goals reads its time and distance as one.
      return goalLine(t.goal ?? legacyGoal(t.distanceM, t.durationSec), dist, isRide(entry.exerciseId)) ?? 'No goal';
  }
};

export const WorkoutPreviewScreen = () => {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParams>>();
  const { params } = useRoute<RouteProp<AppStackParams, 'WorkoutPreviewScreen'>>();
  const { plan, cycle, occurrence } = params;
  const { colors, spacing } = useTheme();
  const column = useComfortableColumn();
  const bottomInset = useTabScrollInset();
  const { uid, profile } = useAuth();
  const unit = profile?.weightUnit ?? 'lb';
  const workout = findWorkout(plan, occurrence.workoutId);
  const [targets, setTargets] = useState<Record<string, SetTarget>>({});
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<Session[]>([]);
  // A cardio item can be swapped for another cardio exercise for today only; the plan stays as it is (build 22, B22-21).
  const [swapped, setSwapped] = useState<Exercise | null>(null);
  const swapEntry = workout && isCardioItem(workout) ? workout.exercises[0] ?? null : null;

  useEffect(
    () =>
      subscribeSwap((entryId, picked) => {
        if (!swapEntry || entryId !== swapEntry.id) return;
        setSwapped(picked.id === swapEntry.exerciseId ? null : picked);
      }),
    [swapEntry],
  );
  // The title follows the swap: a cardio item is named after its one exercise.
  useEffect(() => {
    navigation.setOptions({ title: swapped?.name ?? occurrence.workoutName ?? 'Workout' });
  }, [navigation, swapped, occurrence.workoutName]);

  useEffect(() => {
    if (!uid || !workout) return;
    let cancelled = false;
    sessionRepository.listCompleted(uid).then(history => {
      if (cancelled) return;
      setHistory(history);
      const next: Record<string, SetTarget> = {};
      for (const [id, p] of targetsForCycle(plan, cycle, history, unit)) next[id] = p.target;
      setTargets(next);
    });
    return () => {
      cancelled = true;
    };
  }, [uid, workout, unit, plan, cycle]);

  if (!workout) return null;
  const dist = profile?.distanceUnit ?? 'mi';
  const todayDate = today();
  // A skipped workout up to today can still be done while its cycle's review isn't out (build 22 feedback).
  const reportOut = !!cycle.reportReviewedAt || (!!cycle.reportReadyAt && cycle.reportReadyAt <= Date.now());
  const reviving = occurrence.status === 'skipped' && occurrence.date <= todayDate && cycle.status === 'active' && !reportOut;
  const canStart = occurrence.status === 'scheduled' || reviving;
  // Today's workout can be moved or skipped from here too, with the same prompt as Home (build 22 feedback).
  const canDefer = canStart && occurrence.date === todayDate;
  const notToday = () =>
    uid &&
    askNotToday(uid, plan, cycle, todayDate, profile, fn => {
      setBusy(true);
      fn()
        .then(() => navigation.goBack())
        .catch(err => console.warn(err))
        .finally(() => setBusy(false));
    });
  const startLabel = occurrence.date === todayDate ? 'Start workout' : occurrence.date > todayDate ? 'Do this workout today' : 'Do it today';

  const openTutorial = (entry: WorkoutExercise) =>
    navigation.navigate('ExerciseDetailScreen', entry.id === swapEntry?.id && swapped ? { exerciseId: swapped.id } : { exerciseId: entry.exerciseId, knownAs: entry.exerciseName });
  // The same picker a swap mid-workout opens, offering cardio only.
  const openSwap = () =>
    swapEntry &&
    navigation.navigate('ExercisePickerScreen', { mode: 'swap', sessionExerciseId: swapEntry.id, exerciseId: swapped?.id ?? swapEntry.exerciseId, excludeIds: [swapped?.id ?? swapEntry.exerciseId], kind: 'cardio' });
  const swappedTarget = (entry: WorkoutExercise, picked: Exercise): SetTarget | null => {
    const current = targets[entry.id];
    if (!current) return null;
    return replacementTarget(picked, { measurement: entry.measurement, order: entry.order, target: current, workoutExerciseId: entry.id }, entry, plan, history, { id: '' }, unit, newId).target;
  };

  return (
    <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: colors.ground }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[{ padding: spacing.lg, gap: spacing.md, paddingBottom: canStart ? spacing.lg : spacing.xl + bottomInset}, column]}>
        <CustomText variant="caption" color={colors.inkMuted}>
          Targets hold for the whole cycle and move at the cycle review. You can change them as you go.
        </CustomText>
        <Card style={{ padding: 0 }}>
          {[...workout.exercises]
            .sort((a, b) => a.order - b.order)
            .map((entry, i) => {
              const stand = entry.id === swapEntry?.id ? swapped : null;
              const ex = stand ?? getCatalogExercise(entry.exerciseId);
              const name = stand?.name ?? entry.exerciseName;
              const t = stand ? swappedTarget(entry, stand) : targets[entry.id];
              const shown = stand ? { ...entry, measurement: stand.measurement } : entry;
              return (
                <TouchableOpacity
                  key={entry.id}
                  onPress={() => openTutorial(entry)}
                  disabled={!ex}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={`How to do ${name}`}
                  style={{ flexDirection: 'row', alignItems: 'center', padding: spacing.lg, gap: spacing.md, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}
                >
                  {ex && <MuscleMap primary={ex.primaryMuscles} secondary={ex.secondaryMuscles} height={56} views="auto" />}
                  <View style={{ flex: 1 }}>
                    <CustomText variant="bodyStrong">{name}</CustomText>
                    <CustomText variant="caption" color={colors.inkMuted}>
                      {ex?.primaryMuscles.join(', ')}
                    </CustomText>
                    <CustomText variant="label" color={colors.inkMuted} style={{ marginTop: spacing.xs }}>
                      {t ? describeTarget(shown, t, unit, dist) : shown.measurement === 'distance_time' ? 'Cardio' : `${entry.sets} sets`}
                    </CustomText>
                    {stand && (
                      <CustomText variant="caption" color={colors.inkMuted} style={{ marginTop: spacing.xs }}>
                        In place of {entry.exerciseName} for this workout
                      </CustomText>
                    )}
                  </View>
                  <Icon icon={generalIcons.info} color={colors.inkMuted} size={22} />
                </TouchableOpacity>
              );
            })}
        </Card>
      </ScrollView>
      {canStart && (
        <View style={{ padding: spacing.lg, paddingBottom: spacing.lg + bottomInset, gap: spacing.sm }}>
          {(occurrence.date > todayDate || (reviving && occurrence.date < todayDate)) && (
            <CustomText variant="caption" color={colors.inkMuted} centered>
              This moves to today. Everything else stays where it is.
            </CustomText>
          )}
          <PrimaryButton
            label={startLabel}
            icon={generalIcons.play}
            busy={busy}
            onPress={async () => {
              if (!uid) return;
              setBusy(true);
              try {
                const { session, cycle: updated } = await startWorkoutNow(uid, plan, cycle, occurrence, profile?.weightUnit ?? 'lb', swapEntry && swapped ? { entryId: swapEntry.id, exercise: swapped } : undefined);
                // The session takes the preview's place, so back from the workout lands on the Workout home.
                navigation.replace('SessionScreen', { plan, cycle: updated, session });
              } finally {
                setBusy(false);
              }
            }}
          />
          {swapEntry && <PrimaryButton label="Swap" variant="quiet" disabled={busy} onPress={openSwap} />}
          {canDefer && <PrimaryButton label="Not today" variant="quiet" disabled={busy} onPress={notToday} />}
        </View>
      )}
    </SafeAreaView>
  );
};

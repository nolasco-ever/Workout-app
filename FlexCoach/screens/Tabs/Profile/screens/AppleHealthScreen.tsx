import React, { useEffect, useState } from 'react';
import { Alert, Platform, ScrollView } from 'react-native';
import { useAuth } from '../../../../data/auth/AuthProvider';
import { healthService } from '../../../../data/health';
import { connectHealth, disconnectHealth } from '../../../../data/services/healthSync';
import { lookAgain, setWorkoutImport } from '../../../../data/services/healthImportService';
import { healthWhenLong } from '../../../../data/engine/healthImport';
import { CustomText } from '../../../../components/text/customText';
import { SurfaceCard } from '../../../../components/cards/SurfaceCard';
import { SwitchRow } from '../../../../components/inputs/SwitchRow';
import { Row } from '../../../../components/list-items/Row';
import { useComfortableColumn } from '../../../../components/layout/useComfortableColumn';
import { useTheme } from '../../../../theme';

/**
 * Profile › Apple Health (B22-19, boards B24HealthSettings): steps and
 * weight, and importing workouts, each switched by itself (owner,
 * 2026-12-24). Turning one on the first time shows iOS's permission sheet
 * for just what it needs; turning it off stops FlexCoach reading, while
 * iOS keeps the permission until it's changed in the Health app.
 * Workout import is iPhone only for now.
 */
export const AppleHealthScreen = () => {
  const { colors, spacing } = useTheme();
  const column = useComfortableColumn();
  const { uid, profile } = useAuth();
  const [available, setAvailable] = useState<boolean | null>(null);
  // What was tapped, shown before the profile catches up with the save.
  const [steps, setSteps] = useState(!!profile?.healthConnectedAt);
  const [workouts, setWorkouts] = useState(!!profile?.healthWorkouts?.on);
  const [busy, setBusy] = useState(false);
  const workoutsOffered = Platform.OS === 'ios';
  const name = healthService.platformName;

  useEffect(() => {
    healthService.isAvailable().then(setAvailable);
  }, []);
  useEffect(() => setSteps(!!profile?.healthConnectedAt), [profile?.healthConnectedAt]);
  useEffect(() => setWorkouts(!!profile?.healthWorkouts?.on), [profile?.healthWorkouts?.on]);

  const failed = () => Alert.alert('Something went wrong', 'That change was not saved. Try again.');

  const toggleSteps = async (on: boolean) => {
    if (!uid) return;
    setSteps(on);
    try {
      const ok = on ? await connectHealth(uid) : (await disconnectHealth(uid), true);
      if (!ok) setSteps(!on);
    } catch (err) {
      console.warn(err);
      setSteps(!on);
      failed();
    }
  };

  const toggleWorkouts = async (on: boolean) => {
    if (!uid) return;
    setWorkouts(on);
    try {
      if (!(await setWorkoutImport(uid, profile, on))) setWorkouts(!on);
    } catch (err) {
      console.warn(err);
      setWorkouts(!on);
      failed();
    }
  };

  const again = async () => {
    if (!uid || busy) return;
    setBusy(true);
    try {
      await lookAgain(uid, profile);
    } catch (err) {
      console.warn(err);
      failed();
    } finally {
      setBusy(false);
    }
  };

  const checkedAt = profile?.healthWorkouts?.checkedAt ?? null;
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" showsVerticalScrollIndicator={false} style={{ backgroundColor: colors.ground }} contentContainerStyle={[{ padding: spacing.lg, gap: spacing.lg }, column]}>
      {available === false ? (
        <SurfaceCard>
          <CustomText variant="body" color={colors.inkMuted}>{name === 'none' ? 'This needs a phone with a health app.' : `${name} isn't available on this device.`}</CustomText>
        </SurfaceCard>
      ) : (
        <>
          <SurfaceCard style={{ padding: 0 }}>
            <SwitchRow title="Steps and weight" description={`Today's steps and your weekly average on Home. Weigh-ins you log are saved to ${name}.`} value={steps} onChange={toggleSteps} disabled={available === null} />
          </SurfaceCard>
          {workoutsOffered && (
            <>
              <SurfaceCard style={{ padding: 0 }}>
                <SwitchRow title="Import workouts" description={`Cardio workouts saved to ${name}. You choose which to import on the Workout tab.`} value={workouts} onChange={toggleWorkouts} disabled={available === null} />
                {workouts && <Row title="Look again" description="Shows the workouts you didn't import." tone="action" chevron={false} divider onPress={busy ? undefined : again} />}
              </SurfaceCard>
              {workouts && checkedAt && (
                <CustomText variant="caption" color={colors.inkMuted} style={{ marginTop: -spacing.sm, paddingHorizontal: spacing.xs }}>
                  Last checked {healthWhenLong(checkedAt, Date.now()).replace(/^(Today|Yesterday)/, d => d.toLowerCase())}
                </CustomText>
              )}
            </>
          )}
        </>
      )}
    </ScrollView>
  );
};

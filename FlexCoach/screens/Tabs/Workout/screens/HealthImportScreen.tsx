import React, { useState } from 'react';
import { Alert, ScrollView, TouchableOpacity, View } from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from '../../../../components/layout/SafeAreaView';
import { CustomText } from '../../../../components/text/customText';
import { PrimaryButton } from '../../../../components/buttons/PrimaryButton';
import { Icon } from '../../../../components/icons/Icon';
import { generalIcons } from '../../../../components/icons/icon-library';
import { useComfortableColumn } from '../../../../components/layout/useComfortableColumn';
import { useAuth } from '../../../../data/auth/AuthProvider';
import { Cycle, Plan } from '../../../../data/models';
import { healthDoesLine, healthKindName, healthStatsLine, healthWhenLong, sourceLine } from '../../../../data/engine/healthImport';
import { HealthOffer, importWorkouts } from '../../../../data/services/healthImportService';
import { healthGlyph } from '../components/HealthImportCard';
import { useTheme } from '../../../../theme';

export type HealthImportParams = {
  HealthImportScreen: { offers: HealthOffer[]; plan: Plan | null; cycle: Cycle | null };
};

/**
 * The Apple Health sheet (B22-19, board B24HealthSheet): each workout with
 * when, what Health measured, where it came from, and what importing it
 * will do. All checked to start; Import brings in the checked ones and puts
 * the rest away for good (Profile › Apple Health › Look again brings them back).
 */
export const HealthImportScreen = () => {
  const { colors, spacing, radius } = useTheme();
  const column = useComfortableColumn();
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<HealthImportParams, 'HealthImportScreen'>>();
  const { uid, profile } = useAuth();
  const unit = profile?.distanceUnit ?? 'mi';
  const [checked, setChecked] = useState(() => new Set(params.offers.map(o => o.workout.externalId)));
  const [busy, setBusy] = useState(false);
  const now = Date.now();

  const toggle = (id: string) =>
    setChecked(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const save = async () => {
    if (!uid || busy) return;
    setBusy(true);
    try {
      await importWorkouts(uid, profile, params.plan, params.cycle, params.offers, checked);
      navigation.goBack();
    } catch (err) {
      console.warn(err);
      setBusy(false);
      Alert.alert('Something went wrong', 'Nothing was imported. Try again.');
    }
  };

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[{ paddingHorizontal: spacing.lg, paddingVertical: spacing.md }, column]}>
        <CustomText variant="body" color={colors.inkMuted} style={{ marginBottom: spacing.sm }}>Check the workouts you want to import.</CustomText>
        {params.offers.map(({ workout: w, match, name }) => {
          const on = checked.has(w.externalId);
          return (
            <TouchableOpacity
              key={w.externalId}
              onPress={() => toggle(w.externalId)}
              activeOpacity={0.6}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${healthKindName(w)}, ${healthWhenLong(w.startedAt, now)}`}
              style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: spacing.md, borderTopWidth: 1, borderTopColor: colors.line }}
            >
              <View style={{ width: 26, height: 26, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.selected : colors.transparent, borderWidth: on ? 0 : 2, borderColor: colors.inactive }}>
                {on && <Icon icon={generalIcons.check} size={16} color={colors.onSelected} />}
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Icon icon={healthGlyph(w)} size={18} color={colors.ink} />
                  <CustomText variant="bodyStrong">{healthKindName(w)}</CustomText>
                </View>
                <CustomText variant="body">{healthWhenLong(w.startedAt, now)}</CustomText>
                <CustomText variant="body" color={colors.inkMuted}>{healthStatsLine(w, unit)}</CustomText>
                <CustomText variant="caption" color={colors.inkMuted}>{sourceLine(w)}</CustomText>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                  {match && <Icon icon={generalIcons.check} size={13} color={colors.success} />}
                  <CustomText variant="label" color={match ? colors.success : colors.inkMuted}>{healthDoesLine(w, match ? name : null, now)}</CustomText>
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      <View style={[{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.lg, borderTopWidth: 1, borderTopColor: colors.line }, column]}>
        <PrimaryButton label="Import" busy={busy} onPress={save} />
      </View>
    </SafeAreaView>
  );
};

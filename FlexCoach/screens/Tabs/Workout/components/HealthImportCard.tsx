import React, { useState } from 'react';
import { View } from 'react-native';
import { SurfaceCard } from '../../../../components/cards/SurfaceCard';
import { CustomText } from '../../../../components/text/customText';
import { PrimaryButton } from '../../../../components/buttons/PrimaryButton';
import { Icon } from '../../../../components/icons/Icon';
import { cardioIcons, generalIcons } from '../../../../components/icons/icon-library';
import { DistanceUnit } from '../../../../data/models';
import { HealthWorkout, healthKindName, healthStatsLine, healthWhen } from '../../../../data/engine/healthImport';
import { screenKindOf } from '../../../../data/engine/cardioScreen';
import { HealthOffer } from '../../../../data/services/healthImportService';
import { useTheme } from '../../../../theme';

/** The heart in a tile that marks Apple Health, without Apple's artwork. */
export const HealthMark = ({ size = 28 }: { size?: number }) => {
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 4, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' }}>
      <Icon icon={generalIcons.heart} size={Math.round(size * 0.6)} color={colors.healthHeart} weight="fill" />
    </View>
  );
};

/** The kind's icon: a run, a bike, the stairs. */
export const healthGlyph = (w: Pick<HealthWorkout, 'activity' | 'indoor'>) =>
  cardioIcons[w.activity ? screenKindOf({ activity: w.activity, outdoor: w.indoor === false, distance: false }).glyph : 'cardio'];

/**
 * The Workout tab's Apple Health card (B22-19, boards B24HealthConnect and
 * B24HealthCard), under Today: offered once to connect, then listing the
 * workouts waiting to be imported, with Review.
 */
export const HealthImportCard = ({ offerConnect, offers, unit, onConnect, onNotNow, onReview }: { offerConnect: boolean; offers: HealthOffer[]; unit: DistanceUnit; onConnect: () => Promise<void>; onNotNow: () => void; onReview: () => void }) => {
  const { colors, spacing } = useTheme();
  const [connecting, setConnecting] = useState(false);

  if (offerConnect)
    return (
      <SurfaceCard style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <HealthMark size={36} />
          <CustomText variant="heading" style={{ flex: 1 }}>Cardio outside FlexCoach?</CustomText>
        </View>
        <CustomText variant="body" color={colors.inkMuted}>Workouts saved to Apple Health can be imported.</CustomText>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <PrimaryButton
              label="Connect Apple Health"
              variant="outline"
              busy={connecting}
              onPress={async () => {
                setConnecting(true);
                await onConnect();
                setConnecting(false);
              }}
            />
          </View>
          <PrimaryButton label="Not now" variant="quiet" onPress={onNotNow} />
        </View>
      </SurfaceCard>
    );

  if (!offers.length) return null;
  const now = Date.now();
  return (
    <SurfaceCard>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm }}>
        <HealthMark />
        <CustomText variant="heading" style={{ flex: 1 }}>{offers.length} new in Apple Health</CustomText>
      </View>
      {offers.map(({ workout: w }) => (
        <View key={w.externalId} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.line }}>
          <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' }}>
            <Icon icon={healthGlyph(w)} size={20} color={colors.ink} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <CustomText variant="bodyStrong">{healthKindName(w)}</CustomText>
            <CustomText variant="caption" color={colors.inkMuted}>{healthWhen(w.startedAt, now)} · {healthStatsLine(w, unit, true)}</CustomText>
          </View>
        </View>
      ))}
      <View style={{ marginTop: spacing.sm }}>
        <PrimaryButton label="Review" variant="outline" onPress={onReview} />
      </View>
    </SurfaceCard>
  );
};

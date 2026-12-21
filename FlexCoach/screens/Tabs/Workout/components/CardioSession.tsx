import React, { useEffect, useState } from 'react';
import { TouchableOpacity, View, useWindowDimensions } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LiquidGlassView, isLiquidGlassSupported } from '@callstack/liquid-glass';
import { DistanceUnit } from '../../../../data/models';
import { CardioScreenKind, CardioStat, RINGS_SIZE, cardioArrangement, paceSecPer, ringsScale, speedPerHour } from '../../../../data/engine/cardioScreen';
import { useFold } from '../../../../data/fold/useFold';
import { CardioGoal } from '../../../../data/models';
import { formatPace, goalLine, goalProgress, resolveGoal } from '../../../../data/engine/cardioGoal';
import { useSideRail } from '../../../../navigation/useSideRail';
import { formatDistance, formatDuration, toDisplayDistance } from '../../../../data/engine/units';
import { CustomText } from '../../../../components/text/customText';
import { Icon } from '../../../../components/icons/Icon';
import { cardioControlIcons, cardioIcons, directionIcons } from '../../../../components/icons/icon-library';
import { GlassIconButton } from '../../../../components/buttons/GlassIconButton';
import { RouteMap } from '../../../../components/maps/RouteMap';
import { useTheme } from '../../../../theme';

interface Props {
  name: string;
  kind: CardioScreenKind;
  elapsedSec: number;
  running: boolean;
  /** The entry is already logged (End on the Watch): only End is left, to finish. */
  logged: boolean;
  distanceM: number | null;
  /** Null without a fresh Watch reading. */
  bpm: number | null;
  kcal: number | null;
  unit: DistanceUnit;
  busy: boolean;
  /** Outdoors, the route so far (v1 #10.8): drawn behind the panel once it has a point. Null indoors. */
  route: { lat: number; lon: number }[] | null;
  /** The cycle's goal for this exercise (B23-2), or null without one. */
  goal: CardioGoal | null;
  /** An outdoor ride: the goal's pace reads as speed. */
  ride: boolean;
  onBack: () => void;
  onStart: () => void;
  onPause: () => void;
  onEnd: () => void;
}

const LABEL: Record<CardioStat, string> = { distance: 'Distance', pace: 'Pace', speed: 'Speed', heartRate: 'Heart rate', calories: 'Calories' };

/** A glass surface on iOS 26, the raised surface elsewhere (Android, older iOS). */
const Glass = ({ style, children, onLayout }: { style: object; children: React.ReactNode; onLayout?: (height: number) => void }) => {
  const { colors } = useTheme();
  return (
    <LiquidGlassView effect="regular" onLayout={onLayout ? e => onLayout(e.nativeEvent.layout.height) : undefined} style={[style, { borderWidth: 1, borderColor: colors.line }, !isLiquidGlassSupported && { backgroundColor: colors.surface }]}>
      {children}
    </LiquidGlassView>
  );
};

/**
 * The cardio screen (v1 #10.6, the "Cardio redesign" boards): the exercise's
 * name on top, the kind's icon in rings that pulse with the heart rate, and
 * one glass panel at the bottom with the time, what the Watch measures for
 * this kind, and round Start, Pause and End. Outdoor kinds get the map behind
 * the panel in 10.8; until then they show the rings too. On a folding phone
 * the arrangement follows how it is held (B23-4): see `cardioArrangement`.
 */
export const CardioSession = ({ name, kind, elapsedSec, running, logged, distanceM, bpm, kcal, unit, busy, route, goal, ride, onBack, onStart, onPause, onEnd }: Props) => {
  const { colors, spacing, fonts, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const started = running || elapsedSec > 0 || logged;

  // The rings beat with the heart: one swell per beat while the clock runs and a reading is in. Still otherwise.
  const beat = useSharedValue(0);
  useEffect(() => {
    if (!running || !bpm) {
      cancelAnimation(beat);
      beat.value = withTiming(0, { duration: 300 });
      return;
    }
    const period = 60000 / bpm;
    beat.value = withRepeat(
      withSequence(withTiming(1, { duration: period * 0.3, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: period * 0.7, easing: Easing.in(Easing.quad) })),
      -1,
    );
  }, [running, bpm, beat]);
  const ringsStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + beat.value * 0.06 }] }));

  const value = (stat: CardioStat): { text: string; unit: string } => {
    switch (stat) {
      case 'distance': {
        const v = toDisplayDistance(distanceM, unit);
        return { text: v === null ? '—' : v.toFixed(2), unit };
      }
      case 'pace': {
        const p = paceSecPer(distanceM, elapsedSec, unit);
        return { text: p === null ? '—' : formatDuration(p), unit: `per ${unit}` };
      }
      case 'speed': {
        const s = speedPerHour(distanceM, elapsedSec, unit);
        return { text: s === null ? '—' : s.toFixed(1), unit: unit === 'mi' ? 'mph' : 'km/h' };
      }
      case 'heartRate':
        return { text: bpm === null ? '—' : String(bpm), unit: 'bpm' };
      case 'calories':
        return { text: kcal === null ? '—' : String(kcal), unit: 'kcal' };
    }
  };

  const round = (size: number, label: string, icon: (typeof cardioControlIcons)[keyof typeof cardioControlIcons], filled: boolean, onPress: () => void) => (
    <TouchableOpacity
      key={label}
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: filled ? colors.accent : 'transparent',
        borderWidth: filled ? 0 : 2,
        borderColor: colors.accent,
        opacity: busy ? 0.6 : 1,
      }}
    >
      <Icon icon={icon} size={30} color={filled ? colors.onAccent : colors.accent} />
    </TouchableOpacity>
  );

  const controls = (size: number) =>
    logged
      ? [round(size, 'End', cardioControlIcons.end, true, onEnd)]
      : !started
        ? [round(size, 'Start', cardioControlIcons.start, true, onStart)]
        : running
          ? [round(size, 'Pause', cardioControlIcons.pause, false, onPause), round(size, 'End', cardioControlIcons.end, true, onEnd)]
          : [round(size, 'Resume', cardioControlIcons.start, false, onStart), round(size, 'End', cardioControlIcons.end, true, onEnd)];

  const rings = [
    { size: 300, opacity: 0.1 },
    { size: 236, opacity: 0.18 },
    { size: 176, opacity: 0.3 },
  ];

  const [panelHeight, setPanelHeight] = useState(320);
  const showMap = kind.behind === 'map' && !!route && route.length > 0;
  const { width, height } = useWindowDimensions();
  const fold = useFold();
  const { top: headerTop } = useSideRail();
  const arrangement = cardioArrangement({
    width,
    height,
    foldable: fold.foldable,
    fold: fold.fold ? { axis: fold.fold.axis, ...fold.fold.rect } : null,
    tabletop: fold.posture === 'tabletop',
  });

  /** What is watched: outdoors the route once it has a point, else the kind's icon in rings (decoration, so screen readers skip it). */
  const watched = (area: { left: number; top: number; width: number; height: number }, scale: number, mapPadding: { top: number; right: number; bottom: number; left: number }) =>
    showMap ? (
      <RouteMap points={route!} live style={{ position: 'absolute', ...area }} padding={mapPadding} />
    ) : (
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ position: 'absolute', ...area, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: RINGS_SIZE, height: RINGS_SIZE, alignItems: 'center', justifyContent: 'center', transform: [{ scale }] }}>
          <Animated.View style={[{ position: 'absolute', width: RINGS_SIZE, height: RINGS_SIZE, alignItems: 'center', justifyContent: 'center' }, ringsStyle]}>
            <View style={{ position: 'absolute', width: RINGS_SIZE, height: RINGS_SIZE, borderRadius: RINGS_SIZE / 2, backgroundColor: colors.data, opacity: 0.08 }} />
            {rings.map(r => (
              <View key={r.size} style={{ position: 'absolute', width: r.size, height: r.size, borderRadius: r.size / 2, borderWidth: 2, borderColor: colors.data, opacity: r.opacity }} />
            ))}
          </Animated.View>
          <View style={{ width: 120, height: 120, borderRadius: 60, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' }}>
            <Icon icon={cardioIcons[kind.glyph]} size={64} color={colors.ink} weight="fill" />
          </View>
        </View>
      </View>
    );

  /** Back and the exercise's name. Centred over a full-width screen; beside Back over one page. */
  const header = (style: object, centred: boolean) => (
    <View style={[{ position: 'absolute', height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }, style]}>
      <GlassIconButton icon={directionIcons.angleLeft} nudgeX={-1} accessibilityLabel="Back" onPress={onBack} />
      <Glass style={{ flexShrink: 1, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: 999 }}>
        <CustomText variant="heading" numberOfLines={1} accessibilityRole="header">{name}</CustomText>
      </Glass>
      {centred ? <View style={{ width: 44 }} /> : <View style={{ flex: 1 }} />}
    </View>
  );

  const clock = (size: number) => (
    <CustomText
      centered
      accessibilityLabel={`Time ${formatDuration(elapsedSec)}`}
      color={started ? colors.ink : colors.inactive}
      style={{ fontFamily: fonts.display.bold, fontSize: size, lineHeight: Math.round(size * 1.1), letterSpacing: -1, fontVariant: ['tabular-nums'] }}
    >
      {formatDuration(elapsedSec)}
    </CustomText>
  );

  /** The numbers four across, or two by two where the panel is tall and narrow. */
  const numbers = (grid: boolean, size = 24) => (
    <View style={{ flexDirection: 'row', flexWrap: grid ? 'wrap' : 'nowrap', rowGap: spacing.lg }}>
      {kind.stats.map(stat => {
        const v = value(stat);
        return (
          <View key={stat} accessible accessibilityLabel={`${LABEL[stat]}, ${v.text === '—' ? 'no reading' : `${v.text} ${v.unit}`}`} style={{ flexBasis: grid ? '50%' : undefined, flex: grid ? undefined : 1, minWidth: 0, alignItems: 'center', gap: 2 }}>
            <CustomText variant="overline" color={colors.inkMuted} numberOfLines={1}>{LABEL[stat]}</CustomText>
            <CustomText variant="title" color={started && v.text !== '—' ? colors.ink : colors.inactive} style={{ fontVariant: ['tabular-nums'], fontSize: size, lineHeight: size + 4 }}>{v.text}</CustomText>
            <CustomText variant="caption" color={colors.inkMuted}>{v.unit}</CustomText>
            {(stat === 'pace' || stat === 'speed') && paceNote && (
              <CustomText variant="caption" color={paceNote.ahead ? colors.success : colors.inkMuted} numberOfLines={1}>{paceNote.text}</CustomText>
            )}
          </View>
        );
      })}
    </View>
  );

  // The goal (B23-2): said before the start; once going, time left on a time goal, a bar toward a distance goal, and the
  // pace against the goal's in words (ahead or behind, never colour alone). Without a live distance (a treadmill with no
  // Watch) the distance and pace are judged from the console at the end, and the screen says so.
  const g = goal && goal.by.length ? resolveGoal(goal) : null;
  const progress = goal && g ? goalProgress(goal, elapsedSec, distanceM) : null;
  const paceNote = (() => {
    if (!goal || !g?.paceSecPerKm || progress?.paceDeltaSecPerKm == null || !started) return null;
    const ahead = progress.paceDeltaSecPerKm <= 0;
    const target = ride ? formatPace(g.paceSecPerKm, unit, true) : formatPace(g.paceSecPerKm, unit).replace(` per ${unit}`, '');
    return { ahead, text: ride ? `${ahead ? '▲ above' : '▼ below'} ${target}` : `${ahead ? '▲ ahead of' : '▼ behind'} ${target}` };
  })();
  const goalBlock = () => {
    if (!goal || !g) return null;
    const noLiveDistance = started && distanceM === null && kind.behind !== 'map' && (g.distanceM !== null || g.paceSecPerKm !== null);
    const caption = !started
      ? `Goal ${goalLine(goal, unit, ride)}`
      : progress?.timeGoalSec != null
        ? progress.timeLeftSec === 0
          ? `Time goal ${formatDuration(progress.timeGoalSec)} reached`
          : `of ${formatDuration(progress.timeGoalSec)} · ${formatDuration(progress.timeLeftSec)} left`
        : null;
    const fraction = started && progress?.distanceFraction != null ? progress.distanceFraction : null;
    return (
      <View style={{ gap: spacing.sm }}>
        {caption && <CustomText variant="caption" color={colors.inkMuted} centered style={{ marginTop: -spacing.sm }}>{caption}</CustomText>}
        {fraction !== null && g.distanceM !== null && (
          <View accessible accessibilityRole="progressbar" accessibilityLabel={`Distance goal ${formatDistance(g.distanceM, unit)}`} accessibilityValue={{ min: 0, max: 100, now: Math.round(fraction * 100) }} style={{ gap: spacing.xs }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <CustomText variant="caption" color={colors.inkMuted}>Goal {formatDistance(g.distanceM, unit)}</CustomText>
              <CustomText variant="caption" color={colors.ink} style={{ fontWeight: '700' }}>{Math.round(fraction * 100)}%</CustomText>
            </View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.surfaceRaised }}>
              <View style={{ width: `${fraction * 100}%`, height: 8, borderRadius: 4, backgroundColor: colors.data }} />
            </View>
          </View>
        )}
        {noLiveDistance && (
          <View style={{ borderRadius: radius.md, backgroundColor: colors.surfaceRaised, paddingVertical: spacing.sm, paddingHorizontal: spacing.md }}>
            <CustomText variant="caption" color={colors.inkMuted} centered>
              Goal {goalLine(goal, unit, ride)}. Nothing here measures distance live, so it comes from the console when you finish.
            </CustomText>
          </View>
        )}
      </View>
    );
  };

  const buttons = (size: number) => <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 28 }}>{controls(size)}</View>;

  const panelStyle = { borderRadius: radius.xl, paddingHorizontal: spacing.md, gap: spacing.md };

  /** A panel as tall as what it holds, centred in the area it is given. */
  const panelIn = (area: object, children: React.ReactNode, gap: number) => (
    <View style={[{ position: 'absolute', justifyContent: 'center' }, area]}>
      <Glass style={{ ...panelStyle, gap, paddingTop: spacing.lg, paddingBottom: spacing.xl }}>{children}</Glass>
    </View>
  );

  const hairline = (vertical: boolean, at: number, gap: number) => (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={vertical ? { position: 'absolute', left: at + gap / 2 - 0.5, width: 1, top: height * 0.125, height: height * 0.75, backgroundColor: colors.line } : { position: 'absolute', top: at + gap / 2 - 0.5, height: 1, left: width * 0.125, width: width * 0.75, backgroundColor: colors.line }}
    />
  );

  // Two pages either side of the crease: what is watched on the left, the panel on the right (B23-4).
  if (arrangement.kind === 'sideways') {
    const { split, gap } = arrangement;
    const right = split + gap;
    return (
      <View style={{ flex: 1, backgroundColor: colors.ground }}>
        {watched({ left: 0, top: headerTop + 56, width: split, height: height - headerTop - 56 - insets.bottom }, ringsScale(Math.min(split - spacing.lg * 2, height - headerTop - 56 - insets.bottom - spacing.lg)), { top: 24, right: 24, bottom: 24, left: 24 })}
        {header({ left: spacing.lg + insets.left, width: split - spacing.lg * 2 - insets.left, top: headerTop }, false)}
        {hairline(true, split, gap)}
        {panelIn(
          { left: right + spacing.md, right: insets.right + spacing.md, top: headerTop, bottom: insets.bottom + spacing.lg },
          <>{clock(76)}{goalBlock()}{numbers(true, 30)}{buttons(76)}</>,
          spacing.xl,
        )}
      </View>
    );
  }

  // Closed and on its side: what is watched on the left, the panel on the right, clear of the status strip along the top or bottom.
  if (arrangement.kind === 'tent') {
    const left = Math.round(width * 0.43);
    const top = insets.top + spacing.xs;
    return (
      <View style={{ flex: 1, backgroundColor: colors.ground }}>
        {watched({ left: 0, top: top + 56, width: left, height: height - top - 56 - insets.bottom }, ringsScale(Math.min(left - spacing.lg, height - top - 56 - insets.bottom), 0.75), { top: 16, right: 16, bottom: 16, left: 16 })}
        {header({ left: spacing.lg + insets.left, width: left - spacing.lg - insets.left, top }, false)}
        {panelIn({ left: left + spacing.sm, right: insets.right + spacing.sm, top: insets.top + spacing.sm, bottom: insets.bottom + spacing.sm }, <>{clock(64)}{goalBlock()}{numbers(true, 26)}{buttons(64)}</>, spacing.md)}
      </View>
    );
  }

  // Half folded and standing: watched above the fold with the time just over it, the numbers and buttons below.
  if (arrangement.kind === 'flex') {
    const { split, gap } = arrangement;
    const top = insets.top;
    const clockHeight = 92;
    const room = split - top - 56 - clockHeight;
    return (
      <View style={{ flex: 1, backgroundColor: colors.ground }}>
        {watched({ left: 0, top: top + 56, width, height: room }, ringsScale(room - spacing.md, 0.85), { top: 16, right: 32, bottom: 16, left: 32 })}
        {header({ left: spacing.lg + insets.left, right: spacing.lg + insets.right, top }, true)}
        <View style={{ position: 'absolute', left: 0, right: 0, top: split - clockHeight, height: clockHeight, justifyContent: 'center' }}>{clock(72)}</View>
        {hairline(false, split, gap)}
        {panelIn({ left: spacing.lg + insets.left, right: spacing.lg + insets.right, top: split + gap, bottom: insets.bottom + spacing.md }, <>{goalBlock()}{numbers(false, 30)}{buttons(84)}</>, spacing.xl)}
      </View>
    );
  }

  // Phones, the Duo closed, and the inner display upright (larger, the panel in a column): full width, the panel at the
  // bottom, and what is watched in the room above it. Outdoors the map fills the screen behind the panel.
  const upright = arrangement.kind === 'upright';
  const panelWidth = upright ? Math.min(480, width - spacing.lg * 2) : width - spacing.sm * 2;
  const panelBottom = spacing.md + insets.bottom;
  const ringsTop = headerTop + 56;
  const ringsHeight = Math.max(0, height - panelBottom - panelHeight - ringsTop);
  return (
    <View style={{ flex: 1, backgroundColor: colors.ground }}>
      {showMap
        ? watched({ left: 0, top: 0, width, height }, 1, { top: headerTop + 72, right: 32, bottom: panelHeight + 24, left: 32 })
        : watched({ left: 0, top: ringsTop, width, height: ringsHeight }, ringsScale(ringsHeight - spacing.md, upright ? 1.15 : 1), { top: 0, right: 0, bottom: 0, left: 0 })}
      {header({ left: spacing.lg, right: spacing.lg, top: headerTop }, true)}
      <Glass onLayout={h => setPanelHeight(h)} style={{ position: 'absolute', left: (width - panelWidth) / 2, width: panelWidth, bottom: panelBottom, ...panelStyle, paddingTop: spacing.lg, paddingBottom: spacing.xl }}>
        {clock(upright ? 64 : 60)}
        {goalBlock()}
        {numbers(false)}
        {buttons(72)}
      </Glass>
    </View>
  );
};

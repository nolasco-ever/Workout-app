import React from 'react';
import { View } from 'react-native';
import { CardioGoalPart, DistanceUnit } from '../../../../data/models';
import { GoalDraft, draftFromGoal, goalFromDraft, goalLine, grownGoal, resolveGoal, setGoalGrows, timeShrinks, toggleGoalPart, workedOutPart, formatPace } from '../../../../data/engine/cardioGoal';
import { CustomText } from '../../../../components/text/customText';
import { SurfaceCard } from '../../../../components/cards/SurfaceCard';
import { TextField } from '../../../../components/inputs/TextField';
import { DurationField } from '../../../../components/inputs/DurationInput';
import { ChoiceChips } from '../../../../components/inputs/ChoiceChips';
import { SegmentedControl } from '../../../../components/inputs/SegmentedControl';
import { formatDistance, formatDuration } from '../../../../data/engine/units';
import { useTheme } from '../../../../theme';

type Errors = Partial<Record<CardioGoalPart | 'step', string>>;

interface Props {
  draft: GoalDraft;
  onChange: (draft: GoalDraft) => void;
  unit: DistanceUnit;
  /** An outdoor ride: pace is shown, set and grown as speed. */
  ride: boolean;
  /** A machine that measures no distance (exercise bike, elliptical, stairs, rower): a time goal only. */
  timeOnly: boolean;
  /** Shown after a Save with problems, all at once. */
  errors: Errors;
}

/**
 * A cardio exercise's Goal and Progression cards (build 23, B23-2, board
 * B23GoalB2): chips choose up to two of Distance, Time and Pace, only those
 * get a field, and the third is said in a line. One chosen part can grow
 * each cycle the goal is hit, by a step filled in for the user.
 */
export const CardioGoalCards = ({ draft, onChange, unit, ride, timeOnly, errors }: Props) => {
  const { colors, spacing, radius } = useTheme();
  const paceName = ride ? 'Speed' : 'Pace';
  const { goal } = draft;
  // The goal as typed so far, problems or not: what the chips and the lines work from.
  const typed = goalFromDraft(draft, unit, ride).goal;

  const toggle = (part: CardioGoalPart) => {
    const next = toggleGoalPart(typed, part, !goal.by.includes(part), unit, ride);
    onChange(draftFromGoal(next, unit, ride));
  };
  const grow = (part: CardioGoalPart | 'none') => {
    const next = setGoalGrows(typed, part === 'none' ? null : part, unit, ride);
    onChange(draftFromGoal(next, unit, ride));
  };

  const worked = workedOutPart(typed);
  const resolved = resolveGoal(typed);
  const workedLine =
    worked === 'pace' && resolved.paceSecPerKm
      ? formatPace(resolved.paceSecPerKm, unit, ride)
      : worked === 'time' && resolved.durationSec
        ? formatDuration(resolved.durationSec)
        : worked === 'distance' && resolved.distanceM
          ? formatDistance(resolved.distanceM, unit)
          : null;

  const field = (part: CardioGoalPart) => {
    if (!goal.by.includes(part)) return null;
    if (part === 'distance')
      return <TextField key={part} id="goal-distance" label="Distance" value={draft.distance} onChangeText={distance => onChange({ ...draft, distance })} keyboardType="decimal-pad" suffix={unit} error={errors.distance} />;
    if (part === 'time')
      return <DurationField key={part} id="goal-time" label="Time" seconds={draft.duration} onChange={duration => onChange({ ...draft, duration })} error={errors.time} />;
    return ride ? (
      <TextField key={part} id="goal-speed" label="Speed" value={draft.pace} onChangeText={pace => onChange({ ...draft, pace })} keyboardType="decimal-pad" suffix={unit === 'mi' ? 'mph' : 'km/h'} error={errors.pace} />
    ) : (
      <DurationField key={part} id="goal-pace" label={`Pace, per ${unit}`} seconds={draft.pace} onChange={pace => onChange({ ...draft, pace })} error={errors.pace} />
    );
  };

  const next = typed.grows ? goalLine(grownGoal(typed, ride), unit, ride) : null;
  const stepField = (() => {
    if (!goal.grows) return null;
    if (goal.grows === 'distance') return <TextField id="goal-step" label="Step" value={draft.step} onChangeText={step => onChange({ ...draft, step })} keyboardType="decimal-pad" suffix={`${unit} a cycle`} error={errors.step} />;
    if (goal.grows === 'time')
      return (
        <DurationField
          id="goal-step"
          label={timeShrinks(typed) ? 'Step: less time each cycle' : 'Step: more time each cycle'}
          seconds={draft.step}
          onChange={step => onChange({ ...draft, step })}
          error={errors.step}
          hint={timeShrinks(typed) ? 'With a distance, time shrinks: the same distance in less time.' : undefined}
        />
      );
    return ride ? (
      <TextField id="goal-step" label="Step: faster each cycle" value={draft.step} onChangeText={step => onChange({ ...draft, step })} keyboardType="decimal-pad" suffix={unit === 'mi' ? 'mph' : 'km/h'} error={errors.step} />
    ) : (
      <DurationField id="goal-step" label={`Step: faster each cycle, per ${unit}`} seconds={draft.step} onChange={step => onChange({ ...draft, step })} error={errors.step} />
    );
  })();

  const label = (part: CardioGoalPart) => (part === 'distance' ? 'Distance' : part === 'time' ? 'Time' : paceName);

  return (
    <>
      <SurfaceCard style={{ gap: spacing.md }}>
        <CustomText variant="heading">Goal</CustomText>
        {timeOnly ? (
          <CustomText variant="caption" color={colors.inkMuted}>This machine doesn't measure distance, so the goal is a time.</CustomText>
        ) : (
          <View style={{ gap: spacing.sm }}>
            <CustomText variant="overline" color={colors.inkMuted}>Goal by (up to two)</CustomText>
            <ChoiceChips options={(['distance', 'time', 'pace'] as const).map(p => ({ value: p, label: label(p) }))} value={goal.by} onChange={toggle} />
          </View>
        )}
        {timeOnly ? (
          <DurationField id="goal-time" label="Time" seconds={draft.duration} onChange={duration => onChange({ ...draft, duration, goal: duration.trim() ? (goal.by.includes('time') ? goal : { ...goal, by: ['time'] }) : { ...goal, by: [], durationSec: null, grows: null, step: null } })} error={errors.time} />
        ) : (
          (['distance', 'time', 'pace'] as const).map(field)
        )}
        {!timeOnly && workedLine && (
          <View style={{ borderRadius: radius.md, backgroundColor: colors.surfaceRaised, paddingVertical: spacing.sm, paddingHorizontal: spacing.md }}>
            <CustomText variant="body" color={colors.inkMuted}>
              That's <CustomText variant="bodyStrong">{workedLine}</CustomText>
            </CustomText>
          </View>
        )}
        {goal.by.length === 0 && !timeOnly && <CustomText variant="caption" color={colors.inkMuted}>No goal: the workout just times what you do.</CustomText>}
      </SurfaceCard>

      {goal.by.length > 0 && (
        <SurfaceCard style={{ gap: spacing.md }}>
          <CustomText variant="heading">Progression</CustomText>
          <View style={{ gap: spacing.sm }}>
            <CustomText variant="overline" color={colors.inkMuted}>Each cycle you hit it, grow</CustomText>
            <SegmentedControl equal options={[...goal.by.map(p => ({ value: p, label: label(p) })), { value: 'none' as const, label: 'Keep' }]} value={goal.grows ?? 'none'} onChange={grow} />
          </View>
          {stepField}
          <CustomText variant="caption" color={colors.inkMuted}>
            {next ? `Hit it, and next cycle asks for ${next}. Miss it and it stays.` : 'The goal stays as it is. Pick one to grow it each cycle you hit it.'}
          </CustomText>
        </SurfaceCard>
      )}
    </>
  );
};

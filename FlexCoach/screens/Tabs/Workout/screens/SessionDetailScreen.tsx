import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, RefreshControl, ScrollView, View } from 'react-native';
import { KeyboardAvoiding } from '../../../../components/layout/KeyboardAvoiding';
import { SafeAreaView } from '../../../../components/layout/SafeAreaView';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../../../data/auth/AuthProvider';
import { LoggedSet, Session, SessionExercise } from '../../../../data/models';
import { sessionRepository } from '../../../../data/repositories/sessionRepository';
import { buddyRepository } from '../../../../data/repositories/buddyRepository';
import { Activity } from '../../../../data/models';
import { OwnReactions } from '../../../../components/buddies/OwnReactions';
import { cardioStats, countWorkingSets, findPersonalRecords, recordSetIds, totalVolumeKg } from '../../../../data/engine/stats';
import { formatDuration, toDisplayWeight } from '../../../../data/engine/units';
import { fromLocalDate } from '../../../../data/engine/dates';
import { CustomText } from '../../../../components/text/customText';
import { PrimaryButton } from '../../../../components/buttons/PrimaryButton';
import { HeaderButton } from '../../../../components/headers/HeaderButton';
import { generalIcons } from '../../../../components/icons/icon-library';
import { useTheme } from '../../../../theme';
import { useTabScrollInset } from '../../../../navigation/useTabBarInset';
import { SetDraft, SetHeader, SetRow } from '../components/SetRow';
import { LoggedExerciseCard } from '../components/LoggedExerciseCard';
import { soleCardioSet } from '../components/CardioDone';
import { cardioDoneRows, cardioScreenKind } from '../../../../data/engine/cardioScreen';
import { SurfaceCard } from '../../../../components/cards/SurfaceCard';
import { Icon } from '../../../../components/icons/Icon';
import { RouteMap } from '../../../../components/maps/RouteMap';
import { decodeRoute } from '../../../../data/engine/route';
import { fromDraft, toDraft, Units, unitLabels } from '../components/setDrafts';
import { watchStats } from '../../../../data/liveActivity/watchMetrics';
import { withSharingDefaults } from '../../../../data/engine/sharing';
import { goalLine, isRide, judgeGoal, legacyGoal } from '../../../../data/engine/cardioGoal';
import { removeImported } from '../../../../data/services/healthImportService';
import { HealthMark } from '../components/HealthImportCard';

type Params = { SessionDetailScreen: { sessionId: string; workoutName?: string } };

const longDate = (d: string) => fromLocalDate(d).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });

const Stat = ({ label, value }: { label: string; value: string }) => {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <CustomText variant="overline" color={colors.inkMuted}>{label}</CustomText>
      <CustomText variant="heading">{value}</CustomText>
    </View>
  );
};

/**
 * A logged workout, read-only by default: every exercise with the weight,
 * reps and done state of each set. Edit turns the rows into the same inputs
 * the live session uses so a mistyped number can be fixed afterwards.
 */
export const SessionDetailScreen = () => {
  const { params } = useRoute<RouteProp<Params, 'SessionDetailScreen'>>();
  return <SessionDetail sessionId={params.sessionId} workoutName={params.workoutName} />;
};

/**
 * The logged workout itself. `embedded`: drawn inside another screen (the
 * History screen's detail pane on a wide window), with a title row of its
 * own in place of the native header.
 */
export const SessionDetail = ({ sessionId, workoutName, embedded = false }: { sessionId: string; workoutName?: string; embedded?: boolean }) => {
  const navigation = useNavigation<NativeStackNavigationProp<Params>>();
  const params = { sessionId, workoutName };
  const { colors, spacing, radius, fonts } = useTheme();
  const bottomInset = useTabScrollInset();
  const { uid, profile } = useAuth();
  const units: Units = { weight: profile?.weightUnit ?? 'lb', distance: profile?.distanceUnit ?? 'mi' };
  const sharing = withSharingDefaults(profile?.sharing);
  const routesShared = sharing.workouts && sharing.routes;

  const [session, setSession] = useState<Session | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draftSession, setDraftSession] = useState<Session | null>(null);
  const [drafts, setDrafts] = useState<Record<string, SetDraft>>({});

  // Buddies' reactions land on the activity lines this session wrote.
  // Pull to refresh re-reads them (and the session), for reactions that arrived since.
  const [activity, setActivity] = useState<Activity[]>([]);
  // The workouts before this one, to find the sets here that broke a record (B22-15): read once.
  const [earlier, setEarlier] = useState<Session[] | null>(null);
  useEffect(() => {
    if (!uid) return;
    sessionRepository.listCompleted(uid).then(setEarlier).catch(() => setEarlier([]));
  }, [uid]);
  const [refreshing, setRefreshing] = useState(false);
  const loadActivity = () => (uid ? buddyRepository.listActivityForSession(uid, params.sessionId).then(setActivity).catch(() => undefined) : Promise.resolve());
  useEffect(() => {
    loadActivity();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, params.sessionId]);
  const refresh = async () => {
    if (!uid || editing) return;
    setRefreshing(true);
    try {
      const [fresh] = await Promise.all([sessionRepository.get(uid, params.sessionId), loadActivity()]);
      if (fresh) setSession(fresh);
    } catch (err) {
      console.warn('refresh failed', err);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    sessionRepository.get(uid, params.sessionId).then(s => {
      if (cancelled) return;
      setSession(s);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [uid, params.sessionId]);

  const startEditing = () => {
    if (!session) return;
    const d: Record<string, SetDraft> = {};
    for (const ex of session.exercises) for (const s of ex.sets) d[s.id] = toDraft(ex, s, units);
    setDrafts(d);
    setDraftSession(session);
    setEditing(true);
  };

  const cancelEditing = () => {
    setEditing(false);
    setDraftSession(null);
  };

  // While editing the only ways out are Save or Cancel: the back button and
  // the swipe-back gesture are removed so a half-edited draft can't be dropped.
  // The edit button is there from the first frame (it just waits for the
  // session to load) so the header doesn't visibly change after navigation.
  useLayoutEffect(() => {
    navigation.setOptions({
      // Drawn inside another screen, the header is that screen's: only the button goes there.
      ...(embedded ? {} : { title: session?.workoutName ?? params.workoutName ?? 'Workout' }),
      headerBackVisible: !editing,
      gestureEnabled: !editing,
      headerRight: () =>
        editing ? (
          <HeaderButton icon={generalIcons.xMark} accessibilityLabel="Cancel editing" onPress={cancelEditing} />
        ) : (
          <HeaderButton icon={generalIcons.penToSquare} accessibilityLabel="Edit workout" onPress={startEditing} />
        ),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigation, session, editing, params.workoutName, embedded]);
  // Leaving the host's header as it was found when the detail goes (another entry chosen, the window narrowed).
  useEffect(() => {
    if (!embedded) return;
    return () => navigation.setOptions({ headerRight: undefined, headerBackVisible: true, gestureEnabled: true });
  }, [navigation, embedded]);

  const toggleDone = (ex: SessionExercise, set: LoggedSet) => {
    setDraftSession(s =>
      s
        ? {
            ...s,
            exercises: s.exercises.map(e =>
              e.id === ex.id ? { ...e, sets: e.sets.map(x => (x.id === set.id ? { ...x, completed: !x.completed, completedAt: !x.completed ? x.completedAt ?? Date.now() : null } : x)) } : e,
            ),
          }
        : s,
    );
  };

  const save = async () => {
    if (!uid || !draftSession) return;
    const next: Session = {
      ...draftSession,
      exercises: draftSession.exercises.map(ex => ({ ...ex, sets: ex.sets.map(s => fromDraft(ex, s, drafts[s.id] ?? toDraft(ex, s, units), units)) })),
    };
    setSaving(true);
    try {
      await sessionRepository.save(uid, next);
      setSession(next);
      setEditing(false);
      setDraftSession(null);
    } catch (err) {
      console.warn(err);
      Alert.alert('Something went wrong', 'The changes were not saved. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const shown = editing && draftSession ? draftSession : session;
  const stats = useMemo(() => {
    if (!shown) return null;
    const setsDone = countWorkingSets([shown]);
    const duration = shown.finishedAt ? Math.round((shown.finishedAt - shown.startedAt) / 1000) : null;
    return { setsDone, duration, volume: toDisplayWeight(totalVolumeKg([shown]), units.weight) ?? 0, cardio: cardioStats(shown, units.distance) };
  }, [shown, units.weight, units.distance]);
  // A cardio workout, read-only: its one entry and the done screen's rows, plus the Watch's max heart rate.
  const cardioSet = shown ? soleCardioSet(shown) : null;
  const cardioView = cardioSet && !editing && shown ? { set: cardioSet, rows: cardioDoneRows(cardioScreenKind(shown.exercises[0].exerciseId), cardioSet, shown.watch, units.distance) } : null;
  // An imported workout is judged against the goal it came in under, as its done screen would have.
  const importedGoal = (() => {
    if (!cardioView || !shown?.health) return null;
    const ex = shown.exercises[0];
    const goal = ex.target.goal ?? legacyGoal(ex.target.distanceM, ex.target.durationSec);
    const judged = goal.by.length ? judgeGoal(goal, { distanceM: cardioView.set.distanceM, durationSec: cardioView.set.durationSec }) : null;
    const line = judged && judged.hit !== null ? goalLine(goal, units.distance, isRide(ex.exerciseId)) : null;
    return line && judged ? { hit: judged.hit, line } : null;
  })();
  const [removing, setRemoving] = useState(false);
  const confirmRemove = () =>
    Alert.alert('Remove from FlexCoach?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          if (!uid || !shown) return;
          setRemoving(true);
          try {
            await removeImported(uid, profile, shown);
            if (embedded) setSession(null);
            else navigation.goBack();
          } catch (err) {
            console.warn(err);
            setRemoving(false);
            Alert.alert('Something went wrong', 'It was not removed. Try again.');
          }
        },
      },
    ]);
  const recordSets = useMemo(
    () => (shown && earlier ? recordSetIds(shown, findPersonalRecords([shown], earlier.filter(e => e.id !== shown.id && e.startedAt < shown.startedAt))) : new Set<string>()),
    [shown, earlier],
  );

  if (!loaded || !shown || !stats) {
    return (
      <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: colors.ground, alignItems: 'center', justifyContent: 'center', padding: spacing.xl }}>
        {loaded ? <CustomText variant="body" color={colors.inkMuted} centered>This workout is no longer in your history.</CustomText> : <ActivityIndicator color={colors.inkMuted} />}
      </SafeAreaView>
    );
  }

  const body = (
      <KeyboardAvoiding>
        <ScrollView contentInsetAdjustmentBehavior="automatic"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: (editing ? spacing.lg : spacing.xl + bottomInset)}}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={editing ? undefined : <RefreshControl refreshing={refreshing} onRefresh={() => { refresh().catch(() => undefined); }} tintColor={colors.inkMuted} />}
        >
          {/* Drawn inside another screen: the workout's name, since the header is the host's. It scrolls with the rest. */}
          {embedded && <CustomText variant="heading" numberOfLines={1}>{shown.workoutName}</CustomText>}
          {/* A cardio workout is one activity, timed from Start to Stop (B22-17): its duration on top, then everything
              measured, as on its done screen; the entry card only comes back to fix a number. */}
          {cardioView ? (
            <>
              <View style={{ gap: spacing.sm }}>
                {/* Imported from Apple Health (B22-19, board B24HealthPage): marked so, with what recorded it. */}
                {shown.health ? (
                  <View style={{ alignItems: 'center', gap: spacing.sm }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs, paddingLeft: spacing.xs, paddingRight: spacing.md, borderRadius: radius.pill, backgroundColor: colors.surfaceRaised }}>
                      <HealthMark size={22} />
                      <CustomText variant="label">From Apple Health</CustomText>
                    </View>
                    <CustomText variant="caption" color={colors.inkMuted} centered>
                      {longDate(shown.date)} · {new Date(shown.startedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} · {shown.health.source}
                    </CustomText>
                  </View>
                ) : (
                  <CustomText variant="overline" color={colors.inkMuted}>{longDate(shown.date)}</CustomText>
                )}
                <View style={{ alignItems: 'center', gap: 2 }}>
                  <CustomText variant="overline" color={colors.inkMuted}>Duration</CustomText>
                  <CustomText style={{ fontFamily: fonts.display.bold, fontSize: 44, lineHeight: 50, letterSpacing: -1, fontVariant: ['tabular-nums'] }}>{formatDuration(cardioView.set.durationSec ?? stats.duration)}</CustomText>
                </View>
                {importedGoal && (
                  <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 }}>
                    {importedGoal.hit && <Icon icon={generalIcons.check} size={15} color={colors.success} />}
                    <CustomText variant="label" color={importedGoal.hit ? colors.success : colors.inkMuted}>
                      {importedGoal.hit ? 'Goal hit' : 'Goal missed'} · {importedGoal.line}
                    </CustomText>
                  </View>
                )}
              </View>
              {cardioView.rows.length > 0 && (
                <SurfaceCard style={{ paddingVertical: 0, paddingHorizontal: spacing.md }}>
                  {cardioView.rows.map((row, i) => (
                    <View
                      key={row.key}
                      accessible
                      accessibilityLabel={`${row.label}, ${row.value}${row.scanned ? ', from the console' : ''}`}
                      style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.line }}
                    >
                      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <CustomText variant="body">{row.label}</CustomText>
                        {/* Read off the machine's console, marked as on the done screen. */}
                        {row.scanned && <Icon icon={generalIcons.camera} size={15} color={colors.inkMuted} />}
                      </View>
                      <CustomText variant="bodyStrong">{row.value}</CustomText>
                    </View>
                  ))}
                </SurfaceCard>
              )}
              {cardioView.set.route && (
                <View style={{ height: 200, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.line }}>
                  <RouteMap points={decodeRoute(cardioView.set.route.line)} style={{ flex: 1 }} />
                </View>
              )}
              {cardioView.set.route && routesShared && <CustomText variant="caption" color={colors.inkMuted}>Buddies see this map too</CustomText>}
              {shown.health && <PrimaryButton label="Remove from FlexCoach" variant="quiet" busy={removing} onPress={confirmRemove} />}
            </>
          ) : (
            <View>
              <CustomText variant="overline" color={colors.inkMuted}>{longDate(shown.date)}</CustomText>
              <View style={{ flexDirection: 'row', gap: spacing.lg, marginTop: spacing.sm }}>
                <Stat label="Time" value={stats.duration === null ? '—' : formatDuration(stats.duration)} />
                {(stats.setsDone > 0 || stats.cardio.length === 0) && <Stat label="Sets" value={String(stats.setsDone)} />}
                {(stats.volume > 0 || stats.cardio.length === 0) && <Stat label={`Volume ${units.weight}`} value={Math.round(stats.volume).toLocaleString()} />}
              </View>
              {/* Cardio is not a set: each exercise by its name, with its distance and time. */}
              {stats.cardio.length > 0 && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg, marginTop: spacing.md }}>
                  {stats.cardio.map((s, i) => <Stat key={`${s.label}-${i}`} label={s.label} value={s.value} />)}
                </View>
              )}
              {/* Tracked on an Apple Watch: its calories and heart rate (v1 #6). */}
              {watchStats(shown.watch).length > 0 && (
                <View style={{ flexDirection: 'row', gap: spacing.lg, marginTop: spacing.md }}>
                  {watchStats(shown.watch).map(s => <Stat key={s.label} label={s.label} value={s.value} />)}
                </View>
              )}
            </View>

          )}

          <OwnReactions items={activity} />

          {/* Skipped exercises come last, as they did in the workout (build 22). An exercise with nothing logged is left
              out unless it was skipped, or while editing, where a forgotten set can still be ticked. */}
          {[...shown.exercises]
            .filter(ex => !cardioView && (editing || ex.skipped || ex.sets.some(st => st.completed)))
            .sort((a, b) => Number(!!a.skipped) - Number(!!b.skipped) || a.order - b.order)
            .map(ex => {
              const labels = unitLabels(ex, units);
              return (
                <LoggedExerciseCard key={ex.id} ex={ex} units={units} recordSetIds={recordSets} routesShared={routesShared}>
                  {editing ? (
                    // The same table as during the workout (B22-14).
                    <View>
                      <SetHeader unitLabels={labels} timed={ex.measurement === 'time' || ex.measurement === 'distance_time'} />
                      {ex.sets.map((set, i) => (
                        <SetRow
                          key={set.id}
                          set={set}
                          measurement={ex.measurement}
                          draft={drafts[set.id] ?? { a: '', b: '' }}
                          unitLabels={labels}
                          onChange={d => setDrafts(prev => ({ ...prev, [set.id]: d }))}
                          onToggleDone={() => toggleDone(ex, set)}
                          alwaysEditable
                          table
                          first={i === 0}
                        />
                      ))}
                    </View>
                  ) : undefined}
                </LoggedExerciseCard>
              );
            })}
        </ScrollView>
        {editing && (
          <View style={{ padding: spacing.lg, paddingBottom: spacing.lg + bottomInset, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.ground }}>
            <PrimaryButton label="Save changes" icon={generalIcons.check} busy={saving} onPress={save} />
          </View>
        )}
      </KeyboardAvoiding>
  );
  // Inside another screen the host already keeps clear of the display's edges; a second safe-area view here took the side column off again.
  if (embedded) return <View style={{ flex: 1, backgroundColor: colors.ground }}>{body}</View>;
  return (
    <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: colors.ground }}>
      {body}
    </SafeAreaView>
  );
};

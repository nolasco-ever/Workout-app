import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { TabNavigator } from './TabNavigator';
import { NotificationsScreen } from '../screens/Tabs/Home/screens/NotificationsScreen';
import { type EditorMode, type PlansStackParams } from '../screens/Plans/routes';
import { PlanEditorProvider } from '../screens/Plans/PlanEditorContext';
import { PlansScreen } from '../screens/Plans/screens/PlansScreen';
import { PlanOverviewScreen } from '../screens/Plans/screens/PlanOverviewScreen';
import { PlanEditScreen } from '../screens/Plans/screens/PlanEditScreen';
import { PlanBasicsScreen } from '../screens/Plans/screens/PlanBasicsScreen';
import { PlanWorkoutsScreen } from '../screens/Plans/screens/PlanWorkoutsScreen';
import { WorkoutEditorScreen } from '../screens/Plans/screens/WorkoutEditorScreen';
import { ExerciseEntryScreen } from '../screens/Plans/screens/ExerciseEntryScreen';
import { PlanScheduleScreen } from '../screens/Plans/screens/PlanScheduleScreen';
import { PlanReviewScreen } from '../screens/Plans/screens/PlanReviewScreen';
import { AuthStack } from '../screens/Auth/AuthStack';
import { OnboardingStack } from '../screens/Onboarding/OnboardingStack';
import { AccountScreen } from '../screens/Tabs/Profile/screens/AccountScreen';
import { UnitsScreen } from '../screens/Tabs/Profile/screens/UnitsScreen';
import { AppleHealthScreen } from '../screens/Tabs/Profile/screens/AppleHealthScreen';
import { HealthImportScreen, type HealthImportParams } from '../screens/Tabs/Workout/screens/HealthImportScreen';
import { healthService } from '../data/health';
import { HistoryScreen } from '../screens/Tabs/Profile/screens/HistoryScreen';
import { NotificationSettingsScreen } from '../screens/Tabs/Profile/screens/NotificationSettingsScreen';
import { PlaceholderScreen } from '../screens/placeholderScreen';
import { ExerciseDetailScreen } from '../screens/Tabs/Workout/screens/ExerciseDetailScreen';
import { SessionScreen } from '../screens/Tabs/Workout/screens/SessionScreen';
import { SessionCompleteScreen } from '../screens/Tabs/Workout/screens/SessionCompleteScreen';
import { SharingScreen } from '../screens/Tabs/Profile/screens/SharingScreen';
import { MissedWorkoutParams, MissedWorkoutScreen } from '../screens/Tabs/Workout/screens/MissedWorkoutScreen';
import { runPlanSplits } from '../data/services/planSplitService';
import { SessionExercisesScreen } from '../screens/Tabs/Workout/screens/SessionExercisesScreen';
import { SessionDetailScreen } from '../screens/Tabs/Workout/screens/SessionDetailScreen';
import { CycleReviewScreen } from '../screens/Tabs/Workout/screens/CycleReviewScreen';
import { WorkoutPreviewScreen } from '../screens/Tabs/Workout/screens/WorkoutPreviewScreen';
import { ActivePlanWorkoutsScreen } from '../screens/Tabs/Workout/screens/ActivePlanWorkoutsScreen';
import { ExercisePickerScreen } from '../screens/Plans/screens/ExercisePickerScreen';
import { QuickWorkoutKindScreen } from '../screens/Tabs/Workout/screens/QuickWorkoutKindScreen';
import type { SessionRoutes } from '../screens/Tabs/Workout/sessionRoutes';
import { BuddiesScreen } from '../screens/Buddies/BuddiesScreen';
import { CardStack } from '../screens/Buddies/CardStack';
import { BuddyCardScreen } from '../screens/Buddies/BuddyCardScreen';
import { ReactionsParams, ReactionsScreen } from '../screens/Buddies/ReactionsScreen';
import { BuddyActivityScreen } from '../screens/Buddies/BuddyActivityScreen';
import { BuddyPlansScreen } from '../screens/Buddies/BuddyPlansScreen';
import { BuddyPlanScreen } from '../screens/Buddies/BuddyPlanScreen';
import { BuddyWorkoutScreen } from '../screens/Buddies/BuddyWorkoutScreen';
import { AchievementsScreen } from '../screens/Achievements/AchievementsScreen';
import { BadgeScreen } from '../screens/Achievements/BadgeScreen';
import { AchievementFamilyId, Plan, Cycle, Occurrence } from '../data/models';
import type { BuddyRoutes } from '../screens/Buddies/routes';
import { HeaderButton } from '../components/headers/HeaderButton';
import { generalIcons } from '../components/icons/icon-library';
import { devFlags } from '../dev/flags';
import { useStackOptions } from '../navigation/stackOptions';
import { useAuth } from '../data/auth/AuthProvider';
import { ensurePhotoCacheable } from '../data/services/profileService';
import { startWatchMetricsSync } from '../data/liveActivity/watchMetrics';
import { useWatchHome } from '../data/hooks/useWatchHome';
import { useTheme } from '../theme';

export type AppStackParams = BuddyRoutes & SessionRoutes & ReactionsParams & HealthImportParams & Omit<PlansStackParams, 'ExercisePickerScreen' | 'ExerciseDetailScreen'> & {
    AuthStack: undefined;
    OnboardingStack: undefined;
    TabNavigator: undefined;
    NotificationsScreen: undefined;
    AccountScreen: undefined;
    UnitsScreen: undefined;
    /** Profile › Apple Health (B22-19): steps and weight, and importing workouts. Also opened from Home's steps card. */
    AppleHealthScreen: undefined;
    HistoryScreen: undefined;
    NotificationSettingsScreen: undefined;
    PlaceholderScreen: { title: string };
    /** How-to for an exercise opened from a buddy's plan or the running workout's picker; the plan creator and Workout tab have their own copies. */
    ExerciseDetailScreen: { exerciseId: string; knownAs?: string; addToSession?: boolean; swapForSessionExerciseId?: string; addToWorkoutId?: string };
    /** The badge grid; `achievementId` opens that badge's family. */
    AchievementsScreen: { achievementId?: string } | undefined;
    BadgeScreen: { family: AchievementFamilyId; tier: number };
    /** A logged workout or a cycle's review, pushed over whatever is open (a badge, the notifications feed) so back returns there. The tabs have their own copies for their own lists. */
    SessionDetailScreen: { sessionId: string; workoutName?: string };
    /** The review of a finished cycle: by id, or with the plan and cycle in hand straight from the Workout tab. */
    CycleReviewScreen: { plan: Plan; cycle: Cycle; cycleId?: undefined } | { cycleId: string; plan?: undefined; cycle?: undefined };
    /** A planned workout before it starts, from the Workout tab: over the tabs, so no tab bar (build 22 feedback). */
    WorkoutPreviewScreen: { plan: Plan; cycle: Cycle; occurrence: Occurrence };
    /** Workout missed (v1 #7): a modal asking what to do with the latest missed day. */
    MissedWorkoutScreen: MissedWorkoutParams;
    /** What buddies see, opened from outside the Profile tab (a Notice's button, v1 #10.10), so back returns there. The Profile tab has its own copy. */
    SharingScreen: undefined;
};

const Stack = createNativeStackNavigator<AppStackParams>();

/**
 * Routes by account state. No session sees the welcome screen; a signed-in
 * user without onboarding sees onboarding; everyone else the tabs. React Navigation swaps the route set, so there's nothing to
 * navigate to manually after signing in or out.
 */
export const AppStack = () => {
    const opts = useStackOptions();
    const { colors } = useTheme();
    // The plan steps' titles: numbered while creating, plain while editing a part from the hub.
    const step = (n: number, title: string) => ({ route }: { route: { params?: { mode?: EditorMode } } }) => opts.screen(route.params?.mode === 'edit' ? title : `${title}  ·  ${n} of 4`);
    const { ready, uid, profile } = useAuth();
    const bypass = __DEV__ && devFlags.startAtTabs;
    const signedIn = bypass || !!uid;
    const onboarded = bypass || !!profile?.onboardingCompletedAt;

    // The profile photo is shown on several screens; make sure it caches and is already fetched.
    const photoUrl = profile?.photoUrl ?? null;
    // The Apple Watch's calories and heart rate for each finished workout, saved onto it (v1 #6).
    useEffect(() => (uid ? startWatchMetricsSync(uid) : undefined), [uid]);
    // Existing plans split once into strength, stretching and cardio (v1 #10.11); waits while a workout is going.
    const profileReady = !!profile;
    useEffect(() => {
        if (uid && profile && profile.onboardingCompletedAt) runPlanSplits(uid, profile).catch(err => console.warn('plan split failed', err));
        // Once the account is known; it checks each plan's own mark, so running again is harmless.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [uid, profileReady]);
    // The Watch's home with no workout running: today's workout, the cycle, and starting one from the wrist.
    useWatchHome();
    useEffect(() => {
        if (uid && photoUrl) ensurePhotoCacheable(uid, photoUrl).catch(() => undefined);
    }, [uid, photoUrl]);

    if (!ready) {
        return (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ground }}>
                <ActivityIndicator color={colors.inkMuted} />
            </View>
        );
    }

    return (
        <PlanEditorProvider>
        <Stack.Navigator screenOptions={{ ...opts.base, headerShown: false }}>
            {!signedIn ? (
                <Stack.Screen name="AuthStack" component={AuthStack} options={{ animation: 'fade' }} />
            ) : !onboarded ? (
                <Stack.Screen name="OnboardingStack" component={OnboardingStack} options={{ animation: 'fade', gestureEnabled: false }} />
            ) : (
                <>
                    <Stack.Screen name="TabNavigator" component={TabNavigator} options={{ animation: 'fade', gestureEnabled: false }} />
                    <Stack.Screen name="NotificationsScreen" component={NotificationsScreen} options={opts.screen('Notifications')} />
                    <Stack.Screen name="AccountScreen" component={AccountScreen} options={opts.screen('Account')} />
                    <Stack.Screen name="UnitsScreen" component={UnitsScreen} options={opts.screen('Units')} />
                    <Stack.Screen name="AppleHealthScreen" component={AppleHealthScreen} options={{ ...opts.screen(healthService.platformName === 'none' ? 'Health' : healthService.platformName), headerLargeTitle: true }} />
                    <Stack.Screen name="HistoryScreen" component={HistoryScreen} options={opts.screen('History')} />
                    <Stack.Screen name="NotificationSettingsScreen" component={NotificationSettingsScreen} options={opts.screen('Notifications')} />
                    <Stack.Screen name="PlaceholderScreen" component={PlaceholderScreen} options={({ route }) => opts.screen(route.params.title)} />
                    {/* The plan screens, pushed like any other (they were a stack of their own once). Creating walks four numbered steps; editing opens one part at a time from the hub. */}
                    <Stack.Screen name="PlansScreen" component={PlansScreen} options={opts.screen('My plans')} />
                    <Stack.Screen name="PlanOverviewScreen" component={PlanOverviewScreen} options={opts.screen('Plan')} />
                    <Stack.Screen name="PlanEditScreen" component={PlanEditScreen} options={opts.screen('Edit plan')} />
                    <Stack.Screen name="PlanBasicsScreen" component={PlanBasicsScreen} options={step(1, 'Basics')} />
                    <Stack.Screen name="PlanWorkoutsScreen" component={PlanWorkoutsScreen} options={step(2, 'Workouts')} />
                    <Stack.Screen name="WorkoutEditorScreen" component={WorkoutEditorScreen} options={opts.screen('Workout')} />
                    <Stack.Screen name="ExerciseEntryScreen" component={ExerciseEntryScreen} options={({ navigation }) => opts.modal('Exercise', () => <HeaderButton icon={generalIcons.xMark} accessibilityLabel="Close" onPress={() => navigation.goBack()} />)} />
                    <Stack.Screen name="PlanScheduleScreen" component={PlanScheduleScreen} options={step(3, 'Schedule')} />
                    <Stack.Screen name="PlanReviewScreen" component={PlanReviewScreen} options={step(4, 'Review')} />
                    <Stack.Screen name="BuddiesScreen" component={BuddiesScreen} options={opts.screen('Buddies')} />
                    {/* Your own card slides up from the Profile header; swipe it down (or X) to put it away. The scanner pushes inside the sheet. */}
                    <Stack.Screen name="CardStack" component={CardStack} options={{ presentation: 'modal', headerShown: false }} />
                    {/* A card is a sheet with an X: it can be brought up from a link, a scan, or the buddies list. */}
                    {/* A modal rather than a sheet, so filtering by emoji never resizes it (owner, 2026-10-24). */}
                    <Stack.Screen name="ReactionsScreen" component={ReactionsScreen} options={({ navigation, route }) => opts.modal(`Reactions · ${Object.keys(route.params.reactions ?? {}).length}`, () => <HeaderButton icon={generalIcons.xMark} accessibilityLabel="Close" onPress={() => navigation.goBack()} />)} />
                    <Stack.Screen name="BuddyCardScreen" component={BuddyCardScreen} options={({ navigation, route }) => opts.modal(route.params.displayName ?? 'Iron Card', () => <HeaderButton icon={generalIcons.xMark} accessibilityLabel="Close" onPress={() => navigation.goBack()} />)} />
                    <Stack.Screen name="AchievementsScreen" component={AchievementsScreen} options={opts.screen('Achievements')} />
                    {/* One badge on black, so the header goes dark with it. */}
                    <Stack.Screen name="BadgeScreen" component={BadgeScreen} options={{ ...opts.screen(''), headerStyle: { backgroundColor: '#000000' }, headerTintColor: '#FFFFFF', headerTitleStyle: { color: '#FFFFFF' }, contentStyle: { backgroundColor: '#000000' } }} />
                    {/* Reached from a badge's "Earned in" pill, a notification or an in-app banner: pushed here so back goes to where the tap was. */}
                    <Stack.Screen name="SessionDetailScreen" component={SessionDetailScreen} options={({ route }) => opts.screen(route.params.workoutName ?? 'Workout')} />
                    <Stack.Screen name="WorkoutPreviewScreen" component={WorkoutPreviewScreen} options={({ route }) => opts.screen(route.params.occurrence.workoutName ?? 'Workout')} />
                    <Stack.Screen name="CycleReviewScreen" component={CycleReviewScreen} options={opts.screen('Cycle review')} />
                    <Stack.Screen name="SharingScreen" component={SharingScreen} options={opts.screen('What buddies see')} />
                    {/* The Apple Health sheet slides up over the Workout tab (B22-19). */}
                    <Stack.Screen name="HealthImportScreen" component={HealthImportScreen} options={({ navigation }) => opts.modal('From Apple Health', () => <HeaderButton icon={generalIcons.xMark} accessibilityLabel="Close" onPress={() => navigation.goBack()} />)} />
                    <Stack.Screen name="MissedWorkoutScreen" component={MissedWorkoutScreen} options={({ navigation }) => opts.modal('Workout missed', () => <HeaderButton icon={generalIcons.xMark} accessibilityLabel="Close" onPress={() => navigation.goBack()} />)} />
                    <Stack.Screen name="BuddyActivityScreen" component={BuddyActivityScreen} options={opts.screen('Buddy activity')} />
                    <Stack.Screen name="BuddyPlansScreen" component={BuddyPlansScreen} options={opts.screen('Plans from buddies')} />
                    <Stack.Screen name="BuddyPlanScreen" component={BuddyPlanScreen} options={opts.screen('Plan')} />
                    <Stack.Screen name="BuddyWorkoutScreen" component={BuddyWorkoutScreen} options={({ route }) => opts.screen(route.params.displayName?.split(' ')[0] ?? 'Workout')} />
                    {/* Legacy Swap (v1 #6b): temporary, for testers whose exercises the library move matched wrong. Over the tabs, so the tab bar never covers its buttons. */}
                    <Stack.Screen name="ExerciseDetailScreen" component={ExerciseDetailScreen} options={({ navigation }) => opts.modal('How to', () => <HeaderButton icon={generalIcons.xMark} accessibilityLabel="Close" onPress={() => navigation.goBack()} />)} />
                    {/* The running workout, over the tabs: a focus mode with no tab bar. Draws its own header row (see SessionScreen) so the title stays centred beside the rest pill. */}
                    <Stack.Screen name="QuickWorkoutKindScreen" component={QuickWorkoutKindScreen} options={({ navigation }) => opts.modal('Quick workout', () => <HeaderButton icon={generalIcons.xMark} accessibilityLabel="Close" onPress={() => navigation.goBack()} />)} />
                    <Stack.Screen name="SessionScreen" component={SessionScreen} options={({ route }) => ({ ...opts.screen(route.params.session.workoutName), headerShown: false, gestureEnabled: false })} />
                    <Stack.Screen name="SessionCompleteScreen" component={SessionCompleteScreen} options={{ ...opts.base, headerShown: false, animation: 'fade', gestureEnabled: false }} />
                    <Stack.Screen name="SessionExercisesScreen" component={SessionExercisesScreen} options={({ navigation, route }) => opts.modal(route.params.workoutName, () => <HeaderButton icon={generalIcons.xMark} accessibilityLabel="Close" onPress={() => navigation.goBack()} />)} />
                    <Stack.Screen name="ActivePlanWorkoutsScreen" component={ActivePlanWorkoutsScreen} options={({ navigation }) => opts.modal('Active plan workouts', () => <HeaderButton icon={generalIcons.xMark} accessibilityLabel="Close" onPress={() => navigation.goBack()} />)} />
                    <Stack.Screen name="ExercisePickerScreen" component={ExercisePickerScreen} options={({ navigation, route }) => opts.modal(route.params.mode === 'swap' ? 'Swap exercise' : 'Add exercise', () => <HeaderButton icon={generalIcons.xMark} accessibilityLabel="Close" onPress={() => navigation.goBack()} />)} />
                </>
            )}
        </Stack.Navigator>
        </PlanEditorProvider>
    );
};

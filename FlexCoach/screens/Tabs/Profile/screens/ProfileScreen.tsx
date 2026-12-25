import React, { useState, useRef } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from '../../../../components/layout/SafeAreaView';
import { NavigationProp, useNavigation, useScrollToTop } from '@react-navigation/native';
import { useAuth } from '../../../../data/auth/AuthProvider';
import { authService } from '../../../../data/auth/authService';
import { usePlans } from '../../../../data/hooks/usePlans';
import { useProfilePhoto } from '../../../../data/hooks/useProfilePhoto';
import { CustomText } from '../../../../components/text/customText';
import { SurfaceCard } from '../../../../components/cards/SurfaceCard';
import { Row } from '../../../../components/list-items/Row';
import { Icon } from '../../../../components/icons/Icon';
import { directionIcons, generalIcons } from '../../../../components/icons/icon-library';
import { useAchievements } from '../../../../data/hooks/useAchievements';
import { features } from '../../../../config/features';
import { useTheme } from '../../../../theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProfileStackParams } from '../ProfileStack';
import { useTabBarSidePlaced, useTabScrollInset } from '../../../../navigation/useTabBarInset';
import { useLayoutFamily } from '../../../../components/layout/useLayoutFamily';
import { StickyTabHeader, estimateStickyHeaderHeight } from '../../../../components/headers/StickyTabHeader';
import { EDIT_BADGE, PhotoOrigin, ProfilePhotoModal } from '../../../../components/media/ProfilePhotoModal';
import { AvatarPicker } from '../../../../components/media/AvatarPicker';
import { Avatar } from '../../../../components/buddies/Avatar';
import { avatarIdOf } from '../../../../data/engine/avatars';
import { AppStackParams } from '../../../../appNavigators/AppStack';
import { dateLabel } from '../../../../components/charts/scale';
import { toLocalDate } from '../../../../data/engine/dates';
import { healthService } from '../../../../data/health';

/** The avatar on the Profile tab. Big enough to be the focus of the top of the page. */
const AVATAR = 120;

/** The column's width on a wide window, centred: a settings list across the whole display reads as a stretched phone. */
const COLUMN_MAX_WIDTH = 560;

export const ProfileScreen = () => {
  const navigation = useNavigation<NavigationProp<ProfileStackParams & AppStackParams>>();
  const achievements = useAchievements(false);
  const { colors, spacing } = useTheme();
  const bottomInset = useTabScrollInset();
  const insets = useSafeAreaInsets();
  // The title row is a bar over the scroll view; the content starts under it.
  const [headerHeight, setHeaderHeight] = useState(() => estimateStickyHeaderHeight(insets.top, spacing));
  const wide = useLayoutFamily() === 'wide';
  // Room under the last card: less when no tab bar floats over the bottom.
  const bottomRoom = useTabBarSidePlaced() ? spacing.lg : spacing.xxl;
  const { profile, user } = useAuth();
  const { plans } = usePlans();
  const photo = useProfilePhoto();
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoOrigin, setPhotoOrigin] = useState<PhotoOrigin | null>(null);
  const [avatarOpen, setAvatarOpen] = useState(false);
  /**
   * The photo sheet draws its own copy of the avatar and the edit badge; ours
   * hide while it's up so nothing shows through when the big photo is dragged.
   */
  const [avatarHidden, setAvatarHidden] = useState(false);
  const avatarRef = useRef<React.ComponentRef<typeof View>>(null);
  // Tapping the Profile tab while it is open scrolls back to the top.
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useScrollToTop(scrollRef);
  /** Measure the avatar first so the big photo can grow out of it. */
  const openPhoto = () => {
    const show = () => setPhotoOpen(true);
    if (!avatarRef.current) return show();
    avatarRef.current.measureInWindow((x: number, y: number, w: number) => {
      setPhotoOrigin(Number.isFinite(x) && Number.isFinite(y) && w > 0 ? { x, y, size: w } : null);
      show();
    });
  };
  const active = plans.find(p => p.status === 'active');
  const joined = profile ? dateLabel(toLocalDate(new Date(profile.createdAt))) : null;
  const placeholder = (title: string) => () => navigation.navigate('PlaceholderScreen', { title });
  // What's on in Apple Health, in a line (B22-19): workout import is iPhone only.
  const healthName = healthService.platformName === 'none' ? 'Health' : healthService.platformName;
  const healthOn = [profile?.healthConnectedAt ? 'Steps and weight' : null, Platform.OS === 'ios' && profile?.healthWorkouts?.on ? 'Workouts' : null].filter(Boolean);
  const healthLine = healthOn.length ? healthOn.join(' · ') : 'Off';

  const signOut = () =>
    Alert.alert('Sign out?', 'Your data stays in your account. Sign back in any time.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => authService.signOut().catch(err => Alert.alert("Couldn't sign out", err.message)) },
    ]);

  // The tab in pieces; the layout family arranges them below.
  const identity = (
            <View style={{ alignItems: 'center', gap: spacing.sm }}>
              <TouchableOpacity ref={avatarRef} onPress={openPhoto} disabled={photo.busy} accessibilityRole="button" accessibilityLabel="View or change profile photo" style={{ width: AVATAR, height: AVATAR, opacity: avatarHidden ? 0 : 1 }}>
                <Avatar uri={profile?.photoUrl} name={profile?.displayName} size={AVATAR} fallback="icon" />
                {/* Edit badge so the avatar reads as tappable. */}
                <View style={{ position: 'absolute', right: 0, bottom: 0, width: EDIT_BADGE, height: EDIT_BADGE, borderRadius: EDIT_BADGE / 2, backgroundColor: colors.selected, borderWidth: 3, borderColor: colors.ground, alignItems: 'center', justifyContent: 'center' }}>
                  {photo.busy ? <ActivityIndicator size="small" color={colors.onSelected} /> : <Icon icon={generalIcons.pencil} size={18} color={colors.onSelected} strokeWidth={2.5} />}
                </View>
              </TouchableOpacity>
              <CustomText variant="heading">{profile?.displayName ?? 'Your name'}</CustomText>
              <CustomText variant="caption" color={colors.inkMuted}>{joined ? `Training since ${joined}` : ' '}</CustomText>
            </View>
  );
  const achievementsCard = (
            <TouchableOpacity onPress={() => navigation.navigate('AchievementsScreen')} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Achievements" disabled={!features.achievements}>
              <SurfaceCard>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                  <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon icon={generalIcons.award} size={20} color={colors.ink} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <CustomText variant="bodyStrong">Achievements</CustomText>
                    <CustomText variant="caption" color={colors.inkMuted}>
                      {!features.achievements
                        ? 'Milestones for streaks, volume, and records land in a later update.'
                        : achievements.unlocks.length === 0
                        ? 'Finish a workout to earn your first badge.'
                        : `${achievements.earned}/${achievements.total} badges unlocked`}
                    </CustomText>
                  </View>
                  {features.achievements && <Icon icon={directionIcons.angleRight} size={18} color={colors.inactive} />}
                </View>
              </SurfaceCard>
            </TouchableOpacity>
  );
  const training = (
            <View style={{ gap: spacing.sm }}>
              <CustomText variant="overline" color={colors.inkMuted}>Training</CustomText>
              <SurfaceCard style={{ padding: 0 }}>
                <Row icon={generalIcons.dumbbell} iconColor={colors.ink} title="My plans" description={active ? `Active: ${active.name}` : 'No active plan'} onPress={() => navigation.navigate('PlansScreen')} />
                <Row icon={generalIcons.clock} title="History" description="Every workout you've logged" divider onPress={() => navigation.navigate('HistoryScreen')} />
                <Row icon={generalIcons.users} title="Buddies" description="Train alongside people you know" divider onPress={() => navigation.navigate('BuddiesScreen')} />
              </SurfaceCard>
            </View>
  );
  const settings = (
            <View style={{ gap: spacing.sm }}>
              <CustomText variant="overline" color={colors.inkMuted}>Settings</CustomText>
              <SurfaceCard style={{ padding: 0 }}>
                <Row icon={generalIcons.bell} title="Notifications" description="Reminders, rest timer, buddy activity" onPress={() => navigation.navigate('NotificationSettingsScreen')} />
                <Row icon={generalIcons.eye} title="What buddies see" description="Workouts, records, totals, skipped days" divider onPress={() => navigation.navigate('SharingScreen')} />
                <Row icon={generalIcons.ruler} title="Units" description={`${profile?.weightUnit === 'kg' ? 'Kilograms' : 'Pounds'} · ${profile?.distanceUnit === 'km' ? 'Kilometres' : 'Miles'}`} divider onPress={() => navigation.navigate('UnitsScreen')} />
                <Row icon={generalIcons.heart} title={healthName} description={healthLine} divider onPress={() => navigation.navigate('AppleHealthScreen')} />
                <Row icon={generalIcons.user} title="Account" description={user?.email ?? undefined} divider onPress={() => navigation.navigate('AccountScreen')} />
                <Row icon={generalIcons.key} title="Privacy" divider onPress={placeholder('Privacy')} />
                <Row icon={generalIcons.envelope} title="Contact us" divider onPress={placeholder('Contact us')} />
              </SurfaceCard>
            </View>
  );
  const signOutCard = (
            <SurfaceCard style={{ padding: 0 }}>
              <Row icon={generalIcons.signOut} title="Sign out" tone="destructive" chevron={false} onPress={signOut} />
            </SurfaceCard>
  );

  return (
    <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: colors.ground }}>
      <ScrollView showsVerticalScrollIndicator={false} ref={scrollRef} contentContainerStyle={{ padding: spacing.lg, paddingTop: headerHeight + spacing.lg, gap: spacing.lg, paddingBottom: bottomRoom + bottomInset }}>
        {/* On a wide window the column keeps a comfortable width, centred, instead of stretching across the display. */}
        <View style={wide ? { width: '100%', maxWidth: COLUMN_MAX_WIDTH, alignSelf: 'center', gap: spacing.lg } : { gap: spacing.lg }}>
          {identity}
          {achievementsCard}
          {training}
          {settings}
          {signOutCard}
        </View>
      </ScrollView>
      <StickyTabHeader title="Profile" action={{ icon: generalIcons.users, accessibilityLabel: 'Buddies and my Iron Card', onPress: () => navigation.navigate('CardStack') }} onHeight={setHeaderHeight} />
      <ProfilePhotoModal
        open={photoOpen}
        origin={photoOrigin}
        uri={profile?.photoUrl ?? null}
        busy={photo.busy}
        onClose={() => {
          setPhotoOpen(false);
          setAvatarHidden(false);
        }}
        onShown={() => setAvatarHidden(true)}
        onChooseLibrary={() => photo.pick('library')}
        onTakePhoto={() => photo.pick('camera')}
        onChooseAvatar={() => {
          // One sheet at a time: let the photo sheet finish closing first.
          setPhotoOpen(false);
          setTimeout(() => setAvatarOpen(true), 320);
        }}
        onRemove={() => photo.remove().then(() => setPhotoOpen(false))}
      />
      <AvatarPicker open={avatarOpen} selected={avatarIdOf(profile?.photoUrl)} onClose={() => setAvatarOpen(false)} onSelect={id => photo.chooseAvatar(id)} />
    </SafeAreaView>
  );
};

import { Id } from '../models';

/** Firestore collection and document paths. Keep in sync with firestore.rules. */
export const paths = {
  user: (uid: Id) => `users/${uid}`,
  plans: (uid: Id) => `users/${uid}/plans`,
  plan: (uid: Id, planId: Id) => `users/${uid}/plans/${planId}`,
  cycles: (uid: Id) => `users/${uid}/cycles`,
  cycle: (uid: Id, cycleId: Id) => `users/${uid}/cycles/${cycleId}`,
  sessions: (uid: Id) => `users/${uid}/sessions`,
  session: (uid: Id, sessionId: Id) => `users/${uid}/sessions/${sessionId}`,
  /** What was decided about each Apple Health workout, by Health's id (B22-19). */
  healthImports: (uid: Id) => `users/${uid}/healthImports`,
  healthImport: (uid: Id, externalId: string) => `users/${uid}/healthImports/${externalId}`,
  bodyWeight: (uid: Id) => `users/${uid}/bodyWeight`,
  bodyWeightEntry: (uid: Id, entryId: Id) => `users/${uid}/bodyWeight/${entryId}`,
  achievements: (uid: Id) => `users/${uid}/achievements`,
  achievement: (uid: Id, achievementId: Id) => `users/${uid}/achievements/${achievementId}`,
  planUses: (uid: Id) => `users/${uid}/planUses`,
  planUse: (uid: Id, buddyUid: Id) => `users/${uid}/planUses/${buddyUid}`,
  buddies: (uid: Id) => `users/${uid}/buddies`,
  buddy: (uid: Id, otherUid: Id) => `users/${uid}/buddies/${otherUid}`,
  customExercises: (uid: Id) => `users/${uid}/customExercises`,
  customExercise: (uid: Id, exerciseId: Id) => `users/${uid}/customExercises/${exerciseId}`,
  notifications: (uid: Id) => `users/${uid}/notifications`,
  notification: (uid: Id, notificationId: Id) => `users/${uid}/notifications/${notificationId}`,
  /** The running workout's Live Activity, for the server's rest-over push. */
  liveActivity: (uid: Id, sessionId: Id) => `users/${uid}/liveActivities/${sessionId}`,
  devices: (uid: Id) => `users/${uid}/devices`,
  device: (uid: Id, token: string) => `users/${uid}/devices/${token}`,
  publicProfile: (uid: Id) => `publicProfiles/${uid}`,
  activity: (uid: Id) => `users/${uid}/activity`,
  activityItem: (uid: Id, activityId: Id) => `users/${uid}/activity/${activityId}`,
  inviteCode: (code: string) => `inviteCodes/${code}`,
};

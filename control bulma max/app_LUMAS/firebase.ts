import {getAuth, type User} from '@react-native-firebase/auth';
import {
  get,
  getDatabase,
  ref,
  serverTimestamp,
  update,
} from '@react-native-firebase/database';

export const auth = getAuth();
export const database = getDatabase();
export type {User};

export type ProfileFields = {
  name?: string;
  email?: string;
  phone?: string;
  provider?: string;
};

/**
 * Creates the user profile on first sign-in and updates the safe, user-owned
 * fields on every subsequent sign-in. Realtime Database creates the path and
 * fields automatically when this update runs.
 */
export async function upsertUserProfile(
  user: User,
  fields: ProfileFields = {},
) {
  const profileRef = ref(database, `users/${user.uid}/profile`);
  const snapshot = await get(profileRef);
  const existing = (snapshot.val() || {}) as Record<string, unknown>;
  const provider =
    fields.provider || user.providerData[0]?.providerId || 'password';

  await update(profileRef, {
    uid: user.uid,
    name: fields.name ?? user.displayName ?? existing.name ?? '',
    email: fields.email ?? user.email ?? existing.email ?? '',
    phone: fields.phone ?? user.phoneNumber ?? existing.phone ?? '',
    provider,
    photoURL: user.photoURL ?? existing.photoURL ?? '',
    createdAt: existing.createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastLoginAt: serverTimestamp(),
  });

  return get(profileRef);
}

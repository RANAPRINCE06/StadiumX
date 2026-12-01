import type { User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import { fetchCurrentSpringUserProfile } from './api';
import { ensureUserProfile } from '@/lib/db';
import type { BackendUserProfile, UserProfile, UserRole } from '../types';

export interface AuthSyncDependencies {
  resolveFirestoreRole: (firebaseUser: User) => Promise<UserRole>;
  ensureFirestoreProfile: (firebaseUser: User) => Promise<void>;
  fetchSpringUserProfile: () => Promise<BackendUserProfile>;
  setUser: (user: UserProfile | null) => void;
  setActiveRole: (role: UserRole) => void;
  setBackendUserLoading: () => void;
  setBackendUser: (profile: BackendUserProfile | null) => void;
  setBackendSyncError: (message: string) => void;
  clearBackendUser: () => void;
  isDev?: boolean;
  onInitialized?: () => void;
}

const VALID_UI_ROLES: ReadonlySet<string> = new Set(['user', 'staff', 'admin']);

export async function defaultResolveFirestoreRole(
  firebaseUser: User,
  isDev: boolean = import.meta.env.DEV,
): Promise<UserRole> {
  const email = firebaseUser.email || '';
  let role: UserRole = 'user';

  try {
    const userDocRef = doc(db, 'users', firebaseUser.uid);
    const snap = await getDoc(userDocRef);
    const firestoreRole = snap.exists() ? snap.data()?.role : undefined;
    if (typeof firestoreRole === 'string' && VALID_UI_ROLES.has(firestoreRole)) {
      role = firestoreRole as UserRole;
    } else if (isDev && email.toLowerCase() === 'admin@stadiumx.com') {
      role = 'admin';
    } else if (isDev && email.toLowerCase() === 'vip@stadiumx.com') {
      role = 'staff';
    }
  } catch {
    if (isDev && email.toLowerCase() === 'admin@stadiumx.com') {
      role = 'admin';
    } else if (isDev && email.toLowerCase() === 'vip@stadiumx.com') {
      role = 'staff';
    }
  }

  return role;
}

export function createAuthSessionCoordinator(deps: AuthSyncDependencies) {
  let latestEpoch = 0;

  const invalidate = (): number => {
    latestEpoch += 1;
    return latestEpoch;
  };

  const handleAuthChange = async (firebaseUser: User | null): Promise<void> => {
    const epoch = invalidate();
    const isCurrent = () => epoch === latestEpoch;

    if (!firebaseUser) {
      deps.clearBackendUser();
      deps.setUser(null);
      deps.onInitialized?.();
      return;
    }

    deps.setBackendUserLoading();

    const springSyncPromise = deps
      .fetchSpringUserProfile()
      .then((backendProfile) => {
        if (!isCurrent()) {
          return;
        }
        deps.setBackendUser(backendProfile);
      })
      .catch((error: unknown) => {
        if (!isCurrent()) {
          return;
        }
        const message =
          error instanceof Error
            ? error.message
            : 'Failed to load authoritative backend user profile';
        console.warn('[StadiumX] Spring Boot user sync warning:', message);
        deps.setBackendSyncError(message);
      });

    try {
      const role = await deps.resolveFirestoreRole(firebaseUser);
      deps.ensureFirestoreProfile(firebaseUser).catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn('[StadiumX] Profile creation sync note:', msg);
      });

      if (!isCurrent()) {
        return;
      }

      const email = firebaseUser.email || '';
      deps.setUser({
        uid: firebaseUser.uid,
        email: email || 'fan@stadiumx.com',
        displayName:
          firebaseUser.displayName ||
          (role === 'admin'
            ? 'Admin Operator'
            : role === 'staff'
              ? 'VIP Staff'
              : 'Customer'),
        photoURL: firebaseUser.photoURL,
        role,
      });
      deps.setActiveRole(role);
    } finally {
      if (isCurrent()) {
        deps.onInitialized?.();
      }
    }

    await springSyncPromise;
  };

  return {
    handleAuthChange,
    invalidate,
  };
}

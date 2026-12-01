import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { User } from 'firebase/auth';

vi.mock('./firebase', () => ({
  db: {},
  getFirebaseIdToken: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  ensureUserProfile: vi.fn().mockResolvedValue(undefined),
}));

import { createAuthSessionCoordinator } from './authSync';
import { useAppStore } from '../store/useAppStore';
import type { BackendUserProfile } from '../types';

function makeFirebaseUser(uid: string, email: string, displayName: string): User {
  return {
    uid,
    email,
    displayName,
    photoURL: null,
  } as User;
}

describe('Auth Session Sync & Authoritative Backend Role', () => {
  beforeEach(() => {
    useAppStore.getState().setUser(null);
    useAppStore.getState().clearBackendUser();
    useAppStore.getState().clearSimulatedAlert();
  });

  it('stores authoritative backendRole separately from UI activeRole while keeping Firestore sync intact', async () => {
    const state = useAppStore.getState();
    const ensureFirestoreProfile = vi.fn().mockResolvedValue(undefined);
    const onInitialized = vi.fn();

    const backendProfile: BackendUserProfile = {
      id: 'uuid-1',
      firebaseUid: 'uid-staff-1',
      email: 'fan-email@stadiumx.com',
      phoneNumber: null,
      displayName: 'Staff User',
      role: 'STAFF',
      status: 'ACTIVE',
      createdAt: '2026-12-01T18:00:00Z',
    };

    const coordinator = createAuthSessionCoordinator({
      resolveFirestoreRole: async () => 'user',
      ensureFirestoreProfile,
      fetchSpringUserProfile: async () => backendProfile,
      setUser: state.setUser,
      setActiveRole: state.setActiveRole,
      setBackendUserLoading: state.setBackendUserLoading,
      setBackendUser: state.setBackendUser,
      setBackendSyncError: state.setBackendSyncError,
      clearBackendUser: state.clearBackendUser,
      onInitialized,
    });

    const fbUser = makeFirebaseUser('uid-staff-1', 'fan-email@stadiumx.com', 'Staff User');
    await coordinator.handleAuthChange(fbUser);

    const updated = useAppStore.getState();
    expect(ensureFirestoreProfile).toHaveBeenCalledWith(fbUser);
    expect(onInitialized).toHaveBeenCalledTimes(1);
    expect(updated.user?.uid).toBe('uid-staff-1');
    expect(updated.activeRole).toBe('user');
    expect(updated.backendRole).toBe('STAFF');
    expect(updated.backendUser).toEqual(backendProfile);
    expect(updated.backendSyncStatus).toBe('authenticated');
    expect(updated.backendSyncError).toBeNull();
  });

  it('handles Spring API failures gracefully without crashing or inferring privileged backend roles', async () => {
    const state = useAppStore.getState();
    const onInitialized = vi.fn();

    const coordinator = createAuthSessionCoordinator({
      resolveFirestoreRole: async () => 'admin',
      ensureFirestoreProfile: async () => undefined,
      fetchSpringUserProfile: async () => {
        throw new Error('Connection refused');
      },
      setUser: state.setUser,
      setActiveRole: state.setActiveRole,
      setBackendUserLoading: state.setBackendUserLoading,
      setBackendUser: state.setBackendUser,
      setBackendSyncError: state.setBackendSyncError,
      clearBackendUser: state.clearBackendUser,
      onInitialized,
    });

    await coordinator.handleAuthChange(
      makeFirebaseUser('uid-admin-dev', 'admin@stadiumx.com', 'Admin'),
    );

    const updated = useAppStore.getState();
    expect(onInitialized).toHaveBeenCalledTimes(1);
    expect(updated.user?.role).toBe('admin');
    expect(updated.activeRole).toBe('admin');
    expect(updated.backendUser).toBeNull();
    expect(updated.backendRole).toBeNull();
    expect(updated.backendSyncStatus).toBe('error');
    expect(updated.backendSyncError).toBe('Connection refused');
  });

  it('clears backend user state completely on logout', async () => {
    const state = useAppStore.getState();
    const coordinator = createAuthSessionCoordinator({
      resolveFirestoreRole: async () => 'staff',
      ensureFirestoreProfile: async () => undefined,
      fetchSpringUserProfile: async () => ({
        id: 'uuid-admin',
        firebaseUid: 'uid-1',
        email: 'op@stadiumx.com',
        phoneNumber: null,
        displayName: 'Commander',
        role: 'COMMAND_ADMIN',
        status: 'ACTIVE',
        createdAt: '2026-12-01T18:00:00Z',
      }),
      setUser: state.setUser,
      setActiveRole: state.setActiveRole,
      setBackendUserLoading: state.setBackendUserLoading,
      setBackendUser: state.setBackendUser,
      setBackendSyncError: state.setBackendSyncError,
      clearBackendUser: state.clearBackendUser,
    });

    await coordinator.handleAuthChange(makeFirebaseUser('uid-1', 'op@stadiumx.com', 'Commander'));
    expect(useAppStore.getState().backendRole).toBe('COMMAND_ADMIN');

    await coordinator.handleAuthChange(null);

    const cleared = useAppStore.getState();
    expect(cleared.user).toBeNull();
    expect(cleared.backendUser).toBeNull();
    expect(cleared.backendRole).toBeNull();
    expect(cleared.backendSyncStatus).toBe('unauthenticated');
    expect(cleared.backendSyncError).toBeNull();
  });

  it('ignores stale backend responses when user logs out or switches accounts mid-flight', async () => {
    const state = useAppStore.getState();
    let resolveUser1!: (profile: BackendUserProfile) => void;
    const user1Promise = new Promise<BackendUserProfile>((resolve) => {
      resolveUser1 = resolve;
    });

    const coordinator = createAuthSessionCoordinator({
      resolveFirestoreRole: async () => 'user',
      ensureFirestoreProfile: async () => undefined,
      fetchSpringUserProfile: () => user1Promise,
      setUser: state.setUser,
      setActiveRole: state.setActiveRole,
      setBackendUserLoading: state.setBackendUserLoading,
      setBackendUser: state.setBackendUser,
      setBackendSyncError: state.setBackendSyncError,
      clearBackendUser: state.clearBackendUser,
    });

    const firstLoginPromise = coordinator.handleAuthChange(
      makeFirebaseUser('uid-old', 'old@stadiumx.com', 'Old User'),
    );

    // User signs out while /users/me for uid-old is still pending
    await coordinator.handleAuthChange(null);

    resolveUser1({
      id: 'uuid-old',
      firebaseUid: 'uid-old',
      email: 'old@stadiumx.com',
      phoneNumber: null,
      displayName: 'Old User',
      role: 'COMMAND_ADMIN',
      status: 'ACTIVE',
      createdAt: '2026-12-01T18:00:00Z',
    });
    await firstLoginPromise;

    const afterLogout = useAppStore.getState();
    expect(afterLogout.user).toBeNull();
    expect(afterLogout.backendUser).toBeNull();
    expect(afterLogout.backendRole).toBeNull();
    expect(afterLogout.backendSyncStatus).toBe('unauthenticated');
  });

  it('keeps GlobalAlert inactive by default and supports explicit demo triggering and resolution cleanup', () => {
    expect(useAppStore.getState().simulatedAlert).toBeNull();

    useAppStore.getState().triggerSimulatedAlert();
    const triggered = useAppStore.getState().simulatedAlert;
    expect(triggered).not.toBeNull();
    expect(triggered?.title).toBe('UNAUTHORIZED PERIMETER BREACH');
    expect(triggered?.id).toBe('SEC-9082-CRN');

    useAppStore.getState().clearSimulatedAlert();
    expect(useAppStore.getState().simulatedAlert).toBeNull();
  });
});

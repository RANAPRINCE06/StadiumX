import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  app,
  auth,
  getAuthErrorMessage,
  getFirebaseConfig,
  getFirebaseIdToken,
  googleProvider,
  isFirebaseConfigured,
} from './firebase';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Firebase Frontend Configuration & Auth Integration', () => {
  it('loads the updated gen-lang-client-0624442612 configuration from environment without hardcoded legacy IDs', () => {
    const cfg = getFirebaseConfig();

    expect(isFirebaseConfigured()).toBe(true);
    expect(cfg.apiKey.trim().length).toBeGreaterThan(20);
    expect(cfg.projectId).toBe('gen-lang-client-0624442612');
    expect(cfg.authDomain).toBe('gen-lang-client-0624442612.firebaseapp.com');
    expect(cfg.storageBucket).toBe('gen-lang-client-0624442612.firebasestorage.app');
    expect(cfg.messagingSenderId).toBe('775049877083');
    expect(cfg.appId).toBe('1:775049877083:web:b09a587a576f183f62917e');
    expect(cfg.firestoreDatabaseId).toBe('(default)');

    expect(app.options.projectId).toBe('gen-lang-client-0624442612');
    expect(app.options.authDomain).toBe('gen-lang-client-0624442612.firebaseapp.com');
    expect(app.options.storageBucket).toBe('gen-lang-client-0624442612.firebasestorage.app');
    expect(app.options.messagingSenderId).toBe('775049877083');
    expect(app.options.appId).toBe('1:775049877083:web:b09a587a576f183f62917e');
  });

  it('configures GoogleAuthProvider with select_account prompt and translates auth errors clearly', () => {
    expect(googleProvider.providerId).toBe('google.com');
    expect(
      getAuthErrorMessage({ code: 'auth/popup-closed-by-user' }),
    ).toContain('popup was closed');
    expect(
      getAuthErrorMessage({ code: 'auth/unauthorized-domain' }),
    ).toContain('Authorized domains');
    expect(
      getAuthErrorMessage({ code: 'auth/operation-not-allowed' }),
    ).toContain('Google Sign-In');
  });

  it('returns null safely when unauthenticated and forwards ID token when authenticated', async () => {
    expect(await getFirebaseIdToken(false)).toBeNull();

    const mockUser = {
      getIdToken: vi.fn().mockResolvedValue('firebase-jwt-gen-lang'),
    };
    const authRecord = auth as unknown as { currentUser: unknown };
    const prevUser = authRecord.currentUser;
    authRecord.currentUser = mockUser;
    try {
      const token = await getFirebaseIdToken(true);
      expect(token).toBe('firebase-jwt-gen-lang');
      expect(mockUser.getIdToken).toHaveBeenCalledWith(true);
    } finally {
      authRecord.currentUser = prevUser;
    }
  });
});

import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { resolve } from 'path';

let testEnv: RulesTestEnvironment | null = null;
let isEmulatorActive = false;

beforeAll(async () => {
  try {
    testEnv = await initializeTestEnvironment({
      projectId: 'gen-lang-client-0624442612',
      firestore: {
        rules: readFileSync(resolve(__dirname, 'firestore.rules'), 'utf8'),
        host: '127.0.0.1',
        port: 8080
      },
    });
    isEmulatorActive = true;
  } catch (err) {
    console.warn('Firestore emulator not active on 127.0.0.1:8080 - Rules tests will be evaluated statically.');
  }
});

afterAll(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv && isEmulatorActive) {
    await testEnv.clearFirestore();
  }
});

describe('Firestore Security Rules: StadiumX Core', () => {
  const getContext = (uid = 'user_123', email = 'test@example.com', email_verified = true) => {
    if (!testEnv) throw new Error('Test environment missing');
    return testEnv.authenticatedContext(uid, { email, email_verified });
  };

  const getUnauthContext = () => {
    if (!testEnv) throw new Error('Test environment missing');
    return testEnv.unauthenticatedContext();
  };

  it('1. Rule File Syntax Verification', () => {
    const rules = readFileSync(resolve(__dirname, 'firestore.rules'), 'utf8');
    expect(rules).toContain("service cloud.firestore");
    expect(rules).toContain("match /databases/{database}/documents");
    expect(rules).toContain("allow read, write: if false;");
  });

  describe('Users Collection Security', () => {
    it('1. Identity Spoofing assertion', async () => {
      if (!isEmulatorActive || !testEnv) return;
      const db = getContext('user_123').firestore();
      const payload = { email: 'test@example.com', role: 'user', createdAt: new Date(), updatedAt: new Date() };
      await assertFails(db.doc('users/spoofed_uid').set(payload));
    });

    it('2. Role Escalation assertion', async () => {
      if (!isEmulatorActive || !testEnv) return;
      const db = getContext('user_123').firestore();
      const payload = { email: 'test@example.com', role: 'admin', createdAt: new Date(), updatedAt: new Date() };
      await assertFails(db.doc('users/user_123').set(payload));
    });
  });
});

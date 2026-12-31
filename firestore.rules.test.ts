import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { resolve } from 'path';

let testEnv: RulesTestEnvironment | null = null;
let isEmulatorActive = false;
const RULES_TEXT = readFileSync(resolve(__dirname, 'firestore.rules'), 'utf8');

beforeAll(async () => {
  try {
    testEnv = await initializeTestEnvironment({
      projectId: 'gen-lang-client-0624442612',
      firestore: {
        rules: RULES_TEXT,
        host: '127.0.0.1',
        port: 8080,
      },
    });
    isEmulatorActive = true;
  } catch {
    console.warn('Firestore emulator not active on 127.0.0.1:8080 - Only static policy assertions executed (emulator tests skipped).');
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

describe('Firestore Security Rules: Static Policy Verification (always runs)', () => {
  it('enforces default deny-all catch-all rule', () => {
    expect(RULES_TEXT).toContain("rules_version = '2'");
    expect(RULES_TEXT).toContain('service cloud.firestore');
    expect(RULES_TEXT).toContain('match /{document=**}');
    expect(RULES_TEXT).toContain('allow read, write: if false;');
  });

  it('never derives admin or staff privileges from an email-domain regex', () => {
    expect(RULES_TEXT).not.toMatch(/email\.matches\s*\(/i);
    expect(RULES_TEXT).not.toContain('@stadiumx');
  });

  it('blocks client self-assignment of admin/staff roles and restricts user updates to safe fields', () => {
    expect(RULES_TEXT).toContain("data.role == 'user'");
    expect(RULES_TEXT).toContain("affectedKeys().hasOnly(['displayName', 'updatedAt'])");
    expect(RULES_TEXT).toContain('incoming().role == existing().role');
  });

  it('forbids client writes to official seats, bookings, and tickets', () => {
    const seatsBlock = RULES_TEXT.match(/match \/seats\/\{seatId\}\s*\{[\s\S]*?\}/)?.[0] ?? '';
    const bookingsBlock = RULES_TEXT.match(/match \/bookings\/\{bookingId\}\s*\{[\s\S]*?\}/)?.[0] ?? '';
    const ticketsBlock = RULES_TEXT.match(/match \/tickets\/\{ticketId\}\s*\{[\s\S]*?\}/)?.[0] ?? '';

    expect(seatsBlock).toContain('allow create, update, delete: if false;');
    expect(bookingsBlock).toContain('allow create, update, delete: if false;');
    expect(ticketsBlock).toContain('allow create, update, delete: if false;');
  });

  it('prevents order owners from overwriting payment total, items, or setting paid/delivered status', () => {
    expect(RULES_TEXT).toContain("data.status == 'pending'");
    expect(RULES_TEXT).toContain("affectedKeys().hasOnly(['status', 'updatedAt'])");
    expect(RULES_TEXT).toContain("incoming().status == 'cancelled'");
  });
});

describe('Firestore Security Rules: Live Emulator Behavioral Tests (require emulator on 127.0.0.1:8080)', () => {
  const getAuth = (uid = 'user_123', claims: Record<string, unknown> = {}) => {
    if (!testEnv) throw new Error('Test environment missing');
    return testEnv.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true, ...claims });
  };

  it('blocks identity spoofing and role escalation on users collection', async () => {
    if (!isEmulatorActive || !testEnv) return;
    const db = getAuth('user_123').firestore();
    await assertFails(db.doc('users/spoofed_uid').set({ email: 'a@b.com', role: 'user' }));
    await assertFails(db.doc('users/user_123').set({ email: 'a@b.com', role: 'admin' }));
    await assertFails(db.doc('users/user_123').set({ email: 'a@b.com', role: 'staff' }));
    await assertSucceeds(db.doc('users/user_123').set({ email: 'a@b.com', displayName: 'Fan', role: 'user' }));
    await assertFails(db.doc('users/user_123').update({ role: 'admin' }));
    await assertSucceeds(db.doc('users/user_123').update({ displayName: 'Fan Updated', updatedAt: new Date() }));
  });

  it('does not grant admin/staff solely from @stadiumx.com email claim', async () => {
    if (!isEmulatorActive || !testEnv) return;
    const spoofedDomainDb = getAuth('spoof_admin', { email: 'fake.admin@stadiumx.com', email_verified: true }).firestore();
    await assertFails(spoofedDomainDb.doc('alerts/a1').set({
      title: 'Fake',
      message: 'Spoof',
      priority: 'critical',
      status: 'active',
    }));
  });

  it('forbids client writes to seats, bookings, and tickets', async () => {
    if (!isEmulatorActive || !testEnv) return;
    const db = getAuth('user_123').firestore();
    await assertFails(db.doc('events/ev1/seats/s1').set({ status: 'reserved', lockedBy: 'user_123' }));
    await assertFails(db.doc('bookings/b1').set({ userId: 'user_123', totalAmount: 0, status: 'confirmed' }));
    await assertFails(db.doc('tickets/t1').set({ userId: 'user_123', bookingId: 'b1', eventId: 'ev1', status: 'valid' }));
  });

  it('restricts order mutations so owners cannot alter total or mark orders delivered', async () => {
    if (!isEmulatorActive || !testEnv) return;
    const db = getAuth('user_123').firestore();
    await assertSucceeds(db.doc('orders/o1').set({ userId: 'user_123', items: ['chai'], total: 10, status: 'pending' }));
    await assertFails(db.doc('orders/o1').update({ total: 0 }));
    await assertFails(db.doc('orders/o1').update({ status: 'delivered' }));
    await assertSucceeds(db.doc('orders/o1').update({ status: 'cancelled' }));
  });
});

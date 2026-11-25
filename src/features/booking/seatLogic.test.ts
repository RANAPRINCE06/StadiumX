import { describe, it, expect } from 'vitest';

export function calculateSeatPrice(tier: 'VIP' | 'CAT1' | 'CAT2' | 'CAT3', isPeak = false): number {
  const basePrices = {
    VIP: 250,
    CAT1: 150,
    CAT2: 95,
    CAT3: 55,
  };
  const base = basePrices[tier] || 55;
  return isPeak ? base * 1.2 : base;
}

export function validateSeatLock(seat: { status: string; lockedBy?: string | null; lockedAt?: number }, currentUserId: string): boolean {
  if (seat.status === 'booked') return false;
  if (seat.status === 'available') return true;
  if (seat.status === 'reserved') {
    if (seat.lockedBy === currentUserId) return true;
    const lockAgeMs = Date.now() - (seat.lockedAt || 0);
    // Lock expires after 10 minutes (600,000 ms)
    if (lockAgeMs > 600000) return true;
  }
  return false;
}

describe('Seat Allocation & Pricing Logic', () => {
  it('calculates correct base prices per tier', () => {
    expect(calculateSeatPrice('VIP')).toBe(250);
    expect(calculateSeatPrice('CAT1')).toBe(150);
    expect(calculateSeatPrice('CAT2')).toBe(95);
    expect(calculateSeatPrice('CAT3')).toBe(55);
  });

  it('applies 20% surge during peak events', () => {
    expect(calculateSeatPrice('VIP', true)).toBe(300);
    expect(calculateSeatPrice('CAT3', true)).toBe(66);
  });

  it('allows user to reserve an available seat', () => {
    const availableSeat = { status: 'available' };
    expect(validateSeatLock(availableSeat, 'user_1')).toBe(true);
  });

  it('denies user from reserving an already booked seat', () => {
    const bookedSeat = { status: 'booked' };
    expect(validateSeatLock(bookedSeat, 'user_1')).toBe(false);
  });

  it('allows same user to re-lock their reserved seat', () => {
    const reservedSeat = { status: 'reserved', lockedBy: 'user_1', lockedAt: Date.now() };
    expect(validateSeatLock(reservedSeat, 'user_1')).toBe(true);
  });

  it('denies different user from locking a fresh reservation', () => {
    const reservedSeat = { status: 'reserved', lockedBy: 'user_1', lockedAt: Date.now() };
    expect(validateSeatLock(reservedSeat, 'user_2')).toBe(false);
  });

  it('allows different user to claim an expired seat lock (> 10 mins)', () => {
    const expiredLockTime = Date.now() - 700000; // 11 mins ago
    const expiredSeat = { status: 'reserved', lockedBy: 'user_1', lockedAt: expiredLockTime };
    expect(validateSeatLock(expiredSeat, 'user_2')).toBe(true);
  });
});

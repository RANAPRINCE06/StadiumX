import { describe, it, expect } from 'vitest';

export interface ScheduledSlot {
  eventId: string;
  venueId: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
}

export function hasSchedulingConflict(existing: ScheduledSlot[], newSlot: ScheduledSlot): boolean {
  return existing.some((slot) => {
    if (slot.venueId !== newSlot.venueId || slot.date !== newSlot.date) {
      return false;
    }
    // Time overlap check
    const existingStart = slot.startTime;
    const existingEnd = slot.endTime;
    const newStart = newSlot.startTime;
    const newEnd = newSlot.endTime;

    return newStart < existingEnd && newEnd > existingStart;
  });
}

describe('Venue Scheduling Conflict Detection', () => {
  const existingSchedule: ScheduledSlot[] = [
    {
      eventId: 'evt_1',
      venueId: 'wembley',
      date: '2026-06-01',
      startTime: '18:00',
      endTime: '22:00',
    },
  ];

  it('detects no collision for different venues on same date', () => {
    const newSlot: ScheduledSlot = {
      eventId: 'evt_2',
      venueId: 'modi',
      date: '2026-06-01',
      startTime: '18:00',
      endTime: '22:00',
    };
    expect(hasSchedulingConflict(existingSchedule, newSlot)).toBe(false);
  });

  it('detects no collision for same venue on different dates', () => {
    const newSlot: ScheduledSlot = {
      eventId: 'evt_3',
      venueId: 'wembley',
      date: '2026-06-02',
      startTime: '18:00',
      endTime: '22:00',
    };
    expect(hasSchedulingConflict(existingSchedule, newSlot)).toBe(false);
  });

  it('detects collision for overlapping time slots at same venue', () => {
    const overlappingSlot: ScheduledSlot = {
      eventId: 'evt_4',
      venueId: 'wembley',
      date: '2026-06-01',
      startTime: '20:00',
      endTime: '23:00',
    };
    expect(hasSchedulingConflict(existingSchedule, overlappingSlot)).toBe(true);
  });
});

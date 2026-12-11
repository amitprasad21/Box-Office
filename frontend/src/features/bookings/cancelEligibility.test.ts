import { describe, expect, it } from 'vitest';
import { canCancel } from './cancelEligibility';
import { bookingA } from '../../test/fixtures';

const now = new Date('2027-01-16T13:00:00.000Z'); // one hour before Event A starts

function withEvent(changes: Partial<typeof bookingA.event>) {
  return { ...bookingA, event: { ...bookingA.event, ...changes } };
}

describe('canCancel (SCREEN-SPECIFICATIONS §6.2, TC-UNIT-UI-02)', () => {
  it('allows a CONFIRMED booking for an upcoming, live event', () => {
    expect(canCancel(bookingA, now)).toBe(true);
  });

  it('refuses a CANCELLED booking', () => {
    expect(canCancel({ ...bookingA, status: 'CANCELLED' }, now)).toBe(false);
  });

  it('refuses once the event has started', () => {
    expect(canCancel(withEvent({ startsAt: '2027-01-16T12:00:00.000Z' }), now)).toBe(false);
  });

  it('refuses at the exact start instant (startsAt === now, BR-05)', () => {
    expect(canCancel(withEvent({ startsAt: now.toISOString() }), now)).toBe(false);
  });

  it('refuses when the event was deleted, even if upcoming and confirmed (DEC-057)', () => {
    expect(canCancel(withEvent({ isDeleted: true }), now)).toBe(false);
  });

  it('refuses a confirmed booking on a deleted started event (DEC-057)', () => {
    const booking = withEvent({ isDeleted: true, startsAt: '2027-01-16T12:00:00.000Z' });
    expect(canCancel(booking, now)).toBe(false);
  });
});

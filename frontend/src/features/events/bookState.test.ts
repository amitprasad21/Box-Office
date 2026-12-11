import { describe, expect, it } from 'vitest';
import { getBookState } from './bookState';
import { eventA } from '../../test/fixtures';

const now = new Date('2027-01-16T13:00:00.000Z'); // one hour before Event A starts

describe('getBookState (SCREEN-SPECIFICATIONS §5.3, TC-UNIT-UI-01)', () => {
  it('is STARTED once startsAt has passed', () => {
    expect(getBookState({ ...eventA, startsAt: '2027-01-16T12:59:59.999Z' }, now)).toBe('STARTED');
  });

  it('is SOLD_OUT when no seats are left', () => {
    expect(getBookState({ ...eventA, seatsAvailable: 0 }, now)).toBe('SOLD_OUT');
  });

  it('is STARTED when the event has started and is sold out (DEC-061)', () => {
    const event = { ...eventA, startsAt: '2027-01-16T12:00:00.000Z', seatsAvailable: 0 };
    expect(getBookState(event, now)).toBe('STARTED');
  });

  it('is STARTED at the exact start instant (startsAt === now)', () => {
    expect(getBookState({ ...eventA, startsAt: now.toISOString() }, now)).toBe('STARTED');
  });

  it('is BOOKABLE when upcoming with seats left', () => {
    expect(getBookState({ ...eventA, seatsAvailable: 1 }, now)).toBe('BOOKABLE');
  });
});

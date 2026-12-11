import type { Category, Event } from '../../lib/api';
import { rupeesToPaise, toDateTimeLocal } from '../../lib/format';
import type { FieldMessages } from '../../lib/forms';
import type { CreateEventBody, UpdateEventBody } from './useEventMutations';

/** The event form's controlled values: everything is the string the input holds. */
export interface EventFormValues {
  code: string;
  name: string;
  venue: string;
  category: Category | '';
  /** Local "YYYY-MM-DDTHH:mm" from <input type="datetime-local">. */
  startsAt: string;
  /** Rupees as typed, e.g. "1499.00". */
  ticketPrice: string;
  capacity: string;
  imageUrl: string;
  description: string;
}

/**
 * HTML compiles pattern attributes with the RegExp v flag, so the hyphen is escaped. Lower
 * case and surrounding spaces are allowed because the server trims and uppercases the code.
 */
export const CODE_PATTERN = '\\s*[A-Za-z0-9\\-]{3,20}\\s*';
export const IMAGE_URL_PATTERN = 'https?://.+';

/** Client copy per field (SCREEN-SPECIFICATIONS §7.1). Input names match API fields. */
export const EVENT_FIELD_MESSAGES: FieldMessages = {
  code: { invalid: 'Use 3 to 20 letters, digits or hyphens.' },
  name: { invalid: 'Enter the event name (up to 120 characters).' },
  venue: { invalid: 'Enter the venue (up to 120 characters).' },
  category: { invalid: 'Choose a category.' },
  startsAt: { invalid: 'Choose a date and time in the future.' },
  ticketPriceCents: { invalid: 'Enter a price from ₹0 to ₹1,00,000.' },
  capacity: { invalid: 'Enter a whole number from 1 to 100,000.' },
  imageUrl: { invalid: 'Enter a full web address starting with http:// or https://.' },
  description: { invalid: 'Use up to 2,000 characters.' },
};

const message = (field: string) => EVENT_FIELD_MESSAGES[field].invalid as string;

export const emptyEventValues = (): EventFormValues => ({
  code: '',
  name: '',
  venue: '',
  category: '',
  startsAt: '',
  ticketPrice: '',
  capacity: '',
  imageUrl: '',
  description: '',
});

/** Paise → rupees text without float arithmetic: 149900 → "1499.00". */
export function paiseToRupees(paise: number): string {
  return `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, '0')}`;
}

export function eventToValues(event: Event): EventFormValues {
  return {
    code: event.code,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: toDateTimeLocal(event.startsAt),
    ticketPrice: paiseToRupees(event.ticketPriceCents),
    capacity: String(event.capacity),
    imageUrl: event.imageUrl ?? '',
    description: event.description ?? '',
  };
}

/**
 * Rules the HTML attributes cannot express: whitespace-only text, a price that is not a
 * whole number of paise, and a start time that is not in the future. The start time is
 * checked on create, and on edit only when it changed (DEC-020).
 */
export function extraEventErrors(
  values: EventFormValues,
  { now, checkStartsAt }: { now: Date; checkStartsAt: boolean },
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (values.name.trim() === '') errors.name = message('name');
  if (values.venue.trim() === '') errors.venue = message('venue');
  const paise = rupeesToPaise(values.ticketPrice);
  if (paise === null || paise > 10_000_000) errors.ticketPriceCents = message('ticketPriceCents');
  const startsAt = new Date(values.startsAt);
  if (
    values.startsAt === '' ||
    Number.isNaN(startsAt.getTime()) ||
    (checkStartsAt && startsAt.getTime() <= now.getTime())
  ) {
    errors.startsAt = message('startsAt');
  }
  return errors;
}

const optional = (value: string) => (value.trim() === '' ? null : value.trim());

function detailFields(values: EventFormValues) {
  return {
    code: values.code.trim(),
    name: values.name.trim(),
    venue: values.venue.trim(),
    category: values.category as Category,
    startsAt: new Date(values.startsAt).toISOString(),
    ticketPriceCents: rupeesToPaise(values.ticketPrice) as number,
  };
}

/** POST body: empty description and image URL are omitted (§7.1). */
export function toCreateBody(values: EventFormValues): CreateEventBody {
  const body: CreateEventBody = { ...detailFields(values), capacity: Number(values.capacity) };
  const description = optional(values.description);
  const imageUrl = optional(values.imageUrl);
  if (description !== null) body.description = description;
  if (imageUrl !== null) body.imageUrl = imageUrl;
  return body;
}

/**
 * PUT body: every detail field, description and image URL always present (null when
 * emptied, DEC-058), never capacity or seatsAvailable (DEC-013). An unchanged start time is
 * sent as stored, so minute rounding in datetime-local never counts as a change.
 */
export function toUpdateBody(values: EventFormValues, original: Event): UpdateEventBody {
  const fields = detailFields(values);
  if (values.startsAt === toDateTimeLocal(original.startsAt)) fields.startsAt = original.startsAt;
  return {
    ...fields,
    description: optional(values.description),
    imageUrl: optional(values.imageUrl),
  };
}

/** "IST" (or "GMT+5:30" in some locales) for the Starts at hint (§8.3). */
export function timeZoneLabel(date: Date = new Date()): string {
  return (
    new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' })
      .formatToParts(date)
      .find((part) => part.type === 'timeZoneName')?.value ?? ''
  );
}

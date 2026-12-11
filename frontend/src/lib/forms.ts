import { useCallback, useState } from 'react';
import { ApiError, fieldErrors as detailsByField } from './api';
import { errorMessage, type ErrorContext } from './errorMessages';
import { shake } from './shake';

/**
 * Form validation with the Constraint Validation API (DEC-040). HTML attributes declare the
 * client rules; this module turns `validity` into the screen's own copy. No form library.
 */

export type ValidityKey =
  | 'valueMissing'
  | 'badInput'
  | 'typeMismatch'
  | 'patternMismatch'
  | 'tooShort'
  | 'tooLong'
  | 'rangeUnderflow'
  | 'rangeOverflow'
  | 'stepMismatch';

/** Per-field copy by validity flag; `invalid` covers any flag without its own message. */
export type FieldMessages = Record<string, Partial<Record<ValidityKey | 'invalid', string>>>;

export const FORM_ALERT_FALLBACK = 'Some fields need attention.';
const GENERIC_FIELD_MESSAGE = 'Check this field.';

const ORDER: ValidityKey[] = [
  'valueMissing',
  'badInput',
  'typeMismatch',
  'patternMismatch',
  'tooShort',
  'tooLong',
  'rangeUnderflow',
  'rangeOverflow',
  'stepMismatch',
];

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function controls(form: HTMLFormElement): Control[] {
  return Array.from(form.elements).filter(
    (el): el is Control =>
      (el instanceof HTMLInputElement ||
        el instanceof HTMLSelectElement ||
        el instanceof HTMLTextAreaElement) &&
      el.name !== '',
  );
}

/** First failing flag. Length limits are also checked directly: browsers only set tooShort
 *  and tooLong after a user edit, so a programmatically filled value would slip through. */
function failingKey(control: Control): ValidityKey | null {
  const failing = ORDER.find((key) => control.validity[key]);
  if (failing) return failing;
  if (control instanceof HTMLSelectElement) return null;
  const length = control.value.length;
  if (length > 0 && control.minLength > 0 && length < control.minLength) return 'tooShort';
  if (control.maxLength >= 0 && length > control.maxLength) return 'tooLong';
  return null;
}

/** { name: message } for every invalid named control, in DOM order. */
export function readValidity(
  form: HTMLFormElement,
  messages: FieldMessages,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const control of controls(form)) {
    if (control.name in errors) continue;
    const key = failingKey(control);
    if (!key) continue;
    const copy = messages[control.name];
    errors[control.name] = copy?.[key] ?? copy?.invalid ?? GENERIC_FIELD_MESSAGE;
  }
  return errors;
}

/** Focuses the first control (DOM order) that has an error, and shakes every invalid one (M7). */
function revealErrors(form: HTMLFormElement, errors: Record<string, string>): void {
  const invalid = controls(form).filter((control) => control.name in errors);
  invalid[0]?.focus();
  for (const control of invalid) shake(control);
}

export interface ServerErrorResult {
  fieldErrors: Record<string, string>;
  alert: string | null;
}

/** Codes that belong under one field rather than in the form alert (DESIGN-SYSTEM §13.15). */
const FIELD_CODES: Partial<Record<string, string>> = {
  EMAIL_TAKEN: 'email',
  EVENT_CODE_TAKEN: 'code',
};

/** Splits a failed request into field errors (for the given field names) and a form alert. */
export function mapServerError(
  error: unknown,
  fields: readonly string[],
  context?: ErrorContext,
): ServerErrorResult {
  if (error instanceof ApiError && error.code === 'VALIDATION_ERROR') {
    const fieldErrors: Record<string, string> = {};
    let unknown = error.details.length === 0;
    for (const [field, message] of Object.entries(detailsByField(error))) {
      if (fields.includes(field)) fieldErrors[field] = message;
      else unknown = true;
    }
    return { fieldErrors, alert: unknown ? FORM_ALERT_FALLBACK : null };
  }
  const field = error instanceof ApiError ? FIELD_CODES[error.code] : undefined;
  if (field && fields.includes(field)) {
    return { fieldErrors: { [field]: errorMessage(error, context) }, alert: null };
  }
  return { fieldErrors: {}, alert: errorMessage(error, context) };
}

/** Error state for one form: field errors under inputs plus one form-level alert. */
export function useFormErrors() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [alert, setAlert] = useState<string | null>(null);

  /** Client check on submit. `extra` holds cross-field errors (From ≤ To, Min ≤ Max). */
  const validate = useCallback(
    (form: HTMLFormElement, messages: FieldMessages, extra: Record<string, string> = {}) => {
      const next = { ...readValidity(form, messages), ...extra };
      setErrors(next);
      setAlert(null); // the form alert clears on the next submit
      if (Object.keys(next).length === 0) return true;
      revealErrors(form, next);
      return false;
    },
    [],
  );

  const applyServerError = useCallback(
    (form: HTMLFormElement, error: unknown, fields: readonly string[], context?: ErrorContext) => {
      const result = mapServerError(error, fields, context);
      setErrors(result.fieldErrors);
      setAlert(result.alert);
      revealErrors(form, result.fieldErrors);
      return result;
    },
    [],
  );

  const clearField = useCallback((name: string) => {
    setErrors((current) => {
      if (!(name in current)) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    setErrors({});
    setAlert(null);
  }, []);

  return { errors, alert, setAlert, validate, applyServerError, clearField, reset };
}

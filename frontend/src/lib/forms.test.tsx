import { useState, type FormEvent } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError, NetworkError } from './api';
import { mapServerError, readValidity, useFormErrors, type FieldMessages } from './forms';
import { Input } from '../components/ui/Input';

const messages: FieldMessages = {
  email: {
    valueMissing: 'Enter your email.',
    typeMismatch: 'Enter a valid email address.',
  },
  password: {
    valueMissing: 'Enter your password.',
    tooShort: 'Use 8 to 72 characters.',
  },
  seats: {
    valueMissing: 'Enter a whole number of seats, 1 or more.',
    rangeUnderflow: 'Enter a whole number of seats, 1 or more.',
  },
  code: { patternMismatch: 'Use 3 to 20 characters: A-Z, 0-9 or hyphen.' },
};

function TestForm({
  onValid = () => {},
  serverError,
}: {
  onValid?: () => void;
  serverError?: unknown;
}) {
  const [values, setValues] = useState({ email: '', password: '', seats: '', code: '' });
  const { errors, alert, validate, applyServerError, clearField } = useFormErrors();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validate(event.currentTarget, messages)) return;
    if (serverError) {
      applyServerError(event.currentTarget, serverError, ['email', 'password', 'seats', 'code']);
      return;
    }
    onValid();
  }

  const field = (name: keyof typeof values) => ({
    name,
    value: values[name],
    error: errors[name],
    onChange: (event: { target: { value: string } }) => {
      setValues((v) => ({ ...v, [name]: event.target.value }));
      clearField(name);
    },
  });

  return (
    <form noValidate onSubmit={onSubmit}>
      <div role="alert">{alert}</div>
      <Input label="Email" type="email" required {...field('email')} />
      <Input label="Password" type="password" required minLength={8} {...field('password')} />
      <Input label="Seats" type="number" min={1} {...field('seats')} />
      <Input label="Code" pattern="[A-Z0-9\-]{3,20}" {...field('code')} />
      <button type="submit">Save</button>
    </form>
  );
}

const submit = () => userEvent.click(screen.getByRole('button', { name: 'Save' }));

describe('readValidity (DEC-040)', () => {
  it('maps valueMissing, typeMismatch, tooShort, rangeUnderflow and patternMismatch to per-field copy', async () => {
    render(<TestForm />);
    await userEvent.type(screen.getByLabelText('Password'), 'short');
    await userEvent.type(screen.getByLabelText('Seats'), '0');
    await userEvent.type(screen.getByLabelText('Code'), 'ab');
    const form = screen.getByRole('button', { name: 'Save' }).closest('form')!;

    expect(readValidity(form, messages)).toEqual({
      email: 'Enter your email.',
      password: 'Use 8 to 72 characters.',
      seats: 'Enter a whole number of seats, 1 or more.',
      code: 'Use 3 to 20 characters: A-Z, 0-9 or hyphen.',
    });

    await userEvent.type(screen.getByLabelText('Email'), 'not-an-email');
    expect(readValidity(form, messages).email).toBe('Enter a valid email address.');
  });

  it('returns no errors for a valid form', async () => {
    render(<TestForm />);
    await userEvent.type(screen.getByLabelText('Email'), 'priya.sharma@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'long enough');
    const form = screen.getByRole('button', { name: 'Save' }).closest('form')!;

    expect(readValidity(form, messages)).toEqual({});
  });
});

describe('useFormErrors', () => {
  it('shows the errors under the fields and focuses the first invalid field; no submit', async () => {
    const onValid = vi.fn();
    render(<TestForm onValid={onValid} />);
    await userEvent.type(screen.getByLabelText('Email'), 'priya.sharma@example.com');

    await submit();

    expect(screen.getByLabelText('Password')).toHaveFocus();
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription('Enter your password.');
    expect(screen.getByLabelText('Email')).not.toHaveAttribute('aria-invalid');
    expect(onValid).not.toHaveBeenCalled();
  });

  it('clears a field error when that field is edited', async () => {
    render(<TestForm />);
    await submit();
    expect(screen.getByText('Enter your email.')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Email'), 'p');

    expect(screen.queryByText('Enter your email.')).not.toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
  });

  it('merges server VALIDATION_ERROR details under the matching fields', async () => {
    const error = new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed.', [
      { field: 'email', message: 'Email must be at most 254 characters.' },
    ]);
    render(<TestForm serverError={error} />);
    await userEvent.type(screen.getByLabelText('Email'), 'priya.sharma@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'long enough');

    await submit();

    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(
      'Email must be at most 254 characters.',
    );
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(screen.getByRole('alert')).toBeEmptyDOMElement();
  });

  it('puts details for unknown fields in a form alert reading "Some fields need attention."', async () => {
    const error = new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed.', [
      { field: 'role', message: 'Unrecognized key.' },
    ]);
    render(<TestForm serverError={error} />);
    await userEvent.type(screen.getByLabelText('Email'), 'priya.sharma@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'long enough');

    await submit();

    expect(screen.getByRole('alert')).toHaveTextContent('Some fields need attention.');
  });
});

describe('mapServerError', () => {
  const fields = ['email', 'password', 'code'];

  it('splits known and unknown VALIDATION_ERROR details', () => {
    const error = new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed.', [
      { field: 'password', message: 'Password must be 8-72 bytes.' },
      { field: 'role', message: 'Unrecognized key.' },
    ]);

    expect(mapServerError(error, fields)).toEqual({
      fieldErrors: { password: 'Password must be 8-72 bytes.' },
      alert: 'Some fields need attention.',
    });
  });

  it('maps EMAIL_TAKEN and EVENT_CODE_TAKEN under their fields', () => {
    expect(mapServerError(new ApiError(409, 'EMAIL_TAKEN', 'x'), fields)).toEqual({
      fieldErrors: { email: 'An account with this email already exists. Log in instead.' },
      alert: null,
    });
    expect(mapServerError(new ApiError(409, 'EVENT_CODE_TAKEN', 'x'), fields)).toEqual({
      fieldErrors: { code: 'This event code is already in use. Choose another.' },
      alert: null,
    });
  });

  it('puts any other error in the form alert using the mapped copy', () => {
    expect(mapServerError(new NetworkError(), fields)).toEqual({
      fieldErrors: {},
      alert: "Can't reach the server. Check your connection and try again.",
    });
    expect(
      mapServerError(
        new ApiError(401, 'UNAUTHENTICATED', 'Invalid email or password.'),
        fields,
        'login',
      ),
    ).toEqual({ fieldErrors: {}, alert: 'Invalid email or password.' });
  });
});

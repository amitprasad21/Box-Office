import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth, type LoginLocationState } from '../../auth/AuthContext';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useToast } from '../../components/ui/Toast';
import { ApiError, type AuthResponse } from '../../lib/api';
import { useFormErrors, type FieldMessages } from '../../lib/forms';
import { shake } from '../../lib/shake';
import { useLogin, useRegister } from './useAuthSubmit';

export type AuthMode = 'login' | 'register';

interface Values {
  name: string;
  email: string;
  password: string;
}

const FIELDS: Record<AuthMode, readonly string[]> = {
  login: ['email', 'password'],
  register: ['name', 'email', 'password'],
};

const EMAIL_MESSAGES = {
  valueMissing: 'Enter your email.',
  typeMismatch: 'Enter a valid email address.',
};
const PASSWORD_POLICY = 'Use 8 to 72 characters.';

/** Client copy per field and validity flag (SCREEN-SPECIFICATIONS §4 Fields). */
const MESSAGES: Record<AuthMode, FieldMessages> = {
  login: {
    email: EMAIL_MESSAGES,
    password: { valueMissing: 'Enter your password.', tooLong: 'Use at most 200 characters.' },
  },
  register: {
    name: { valueMissing: 'Enter your name.', tooLong: 'Use at most 100 characters.' },
    email: EMAIL_MESSAGES,
    password: { invalid: PASSWORD_POLICY },
  },
};

interface LocationState extends LoginLocationState {
  from?: { pathname?: string; search?: string };
}

export interface AuthFormProps {
  mode: AuthMode;
}

/**
 * Login and register form (one route, mode in the URL). Constraint Validation for client
 * rules (DEC-040); server errors use the UI's own code-mapped copy (DEC-063).
 */
export function AuthForm({ mode }: AuthFormProps) {
  const [values, setValues] = useState<Values>({ name: '', email: '', password: '' });
  const [emailTaken, setEmailTaken] = useState(false);
  const form = useFormErrors();
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const { login } = useAuth();
  const { show } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const loginMutation = useLogin();
  const registerMutation = useRegister();
  const pending = loginMutation.isPending || registerMutation.isPending;
  const isRegister = mode === 'register';

  // Errors belong to the mode they were raised in; switching clears them (typed values stay).
  const [shownMode, setShownMode] = useState(mode);
  if (shownMode !== mode) {
    setShownMode(mode);
    setEmailTaken(false);
    form.reset();
  }

  const from = (location.state as LocationState | null)?.from;
  // Only `from` travels with a mode switch; the session notice belongs to the first view.
  const switchState = from ? { from } : undefined;

  function onChange(event: ChangeEvent<HTMLInputElement>) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    form.clearField(name);
    if (name === 'email') setEmailTaken(false);
  }

  function onSuccess({ token, user }: AuthResponse) {
    login(token, user);
    if (isRegister) show(`Welcome, ${user.name}. Your account is ready.`);
    navigate(from?.pathname ? `${from.pathname}${from.search ?? ''}` : '/events', {
      replace: true,
    });
  }

  function onError(error: unknown) {
    if (!formRef.current) return;
    const result = form.applyServerError(formRef.current, error, FIELDS[mode], 'login');
    setEmailTaken(error instanceof ApiError && error.code === 'EMAIL_TAKEN');
    // The alert shakes except for RATE_LIMITED: the input is not wrong (M7).
    const rateLimited = error instanceof ApiError && error.code === 'RATE_LIMITED';
    if (result.alert && !rateLimited && alertRef.current) shake(alertRef.current);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setEmailTaken(false);
    if (!form.validate(event.currentTarget, MESSAGES[mode])) return;

    const { name, email, password } = values;
    if (isRegister) registerMutation.mutate({ name, email, password }, { onSuccess, onError });
    else loginMutation.mutate({ email, password }, { onSuccess, onError });
  }

  const emailError =
    emailTaken && form.errors.email ? (
      <>
        An account with this email already exists.{' '}
        <Link
          to="?mode=login"
          state={switchState}
          className="text-accent-ink underline hover:decoration-2"
        >
          Log in instead
        </Link>
        .
      </>
    ) : (
      form.errors.email
    );

  return (
    <form ref={formRef} noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
      {isRegister && (
        <Input
          label="Name"
          name="name"
          type="text"
          required
          maxLength={100}
          autoComplete="name"
          value={values.name}
          onChange={onChange}
          readOnly={pending}
          error={form.errors.name}
        />
      )}
      <Input
        label="Email"
        name="email"
        type="email"
        required
        autoComplete="email"
        value={values.email}
        onChange={onChange}
        readOnly={pending}
        error={emailError}
      />
      <Input
        // Remount on mode switch so the browser does not offer the wrong saved password.
        key={mode}
        label="Password"
        name="password"
        type="password"
        required
        {...(isRegister
          ? {
              minLength: 8,
              maxLength: 72,
              autoComplete: 'new-password',
              hint: '8 to 72 characters.',
            }
          : { maxLength: 200, autoComplete: 'current-password' })}
        value={values.password}
        onChange={onChange}
        readOnly={pending}
        error={form.errors.password}
      />
      <Alert ref={alertRef}>{form.alert}</Alert>
      <Button
        type="submit"
        size="lg"
        pending={pending}
        pendingLabel={isRegister ? 'Creating account…' : 'Logging in…'}
      >
        {isRegister ? 'Create account' : 'Log in'}
      </Button>
      <p className="text-body-sm text-ink-muted">
        {isRegister ? 'Already have an account? ' : 'New here? '}
        <Link
          to={isRegister ? '?mode=login' : '?mode=register'}
          state={switchState}
          className="inline-block py-0.5 font-semibold text-accent-ink underline hover:decoration-2"
        >
          {isRegister ? 'Log in' : 'Create an account'}
        </Link>
      </p>
    </form>
  );
}

import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useAuth, type LoginLocationState } from '../../auth/AuthContext';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ApiError } from '../../lib/api';
import { useFormErrors, type FieldMessages } from '../../lib/forms';
import { shake } from '../../lib/shake';
import { useLogin } from './useAuthSubmit';

interface Values {
  email: string;
  password: string;
}

const FIELDS = ['email', 'password'] as const;

/** Client copy per field and validity flag (SCREEN-SPECIFICATIONS §4 Fields). */
const MESSAGES: FieldMessages = {
  email: { valueMissing: 'Enter your email.', typeMismatch: 'Enter a valid email address.' },
  password: { valueMissing: 'Enter your password.', tooLong: 'Use at most 200 characters.' },
};

interface LocationState extends LoginLocationState {
  from?: { pathname?: string; search?: string };
}

/** Login form with Constraint Validation (DEC-040) and code-mapped copy (DEC-063). */
export function AuthForm() {
  const [values, setValues] = useState<Values>({ email: '', password: '' });
  const form = useFormErrors();
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const loginMutation = useLogin();
  const pending = loginMutation.isPending;

  function onChange(event: ChangeEvent<HTMLInputElement>) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    form.clearField(name);
  }

  function destination(): string {
    const from = (location.state as LocationState | null)?.from;
    return from?.pathname ? `${from.pathname}${from.search ?? ''}` : '/events';
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!form.validate(event.currentTarget, MESSAGES)) return;

    loginMutation.mutate(values, {
      onSuccess: ({ token, user }) => {
        login(token, user);
        navigate(destination(), { replace: true });
      },
      onError: (error) => {
        if (!formRef.current) return;
        const result = form.applyServerError(formRef.current, error, FIELDS, 'login');
        // The alert shakes except for RATE_LIMITED: the input is not wrong (M7).
        const rateLimited = error instanceof ApiError && error.code === 'RATE_LIMITED';
        if (result.alert && !rateLimited && alertRef.current) shake(alertRef.current);
      },
    });
  }

  return (
    <form ref={formRef} noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
      <Input
        label="Email"
        name="email"
        type="email"
        required
        autoComplete="email"
        value={values.email}
        onChange={onChange}
        readOnly={pending}
        error={form.errors.email}
      />
      <Input
        label="Password"
        name="password"
        type="password"
        required
        maxLength={200}
        autoComplete="current-password"
        value={values.password}
        onChange={onChange}
        readOnly={pending}
        error={form.errors.password}
      />
      <Alert ref={alertRef}>{form.alert}</Alert>
      <Button type="submit" size="lg" pending={pending} pendingLabel="Logging in…">
        Log in
      </Button>
    </form>
  );
}

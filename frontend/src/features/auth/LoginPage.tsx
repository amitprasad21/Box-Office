import { useLocation } from 'react-router';
import type { LoginLocationState } from '../../auth/AuthContext';
import { Alert } from '../../components/ui/Alert';
import { AuthForm } from './AuthForm';

/** /login: product statement, heading, session notice and the form (SCREEN-SPECIFICATIONS §4). */
export function LoginPage() {
  const location = useLocation();
  const expired = (location.state as LoginLocationState | null)?.reason === 'expired';

  return (
    <main id="main" className="mx-auto max-w-form px-4 py-16">
      <p className="font-display text-display-md">Box Office</p>
      <p>Book seats for concerts, talks, matches and shows.</p>
      <h1 className="font-display text-display-lg">Log in</h1>
      {expired && <Alert variant="info">Your session has ended. Log in again to continue.</Alert>}
      <AuthForm />
    </main>
  );
}

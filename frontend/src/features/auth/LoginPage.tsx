import { useEffect, useRef } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import type { LoginLocationState } from '../../auth/AuthContext';
import { Alert } from '../../components/ui/Alert';
import { AuthForm, type AuthMode } from './AuthForm';

/**
 * /login: poster field (lg+: 7/12 vermilion panel; below: a band on top) and the form column
 * (DESIGN-SYSTEM §14). No ticket perforation and no load animation on this page.
 */
export function LoginPage() {
  const location = useLocation();
  const expired = (location.state as LoginLocationState | null)?.reason === 'expired';
  const [params] = useSearchParams();
  // Mode lives in the URL so Back and shared links restore the right form.
  const mode: AuthMode = params.get('mode') === 'register' ? 'register' : 'login';

  // After a mode switch, focus moves to the new h1 (RESPONSIVE-AND-ACCESSIBILITY §4.7).
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownMode = useRef(mode);
  useEffect(() => {
    if (shownMode.current === mode) return;
    shownMode.current = mode;
    headingRef.current?.focus();
  }, [mode]);

  return (
    <main id="main" className="grid min-h-dvh grid-cols-1 bg-paper lg:grid-cols-12">
      <div className="flex flex-col justify-end gap-4 bg-accent p-8 text-on-inverse md:px-12 md:py-16 lg:col-span-7 lg:p-16">
        <p className="font-display text-display-xl text-balance">Box Office</p>
        <p className="max-w-[36ch] text-body-lg">
          Book seats for concerts, talks, matches and shows.
        </p>
      </div>
      <div className="flex items-start justify-center px-4 py-10 md:py-16 lg:col-span-5 lg:items-center lg:px-12">
        <div className="flex w-full max-w-form flex-col gap-6">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="font-display text-display-lg text-ink focus:outline-none"
          >
            {mode === 'register' ? 'Create an account' : 'Log in'}
          </h1>
          {expired && (
            <Alert variant="info">Your session has ended. Log in again to continue.</Alert>
          )}
          <AuthForm mode={mode} />
        </div>
      </div>
    </main>
  );
}

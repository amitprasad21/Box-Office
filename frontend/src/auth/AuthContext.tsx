import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { setOnUnauthenticated, type User } from '../lib/api';

/** localStorage keys (DEC-061). The token is never decoded on the client (DEC-029). */
export const TOKEN_KEY = 'auth.token';
export const USER_KEY = 'auth.user';

interface AuthState {
  token: string | null;
  user: User | null;
}

/** Why the session ended; 'expired' makes /login show the session-ended notice. */
export type LogoutReason = 'expired';

/** Router state passed to /login by logout(). */
export interface LoginLocationState {
  reason?: LogoutReason;
}

export interface AuthContextValue extends AuthState {
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (token: string, user: User) => void;
  logout: (reason?: LogoutReason) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const loggedOut: AuthState = { token: null, user: null };

function clearStoredAuth(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

function readStoredAuth(): AuthState {
  const token = localStorage.getItem(TOKEN_KEY);
  const rawUser = localStorage.getItem(USER_KEY);
  if (!token || !rawUser) return loggedOut;
  try {
    const user: unknown = JSON.parse(rawUser);
    if (isUser(user)) return { token, user };
  } catch {
    /* fall through: malformed JSON */
  }
  clearStoredAuth();
  return loggedOut;
}

function isUser(value: unknown): value is User {
  if (typeof value !== 'object' || value === null) return false;
  const { id, role } = value as Partial<User>;
  return typeof id === 'string' && (role === 'USER' || role === 'ADMIN');
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // Synchronous hydration: guards never see a logged-out first render.
  const [state, setState] = useState<AuthState>(readStoredAuth);

  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const login = useCallback((token: string, user: User) => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    setState({ token, user });
  }, []);

  const logout = useCallback(
    (reason?: LogoutReason) => {
      clearStoredAuth();
      setState(loggedOut);
      // No previous user's bookings may remain in the cache.
      queryClient.clear();
      const state: LoginLocationState | undefined = reason ? { reason } : undefined;
      navigate('/login', { replace: true, state });
    },
    [queryClient, navigate],
  );

  // A session 401 from any API call ends the session (DEC-041, DEC-060).
  useEffect(() => {
    setOnUnauthenticated(() => logout('expired'));
    return () => setOnUnauthenticated(null);
  }, [logout]);

  // Logging out in one tab logs out all tabs.
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === TOKEN_KEY && event.newValue === null) logout();
    }
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [logout]);

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      isAuthenticated: state.token !== null,
      isAdmin: state.user?.role === 'ADMIN',
      login,
      logout,
    }),
    [state, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}

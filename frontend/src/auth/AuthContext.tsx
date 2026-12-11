import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { User } from '../lib/api';

/** localStorage keys (DEC-061). The token is never decoded on the client (DEC-029). */
export const TOKEN_KEY = 'auth.token';
export const USER_KEY = 'auth.user';

interface AuthState {
  token: string | null;
  user: User | null;
}

export interface AuthContextValue extends AuthState {
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (token: string, user: User) => void;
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

  const login = useCallback((token: string, user: User) => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    setState({ token, user });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      isAuthenticated: state.token !== null,
      isAdmin: state.user?.role === 'ADMIN',
      login,
    }),
    [state, login],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}

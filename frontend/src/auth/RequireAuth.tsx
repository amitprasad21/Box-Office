import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from './AuthContext';

/** Route guard (UX only; the API enforces access, DEC-029). */
export function RequireAuth() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) {
    // Router state, not a query string: only same-app paths can come back (FRONTEND-ARCHITECTURE §2).
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return <Outlet />;
}

import { Navigate, Outlet } from 'react-router';
import { useAuth } from './AuthContext';

/** Admin-only routes; a USER is sent to /events. UX only: the API answers 403 (DEC-029). */
export function RequireAdmin() {
  const { isAdmin } = useAuth();
  return isAdmin ? <Outlet /> : <Navigate to="/events" replace />;
}

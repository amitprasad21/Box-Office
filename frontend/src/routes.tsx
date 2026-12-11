import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { useAuth } from './auth/AuthContext';
import { RequireAdmin } from './auth/RequireAdmin';
import { RequireAuth } from './auth/RequireAuth';
import { AppLayout } from './components/AppLayout';
import { AdminEventsPage } from './features/admin/AdminEventsPage';
import { LoginPage } from './features/auth/LoginPage';
import { BookingsPage } from './features/bookings/BookingsPage';
import { EventsPage } from './features/events/EventsPage';
import { useDocumentTitle } from './lib/useDocumentTitle';

function Titled({ title, children }: { title: string; children: ReactNode }) {
  useDocumentTitle(title);
  return children;
}

/** /login for visitors only: an authenticated user goes where they were headed, or /events. */
function GuestOnly({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  if (isAuthenticated) {
    const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
    return <Navigate to={from ?? '/events'} replace />;
  }
  return children;
}

/** Route table (FRONTEND-ARCHITECTURE §2, DEC-041). */
export function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <GuestOnly>
            <Titled title="Log in">
              <LoginPage />
            </Titled>
          </GuestOnly>
        }
      />
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Navigate to="/events" replace />} />
          <Route
            path="/events"
            element={
              <Titled title="Upcoming events">
                <EventsPage />
              </Titled>
            }
          />
          <Route
            path="/bookings"
            element={
              <Titled title="My bookings">
                <BookingsPage />
              </Titled>
            }
          />
          <Route element={<RequireAdmin />}>
            <Route
              path="/admin/events"
              element={
                <Titled title="Manage events">
                  <AdminEventsPage />
                </Titled>
              }
            />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

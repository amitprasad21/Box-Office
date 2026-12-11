import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import { LogOut, Menu } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';

const MENU_ID = 'main-menu';

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  [
    'inline-flex min-h-11 items-center text-label underline-offset-[6px] decoration-2',
    'transition-[color,text-decoration-color] duration-(--duration-quick) ease-out',
    isActive
      ? 'text-ink underline decoration-accent'
      : 'text-ink-muted hover:text-ink hover:underline hover:decoration-line-strong',
  ].join(' ');

/** Skip link, header with role-based navigation, <main id="main"> (DESIGN-SYSTEM §13.10). */
export function AppLayout() {
  const { user, isAdmin, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeMenu = () => setMenuOpen(false);

  // Escape closes the disclosure and returns focus to the Menu button.
  useEffect(() => {
    if (!menuOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      menuButtonRef.current?.focus();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-sm focus:bg-surface focus:px-4 focus:py-2 focus:text-label focus:text-ink focus:shadow-overlay"
      >
        Skip to main content
      </a>
      <header className="relative border-b border-line bg-paper">
        <div className="mx-auto flex h-14 max-w-admin items-center justify-between gap-6 px-4 md:px-6 lg:h-16">
          <Link
            to="/events"
            onClick={closeMenu}
            className="font-display text-xl font-bold text-ink no-underline"
          >
            Box Office
          </Link>

          <button
            ref={menuButtonRef}
            type="button"
            aria-expanded={menuOpen}
            aria-controls={MENU_ID}
            onClick={() => setMenuOpen((open) => !open)}
            className="inline-flex h-11 items-center gap-2 rounded-sm px-3 text-label text-ink transition-colors duration-(--duration-quick) ease-out hover:bg-sunken active:bg-skeleton lg:hidden"
          >
            <Menu size={20} strokeWidth={1.75} aria-hidden="true" />
            Menu
          </button>

          <div
            id={MENU_ID}
            className={[
              menuOpen ? 'flex' : 'hidden',
              'absolute inset-x-0 top-full z-40 flex-col gap-2 border-b border-line bg-paper px-4 pb-4 md:px-6',
              'lg:static lg:z-auto lg:flex lg:flex-1 lg:flex-row lg:items-center lg:justify-between lg:gap-6 lg:border-0 lg:p-0',
            ].join(' ')}
          >
            <nav aria-label="Main">
              <ul className="flex flex-col lg:flex-row lg:gap-6">
                <li>
                  <NavLink to="/events" end className={navLinkClass} onClick={closeMenu}>
                    Events
                  </NavLink>
                </li>
                <li>
                  <NavLink to="/bookings" className={navLinkClass} onClick={closeMenu}>
                    My bookings
                  </NavLink>
                </li>
                {isAdmin && (
                  <li>
                    <NavLink to="/admin/events" className={navLinkClass} onClick={closeMenu}>
                      Manage events
                    </NavLink>
                  </li>
                )}
              </ul>
            </nav>

            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-4">
              <p className="text-body-sm text-ink-muted">
                {user?.name}
                {isAdmin && (
                  <span className="ml-2 rounded-xs border border-line-strong px-2 text-caption text-ink-muted">
                    Admin
                  </span>
                )}
              </p>
              <button
                type="button"
                onClick={() => logout()}
                className="-ml-3 inline-flex h-11 items-center gap-2 self-start rounded-sm px-3 text-label text-ink transition-colors duration-(--duration-quick) ease-out hover:bg-sunken active:bg-skeleton lg:ml-0 lg:self-auto"
              >
                <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
                Log out
              </button>
            </div>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="focus:outline-none">
        <Outlet />
      </main>
    </>
  );
}

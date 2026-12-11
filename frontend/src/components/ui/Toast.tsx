import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { CircleCheck, Info } from 'lucide-react';

export type ToastVariant = 'success' | 'info';

interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
  closing: boolean;
}

interface ToastTimer {
  timer: number | undefined;
  deadline: number;
  remaining: number;
}

export interface ToastContextValue {
  /** Success-only feedback for actions whose surface has gone; never for errors (§13.11). */
  show: (message: string, options?: { variant?: ToastVariant }) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const DURATION_MS = 5_000;
const MAX_TOASTS = 3;

function closeMs(): number {
  const value = parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue('--toast-close'),
  );
  return Number.isFinite(value) ? value : 250;
}

/** Mounts the single polite status region (RESPONSIVE §4.5) and provides useToast(). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastsRef = useRef<ToastItem[]>([]);
  const timers = useRef(new Map<number, ToastTimer>());
  const paused = useRef(false);
  const nextId = useRef(1);

  const update = useCallback((next: ToastItem[]) => {
    toastsRef.current = next;
    setToasts(next);
  }, []);

  const dismiss = useCallback(
    (id: number) => {
      const entry = timers.current.get(id);
      if (entry) window.clearTimeout(entry.timer);
      timers.current.delete(id);
      update(toastsRef.current.map((t) => (t.id === id ? { ...t, closing: true } : t)));
      window.setTimeout(() => update(toastsRef.current.filter((t) => t.id !== id)), closeMs());
    },
    [update],
  );

  const startTimer = useCallback(
    (id: number, ms: number) => {
      const entry: ToastTimer = { timer: undefined, deadline: Date.now() + ms, remaining: ms };
      if (!paused.current) entry.timer = window.setTimeout(() => dismiss(id), ms);
      timers.current.set(id, entry);
    },
    [dismiss],
  );

  const show = useCallback<ToastContextValue['show']>(
    (message, options) => {
      const id = nextId.current++;
      update([
        ...toastsRef.current,
        { id, message, variant: options?.variant ?? 'success', closing: false },
      ]);
      startTimer(id, DURATION_MS);
      const open = toastsRef.current.filter((t) => !t.closing);
      if (open.length > MAX_TOASTS) dismiss(open[0].id);
    },
    [update, startTimer, dismiss],
  );

  // Auto-dismiss pauses while the pointer is over the region (§13.11).
  const pause = () => {
    paused.current = true;
    for (const entry of timers.current.values()) {
      window.clearTimeout(entry.timer);
      entry.timer = undefined;
      entry.remaining = Math.max(0, entry.deadline - Date.now());
    }
  };
  const resume = () => {
    paused.current = false;
    for (const [id, entry] of timers.current) startTimer(id, entry.remaining);
  };

  useEffect(() => {
    const active = timers.current;
    return () => {
      for (const entry of active.values()) window.clearTimeout(entry.timer);
    };
  }, []);

  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        role="status"
        aria-live="polite"
        onMouseEnter={pause}
        onMouseLeave={resume}
        className="fixed inset-x-2 bottom-4 z-50 flex flex-col items-center gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:items-end"
      >
        {toasts.map((toast) => (
          <Toast key={toast.id} toast={toast} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function Toast({ toast }: { toast: ToastItem }) {
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    // Mount without .is-open, add it on the next frame so the open transition runs (M3).
    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const Icon = toast.variant === 'info' ? Info : CircleCheck;
  const state = toast.closing ? 'is-closing' : entered ? 'is-open' : '';
  return (
    <div
      className={`t-toast ${state} flex w-full max-w-[24rem] items-start gap-3 rounded-md bg-inverse px-4 py-3 text-body-sm text-on-inverse shadow-overlay`}
    >
      <Icon
        size={20}
        strokeWidth={1.75}
        aria-hidden="true"
        className={`shrink-0 ${toast.variant === 'info' ? 'text-toast-info' : 'text-toast-success'}`}
      />
      <p>{toast.message}</p>
    </div>
  );
}

export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast must be used inside <ToastProvider>');
  return value;
}

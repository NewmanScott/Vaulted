import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "../lib/utils";

const DEFAULT_DURATION_MS = 4000;

export interface ToastOptions {
  message: string;
  /** One button beside the message, such as Undo. */
  action?: { label: string; onAction: () => void };
  tone?: "neutral" | "error";
  /** How long the toast stays while not hovered or focused. */
  duration?: number;
  /**
   * Wait while a toast with an action (such as Undo) is on screen, and show once it settles,
   * instead of replacing it. For messages the user didn't just ask for, such as a late failure.
   */
  wait?: boolean;
  /**
   * Runs once when the toast goes without its action being taken: it timed out, was dismissed,
   * was replaced by another toast, or was flushed. Not run when the action was taken.
   */
  onExpire?: () => void;
}

interface ActiveToast extends ToastOptions {
  id: number;
}

/** One toast at a time: showing a new one settles the old one first, unless the new one waits. */
export function useToast() {
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const current = useRef<ActiveToast | null>(null);
  const waiting = useRef<ToastOptions[]>([]);
  const nextId = useRef(0);

  const present = useCallback((options: ToastOptions) => {
    const next = { ...options, id: ++nextId.current };
    current.current = next;
    setToast(next);
  }, []);

  /** Takes the toast down and runs its outcome. Returns whether it was still the one on screen. */
  const finish = useCallback((id: number, outcome: "expired" | "acted") => {
    const active = current.current;
    if (!active || active.id !== id) return false;
    current.current = null;
    setToast(null);
    if (outcome === "acted") active.action?.onAction();
    else active.onExpire?.();
    return true;
  }, []);

  /** Ends the toast on screen; a toast that was waiting takes its place. */
  const settle = useCallback(
    (id: number, outcome: "expired" | "acted") => {
      if (!finish(id, outcome) || current.current) return;
      const queued = waiting.current.shift();
      if (queued) present(queued);
    },
    [finish, present]
  );

  const show = useCallback(
    (options: ToastOptions) => {
      if (options.wait && current.current?.action) {
        waiting.current.push(options);
        return;
      }
      // Replaced, not settled: anything waiting stays queued behind the new toast.
      if (current.current) finish(current.current.id, "expired");
      present(options);
    },
    [finish, present]
  );

  /** Settles the toast on screen now, as if it timed out. */
  const flush = useCallback(() => {
    if (current.current) settle(current.current.id, "expired");
  }, [settle]);

  return { toast, show, settle, flush };
}

interface ToasterProps {
  toast: ActiveToast | null;
  onSettle: (id: number, outcome: "expired" | "acted") => void;
}

/** The live region toasts appear in. Always mounted, so screen readers hear each new message. */
export function Toaster({ toast, onSettle }: ToasterProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-[110] flex justify-center px-4 sm:bottom-6"
    >
      <AnimatePresence>
        {toast && <ToastCard key={toast.id} toast={toast} onSettle={onSettle} />}
      </AnimatePresence>
    </div>
  );
}

function ToastCard({ toast, onSettle }: { toast: ActiveToast; onSettle: ToasterProps["onSettle"] }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const remaining = useRef(toast.duration ?? DEFAULT_DURATION_MS);
  const paused = hovered || focused;

  // The countdown stops while the pointer or focus is on the toast, so there is always time to act.
  useEffect(() => {
    if (paused) return;
    const started = Date.now();
    const timer = setTimeout(() => onSettle(toast.id, "expired"), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (Date.now() - started));
    };
  }, [paused, toast.id, onSettle]);

  const isError = toast.tone === "error";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 6, transition: { duration: 0.12, ease: "easeIn" } }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
      className={cn(
        "pointer-events-auto flex w-full max-w-md items-center gap-2 rounded-xl border bg-raised py-1.5 pl-4 pr-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.6)]",
        isError ? "border-danger/30" : "border-white/10"
      )}
    >
      <p className={cn("min-w-0 flex-1 py-2 text-sm", isError ? "text-danger" : "text-ink")}>{toast.message}</p>
      {toast.action && (
        <button
          type="button"
          onClick={() => onSettle(toast.id, "acted")}
          className="inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-[11px] font-black uppercase tracking-widest text-white transition-colors hover:bg-white/10"
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={() => onSettle(toast.id, "expired")}
        aria-label="Dismiss"
        className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-white/5 hover:text-white"
      >
        <X className="size-4" aria-hidden />
      </button>
    </motion.div>
  );
}

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { motion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "../lib/utils";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const ModalTitleContext = createContext<string | undefined>(undefined);

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Width and layout classes for the panel, e.g. "max-w-md". */
  className?: string;
  children: ReactNode;
}

/**
 * Shared dialog shell: backdrop, panel, focus trap, Escape to close,
 * focus restore on close and background scroll lock.
 * Put an element with `data-autofocus` inside to choose initial focus;
 * otherwise the panel itself takes focus.
 */
export function Modal({ isOpen, onClose, className, children }: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const initial = panel?.querySelector<HTMLElement>("[data-autofocus]") ?? panel;
    initial?.focus();

    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = overflow;
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onCloseRef.current();
      return;
    }
    if (e.key !== "Tab" || !panelRef.current) return;

    const focusable = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (focusable.length === 0) {
      e.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;

    if (e.shiftKey && (active === first || active === panelRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6"
      onKeyDown={handleKeyDown}
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.15 }}
        onClick={onClose}
        aria-hidden
        className="absolute inset-0 bg-black/85"
      />
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        className={cn(
          "relative w-full overflow-hidden rounded-2xl border border-white/10 bg-surface shadow-[0_24px_80px_rgba(0,0,0,0.8)] outline-none",
          className
        )}
      >
        <ModalTitleContext.Provider value={titleId}>{children}</ModalTitleContext.Provider>
      </motion.div>
    </div>
  );
}

/** The dialog's accessible name. Render exactly one per Modal. */
export function ModalTitle({ children, className }: { children: ReactNode; className?: string }) {
  const id = useContext(ModalTitleContext);
  return (
    <h2 id={id} className={cn("text-sm font-bold uppercase tracking-[0.2em] text-muted", className)}>
      {children}
    </h2>
  );
}

export function ModalCloseButton({ onClose, className }: { onClose: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label="Close"
      className={cn(
        "-m-2.5 flex size-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-white/5 hover:text-white",
        className
      )}
    >
      <X className="size-5" aria-hidden />
    </button>
  );
}

/** Title on the left, close button on the right. */
export function ModalHeader({
  onClose,
  children,
  className,
}: {
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-8 flex items-center justify-between gap-4", className)}>
      <ModalTitle>{children}</ModalTitle>
      <ModalCloseButton onClose={onClose} />
    </div>
  );
}

export const fieldLabelClass =
  "mb-3 block text-[10px] font-black uppercase tracking-[0.2em] text-subtle";

export const fieldInputClass =
  "w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white transition-colors focus:border-white/30";

export const primaryButtonClass =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-white px-5 text-[10px] font-black uppercase tracking-widest text-black transition-colors hover:bg-gray-200 disabled:cursor-not-allowed disabled:bg-white/60";

export const secondaryButtonClass =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-white/10 bg-white/5 px-5 text-[10px] font-black uppercase tracking-widest text-muted transition-colors hover:border-white/20 hover:text-white disabled:cursor-not-allowed disabled:opacity-50";

export function FormError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-xs font-bold text-danger">
      {children}
    </p>
  );
}

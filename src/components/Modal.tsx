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
import { quietButtonClass } from "./controlStyles";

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
        className="absolute inset-0 bg-black/70"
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
          "relative w-full overflow-hidden rounded-xl border border-line bg-canvas shadow-float outline-none",
          className
        )}
      >
        <ModalTitleContext.Provider value={titleId}>{children}</ModalTitleContext.Provider>
      </motion.div>
    </div>
  );
}

/** The dialog's accessible name. Render exactly one per Modal. */
export function ModalTitle({ children }: { children: ReactNode }) {
  const id = useContext(ModalTitleContext);
  return (
    <h2 id={id} className="break-words text-base font-semibold text-ink">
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
      className={cn(quietButtonClass, "-m-2.5 size-11 shrink-0 p-0", className)}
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

export function FormError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-xs font-medium text-danger">
      {children}
    </p>
  );
}

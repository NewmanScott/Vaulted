import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";
import { motion } from "motion/react";
import { Loader2, X } from "lucide-react";
import { cn } from "../lib/utils";
import { destructiveButtonClass, primaryButtonClass, quietButtonClass } from "./controlStyles";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const ModalTitleContext = createContext<string | undefined>(undefined);

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Width of the panel, e.g. "max-w-md". */
  className?: string;
  children: ReactNode;
}

/**
 * Shared dialog shell: backdrop, panel, focus trap, Escape to close,
 * focus restore on close and background scroll lock.
 * Fill it with a ModalHeader, a ModalBody and, when it has actions, a ModalFooter:
 * only the body scrolls, so the title and the actions stay on screen.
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

  // Every render: new content can remove what had focus, and Escape and Tab need focus in the dialog.
  useEffect(() => {
    if (isOpen && document.activeElement === document.body) panelRef.current?.focus();
  });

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
          "relative flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-xl border border-line bg-canvas shadow-float outline-none",
          className
        )}
      >
        <ModalTitleContext.Provider value={titleId}>{children}</ModalTitleContext.Provider>
      </motion.div>
    </div>
  );
}

/** The dialog's accessible name on the left, close button on the right. Render exactly one per Modal. */
export function ModalHeader({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const id = useContext(ModalTitleContext);
  return (
    <div className="flex shrink-0 items-center justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
      <h2 id={id} className="min-w-0 break-words text-base font-semibold text-ink">
        {children}
      </h2>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className={cn(quietButtonClass, "-m-2.5 size-11 shrink-0 p-0")}
      >
        <X className="size-5" aria-hidden />
      </button>
    </div>
  );
}

/** The part between header and footer, and the only one that scrolls. */
export function ModalBody({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cn("min-h-0 flex-1 overflow-y-auto p-5 sm:p-6", className)} />;
}

/** The dialog's actions, main one last. Its buttons share the width on a phone. */
export function ModalFooter({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-end gap-3 border-t border-line px-5 py-4 sm:px-6 max-sm:[&>button]:flex-1",
        className
      )}
    >
      {children}
    </div>
  );
}

/** Takes the footer's place to ask before unsaved work is dropped. */
export function ModalLeavePrompt({
  question,
  note,
  stayLabel,
  leaveLabel,
  stayRef,
  onStay,
  onLeave,
}: {
  question: string;
  note: string;
  stayLabel: string;
  leaveLabel: string;
  stayRef: Ref<HTMLButtonElement>;
  onStay: () => void;
  onLeave: () => void;
}) {
  const questionId = useId();
  return (
    <div
      role="group"
      aria-labelledby={questionId}
      className="flex shrink-0 flex-col gap-3 border-t border-line px-5 py-4 sm:flex-row sm:items-center sm:px-6"
    >
      <p id={questionId} className="flex-1 text-sm font-semibold text-ink">
        {question}
        <span className="block text-xs font-normal text-muted">{note}</span>
      </p>
      <div className="flex gap-3">
        <button ref={stayRef} type="button" onClick={onStay} className={cn(primaryButtonClass, "flex-1 sm:flex-none")}>
          {stayLabel}
        </button>
        <button type="button" onClick={onLeave} className={cn(destructiveButtonClass, "flex-1 sm:flex-none")}>
          {leaveLabel}
        </button>
      </div>
    </div>
  );
}

/** Hide it from screen readers where the dialog announces its own progress. */
export function ModalLoading({ children, "aria-hidden": hidden }: { children: ReactNode; "aria-hidden"?: boolean }) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-3 py-16 text-muted"
      role={hidden ? undefined : "status"}
      aria-hidden={hidden}
    >
      <Loader2 className="size-6 animate-spin" aria-hidden />
      <p className="text-xs">{children}</p>
    </div>
  );
}

export function ModalEmpty({ title, hint, children }: { title: string; hint: string; children?: ReactNode }) {
  return (
    <div className="py-6 text-center">
      <p className="text-sm font-semibold text-ink">{title}</p>
      <p className="mt-2 text-xs text-muted">{hint}</p>
      {children}
    </div>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLParagraphElement>(null);
  // The button that failed is in the footer, so the error may be scrolled out of view.
  useEffect(() => ref.current?.scrollIntoView({ block: "nearest" }), []);

  return (
    <p ref={ref} role="alert" className="text-xs font-medium text-danger">
      {children}
    </p>
  );
}

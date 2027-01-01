import { useState, type KeyboardEvent, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getScreenshotUrl, type ScreenshotSize } from "../lib/coverUrl";
import { cn } from "../lib/utils";
import { secondaryButtonClass } from "./controlStyles";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "./Modal";
import { NoCover } from "./NoCover";

/** Fills the box it is in, with `fallback` in its place if it can't be loaded. */
function Screenshot({ url, alt, size, fallback }: { url: string; alt: string; size: ScreenshotSize; fallback: ReactNode }) {
  const [failed, setFailed] = useState(false);
  const large = size === "large";
  if (failed) return fallback;
  return (
    <img
      src={getScreenshotUrl(url, size)}
      alt={alt}
      loading={large ? "eager" : "lazy"}
      decoding="async"
      onError={() => setFailed(true)}
      className={large ? "h-full w-full object-contain" : "h-full w-full object-cover"}
      referrerPolicy="no-referrer"
    />
  );
}

/** A title's first screenshot with the others in a strip below it, each opening larger in a dialog that leads to the others. */
export function Screenshots({ urls }: { urls: string[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const name = (index: number) => `Screenshot ${index + 1} of ${urls.length}`;
  const close = () => setOpen(null);
  /** Past the last one comes the first, and the other way around. */
  const move = (step: number) => setOpen((index) => (index === null ? null : (index + step + urls.length) % urls.length));

  const handleKeyDown = (e: KeyboardEvent) => {
    // With a modifier the arrows are the browser's: Alt and Left goes back.
    if (open === null || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === "ArrowLeft") move(-1);
    if (e.key === "ArrowRight") move(1);
  };

  return (
    <section aria-label="Screenshots" onKeyDown={handleKeyDown}>
      <div className="grid grid-cols-5 gap-2">
        {urls.map((url, index) => (
          <button
            key={url}
            type="button"
            aria-label={name(index)}
            onClick={(e) => {
              // Safari doesn't focus a button on click, and the dialog gives focus back to what had it.
              e.currentTarget.focus();
              setOpen(index);
            }}
            className={cn("hit-44 aspect-video rounded-lg transition-[filter] hover:brightness-110", index === 0 && "col-span-full")}
          >
            {/* Clipped in here, since the button's hit area reaches past a small picture. */}
            <span className="block h-full overflow-hidden rounded-lg bg-surface">
              <Screenshot url={url} alt="" size={index === 0 ? "medium" : "small"} fallback={<NoCover iconClassName="size-6" />} />
            </span>
          </button>
        ))}
      </div>

      {open !== null && (
        <Modal isOpen onClose={close} className="max-w-5xl">
          <ModalHeader onClose={close}>
            <span role="status">{name(open)}</span>
          </ModalHeader>
          <ModalBody className="p-0 sm:p-0">
            {/* The title bar and footer take 9rem, so the whole picture fits on a low screen too. */}
            <div className="aspect-video max-h-[calc(90dvh-9rem)] w-full bg-surface">
              <Screenshot
                key={urls[open]}
                url={urls[open]}
                alt={name(open)}
                size="large"
                fallback={
                  <p role="alert" className="flex h-full items-center justify-center p-4 text-sm text-muted">
                    This screenshot couldn't be loaded.
                  </p>
                }
              />
            </div>
          </ModalBody>
          {urls.length > 1 && (
            <ModalFooter>
              <button type="button" onClick={() => move(-1)} className={secondaryButtonClass}>
                <ChevronLeft className="size-4" aria-hidden />
                Previous
              </button>
              <button type="button" onClick={() => move(1)} className={secondaryButtonClass}>
                Next
                <ChevronRight className="size-4" aria-hidden />
              </button>
            </ModalFooter>
          )}
        </Modal>
      )}
    </section>
  );
}

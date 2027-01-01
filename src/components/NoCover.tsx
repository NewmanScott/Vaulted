import { ImageOff } from "lucide-react";
import { cn } from "../lib/utils";

/** Fills a cover slot when the Catalog has no art, or a Screenshot's when it can't be loaded. Its name sits with it, so it stays decorative. */
export function NoCover({ iconClassName, label }: { iconClassName?: string; label?: string }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-xs text-muted" aria-hidden>
      <ImageOff className={cn("size-4", iconClassName)} strokeWidth={1.75} />
      {label}
    </div>
  );
}

import { ImageOff } from "lucide-react";
import { cn } from "../lib/utils";

/** Fills a cover slot when the Catalog has no art. The title sits beside it, so it stays decorative. */
export function NoCover({ iconClassName }: { iconClassName?: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center text-subtle" aria-hidden>
      <ImageOff className={cn("size-4", iconClassName)} strokeWidth={1.75} />
    </div>
  );
}

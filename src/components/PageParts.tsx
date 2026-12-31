import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { followInApp, leftCollectionUrl, returnToCollection } from "../lib/pageUrl";
import { cn } from "../lib/utils";
import { quietButtonClass } from "./controlStyles";

/** The parts shared by the pages that take the Collection's place. */

export function BackToCollection() {
  return (
    <a
      href={leftCollectionUrl()}
      onClick={(e) => followInApp(e, returnToCollection)}
      className={cn(quietButtonClass, "-ml-3 mb-4")}
    >
      <ChevronLeft className="size-4" aria-hidden />
      Back to Collection
    </a>
  );
}

/** Says why a page has nothing to show. */
export function PageMessage({ title, hint, role, children }: { title: string; hint: string; role?: "alert"; children?: ReactNode }) {
  return (
    <div role={role} className="flex flex-col items-center px-6 py-20 text-center sm:py-28">
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      <p className="mt-1.5 max-w-xs text-balance text-sm text-muted">{hint}</p>
      {children}
    </div>
  );
}

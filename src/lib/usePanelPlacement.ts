import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";

const GAP = 8;
const EDGE = 8;

/**
 * Where a small panel opens from its trigger: below it, or above when there is no room below,
 * and nudged left so it never runs off the right edge of a phone screen.
 * Put `anchorRef` on the trigger's wrapper and `panelRef` on the panel; spread `style` on the panel.
 */
export function usePanelPlacement(open: boolean) {
  const anchorRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState({ above: false, shift: 0 });

  useLayoutEffect(() => {
    if (!open) return;
    const anchor = anchorRef.current?.getBoundingClientRect();
    const panel = panelRef.current;
    if (!anchor || !panel) return;

    // The page scrolls inside main, which ends at the page controls and clips what runs past it.
    const main = anchorRef.current?.closest("main")?.getBoundingClientRect();
    const floor = Math.min(window.innerHeight, main?.bottom ?? Infinity);
    const height = panel.offsetHeight;
    const above = anchor.bottom + GAP + height > floor - EDGE && anchor.top - GAP - height >= EDGE;
    const overflow = anchor.left + panel.offsetWidth - (document.documentElement.clientWidth - EDGE);
    const shift = overflow > 0 ? -Math.min(overflow, Math.max(0, anchor.left - EDGE)) : 0;
    setPlacement({ above, shift });
  }, [open]);

  const style: CSSProperties = placement.above
    ? { left: placement.shift, bottom: `calc(100% + ${GAP}px)` }
    : { left: placement.shift, top: `calc(100% + ${GAP}px)` };

  return { anchorRef, panelRef, style };
}

"use client";

import { InfoIcon } from "@phosphor-icons/react";
import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { LiquidGlass } from "./liquid-glass";
import { LAYER, TopLayer } from "./top-layer";

const WIDTH = 240; // w-60
const GAP = 4; // between icon and tooltip
const EDGE = 8; // min distance from the viewport sides
/** Below this much room above the icon, the tooltip opens underneath. */
const MIN_ROOM = 96;

type Placement = { left: number; top: number; arrow: number; below: boolean };

/**
 * Info icon with a frosted tooltip. The tooltip renders in <body> (TopLayer)
 * with fixed positioning: inside the sidebar it would be clipped by the
 * scroll area, covered by the header blur, and its frost would blur nothing
 * (the glass tile around it is its backdrop root).
 */
export const Tooltip = ({
  description,
  className,
}: {
  description: string;
  className?: string;
}) => {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [open, setOpen] = useState(false);

  const show = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const center = rect.left + rect.width / 2;
    const left = Math.min(
      Math.max(center - WIDTH / 2, EDGE),
      window.innerWidth - WIDTH - EDGE,
    );
    const below = rect.top < MIN_ROOM;
    setPlacement({
      left,
      top: below ? rect.bottom + GAP : rect.top - GAP,
      arrow: center - left,
      below,
    });
    // Mount closed first so the open transition plays the first time too
    requestAnimationFrame(() => setOpen(true));
  };
  const hide = () => setOpen(false);

  // Fixed position: it would drift from the icon as the panel scrolls
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("scroll", close, true);
    return () => window.removeEventListener("scroll", close, true);
  }, [open]);

  if (!description) return null;

  return (
    <span className={cn("relative inline-flex", className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-label="More info"
        className="inline-flex cursor-help"
        aria-describedby={open ? id : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
      >
        <InfoIcon size={15} weight="duotone" />
      </button>
      {placement && (
        <TopLayer>
          <LiquidGlass
            preset="popover"
            id={id}
            role="tooltip"
            className={cn(
              "pointer-events-none fixed w-60 rounded-md px-3 py-1",
              "text-center font-sans text-[0.8rem] text-white/90",
              "transition-[opacity,scale] duration-150 ease-out",
              placement.below
                ? "origin-top"
                : "origin-bottom -translate-y-full",
              open ? "scale-100 opacity-100" : "scale-70 opacity-0",
              // Arrow pointing at the icon, in the popover's tint at that
              // edge (its gradient runs from 0.75× the tint at the top)
              "after:absolute after:left-(--arrow-x) after:-translate-x-1/2 after:border-4 after:border-transparent after:content-['']",
              placement.below
                ? "after:bottom-full after:-mb-px after:border-b-[rgb(10_10_10/0.47)]"
                : "after:top-full after:-mt-px after:border-t-[rgb(10_10_10/0.62)]",
            )}
            style={
              {
                left: placement.left,
                top: placement.top,
                zIndex: LAYER.popover,
                "--arrow-x": `${placement.arrow}px`,
              } as CSSProperties
            }
          >
            {description}
          </LiquidGlass>
        </TopLayer>
      )}
    </span>
  );
};

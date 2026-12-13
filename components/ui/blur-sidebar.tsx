"use client";

import { XIcon } from "@phosphor-icons/react";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  type Transition,
  useDragControls,
} from "framer-motion";
import {
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import { LiquidGlass, type LiquidGlassProps } from "./liquid-glass";
import { BLUR_REACH, type BlurEdge, ProgressiveBlur } from "./progressive-blur";

/**
 * Sidebar shell: no box. A progressive blur and the content on top of it
 * slide in together from the screen edge. On mobile both come up from the
 * bottom and the header can be swiped down to dismiss.
 *
 * There is no overlay: a click outside the content closes the sidebar and
 * still reaches whatever was clicked, so pressing Code while Settings is
 * open closes one and opens the other. Elements that do not count as
 * outside:
 * - `data-sidebar-trigger="<id>"`: the button that toggles this sidebar
 *   (it closes it itself);
 * - `data-sidebar-keep`: things meant to be used with the sidebar open,
 *   such as prev/next or portals that belong to the content (color picker).
 * It also closes with the X button, Escape or a swipe down on mobile.
 */

const EASE_OUT = [0.32, 0.72, 0, 1] as const;
const SWEEP_IN: Transition = { duration: 0.5, ease: EASE_OUT };
const SWEEP_OUT: Transition = { duration: 0.35, ease: EASE_OUT };
const SWIPE_CLOSE = { offset: 120, velocity: 600 };

export type SidebarSide = "left" | "right";

interface BlurSidebarProps {
  /** Matches `data-sidebar-trigger` on the buttons that toggle this sidebar. */
  id: string;
  open: boolean;
  onClose: () => void;
  side: SidebarSide;
  /** Accessible name of the dialog. */
  label: string;
  title: ReactNode;
  /** Header buttons placed before the close button (use SidebarIconButton). */
  actions?: ReactNode;
  closeLabel: string;
  /** Tailwind classes setting `--panel-w` (desktop panel width). */
  widthClassName: string;
  children: ReactNode;
}

export function BlurSidebar({
  id,
  open,
  onClose,
  side,
  widthClassName,
  ...panelProps
}: BlurSidebarProps) {
  const { isMobile } = useMediaQuery();
  const edge: BlurEdge = isMobile ? "bottom" : side;
  const panelRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: globalThis.PointerEvent) => {
      const target = e.target as Element | null;
      if (!target || panelRef.current?.contains(target)) return;
      if (target.closest(`[data-sidebar-trigger="${id}"], [data-sidebar-keep]`))
        return;
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, id, onClose]);

  if (!mounted) return null;

  return createPortal(
    <MotionConfig reducedMotion="user">
      {/* No filter, mask or opacity on this root: it would become the
          backdrop root of the blur layers and they would blur nothing */}
      <div
        className={cn(
          "pointer-events-none fixed inset-0 z-300 [--panel-h:66.667dvh]",
          widthClassName,
        )}
      >
        <AnimatePresence>
          {open && (
            <Panel
              key="panel"
              edge={edge}
              panelRef={panelRef}
              onClose={onClose}
              {...panelProps}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>,
    document.body,
  );
}

type PanelProps = Omit<
  BlurSidebarProps,
  "id" | "open" | "side" | "widthClassName"
> & {
  edge: BlurEdge;
  panelRef: RefObject<HTMLDivElement | null>;
};

function Panel({
  edge,
  panelRef,
  onClose,
  label,
  title,
  actions,
  closeLabel,
  children,
}: PanelProps) {
  const dragControls = useDragControls();
  const isBottom = edge === "bottom";
  const headerRef = useRef<HTMLDivElement>(null);
  const [headerH, setHeaderH] = useState(0);

  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
  }, [panelRef]);

  // The header floats over the scroll area, which is padded by its height;
  // measured before paint so the content never jumps
  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const update = () => setHeaderH(el.offsetHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // The blur box is BLUR_REACH times the panel, so the content travels
  // that many panel-lengths: both move the same distance and stay locked
  const sign = edge === "left" ? -1 : 1;
  const blurOffscreen = isBottom ? { y: "100%" } : { x: `${sign * 100}%` };
  const contentOffscreen = isBottom
    ? { y: `${BLUR_REACH.y * 100}%` }
    : { x: `${sign * BLUR_REACH.x * 100}%` };

  const blurBox: CSSProperties = isBottom
    ? {
        left: 0,
        right: 0,
        bottom: 0,
        height: `calc(var(--panel-h) * ${BLUR_REACH.y})`,
      }
    : {
        top: 0,
        bottom: 0,
        [edge]: 0,
        width: `calc(var(--panel-w) * ${BLUR_REACH.x})`,
      };

  const startDrag = isBottom
    ? (e: PointerEvent) => dragControls.start(e)
    : undefined;

  return (
    <>
      <motion.div
        aria-hidden="true"
        className="absolute"
        style={blurBox}
        initial={blurOffscreen}
        animate={{ x: 0, y: 0, transition: SWEEP_IN }}
        exit={{ ...blurOffscreen, transition: SWEEP_OUT }}
      >
        <ProgressiveBlur edge={edge} />
      </motion.div>

      <motion.div
        ref={panelRef}
        role="dialog"
        aria-label={label}
        tabIndex={-1}
        className={cn(
          "pointer-events-auto absolute flex flex-col text-base-content outline-none",
          isBottom
            ? "inset-x-0 bottom-0 h-(--panel-h)"
            : cn(
                "top-0 bottom-0 w-(--panel-w)",
                edge === "left" ? "left-0" : "right-0",
              ),
        )}
        initial={contentOffscreen}
        animate={{ x: 0, y: 0, transition: SWEEP_IN }}
        exit={{ ...contentOffscreen, transition: SWEEP_OUT }}
        drag={isBottom ? "y" : false}
        dragControls={dragControls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.04, bottom: 0.6 }}
        onDragEnd={(_, info) => {
          if (
            info.offset.y > SWIPE_CLOSE.offset ||
            info.velocity.y > SWIPE_CLOSE.velocity
          )
            onClose();
        }}
      >
        {/* Tiles and buttons refract the whole time, sliding included:
            switching it on at the end made them jump to another look.
            Measured: ~7% more frame time during the slide, same p95. */}
          {/* Floats over the scroll area so content scrolls under it into
              the header blur instead of being cut off at a hard line */}
          <div
            ref={headerRef}
            className={cn(
              "absolute inset-x-0 top-0 z-10 pb-2",
              // Desktop: same top offset and row height as the /bg toolbar
              // (top-1.5, 44px tall), so the title lines up with it, and a
              // side padding that puts the gear as far from the left edge
              // as from the top (~10px of ink either way)
              isBottom ? "touch-none px-4 pt-4" : "px-1.75 pt-1.5",
            )}
            onPointerDown={startDrag}
          >
            {headerH > 0 && <HeaderBlur edge={edge} height={headerH} />}
            {isBottom && (
              <div className="mx-auto mb-3 h-1.5 w-12 cursor-grab rounded-full bg-base-content/30" />
            )}
            <div
              className={cn(
                "flex items-center justify-between gap-3",
                !isBottom && "h-11",
              )}
            >
              <div className="min-w-0 truncate font-serif text-3xl sm:text-4xl">
                {title}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {actions}
                <SidebarIconButton aria-label={closeLabel} onClick={onClose}>
                  <XIcon size={17} weight="bold" />
                </SidebarIconButton>
              </div>
            </div>
          </div>
          <div
            // Scrollable, but with no visible scrollbar
            className={cn(
              "min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
              // Same side padding as the header, so tiles align with it
              isBottom ? "px-4" : "px-1.75",
            )}
            // Fades the header blur in over the first px of scroll; written
            // straight to the style so scrolling does not re-render
            onScroll={(e) => {
              const amount = Math.min(
                e.currentTarget.scrollTop / HEADER_BLUR.below,
                1,
              );
              headerRef.current?.style.setProperty(
                "--header-blur",
                String(amount),
              );
            }}
            style={{
              paddingTop: headerH + 8,
              // Keeps keyboard-focused controls out from under the header
              scrollPaddingTop: headerH + HEADER_BLUR.below / 2,
            }}
          >
            {children}
          </div>
      </motion.div>
    </>
  );
}

/**
 * Header blur geometry, in px. The band covers the header, reaches `below`
 * past its bottom and `above` past its top, where it fades in (on mobile
 * that softens the sheet's top edge; on desktop it is off-screen). On
 * desktop it reaches `overhang` past the panel's inner edge and fades out
 * toward it over `side`: long enough that its end does not read as a step
 * against the lighter sidebar blur there, while content near the inner
 * edge still gets most of the blur. It fades in as the content scrolls
 * through the first `below` px, so the panel at rest shows no band.
 */
const HEADER_BLUR = {
  above: 24,
  below: 40,
  fade: 24,
  side: 112,
  overhang: 72,
};

/**
 * Stacked blurs as in ProgressiveBlur: the stronger a layer, the higher it
 * fades out. `end` is where a layer has fully faded out, as a fraction of
 * `below` past the header's bottom edge.
 */
const HEADER_LAYERS = [
  { blur: 1, end: 1 },
  { blur: 2, end: 0.8 },
  { blur: 4, end: 0.6 },
  { blur: 8, end: 0.4 },
  { blur: 16, end: 0.2 },
];

/**
 * Progressive blur behind the floating header, so content scrolling under
 * it softens and disappears instead of hitting a hard edge. A child of the
 * header (below its contents): the header's glass buttons refract the
 * blurred result. Like ProgressiveBlur, each layer carries its own mask and
 * the wrapper has none, or the wrapper would become their backdrop root.
 */
function HeaderBlur({ edge, height }: { edge: BlurEdge; height: number }) {
  const { above, below, fade, side, overhang } = HEADER_BLUR;
  const headerBottom = above + height;

  const box: CSSProperties = {
    top: -above,
    height: above + height + below,
    left: edge === "right" ? -overhang : 0,
    right: edge === "left" ? -overhang : 0,
  };
  // Fade out toward the panel's inner side, where the sidebar blur is light
  const across =
    edge === "left"
      ? `linear-gradient(to left, transparent 0, #000 ${side}px)`
      : edge === "right"
        ? `linear-gradient(to right, transparent 0, #000 ${side}px)`
        : null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -z-10"
      style={box}
    >
      {HEADER_LAYERS.map(({ blur, end }) => {
        const stop = headerBottom + end * below;
        const down = `linear-gradient(to bottom, transparent 0, #000 ${above}px, #000 ${Math.max(above, stop - fade)}px, transparent ${stop}px)`;
        const mask = across ? `${down}, ${across}` : down;
        // Filter strings are literal on purpose (Safari drops custom-property ones)
        const style: CSSProperties = {
          backdropFilter: `blur(${blur}px)`,
          WebkitBackdropFilter: `blur(${blur}px)`,
          // Set by Panel from the scroll position. On the layer itself: on
          // the wrapper it would make it their backdrop root
          opacity: "var(--header-blur, 0)",
          maskImage: mask,
          WebkitMaskImage: mask,
          maskComposite: "intersect",
          WebkitMaskComposite: "source-in",
        };
        return <div key={blur} className="absolute inset-0" style={style} />;
      })}
    </div>
  );
}

/** Round refracting header button. */
export function SidebarIconButton({
  className,
  ...props
}: Omit<LiquidGlassProps<"button">, "as" | "preset" | "refract">) {
  return (
    <LiquidGlass
      as="button"
      type="button"
      preset="button"
      className={cn(
        "grid size-9 cursor-pointer place-items-center rounded-full text-base-content/80 hover:text-base-content",
        className,
      )}
      {...props}
    />
  );
}

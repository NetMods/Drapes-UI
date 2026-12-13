"use client";

import {
  animate,
  type MotionValue,
  useMotionValue,
  useReducedMotion,
  type ValueAnimationTransition,
} from "framer-motion";
import { type MouseEvent, type PointerEvent, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { LiquidGlass, type LiquidGlassProps } from "./liquid-glass";

// Apple-subtle: one small overshoot, settled in ~0.4s
const SETTLE: ValueAnimationTransition = {
  type: "spring",
  stiffness: 400,
  damping: 25,
};
// Quick, barely-overshooting grow on press
const PRESS: ValueAnimationTransition = {
  type: "spring",
  stiffness: 600,
  damping: 32,
};
// Follows the pointer (hover lean, drag stretch) without lagging behind it
const FOLLOW: ValueAnimationTransition = {
  type: "spring",
  stiffness: 350,
  damping: 28,
};

const PRESS_SCALE = 1.12;
const LEAN_SHIFT = 3; // px the glass leans toward the cursor on hover
const LEAN_STRETCH = 0.04; // stretch along the lean axis on hover
const DRAG_SHIFT = 10; // px the glass can be pulled at most while pressed
const DRAG_STRETCH = 0.15; // stretch along the drag axis at most
const DRAG_SOFTNESS = 60; // px of drag that gives half of DRAG_SHIFT

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

// Rubber band: grows fast at first, then flattens out toward `limit`
const rubber = (d: number, limit: number, softness: number) =>
  (limit * d) / (Math.abs(d) + softness);

type Props = LiquidGlassProps<"button"> & {
  /** Apple-style interactive glass: grow on press, glow, drag stretch, hover lean. */
  bubbly?: boolean;
};

/**
 * A LiquidGlass button with Apple's interactive Liquid Glass feedback:
 * grows on press with a soft glow from the touch point, stretches toward the
 * pointer while held, leans toward the cursor on hover, and springs back with
 * a small overshoot on release. Releasing outside the button cancels the click.
 * Off under prefers-reduced-motion, where the plain `.lg-press` feedback stays.
 */
export function BubblyGlassButton({
  bubbly = true,
  disabled,
  className,
  children,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onPointerLeave,
  onClickCapture,
  ...rest
}: Props) {
  const reduce = useReducedMotion();
  const enabled = bubbly && !reduce;
  const active = enabled && !disabled;

  const elRef = useRef<HTMLButtonElement | null>(null);
  const glowRef = useRef<HTMLSpanElement | null>(null);
  const pressStart = useRef<{ x: number; y: number } | null>(null);
  const cancelClick = useRef(false);

  const scale = useMotionValue(1);
  const sx = useMotionValue(1);
  const sy = useMotionValue(1);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const glow = useMotionValue(0);
  const glowSize = useMotionValue(0);

  // Motion values write straight to the element, not through React renders.
  useEffect(() => {
    const el = elRef.current;
    if (!enabled || !el) return;

    const render = () => {
      const s = scale.get();
      el.style.transform = `translate(${x.get()}px, ${y.get()}px) scale(${s * sx.get()}, ${s * sy.get()})`;
    };
    const renderGlow = () => {
      const g = glowRef.current;
      if (!g) return;
      g.style.opacity = String(glow.get());
      g.style.setProperty("--lg-glow-size", `${glowSize.get()}px`);
    };

    // An inline transform also overrides .lg-press's hover/active scale
    render();
    const unsubs = [
      ...[scale, sx, sy, x, y].map((v) => v.on("change", render)),
      ...[glow, glowSize].map((v) => v.on("change", renderGlow)),
    ];
    return () => {
      for (const u of unsubs) u();
      el.style.transform = "";
    };
  }, [enabled, scale, sx, sy, x, y, glow, glowSize]);

  const to = (
    mv: MotionValue<number>,
    target: number,
    transition: ValueAnimationTransition,
  ) => animate(mv, target, transition);

  const unlean = () => {
    to(x, 0, SETTLE);
    to(y, 0, SETTLE);
    to(sx, 1, SETTLE);
    to(sy, 1, SETTLE);
  };

  // Pointer position relative to the untransformed box
  const local = (el: HTMLElement, e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const cx = r.left + r.width / 2 - x.get();
    const cy = r.top + r.height / 2 - y.get();
    return {
      // -1..1 from the center
      nx: clamp((e.clientX - cx) / (w / 2), -1, 1),
      ny: clamp((e.clientY - cy) / (h / 2), -1, 1),
      // px from the top-left, for the glow
      px: e.clientX - (cx - w / 2),
      py: e.clientY - (cy - h / 2),
      w,
    };
  };

  const moveGlow = (el: HTMLElement, e: PointerEvent) => {
    const { px, py } = local(el, e);
    glowRef.current?.style.setProperty("--lg-glow-x", `${px}px`);
    glowRef.current?.style.setProperty("--lg-glow-y", `${py}px`);
  };

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    onPointerDown?.(e);
    if (!active || e.button !== 0) return;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    pressStart.current = { x: e.clientX, y: e.clientY };
    cancelClick.current = false;

    to(scale, PRESS_SCALE, PRESS);
    moveGlow(el, e);
    const { w } = local(el, e);
    glowSize.set(w * 0.3);
    to(glowSize, w * 1.2, { duration: 0.5, ease: "easeOut" });
    to(glow, 1, { duration: 0.12, ease: "easeOut" });
  };

  const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    onPointerMove?.(e);
    if (!active) return;
    const el = e.currentTarget;
    const start = pressStart.current;

    if (start) {
      // Held: stretch toward the pointer like rubber
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      const ax = Math.abs(dx) / (Math.abs(dx) + DRAG_SOFTNESS * 2);
      const ay = Math.abs(dy) / (Math.abs(dy) + DRAG_SOFTNESS * 2);
      to(x, rubber(dx, DRAG_SHIFT, DRAG_SOFTNESS), FOLLOW);
      to(y, rubber(dy, DRAG_SHIFT, DRAG_SOFTNESS), FOLLOW);
      to(sx, 1 + DRAG_STRETCH * (ax - ay / 2), FOLLOW);
      to(sy, 1 + DRAG_STRETCH * (ay - ax / 2), FOLLOW);
      moveGlow(el, e);
      return;
    }

    // Hover (mouse/pen only, touch has none): lean toward the cursor
    if (e.pointerType === "touch") return;
    const { nx, ny } = local(el, e);
    const lx = Math.abs(nx);
    const ly = Math.abs(ny);
    to(x, nx * LEAN_SHIFT, FOLLOW);
    to(y, ny * LEAN_SHIFT * 0.6, FOLLOW);
    to(sx, 1 + LEAN_STRETCH * (lx - ly / 2), FOLLOW);
    to(sy, 1 + LEAN_STRETCH * (ly - lx / 2), FOLLOW);
  };

  const release = (e: PointerEvent<HTMLButtonElement>, canceled: boolean) => {
    if (!pressStart.current) return;
    pressStart.current = null;

    if (!canceled) {
      // Pointer capture would let a release outside still click: cancel it
      const r = e.currentTarget.getBoundingClientRect();
      const inside =
        e.clientX >= r.left &&
        e.clientX <= r.right &&
        e.clientY >= r.top &&
        e.clientY <= r.bottom;
      if (!inside) {
        cancelClick.current = true;
        // If the browser sends no click at all, don't eat the next one
        setTimeout(() => {
          cancelClick.current = false;
        }, 0);
      }
    }

    to(scale, 1, SETTLE);
    unlean();
    to(glow, 0, { duration: 0.5, ease: "easeOut" });
  };

  const handlePointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    onPointerUp?.(e);
    release(e, false);
  };

  const handlePointerCancel = (e: PointerEvent<HTMLButtonElement>) => {
    onPointerCancel?.(e);
    release(e, true);
  };

  const handlePointerLeave = (e: PointerEvent<HTMLButtonElement>) => {
    onPointerLeave?.(e);
    // While pressed the pointer is captured, so this only fires on hover out
    if (enabled && !pressStart.current) unlean();
  };

  const handleClickCapture = (e: MouseEvent<HTMLButtonElement>) => {
    if (cancelClick.current) {
      cancelClick.current = false;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    onClickCapture?.(e);
  };

  return (
    <LiquidGlass
      as="button"
      ref={elRef}
      disabled={disabled}
      className={cn(enabled && "lg-bubbly touch-none", className)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={handlePointerLeave}
      onClickCapture={handleClickCapture}
      {...rest}
    >
      {enabled && <span ref={glowRef} aria-hidden className="lg-glow" />}
      {children}
    </LiquidGlass>
  );
}

"use client";

import {
  type CSSProperties,
  Fragment,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { SnowflakeIcon } from "@phosphor-icons/react";
import { notify } from "@/components/ui/toaster";
import { cn } from "@/lib/utils";

/**
 * Wraps any element and coils a string of Christmas lights around it, like
 * string wound round a stick: diagonally across the front, then back round
 * behind it.
 *
 * - Bulb count follows the element's size (ResizeObserver), so it looks right
 *   from mobile to desktop.
 * - Blink patterns (see LIGHT_PATTERNS) are pure CSS keyframes, so there is
 *   no JS animation loop. Runs regardless of prefers-reduced-motion.
 * - Without a `pattern` prop, each page load shows the next pattern in the
 *   list (remembered in localStorage); every string on the page shares it.
 * - The overlay is an absolutely positioned SVG with pointer-events: none, so
 *   it never blocks the wrapped element.
 *
 * Usage: <ChristmasLights><Card /></ChristmasLights>
 */

/** How the bulbs blink, in page-load rotation order: most eye-catching first. */
export const LIGHT_PATTERNS = [
  "fill", // light up one by one, hold, go dark in order
  "wave", // a bright band sweeps along the strand
  "color", // always lit, colors cycle along the strand
  "chase", // 3 groups take turns going dark
  "alternate", // odd/even bulbs swap
  "twinkle", // each bulb fades on its own random timer
  "breathe", // slow dim/bright wave rolling along the strand
] as const;
export type LightPattern = (typeof LIGHT_PATTERNS)[number];

/** How the string is hung, in page-load rotation order (the two coils kept apart). */
export const LIGHT_LAYOUTS = [
  "coil", // wound round it, front and back
  "drape", // tossed over the top-right corner
  "loose-coil", // fewer, hand-wound wraps
  "icicle", // strands hanging from the bottom edge
] as const;
export type LightLayout = (typeof LIGHT_LAYOUTS)[number];

interface ChristmasLightsProps {
  children: ReactNode;
  /** Bulb colors, cycled along the string. */
  colors?: string[];
  /** Target distance between bulbs, px. */
  spacing?: number;
  /** Corner radius of the wrapped element. Default: read from its first child's computed style. */
  radius?: number;
  /** Seconds for one full chase cycle. */
  speed?: number;
  /** Blink pattern. Default: the next one in the rotation on each page load. */
  pattern?: LightPattern;
  /** How the string is hung. Default: the next one in the rotation on each page load. */
  layout?: LightLayout;
  className?: string;
}

const DEFAULT_COLORS = ["#ff4141", "#35d662", "#ffc83d", "#3d9bff", "#ff62c8"];

const PHASES = 3; // chase groups: each bulb is dark for 1/3 of the cycle
const OVERFLOW = 40; // px the overlay extends past the element on every side
const BULB_LEN = 11; // px from socket top to glass tip
const COIL_WRAP = 105; // target px of width per full wrap
const COIL_MIN_WRAPS = 3;
const COIL_PAD = 2; // px the wire stands off the element's top/bottom edge
const COIL_STEPS = 96; // samples per wrap

/**
 * Picks an item once per page load and advances a stored rotation, so each
 * refresh shows the next one in the list. Every string on the page shares it.
 * `step` moves to another item now (keyboard shortcuts).
 */
function pageRotation<T>(key: string, list: readonly T[]) {
  let picked: T | null = null;
  const listeners = new Set<() => void>();
  const subscribe = (fn: () => void) => {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  };
  const pick = (): T => {
    if (picked !== null) return picked;
    const n = list.length;
    let i = 0;
    try {
      i = Number.parseInt(localStorage.getItem(key) ?? "0", 10) || 0;
      i = ((i % n) + n) % n;
      localStorage.setItem(key, String((i + 1) % n));
    } catch {}
    picked = list[i];
    return picked;
  };
  const step = (by: number) => {
    const n = list.length;
    const i = (((list.indexOf(pick()) + by) % n) + n) % n;
    picked = list[i];
    // The next refresh carries on from here
    try {
      localStorage.setItem(key, String((i + 1) % n));
    } catch {}
    for (const fn of listeners) fn();
  };
  // Server render uses the first item; bulbs only appear after layout on the client anyway
  const use = () => useSyncExternalStore(subscribe, pick, () => list[0]);
  return { use, step };
}

const patternRotation = pageRotation(
  "christmas-lights-rotation",
  LIGHT_PATTERNS,
);
const layoutRotation = pageRotation("christmas-lights-layout", LIGHT_LAYOUTS);
const usePagePattern = patternRotation.use;
const usePageLayout = layoutRotation.use;

const HINT_KEY = "christmas-lights-hint-seen";
const HINT_DELAY = 5000;
const markHintSeen = () => {
  try {
    localStorage.setItem(HINT_KEY, "1");
  } catch {}
};

/** Typing somewhere, so single-letter shortcuts must stay out of the way. */
const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement &&
  (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/**
 * Keyboard shortcuts for the lights: L = next hang (layout), B = next blink
 * (pattern); Shift goes back. On a first visit with a keyboard, a hint toast
 * mentions them once, unless a shortcut was already used. Mount once.
 */
export function LightsShortcuts() {
  useEffect(() => {
    let hintTimer: ReturnType<typeof setTimeout> | undefined;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (isTyping(e.target)) return;
      const key = e.key.toLowerCase();
      const rotation =
        key === "l" ? layoutRotation : key === "b" ? patternRotation : null;
      if (!rotation) return;
      rotation.step(e.shiftKey ? -1 : 1);
      // They found it: no need for the hint
      clearTimeout(hintTimer);
      markHintSeen();
    };
    document.addEventListener("keydown", onKeyDown);

    let seen = true;
    try {
      seen = localStorage.getItem(HINT_KEY) === "1";
    } catch {}
    const hasKeyboard = window.matchMedia(
      "(hover: hover) and (pointer: fine)",
    ).matches;
    if (!seen && hasKeyboard) {
      hintTimer = setTimeout(() => {
        markHintSeen();
        notify.info("Psst, play with the lights 🎄", {
          description: (
            <>
              Press <Kbd>L</Kbd> to change how they hang and <Kbd>B</Kbd> to
              change how they blink.
            </>
          ),
          icon: SnowflakeIcon,
          iconClassName: "text-sky-200",
          duration: 10000,
        });
      }, HINT_DELAY);
    }

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      clearTimeout(hintTimer);
    };
  }, []);

  return null;
}

const Kbd = ({ children }: { children: ReactNode }) => (
  <kbd className="mx-0.5 inline-flex min-w-4 items-center justify-center rounded border border-white/20 bg-white/10 px-1 font-mono text-[10px] leading-4 text-base-content">
    {children}
  </kbd>
);

type Point = { x: number; y: number };
type Bulb = {
  id: string;
  x: number;
  y: number;
  angle: number;
  color: number;
  phase: number;
  /** Order along the whole string */
  index: number;
  /** index as 0–1 along the whole string (set once the layout is built) */
  pos: number;
  /** Twinkle timing, seconds */
  dur: number;
  delay: number;
};
type Layout = {
  w: number;
  h: number;
  wires: { id: string; d: string }[];
  bulbs: Bulb[];
  /** Wire and bulbs drawn beneath the element (the far side of the coil) */
  backWires: { id: string; d: string }[];
  backBulbs: Bulb[];
  /** Hooks the wire hangs from (front only) */
  pins: Point[];
  /** The element's corner radius, clamped */
  r?: number;
};

const emptyLayout = (w: number, h: number): Layout => ({
  w,
  h,
  wires: [],
  bulbs: [],
  backWires: [],
  backBulbs: [],
  pins: [],
});

/** Deterministic 0–1 noise per bulb, so twinkle timing is stable across renders. */
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const makeBulb = (
  id: string,
  index: number,
  colorCount: number,
  x: number,
  y: number,
  angle: number,
): Bulb => ({
  id,
  x,
  y,
  angle,
  color: index % colorCount,
  phase: index % PHASES,
  index,
  pos: 0,
  dur: 0.9 + hash(index) * 1.8,
  delay: -hash(index + 97) * 3,
});

const fmt = (p: Point) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;

/**
 * sin(φ) bent toward a triangle wave: the wire runs straight across a flat
 * face and turns tightly at the edges, as string does round a slab.
 */
const SLAB_BEND = 0.9; // 0 = pure sine, →1 = sharp triangle
const slab = (phi: number) =>
  Math.asin(SLAB_BEND * Math.sin(phi)) / Math.asin(SLAB_BEND);

/**
 * A helix around the element's horizontal axis, seen straight on. The wire's
 * height is cy + R·slab(φ) while x advances steadily, so each front half-turn
 * (cos φ > 0) crosses the face top-to-bottom and each back half-turn climbs
 * back up behind it. R follows the rounded ends, so the wire hugs a pill
 * shape. It starts and ends behind the element, hiding the loose ends.
 */
function buildCoil(
  w: number,
  h: number,
  radius: number,
  spacing: number,
  colorCount: number,
  loose = false,
): Layout {
  const r = clampRadius(w, h, radius);
  const cy = h / 2;
  const half = halfHeight(w, h, r);

  // Keep the ends inside the rounded caps, where there is still height to wrap
  const x0 = r * 0.45;
  const x1 = w - r * 0.45;
  const span = x1 - x0;
  if (span < 20) return emptyLayout(w, h);
  const wraps = loose
    ? Math.max(2, Math.round(span / (COIL_WRAP * 1.6)))
    : Math.max(COIL_MIN_WRAPS, Math.round(span / COIL_WRAP));
  const turn = wraps * 2 * Math.PI;
  const k = wraps * 0.75;

  // φ runs from π (behind, mid-height) through `wraps` turns
  const at = (phi: number) => {
    let u = (phi - Math.PI) / turn;
    // Hand-wound: uneven pitch (still monotonic) and slightly baggy wraps
    if (loose)
      u += (0.55 / (2 * Math.PI * k)) * Math.sin(2 * Math.PI * k * u + 1.3);
    const x = x0 + u * span;
    const bag = loose ? 1 + 0.12 * (0.5 + 0.5 * Math.sin(phi * 0.37 + 2)) : 1;
    return { x, y: cy + (half(x) + COIL_PAD) * bag * slab(phi) };
  };

  // Continuous runs per side; a run restarts with M where the wire changes side
  const steps = wraps * COIL_STEPS;
  let front = "";
  let back = "";
  let prev = at(Math.PI);
  let prevFront: boolean | null = null;
  for (let i = 1; i <= steps; i++) {
    const phi = Math.PI + (i / steps) * turn;
    const cur = at(phi);
    const onFront = Math.cos(phi) > 0;
    const piece =
      onFront === prevFront ? ` L${fmt(cur)}` : `M${fmt(prev)} L${fmt(cur)}`;
    if (onFront) front += piece;
    else back += piece;
    prevFront = onFront;
    prev = cur;
  }

  // Bulbs on every half-turn, front and back, spread top to bottom
  const all: Bulb[] = [];
  const bulbs: Bulb[] = [];
  const backBulbs: Bulb[] = [];
  const strandLen = Math.hypot(span / wraps / 2, h + COIL_PAD * 2);
  const perStrand = Math.max(1, Math.round(strandLen / spacing));
  let index = 0;
  for (let halfTurn = 0; halfTurn < wraps * 2; halfTurn++) {
    // Half-turns alternate back, front, back… (φ = π/2 + π·halfTurn onward)
    const onFront = halfTurn % 2 === 1;
    for (let i = 0; i < perStrand; i++) {
      const phi =
        Math.PI / 2 + Math.PI * halfTurn + (Math.PI * (i + 0.5)) / perStrand;
      if (phi <= Math.PI || phi >= Math.PI + turn) continue; // tucked-away ends
      const p = at(phi);
      const bulb = makeBulb(
        `c${halfTurn}-${i}`,
        index,
        colorCount,
        p.x,
        p.y,
        // Hang roughly downward with a little sway, so they don't look stamped
        (hash(index + 31) - 0.5) * 40,
      );
      index++;
      all.push(bulb);
      (onFront ? bulbs : backBulbs).push(bulb);
    }
  }
  const last = Math.max(1, all.length - 1);
  for (const b of all) b.pos = b.index / last;

  return {
    w,
    h,
    wires: [{ id: "coil", d: front }],
    bulbs,
    backWires: [{ id: "coil", d: back }],
    backBulbs,
    pins: [],
  };
}

const clampRadius = (w: number, h: number, radius: number) =>
  Math.max(0, Math.min(radius, w / 2, h / 2));

/** Half-height of the rounded rect at x. */
const halfHeight = (w: number, h: number, r: number) => (x: number) => {
  const edge = Math.min(x, w - x);
  if (edge >= r) return h / 2;
  const dx = r - Math.max(0, edge);
  return h / 2 - r + Math.sqrt(Math.max(0, r * r - dx * dx));
};

const quad = (a: Point, c: Point, b: Point, t: number): Point => {
  const s = 1 - t;
  return {
    x: s * s * a.x + 2 * s * t * c.x + t * t * b.x,
    y: s * s * a.y + 2 * s * t * c.y + t * t * b.y,
  };
};

/** A sagging swag from a to b: control point dropped below the chord. */
const swag = (a: Point, b: Point, sag: number, steps = 24, dx = 0) => {
  const c = { x: (a.x + b.x) / 2 + dx, y: Math.max(a.y, b.y) + sag * 2 };
  const pts: Point[] = [];
  for (let i = 1; i <= steps; i++) pts.push(quad(a, c, b, i / steps));
  return pts;
};

const polyD = (pts: Point[]) =>
  pts.length ? `M${pts.map(fmt).join(" L")}` : "";

/** Even stops along a polyline: position plus unit tangent at each. */
function stopsAlong(pts: Point[], spacing: number) {
  const lens: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    lens.push(l);
    total += l;
  }
  const out: { p: Point; t: Point }[] = [];
  if (total <= 0) return out;
  const n = Math.max(1, Math.round(total / spacing));
  let seg = 0;
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const d = ((i + 0.5) / n) * total;
    while (seg < lens.length - 1 && acc + lens[seg] < d) acc += lens[seg++];
    const a = pts[seg];
    const b = pts[seg + 1];
    const f = lens[seg] ? (d - acc) / lens[seg] : 0;
    const l = lens[seg] || 1;
    out.push({
      p: { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f },
      t: { x: (b.x - a.x) / l, y: (b.y - a.y) / l },
    });
  }
  return out;
}

/** Wire + hanging bulbs (gentle sway) along a polyline. */
function hangAlong(
  pts: Point[],
  spacing: number,
  colorCount: number,
  start: number,
  sway = 24,
) {
  return stopsAlong(pts, spacing).map(({ p }, i) =>
    makeBulb(
      `b${start + i}`,
      start + i,
      colorCount,
      p.x,
      p.y,
      (hash(start + i + 31) - 0.5) * sway,
    ),
  );
}

const finish = (layout: Layout) => {
  const last = Math.max(1, layout.bulbs.length - 1);
  for (const b of layout.bulbs) b.pos = b.index / last;
  return layout;
};

function buildDrape(
  w: number,
  h: number,
  radius: number,
  spacing: number,
  colorCount: number,
): Layout {
  const r = clampRadius(w, h, radius);
  const half = halfHeight(w, h, r);
  const top = (x: number) => h / 2 - half(x) - 1;
  const xa = w - Math.min(w * 0.5, 280);
  const xb = w - Math.min(w * 0.26, 140);
  const p0 = { x: xa, y: -26 };
  const p1 = { x: xb, y: top(xb) };
  const p2 = { x: w + 2, y: h * 0.55 };
  const p3 = { x: w + 20, y: h + 28 };
  const pts: Point[] = [
    p0,
    ...swag(p0, p1, 8),
    ...swag(p1, p2, Math.min(22, h * 0.45)),
    ...swag(p2, p3, 8, 16, -8),
  ];
  return finish({
    ...emptyLayout(w, h),
    wires: [{ id: "drape", d: polyD(pts) }],
    bulbs: hangAlong(pts, spacing * 0.75, colorCount, 0, 36),
    pins: [p1, p2],
  });
}

/** Straight wire under the bottom edge with uneven strands hanging off it. */
function buildIcicle(
  w: number,
  h: number,
  radius: number,
  spacing: number,
  colorCount: number,
): Layout {
  const r = clampRadius(w, h, radius);
  const half = halfHeight(w, h, r);
  const bottom = (x: number) => h / 2 + half(x) + 2;
  const x0 = r * 0.5;
  const x1 = w - r * 0.5;
  const span = x1 - x0;
  if (span < 40) return emptyLayout(w, h);
  const main: Point[] = [];
  for (let i = 0; i <= 80; i++) {
    const x = x0 + (span * i) / 80;
    main.push({ x, y: bottom(x) });
  }
  let d = polyD(main);
  const bulbs: Bulb[] = [];
  const n = Math.max(3, Math.round(span / (spacing * 0.7)));
  for (let i = 0; i < n; i++) {
    const x = x0 + (span * (i + 0.5)) / n;
    const y0 = bottom(x);
    const len = 6 + hash(i + 11) * 24;
    d += ` M${fmt({ x, y: y0 })} L${fmt({ x, y: y0 + len })}`;
    const ys = len > 20 ? [y0 + len * 0.45, y0 + len] : [y0 + len];
    for (const y of ys) {
      const idx = bulbs.length;
      bulbs.push(
        makeBulb(`i${idx}`, idx, colorCount, x, y, (hash(idx + 7) - 0.5) * 10),
      );
    }
  }
  return finish({ ...emptyLayout(w, h), wires: [{ id: "icicle", d }], bulbs });
}

const BUILDERS: Record<
  LightLayout,
  (w: number, h: number, r: number, gap: number, cc: number) => Layout
> = {
  coil: (w, h, r, g, c) => buildCoil(w, h, r, g, c),
  "loose-coil": (w, h, r, g, c) => buildCoil(w, h, r, g, c, true),
  drape: buildDrape,
  icicle: buildIcicle,
};

const readRadius = (el: HTMLElement) => {
  const target = (el.firstElementChild as HTMLElement | null) ?? el;
  const v = Number.parseFloat(getComputedStyle(target).borderBottomLeftRadius);
  return Number.isFinite(v) ? v : 0;
};

const useIsoLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Opacity levels per blink pattern: [pattern, keyframes name, [selector, opacity][]]. */
const LEVELS: [LightPattern, string, [string, number][]][] = [
  [
    "chase",
    "xl-chase",
    [
      ["0%", 1],
      ["66.6%", 0.08],
      ["100%", 1],
    ],
  ],
  [
    "twinkle",
    "xl-twinkle",
    [
      ["0%,100%", 1],
      ["45%,55%", 0.12],
    ],
  ],
  [
    "breathe",
    "xl-breathe",
    [
      ["0%,100%", 1],
      ["50%", 0.22],
    ],
  ],
  [
    "wave",
    "xl-wave",
    [
      ["0%", 0.12],
      ["5%", 1],
      ["30%,100%", 0.12],
    ],
  ],
  [
    "fill",
    "xl-fill",
    [
      ["0%", 0.08],
      ["3%,50%", 1],
      ["53%,100%", 0.08],
    ],
  ],
  [
    "alternate",
    "xl-alt",
    [
      ["0%", 1],
      ["50%", 0.08],
    ],
  ],
];

// Each pattern's keyframes, plus two twins:
// `-s` also scales, so a dimming halo pulls in as well as fading;
// `-g` drops to nothing below half brightness, so glints vanish on an off bulb.
const LEVEL_KEYFRAMES = LEVELS.map(([p, name, frames]) => {
  const kf = (suffix: string, body: (o: number) => string) =>
    `@keyframes ${name}${suffix}{${frames.map(([at, o]) => `${at}{${body(o)}}`).join("")}}`;
  return [
    kf("", (o) => `opacity:${o}`),
    kf("-s", (o) => `opacity:${o};scale:${(0.4 + 0.6 * o).toFixed(2)}`),
    kf("-g", (o) => `opacity:${o < 0.5 ? 0 : o}`),
    `.xl-p-${p} .xl-halo-lit{animation-name:${name}-s}`,
    `.xl-p-${p} .xl-glint-lit{animation-name:${name}-g}`,
  ].join("");
}).join("\n");

// Per-bulb vars: --xl-tw/--xl-twd (random duration/delay), --xl-pos (0–1 along
// the string), --xl-hd (color-cycle offset), --xl-fd/--xl-fdl (flicker timing),
// --xl-gd (glint delay). data-phase = index % 3, data-parity = index % 2.
const STYLES = `
.xl-p-chase .xl-lit{animation:xl-chase var(--xl-speed,1.8s) steps(1,end) infinite}
.xl-p-chase .xl-lit[data-phase="1"]{animation-delay:calc(var(--xl-speed,1.8s) / -3)}
.xl-p-chase .xl-lit[data-phase="2"]{animation-delay:calc(var(--xl-speed,1.8s) / -1.5)}
.xl-p-twinkle .xl-lit{animation:xl-twinkle var(--xl-tw,1.6s) ease-in-out var(--xl-twd,0s) infinite}
.xl-p-breathe .xl-lit{animation:xl-breathe 3.6s ease-in-out calc(var(--xl-pos,0) * -3.6s) infinite}
.xl-p-wave .xl-lit{animation:xl-wave 2.6s linear calc((var(--xl-pos,0) - 1) * 2.6s) infinite}
.xl-p-fill .xl-lit{animation:xl-fill 7s ease-in-out calc(var(--xl-pos,0) * 2.4s - 7s) infinite}
.xl-p-alternate .xl-lit{animation:xl-alt 1.2s steps(1,end) infinite}
.xl-p-alternate .xl-lit[data-parity="1"]{animation-delay:-.6s}
${LEVEL_KEYFRAMES}

.xl-p-color .xl-glass{animation:var(--xl-hue-name) 7s ease-in-out var(--xl-hd,0s) infinite}
.xl-p-color .xl-stop{animation:var(--xl-hue-name-stop) 7s ease-in-out var(--xl-hd,0s) infinite}
.xl-p-color .xl-stop-hot{animation:var(--xl-hue-name-hot) 7s ease-in-out var(--xl-hd,0s) infinite}

.xl-halo-lit{transform-origin:0 0}

.xl-fl{animation:xl-flicker var(--xl-fd,2.4s) linear var(--xl-fdl,0s) infinite}
@keyframes xl-flicker{0%,100%{opacity:1}7%{opacity:.84}10%{opacity:1}41%{opacity:.94}45%{opacity:.78}48%{opacity:.97}76%{opacity:.9}80%{opacity:1}}

.xl-glint{animation:xl-glint 3.4s ease-in-out var(--xl-gd,0s) infinite}
@keyframes xl-glint{0%,100%{scale:.5;rotate:0deg;opacity:.45}50%{scale:1;rotate:15deg;opacity:1}}`;

/** A bulb color heated toward white, for the glow's core. */
const hotColor = (c: string) => `color-mix(in oklab, ${c} 40%, #fff)`;

/** Color-cycle keyframes for one palette: each color holds, then eases to the next. */
function hueKeyframes(name: string, colors: string[]) {
  const n = colors.length;
  const frames = (prop: string, map: (c: string) => string = (c) => c) => {
    const holds = colors.map((c, i) => {
      const a = (i / n) * 100;
      const b = a + (100 / n) * 0.65;
      return `${a.toFixed(2)}%,${b.toFixed(2)}%{${prop}:${map(c)}}`;
    });
    return `${holds.join("")}100%{${prop}:${map(colors[0])}}`;
  };
  return [
    `@keyframes ${name}{${frames("fill")}}`,
    `@keyframes ${name}-stop{${frames("stop-color")}}`,
    `@keyframes ${name}-hot{${frames("stop-color", hotColor)}}`,
  ].join("");
}

export function ChristmasLights({
  children,
  colors = DEFAULT_COLORS,
  spacing = 34,
  radius,
  speed = 1.8,
  pattern: patternProp,
  layout: layoutProp,
  className,
}: ChristmasLightsProps) {
  const chosenLayout = usePageLayout();
  const kind = layoutProp ?? chosenLayout;
  const ref = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const rotated = usePagePattern();
  const pattern = patternProp ?? rotated;
  const hueName = `xl-hue-${colors.join("").replace(/[^a-zA-Z0-9]/g, "")}`;

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const update = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (!w || !h) return;
      // Tighter spacing on narrow screens keeps enough bulbs to read as a string
      const gap = w < 480 ? spacing * 0.85 : spacing;
      const r = radius ?? readRadius(el);
      setLayout({
        ...BUILDERS[kind](w, h, r, gap, colors.length),
        r: clampRadius(w, h, r),
      });
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [spacing, radius, colors.length, kind]);

  const svgProps = layout && {
    className: cn(
      "pointer-events-none absolute overflow-visible",
      `xl-p-${pattern}`,
    ),
    style: {
      left: -OVERFLOW,
      top: -OVERFLOW,
      "--xl-speed": `${speed}s`,
      "--xl-hue-name": hueName,
      "--xl-hue-name-stop": `${hueName}-stop`,
      "--xl-hue-name-hot": `${hueName}-hot`,
    } as CSSProperties,
    width: layout.w + OVERFLOW * 2,
    height: layout.h + OVERFLOW * 2,
  };

  return (
    <div ref={ref} className={cn("relative", className)}>
      {/* Far side of the coil: painted first, so the element covers it and
          its bulbs glow through (and are blurred by) a glass surface */}
      {layout && svgProps && layout.backWires.length > 0 && (
        <svg aria-hidden="true" {...svgProps}>
          <LightString
            uid={`${uid}b`}
            colors={colors}
            wires={layout.backWires}
            bulbs={layout.backBulbs}
          />
        </svg>
      )}
      {children}
      <style href="christmas-lights" precedence="default">
        {STYLES}
      </style>
      {pattern === "color" && (
        <style href={hueName} precedence="default">
          {hueKeyframes(hueName, colors)}
        </style>
      )}
      {layout && svgProps && (
        <svg aria-hidden="true" {...svgProps}>
          <LightString
            uid={`${uid}f`}
            colors={colors}
            wires={layout.wires}
            bulbs={layout.bulbs}
            pins={layout.pins}
            rim={layout}
          />
        </svg>
      )}
    </div>
  );
}

/** Gradient stops [offset, opacity]: steep, roughly inverse-square, like real light. */
type Stops = [number, number][];
const HALO_WASH: Stops = [
  [0, 0.3],
  [0.12, 0.2],
  [0.3, 0.09],
  [0.55, 0.03],
  [1, 0],
];
const HALO_BLOOM: Stops = [
  [0, 0.9],
  [0.18, 0.55],
  [0.42, 0.2],
  [0.7, 0.05],
  [1, 0],
];
/** Halo layers: gradient id letter, radius px. Wide wash, mid bloom, hot core. */
const HALO_LAYERS = [
  ["W", 38],
  ["B", 15],
  ["C", 7],
] as const;
/** Halos stretch along the bulb's axis, centered on the glass. */
const HALO_SX = 0.78;
const HALO_SY = 1.3;
const HALO_Y = 7.5;

/** Halo gradients per palette color. */
function Defs({ uid, colors }: { uid: string; colors: string[] }) {
  return (
    <defs>
      {colors.map((c, i) => {
        // Gradients cycle with their bulbs in the color pattern
        const hue = hueDelay(i, colors.length);
        const stops = (list: Stops) =>
          list.map(([offset, a]) => (
            <stop
              key={offset}
              className="xl-stop"
              style={hue}
              offset={offset}
              stopColor={c}
              stopOpacity={a}
            />
          ));
        return (
          <Fragment key={`${i}-${c}`}>
            <radialGradient id={`${uid}W${i}`}>
              {stops(HALO_WASH)}
            </radialGradient>
            <radialGradient id={`${uid}B${i}`}>
              {stops(HALO_BLOOM)}
            </radialGradient>
            <radialGradient id={`${uid}C${i}`}>
              <stop
                className="xl-stop-hot"
                style={{ ...hue, stopColor: hotColor(c) }}
                offset={0}
              />
              {stops([
                [0.55, 0.6],
                [1, 0],
              ])}
            </radialGradient>
          </Fragment>
        );
      })}
    </defs>
  );
}

/** Halos, edge wash, wire and bulbs for one overlay layer. */
function LightString({
  uid,
  colors,
  wires,
  bulbs,
  pins = [],
  rim,
}: {
  uid: string;
  colors: string[];
  wires: Layout["wires"];
  bulbs: Bulb[];
  pins?: Point[];
  /** The element's box, for the edge wash and glints (front only). */
  rim?: { w: number; h: number; r?: number };
}) {
  const lit = (b: Bulb, extra?: string) => ({
    className: cn("xl-lit", extra),
    "data-phase": b.phase,
    "data-parity": b.index % 2,
    style: bulbVars(b),
  });
  // The mask must cover the whole overlay, in the translated space below
  const maskBox = {
    maskUnits: "userSpaceOnUse",
    x: -OVERFLOW,
    y: -OVERFLOW,
    width: (rim?.w ?? 100000) + OVERFLOW * 2,
    height: (rim?.h ?? 100000) + OVERFLOW * 2,
  } as const;
  const rimRect = rim && {
    x: 0.75,
    y: 0.75,
    width: Math.max(0, rim.w - 1.5),
    height: Math.max(0, rim.h - 1.5),
    rx: Math.max(0, (rim.r ?? 0) - 0.75),
    fill: "none",
    stroke: "#fff",
  };

  return (
    <>
      <Defs uid={uid} colors={colors} />

      <g transform={`translate(${OVERFLOW} ${OVERFLOW})`}>
        {/* Halos first, so they spill onto the element and sit behind wire + glass */}
        {bulbs.map((b) => (
          <g
            key={`h${b.id}`}
            transform={`translate(${b.x} ${b.y}) rotate(${b.angle}) translate(0 ${HALO_Y})`}
          >
            <g className={flickerClass(b)} style={flickerVars(b)}>
              <g {...lit(b, "xl-halo-lit")}>
                {HALO_LAYERS.map(([id, r]) => (
                  <ellipse
                    key={id}
                    rx={r * HALO_SX}
                    ry={r * HALO_SY}
                    fill={`url(#${uid}${id}${b.color})`}
                  />
                ))}
              </g>
            </g>
          </g>
        ))}

        {/* Edge wash: the element's rim catches color near each bulb */}
        {rimRect && (
          <>
            <mask id={`${uid}rm`} {...maskBox}>
              <rect {...rimRect} strokeOpacity={0.25} strokeWidth={8} />
              <rect {...rimRect} strokeWidth={1.5} />
            </mask>
            <g mask={`url(#${uid}rm)`}>
              {bulbs.map((b) => (
                <g key={`r${b.id}`} transform={`translate(${b.x} ${b.y})`}>
                  <g {...lit(b)}>
                    <circle r={34} fill={`url(#${uid}B${b.color})`} />
                  </g>
                </g>
              ))}
            </g>
          </>
        )}

        {wires.map((w) => (
          <path
            key={w.id}
            d={w.d}
            fill="none"
            stroke="#1f3a26"
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}

        {/* Wire tint: the wire picks up each lit bulb's color near its socket */}
        {wires.length > 0 && (
          <>
            <mask id={`${uid}wm`} {...maskBox}>
              {wires.map((w) => (
                <path
                  key={w.id}
                  d={w.d}
                  fill="none"
                  stroke="#fff"
                  strokeWidth={2.4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
            </mask>
            <g mask={`url(#${uid}wm)`} opacity={0.75}>
              {bulbs.map((b) => (
                <g key={`t${b.id}`} transform={`translate(${b.x} ${b.y})`}>
                  <g {...lit(b)}>
                    <circle r={12} fill={`url(#${uid}B${b.color})`} />
                  </g>
                </g>
              ))}
            </g>
          </>
        )}

        {pins.map((p) => (
          <circle
            key={`p${fmt(p)}`}
            cx={p.x}
            cy={p.y}
            r={2.2}
            fill="#2c3b2f"
            stroke="#8a9b8d"
            strokeWidth={0.8}
          />
        ))}

        {bulbs.map((b) => {
          const c = colors[b.color];
          return (
            <g
              key={b.id}
              transform={`translate(${b.x} ${b.y}) rotate(${b.angle})`}
            >
              {/* Socket */}
              <rect x={-2} y={-1} width={4} height={4} rx={1} fill="#2c3b2f" />
              {/* Unlit glass: always there, so off bulbs still read as bulbs */}
              <path d={GLASS} fill={c} fillOpacity={0.28} />
              <g className={flickerClass(b)} style={flickerVars(b)}>
                <g {...lit(b)}>
                  <path
                    className="xl-glass"
                    style={hueDelay(b.color, colors.length)}
                    d={GLASS}
                    fill={c}
                  />
                  <ellipse
                    cx={-1.1}
                    cy={6}
                    rx={0.9}
                    ry={2}
                    fill="#fff"
                    fillOpacity={0.7}
                  />
                </g>
              </g>
            </g>
          );
        })}

        {/* Starburst glints on a few bulbs, screen-aligned like a lens flare.
            Front only, and gone entirely while their bulb is off */}
        {rim &&
          bulbs.filter(hasGlint).map((b) => {
            const a = (b.angle * Math.PI) / 180;
            const x = b.x - Math.sin(a) * 7;
            const y = b.y + Math.cos(a) * 7;
            return (
              <g
                key={`g${b.id}`}
                transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
              >
                <g {...lit(b, "xl-glint-lit")}>
                  <g
                    className="xl-glint"
                    style={
                      {
                        "--xl-gd": `${(-hash(b.index + 5) * 3.4).toFixed(2)}s`,
                      } as CSSProperties
                    }
                  >
                    <path d={STAR} fill="#fff" fillOpacity={0.85} />
                  </g>
                </g>
              </g>
            );
          })}
      </g>
    </>
  );
}

const bulbVars = (b: Bulb) =>
  ({
    "--xl-tw": `${b.dur.toFixed(2)}s`,
    "--xl-twd": `${b.delay.toFixed(2)}s`,
    "--xl-pos": b.pos.toFixed(3),
  }) as CSSProperties;

/** About 4 in 10 bulbs have a slightly unsteady filament. */
const flickers = (b: Bulb) => hash(b.index + 71) < 0.4;
const flickerClass = (b: Bulb) => (flickers(b) ? "xl-fl" : undefined);
const flickerVars = (b: Bulb) =>
  flickers(b)
    ? ({
        "--xl-fd": `${(1.6 + hash(b.index + 13) * 2.4).toFixed(2)}s`,
        "--xl-fdl": `${(-hash(b.index + 29) * 4).toFixed(2)}s`,
      } as CSSProperties)
    : undefined;

/** About 1 in 6 front bulbs gets a glint. */
const hasGlint = (b: Bulb) => hash(b.index + 53) > 0.83;

/** Color pattern: start each color's cycle at its own place in the palette. */
const hueDelay = (color: number, count: number) =>
  ({ "--xl-hd": `${((-color / count) * 7).toFixed(2)}s` }) as CSSProperties;

// Teardrop bulb, socket at y=3, tip at y=BULB_LEN (local space, hanging along +y)
const GLASS = `M-2 3 C-4.2 5.5 -3.6 9 0 ${BULB_LEN} C3.6 9 4.2 5.5 2 3 Z`;

// Thin 4-point star, 5.5px arms
const STAR = "M-5.5 0 L0 -0.4 L5.5 0 L0 0.4 Z M0 -5.5 L0.4 0 L0 5.5 L-0.4 0 Z";

export default ChristmasLights;

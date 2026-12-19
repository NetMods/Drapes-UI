"use client";

import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";

/**
 * Wraps any element and strings Christmas lights along its border.
 *
 * - The wire hangs in drooping swags between anchors on the element's outline,
 *   follows rounded corners, and climbs a little way up the adjacent sides.
 * - One bulb hangs from the dip of each swag. Bulb count follows the element's
 *   size (ResizeObserver), so it looks right from mobile to desktop.
 * - The on/off chase is pure CSS (opacity keyframes in 3 phases), so there is
 *   no JS animation loop. Under prefers-reduced-motion the bulbs stay lit.
 * - The overlay is an absolutely positioned SVG with pointer-events: none, so
 *   it never blocks the wrapped element.
 *
 * Usage: <ChristmasLights sides={["bottom"]}><Card /></ChristmasLights>
 */

export type LightSide = "top" | "right" | "bottom" | "left";
/**
 * straight: wire hugs the outline, bulbs hang off it.
 * swag: wire droops between anchors.
 * coil: wire winds around the whole element like string round a stick:
 *       diagonally across the front, then back round behind it. Ignores `sides`.
 */
export type LightVariant = "straight" | "swag" | "coil";

interface ChristmasLightsProps {
  children: ReactNode;
  /** Which edges carry a string. Default: bottom only. */
  sides?: LightSide[];
  /** Bulb colors, cycled along the string. */
  colors?: string[];
  /** Target distance between anchors, px. Actual spacing is adjusted to fit evenly. */
  spacing?: number;
  /** Corner radius of the wrapped element. Default: read from its first child's computed style. */
  radius?: number;
  /** Seconds for one full chase cycle. */
  speed?: number;
  /** Wire style. Default: straight. */
  variant?: LightVariant;
  /** Bulbs fade in and out at random instead of chasing. */
  twinkle?: boolean;
  className?: string;
}

const DEFAULT_COLORS = ["#ff4141", "#35d662", "#ffc83d", "#3d9bff", "#ff62c8"];

const SIDES: LightSide[] = ["top", "right", "bottom", "left"];
const PHASES = 3; // chase groups: each bulb is dark for 1/3 of the cycle
const SAG = 0.26; // dip depth as a share of the swag's chord
const GRAVITY = 0.7; // how much swags lean downward on curved / vertical edges
const OVERFLOW = 40; // px the overlay extends past the element on every side
const BULB_LEN = 11; // px from socket top to glass tip
const COIL_WRAP = 105; // target px of width per full wrap
const COIL_MIN_WRAPS = 3;
const COIL_PAD = 2; // px the wire stands off the element's top/bottom edge
const COIL_STEPS = 96; // samples per wrap

type Point = { x: number; y: number };
type Bulb = {
  id: string;
  x: number;
  y: number;
  angle: number;
  color: number;
  phase: number;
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
};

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
  dur: 0.9 + hash(index) * 1.8,
  delay: -hash(index + 97) * 3,
});

const fmt = (p: Point) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;

// Corner arcs in clockwise (screen) order: TL, TR, BR, BL. Each runs 90° from `start`.
const corners = (w: number, h: number, r: number) => [
  { cx: r, cy: r, start: 180 },
  { cx: w - r, cy: r, start: 270 },
  { cx: w - r, cy: h - r, start: 0 },
  { cx: r, cy: h - r, start: 90 },
];

const arcPoint = (c: { cx: number; cy: number }, r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return { x: c.cx + r * Math.cos(a), y: c.cy + r * Math.sin(a) };
};

/**
 * Densely samples one side of a rounded rect, clockwise: the tail of the
 * preceding corner arc, the straight edge, the head of the following arc.
 * `extA`/`extB` are the share (0–1) of each arc included.
 */
function sampleSide(
  w: number,
  h: number,
  r: number,
  side: number,
  extA: number,
  extB: number,
): Point[] {
  const arcs = corners(w, h, r);
  const a = arcs[side];
  const b = arcs[(side + 1) % 4];
  const pts: Point[] = [];
  const arcSteps = Math.max(2, Math.ceil((r * Math.PI) / 2 / 2));

  const fromA = a.start + 90 * (1 - extA);
  for (let i = 0; i <= arcSteps; i++) {
    pts.push(arcPoint(a, r, fromA + ((a.start + 90 - fromA) * i) / arcSteps));
  }
  for (let i = 0; i <= arcSteps; i++) {
    pts.push(arcPoint(b, r, b.start + (90 * extB * i) / arcSteps));
  }
  return pts;
}

/** Point and unit tangent at arc length `s` along a polyline. */
function walk(pts: Point[], cum: number[], s: number) {
  let i = 1;
  while (i < pts.length - 1 && cum[i] < s) i++;
  const p0 = pts[i - 1];
  const p1 = pts[i];
  const seg = cum[i] - cum[i - 1] || 1;
  const t = Math.min(1, Math.max(0, (s - cum[i - 1]) / seg));
  return {
    x: p0.x + (p1.x - p0.x) * t,
    y: p0.y + (p1.y - p0.y) * t,
    tx: (p1.x - p0.x) / seg,
    ty: (p1.y - p0.y) / seg,
  };
}

function buildLayout(
  w: number,
  h: number,
  radius: number,
  sides: LightSide[],
  spacing: number,
  colorCount: number,
  variant: LightVariant,
): Layout {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  if (variant === "coil") return buildCoil(w, h, r, spacing, colorCount);
  const active = SIDES.map((s) => sides.includes(s));
  const wires: Layout["wires"] = [];
  const bulbs: Bulb[] = [];

  SIDES.forEach((_, side) => {
    if (!active[side]) return;
    // Climb ~70% around a free corner; meet halfway when the neighbour is lit too
    const extA = active[(side + 3) % 4] ? 0.5 : 0.7;
    const extB = active[(side + 1) % 4] ? 0.5 : 0.7;
    const pts = sampleSide(w, h, r, side, extA, extB);

    const cum = [0];
    for (let i = 1; i < pts.length; i++) {
      cum.push(
        cum[i - 1] +
          Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y),
      );
    }
    const total = cum[cum.length - 1];
    if (total < 8) return;

    const swags = Math.max(1, Math.round(total / spacing));
    const step = total / swags;

    if (variant === "straight") {
      // Wire runs along the outline itself; bulbs hang at evenly spaced sockets
      const d = pts
        .map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
        .join(" ");
      for (let j = 0; j < swags; j++) {
        const at = walk(pts, cum, (j + 0.5) * step);
        const nx = at.ty;
        const ny = -at.tx + GRAVITY;
        bulbs.push(
          makeBulb(
            `${SIDES[side]}${j}`,
            bulbs.length,
            colorCount,
            at.x,
            at.y,
            (Math.atan2(ny, nx) * 180) / Math.PI - 90,
          ),
        );
      }
      wires.push({ id: SIDES[side], d });
      return;
    }

    const start = walk(pts, cum, 0);
    let d = `M${start.x.toFixed(1)} ${start.y.toFixed(1)}`;

    for (let j = 0; j < swags; j++) {
      const p0 = walk(pts, cum, j * step);
      const p2 = walk(pts, cum, (j + 1) * step);
      const mid = walk(pts, cum, (j + 0.5) * step);
      // Outward normal for a clockwise outline in y-down space, pulled toward gravity
      let nx = mid.ty;
      let ny = -mid.tx + GRAVITY;
      const nl = Math.hypot(nx, ny) || 1;
      nx /= nl;
      ny /= nl;
      const chord = Math.hypot(p2.x - p0.x, p2.y - p0.y);
      const sag = chord * SAG;
      const mx = (p0.x + p2.x) / 2;
      const my = (p0.y + p2.y) / 2;
      // Quadratic control at 2× sag puts the curve's dip exactly `sag` out
      const cx = mx + nx * sag * 2;
      const cy = my + ny * sag * 2;
      d += ` Q${cx.toFixed(1)} ${cy.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;

      bulbs.push(
        makeBulb(
          `${SIDES[side]}${j}`,
          bulbs.length,
          colorCount,
          mx + nx * sag,
          my + ny * sag,
          (Math.atan2(ny, nx) * 180) / Math.PI - 90,
        ),
      );
    }
    wires.push({ id: SIDES[side], d });
  });

  return { w, h, wires, bulbs, backWires: [], backBulbs: [] };
}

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
  r: number,
  spacing: number,
  colorCount: number,
): Layout {
  const cy = h / 2;
  // Half-height of the rounded rect at x
  const half = (x: number) => {
    const edge = Math.min(x, w - x);
    if (edge >= r) return h / 2;
    const dx = r - Math.max(0, edge);
    return h / 2 - r + Math.sqrt(Math.max(0, r * r - dx * dx));
  };

  // Keep the ends inside the rounded caps, where there is still height to wrap
  const x0 = r * 0.45;
  const x1 = w - r * 0.45;
  const span = x1 - x0;
  if (span < 20) {
    return { w, h, wires: [], bulbs: [], backWires: [], backBulbs: [] };
  }
  const wraps = Math.max(COIL_MIN_WRAPS, Math.round(span / COIL_WRAP));
  const turn = wraps * 2 * Math.PI;

  // φ runs from π (behind, mid-height) through `wraps` turns
  const at = (phi: number) => {
    const x = x0 + ((phi - Math.PI) / turn) * span;
    return { x, y: cy + (half(x) + COIL_PAD) * slab(phi) };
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
      (onFront ? bulbs : backBulbs).push(bulb);
    }
  }

  return {
    w,
    h,
    wires: [{ id: "coil", d: front }],
    bulbs,
    backWires: [{ id: "coil", d: back }],
    backBulbs,
  };
}

const readRadius = (el: HTMLElement) => {
  const target = (el.firstElementChild as HTMLElement | null) ?? el;
  const v = Number.parseFloat(getComputedStyle(target).borderBottomLeftRadius);
  return Number.isFinite(v) ? v : 0;
};

const useIsoLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

const STYLES = `
.xl-lit{animation:xl-chase var(--xl-speed,1.8s) steps(1,end) infinite}
.xl-lit[data-phase="1"]{animation-delay:calc(var(--xl-speed,1.8s) / -3)}
.xl-lit[data-phase="2"]{animation-delay:calc(var(--xl-speed,1.8s) / -1.5)}
@keyframes xl-chase{0%{opacity:1}66.6%{opacity:.08}100%{opacity:1}}
.xl-twinkle .xl-lit[data-phase]{animation:xl-twinkle var(--xl-tw,1.6s) ease-in-out var(--xl-twd,0s) infinite}
@keyframes xl-twinkle{0%,100%{opacity:1}45%{opacity:.12}55%{opacity:.12}}
@media (prefers-reduced-motion:reduce){.xl-lit,.xl-twinkle .xl-lit[data-phase]{animation:none;opacity:1}}
`;

export function ChristmasLights({
  children,
  sides = ["bottom"],
  colors = DEFAULT_COLORS,
  spacing = 34,
  radius,
  speed = 1.8,
  variant = "straight",
  twinkle = false,
  className,
}: ChristmasLightsProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const sidesKey = sides.join(",");

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const list = sidesKey.split(",") as LightSide[];

    const update = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (!w || !h) return;
      // Tighter spacing on narrow screens keeps enough bulbs to read as a string
      const gap = w < 480 ? spacing * 0.85 : spacing;
      setLayout(
        buildLayout(
          w,
          h,
          radius ?? readRadius(el),
          list,
          gap,
          colors.length,
          variant,
        ),
      );
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sidesKey, spacing, radius, colors.length, variant]);

  const svgProps = layout && {
    className: cn(
      "pointer-events-none absolute overflow-visible",
      twinkle && "xl-twinkle",
    ),
    style: {
      left: -OVERFLOW,
      top: -OVERFLOW,
      "--xl-speed": `${speed}s`,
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
      {layout && svgProps && (
        <svg aria-hidden="true" {...svgProps}>
          <LightString
            uid={`${uid}f`}
            colors={colors}
            wires={layout.wires}
            bulbs={layout.bulbs}
          />
        </svg>
      )}
    </div>
  );
}

/** Halos, wire and bulbs for one overlay layer. */
function LightString({
  uid,
  colors,
  wires,
  bulbs,
}: {
  uid: string;
  colors: string[];
  wires: Layout["wires"];
  bulbs: Bulb[];
}) {
  return (
    <>
      <defs>
        {colors.map((c, i) => (
          <radialGradient key={`${i}-${c}`} id={`${uid}h${i}`}>
            <stop offset="0%" stopColor={c} stopOpacity={0.6} />
            <stop offset="45%" stopColor={c} stopOpacity={0.22} />
            <stop offset="100%" stopColor={c} stopOpacity={0} />
          </radialGradient>
        ))}
      </defs>

      <g transform={`translate(${OVERFLOW} ${OVERFLOW})`}>
        {/* Halos first, so they spill onto the element and sit behind wire + glass */}
        {bulbs.map((b) => (
          <circle
            key={`h${b.id}`}
            className="xl-lit"
            data-phase={b.phase}
            style={twinkleVars(b)}
            cx={b.x}
            cy={b.y}
            r={20}
            transform={`rotate(${b.angle} ${b.x} ${b.y}) translate(0 ${BULB_LEN * 0.6})`}
            fill={`url(#${uid}h${b.color})`}
          />
        ))}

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
              <g className="xl-lit" data-phase={b.phase} style={twinkleVars(b)}>
                <path d={GLASS} fill={c} />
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
          );
        })}
      </g>
    </>
  );
}

const twinkleVars = (b: Bulb) =>
  ({
    "--xl-tw": `${b.dur.toFixed(2)}s`,
    "--xl-twd": `${b.delay.toFixed(2)}s`,
  }) as CSSProperties;

// Teardrop bulb, socket at y=3, tip at y=BULB_LEN (local space, hanging along +y)
const GLASS = `M-2 3 C-4.2 5.5 -3.6 9 0 ${BULB_LEN} C3.6 9 4.2 5.5 2 3 Z`;

export default ChristmasLights;

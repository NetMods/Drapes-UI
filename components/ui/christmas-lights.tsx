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
/** straight: wire hugs the outline, bulbs hang off it. swag: wire droops between anchors. */
export type LightVariant = "straight" | "swag";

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
  className?: string;
}

const DEFAULT_COLORS = ["#ff4141", "#35d662", "#ffc83d", "#3d9bff", "#ff62c8"];

const SIDES: LightSide[] = ["top", "right", "bottom", "left"];
const PHASES = 3; // chase groups: each bulb is dark for 1/3 of the cycle
const SAG = 0.26; // dip depth as a share of the swag's chord
const GRAVITY = 0.7; // how much swags lean downward on curved / vertical edges
const OVERFLOW = 40; // px the overlay extends past the element on every side
const BULB_LEN = 11; // px from socket top to glass tip

type Point = { x: number; y: number };
type Bulb = {
  id: string;
  x: number;
  y: number;
  angle: number;
  color: number;
  phase: number;
};
type Layout = {
  w: number;
  h: number;
  wires: { id: string; d: string }[];
  bulbs: Bulb[];
};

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
        const index = bulbs.length;
        bulbs.push({
          id: `${SIDES[side]}${j}`,
          x: at.x,
          y: at.y,
          angle: (Math.atan2(ny, nx) * 180) / Math.PI - 90,
          color: index % colorCount,
          phase: index % PHASES,
        });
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

      const index = bulbs.length;
      bulbs.push({
        id: `${SIDES[side]}${j}`,
        x: mx + nx * sag,
        y: my + ny * sag,
        angle: (Math.atan2(ny, nx) * 180) / Math.PI - 90,
        color: index % colorCount,
        phase: index % PHASES,
      });
    }
    wires.push({ id: SIDES[side], d });
  });

  return { w, h, wires, bulbs };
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
@media (prefers-reduced-motion:reduce){.xl-lit{animation:none;opacity:1}}
`;

export function ChristmasLights({
  children,
  sides = ["bottom"],
  colors = DEFAULT_COLORS,
  spacing = 34,
  radius,
  speed = 1.8,
  variant = "straight",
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

  return (
    <div ref={ref} className={cn("relative", className)}>
      {children}
      <style href="christmas-lights" precedence="default">
        {STYLES}
      </style>
      {layout && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute overflow-visible"
          style={
            {
              left: -OVERFLOW,
              top: -OVERFLOW,
              "--xl-speed": `${speed}s`,
            } as CSSProperties
          }
          width={layout.w + OVERFLOW * 2}
          height={layout.h + OVERFLOW * 2}
        >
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
            {layout.bulbs.map((b) => (
              <circle
                key={`h${b.id}`}
                className="xl-lit"
                data-phase={b.phase}
                cx={b.x}
                cy={b.y}
                r={20}
                transform={`rotate(${b.angle} ${b.x} ${b.y}) translate(0 ${BULB_LEN * 0.6})`}
                fill={`url(#${uid}h${b.color})`}
              />
            ))}

            {layout.wires.map((w) => (
              <path
                key={w.id}
                d={w.d}
                fill="none"
                stroke="#1f3a26"
                strokeWidth={1.6}
                strokeLinecap="round"
              />
            ))}

            {layout.bulbs.map((b) => {
              const c = colors[b.color];
              return (
                <g
                  key={b.id}
                  transform={`translate(${b.x} ${b.y}) rotate(${b.angle})`}
                >
                  {/* Socket */}
                  <rect
                    x={-2}
                    y={-1}
                    width={4}
                    height={4}
                    rx={1}
                    fill="#2c3b2f"
                  />
                  {/* Unlit glass: always there, so off bulbs still read as bulbs */}
                  <path d={GLASS} fill={c} fillOpacity={0.28} />
                  <g className="xl-lit" data-phase={b.phase}>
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
        </svg>
      )}
    </div>
  );
}

// Teardrop bulb, socket at y=3, tip at y=BULB_LEN (local space, hanging along +y)
const GLASS = `M-2 3 C-4.2 5.5 -3.6 9 0 ${BULB_LEN} C3.6 9 4.2 5.5 2 3 Z`;

export default ChristmasLights;

import type { CSSProperties } from "react";

export type BlurEdge = "left" | "right" | "bottom";

/** Direction pointing away from the edge the blur is anchored to. */
const AWAY: Record<BlurEdge, string> = {
  left: "to right",
  right: "to left",
  bottom: "to top",
};

/**
 * Stacked backdrop blurs, each masked to fade out a little closer to the
 * edge than the one below, so the blur builds up toward the screen edge.
 * `start`/`end` are where a layer starts and finishes fading out, in % of
 * the blur area measured from the edge (the panel covers the first ~69%).
 *
 * The bottom layer also carries TONE, and fades over a much longer stretch
 * that starts just inside the panel: a big change in brightness needs a long
 * runway or the eye finds its edge.
 */
const LAYERS = [
  { blur: 1, start: 60, end: 100 },
  { blur: 2, start: 72, end: 92 },
  { blur: 4, start: 65, end: 85 },
  { blur: 8, start: 58, end: 78 },
  { blur: 16, start: 50, end: 70 },
  { blur: 32, start: 40, end: 60 },
];

/**
 * Tone compression for the bottom layer only (the widest one; the layers
 * above blur its result, so stacking it would compound). contrast() pulls
 * the backdrop toward mid-grey and brightness() lowers it: white lands
 * around 50% grey, so white text stays readable, and black is lifted to
 * ~#202020, so the panel still reads as a surface over dark backgrounds.
 * saturate() wins back the colour the contrast drop takes out.
 */
const TONE = "contrast(0.6) brightness(0.62) saturate(150%)";

const FADE_STOPS = 12;

/**
 * Mask that is opaque up to `start`, then fades out along a smoothstep curve
 * to transparent at `end`. A linear fade has a kink at each end that reads as
 * a line; smoothstep has zero slope at both ends, so there is none to see.
 */
function easedMask(dir: string, start: number, end: number) {
  const stops = ["#000 0%"];
  for (let i = 0; i <= FADE_STOPS; i++) {
    const t = i / FADE_STOPS;
    const alpha = 1 - t * t * (3 - 2 * t);
    const at = start + (end - start) * t;
    stops.push(`rgb(0 0 0 / ${alpha.toFixed(3)}) ${at.toFixed(2)}%`);
  }
  return `linear-gradient(${dir}, ${stops.join(", ")})`;
}

/** Size of the blur area relative to the panel. */
export const BLUR_REACH = { x: 1.45, y: 1.3 };

/**
 * The layers of a progressive blur, to fill a positioned box. Each layer is
 * its own element with its own mask, and they share no filtered, masked or
 * translucent ancestor inside the box: any of those would make the ancestor
 * a backdrop root and the layers would blur nothing.
 */
export function ProgressiveBlur({ edge }: { edge: BlurEdge }) {
  const dir = AWAY[edge];

  return LAYERS.map(({ blur, start, end }, i) => {
    const mask = easedMask(dir, start, end);
    // Filter strings are literal on purpose (Safari drops custom-property ones)
    const filter = i === 0 ? `blur(${blur}px) ${TONE}` : `blur(${blur}px)`;
    const style: CSSProperties = {
      backdropFilter: filter,
      WebkitBackdropFilter: filter,
      maskImage: mask,
      WebkitMaskImage: mask,
    };
    return <div key={blur} className="absolute inset-0" style={style} />;
  });
}

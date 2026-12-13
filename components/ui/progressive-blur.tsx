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
 * `end` is where a layer has fully faded out, in % of the blur area measured
 * from the edge; each fades over the last FADE %.
 */
const LAYERS = [
  { blur: 1, end: 100 },
  { blur: 2, end: 92 },
  { blur: 4, end: 85 },
  { blur: 8, end: 78 },
  { blur: 16, end: 70 },
  { blur: 32, end: 60 },
];
const FADE = 20;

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

  return LAYERS.map(({ blur, end }) => {
    const mask = `linear-gradient(${dir}, #000 0%, #000 ${end - FADE}%, transparent ${end}%)`;
    // Filter strings are literal on purpose (Safari drops custom-property ones)
    const style: CSSProperties = {
      backdropFilter: `blur(${blur}px)`,
      WebkitBackdropFilter: `blur(${blur}px)`,
      maskImage: mask,
      WebkitMaskImage: mask,
    };
    return <div key={blur} className="absolute inset-0" style={style} />;
  });
}

type MapOptions = {
  width: number;
  height: number;
  radius: number;
  depth: number; // bezel width: how far in from the edge the refraction reaches
  lens?: boolean; // full-axis gradients, no neutral center: magnifies the whole area
};

type FilterOptions = MapOptions & {
  strength: number; // feDisplacementMap scale
  chromaticAberration: number;
};

const toDataUri = (svg: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

/** Map pixel density: the screen's, rounded, between 1x and 2x. */
function mapScale() {
  return Math.min(2, Math.max(1, Math.round(window.devicePixelRatio || 1)));
}

// Cap the rim at 40% of the half short side: on a 44px bar a 16px bezel
// would meet in the middle and wobble the whole surface instead of leaving
// a clear center with a thin, strongly bent rim. Rounded to half a pixel so
// an animating size reuses the cached rim tiles.
function rimBezel(depth: number, hw: number, hh: number) {
  const bezel = Math.max(1, Math.min(depth, 0.4 * Math.min(hw, hh)));
  return Math.round(bezel * 2) / 2;
}

/**
 * Inward push of the rim at one point, folded into the top-left quadrant.
 * (u, v) is the distance in CSS px from the shape's left and top edges.
 * Returns x/y in 0..1, where positive is right/down (inward for that corner).
 * We take the distance to the rounded-rect edge; inside the bezel the sample
 * is pushed inward along the edge normal with a smooth (1 - t)² falloff, and
 * past it the push is exactly zero, so only the rim bends.
 */
function rimPush(
  u: number,
  v: number,
  r: number,
  bezel: number,
): [number, number] {
  const qx = r - u;
  const qy = r - v;

  let dist: number;
  let nx: number;
  let ny: number;
  if (qx > 0 && qy > 0) {
    const len = Math.hypot(qx, qy) || 1;
    dist = r - len;
    nx = qx / len;
    ny = qy / len;
  } else if (qx > qy) {
    dist = u;
    nx = 1;
    ny = 0;
  } else {
    dist = v;
    nx = 0;
    ny = 1;
  }

  if (dist < 0) return [0, 0];
  const t = Math.min(dist / bezel, 1);
  const mag = (1 - t) * (1 - t);
  return [nx * mag, ny * mag];
}

/**
 * Paints a displacement map (R drives x, G drives y, 128 = no shift) as a
 * PNG data URI. `push` gets each pixel's center in CSS px and returns its
 * x/y shift in -1..1. Drawn at device resolution: a 1x map gets upscaled on
 * retina screens and the rim bends in visible 2px steps.
 *
 * Client only (needs a canvas). Only ever called while refracting, which
 * only happens in Chromium after mount.
 */
function paintMap(
  width: number,
  height: number,
  push: (x: number, y: number) => [number, number],
) {
  const s = mapScale();
  const cw = Math.max(1, Math.round(width * s));
  const ch = Math.max(1, Math.round(height * s));
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const img = ctx.createImageData(cw, ch);
  const data = img.data;

  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const [ix, iy] = push((x + 0.5) / s, (y + 0.5) / s);
      const i = (y * cw + x) * 4;
      data[i] = Math.round(128 + 127 * ix);
      data[i + 1] = Math.round(128 + 127 * iy);
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL("image/png");
}

/**
 * Full displacement map sized to the element, as a PNG data URI.
 * Costs width × height pixels (×4 on retina), so only `lens` uses it, where
 * the bezel spans the whole shape and everything magnifies. Without `lens`
 * the filter is assembled from small rim tiles instead (see getRimTiles).
 */
export function getDisplacementMap({
  width,
  height,
  radius,
  depth,
  lens = false,
}: MapOptions) {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const hw = w / 2;
  const hh = h / 2;
  const r = Math.min(radius, hw, hh);
  const bezel = lens ? Math.min(hw, hh) : rimBezel(depth, hw, hh);

  return paintMap(w, h, (x, y) => {
    const px = x - hw;
    const py = y - hh;
    const [ax, ay] = rimPush(hw - Math.abs(px), hh - Math.abs(py), r, bezel);
    // un-fold the quadrant, still pointing inward
    return [-Math.sign(px) * ax, -Math.sign(py) * ay];
  });
}

type RimTiles = {
  /** Side of a corner tile, and depth of an edge strip, in CSS px. */
  k: number;
  tl: string;
  tr: string;
  bl: string;
  br: string;
  top: string;
  bottom: string;
  left: string;
  right: string;
};

const TILE_CACHE_LIMIT = 32;
const tileCache = new Map<string, RimTiles>();

/**
 * Without `lens`, the map is neutral everywhere except a rim `bezel` deep,
 * and that rim is the same at any size: four corner tiles plus edge strips
 * that only vary across their depth (1px long, stretched along the side).
 * They depend only on radius and bezel, so they are painted once and reused
 * for every size, which is what lets a glass element resize every frame.
 *
 * A corner tile is k = max(radius, bezel) square: past that, the nearest
 * edge is always the straight one. k never exceeds half the short side
 * (radius and bezel are both capped below it), so tiles never overlap.
 */
function getRimTiles(r: number, bezel: number): RimTiles {
  const key = `${r}×${bezel}@${mapScale()}`;
  const cached = tileCache.get(key);
  if (cached) return cached;

  const k = Math.ceil(Math.max(r, bezel));
  const edge = (d: number) => {
    const t = Math.min(Math.max(d / bezel, 0), 1);
    return (1 - t) * (1 - t);
  };
  // fx/fy = 1: the tile hugs the left/top edge; -1: the right/bottom one
  const corner = (fx: number, fy: number) =>
    paintMap(k, k, (x, y) => {
      const [ax, ay] = rimPush(
        fx > 0 ? x : k - x,
        fy > 0 ? y : k - y,
        r,
        bezel,
      );
      return [fx * ax, fy * ay];
    });

  const tiles: RimTiles = {
    k,
    tl: corner(1, 1),
    tr: corner(-1, 1),
    bl: corner(1, -1),
    br: corner(-1, -1),
    top: paintMap(1, k, (_, y) => [0, edge(y)]),
    bottom: paintMap(1, k, (_, y) => [0, -edge(k - y)]),
    left: paintMap(k, 1, (x) => [edge(x), 0]),
    right: paintMap(k, 1, (x) => [-edge(k - x), 0]),
  };

  if (tileCache.size >= TILE_CACHE_LIMIT) {
    const oldest = tileCache.keys().next().value;
    if (oldest !== undefined) tileCache.delete(oldest);
  }
  tileCache.set(key, tiles);
  return tiles;
}

const image = (
  href: string,
  x: number,
  y: number,
  width: number,
  height: number,
  result: string,
) =>
  `<feImage x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="none" href="${href}" result="${result}" />`;

/**
 * Filter primitives that build the map from rim tiles on a neutral fill,
 * ending in result="displacementMap".
 */
function tiledMap(w: number, h: number, radius: number, depth: number) {
  const r = Math.min(radius, w / 2, h / 2);
  const t = getRimTiles(r, rimBezel(depth, w / 2, h / 2));
  const { k } = t;
  const mw = w - 2 * k;
  const mh = h - 2 * k;

  const parts = [`<feFlood flood-color="rgb(128,128,128)" result="m0" />`];
  const add = (href: string, x: number, y: number, pw: number, ph: number) =>
    parts.push(image(href, x, y, pw, ph, `m${parts.length}`));

  if (mw > 0) {
    add(t.top, k, 0, mw, k);
    add(t.bottom, k, h - k, mw, k);
  }
  if (mh > 0) {
    add(t.left, 0, k, k, mh);
    add(t.right, w - k, k, k, mh);
  }
  add(t.tl, 0, 0, k, k);
  add(t.tr, w - k, 0, k, k);
  add(t.bl, 0, h - k, k, k);
  add(t.br, w - k, h - k, k, k);

  const nodes = parts.map((_, i) => `<feMergeNode in="m${i}" />`).join("");
  return `${parts.join("")}<feMerge result="displacementMap">${nodes}</feMerge>`;
}

// Identical glass (e.g. a row of same-size buttons) shares one data URI.
// Capped so resizing an element through many sizes can't grow it forever;
// Map keeps insertion order, so the first key is the oldest.
const FILTER_CACHE_LIMIT = 64;
const filterCache = new Map<string, string>();

/**
 * SVG filter (as a data URI with #fragment) for use in backdrop-filter.
 * With chromaticAberration > 0, R/G/B are displaced at slightly different
 * scales and screen-blended back together. Results are memoized.
 *
 * Cheap at any size (the rim tiles are cached), so it is fine to call on
 * every frame of a resize. `lens` paints a full-size map and is not.
 */
export function getDisplacementFilter(options: FilterOptions) {
  const { width, height, radius, depth, lens, strength, chromaticAberration } =
    options;
  const key = `${width}×${height}×${radius}×${depth}×${lens ? 1 : 0}×${strength}×${chromaticAberration}@${mapScale()}`;

  const cached = filterCache.get(key);
  if (cached !== undefined) {
    // refresh recency
    filterCache.delete(key);
    filterCache.set(key, cached);
    return cached;
  }

  const filter = buildDisplacementFilter(options);
  if (filterCache.size >= FILTER_CACHE_LIMIT) {
    const oldest = filterCache.keys().next().value;
    if (oldest !== undefined) filterCache.delete(oldest);
  }
  filterCache.set(key, filter);
  return filter;
}

function buildDisplacementFilter({
  width,
  height,
  radius,
  depth,
  lens,
  strength,
  chromaticAberration,
}: FilterOptions) {
  const map = lens
    ? image(
        getDisplacementMap({ width, height, radius, depth, lens }),
        0,
        0,
        width,
        height,
        "displacementMap",
      )
    : tiledMap(width, height, radius, depth);

  const displace = (scale: number) =>
    `<feDisplacementMap in="SourceGraphic" in2="displacementMap" scale="${scale}" xChannelSelector="R" yChannelSelector="G" />`;

  const body =
    chromaticAberration > 0
      ? `
      ${displace(strength + chromaticAberration * 2)}
      <feColorMatrix type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="displacedR" />
      ${displace(strength + chromaticAberration)}
      <feColorMatrix type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="displacedG" />
      ${displace(strength)}
      <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="displacedB" />
      <feBlend in="displacedR" in2="displacedG" mode="screen" />
      <feBlend in2="displacedB" mode="screen" />`
      : displace(strength);

  const svg = `<svg height="${height}" width="${width}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <filter id="displace" color-interpolation-filters="sRGB">
        ${map}
        ${body}
      </filter>
    </defs>
  </svg>`;

  return `${toDataUri(svg)}#displace`;
}

export type GlassMode = "refract" | "frost";

// Only Chromium supports SVG filters inside backdrop-filter. Every iOS
// browser (CriOS, EdgiOS, FxiOS) is WebKit underneath, so exclude them.
// Shared by the inline script and detectGlassMode() so they can't drift.
const IOS_WEBKIT = "iphone|ipad|ipod|crios|fxios|edgios";
const CHROMIUM = "chrome|chromium|edg\\/";

/** Client-side detection. Never call on the server. */
export function detectGlassMode(): GlassMode {
  try {
    const ua = navigator.userAgent.toLowerCase();
    return CSS.supports("backdrop-filter", "blur(1px)") &&
      !new RegExp(IOS_WEBKIT).test(ua) &&
      new RegExp(CHROMIUM).test(ua) &&
      !/firefox/.test(ua)
      ? "refract"
      : "frost";
  } catch {
    return "frost";
  }
}

/**
 * Inline <head> script: sets html[data-glass="refract" | "frost"] before
 * first paint. useGlassMode() reads it, and falls back to detectGlassMode()
 * if it is gone (React drops unknown <html> attributes when a hydration
 * error makes it re-create the document).
 *
 * Must stay a plain string (constants interpolated, no function toString()):
 * Next's server compiler folds `typeof window` to "undefined", which once
 * collapsed a stringified detector to `return false`.
 */
export const GLASS_DETECT_SCRIPT = `(function(){var m="frost";try{var ua=navigator.userAgent.toLowerCase();if(CSS.supports("backdrop-filter","blur(1px)")&&!/${IOS_WEBKIT}/.test(ua)&&/${CHROMIUM}/.test(ua)&&!/firefox/.test(ua))m="refract"}catch(e){}document.documentElement.dataset.glass=m})();`;

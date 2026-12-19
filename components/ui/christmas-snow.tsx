"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Christmas snowfall layer (rendered on the home page only).
 *
 * - Canvas 2D, fake 3D: every flake has a depth `z` (0 = far, 1 = near) that drives
 *   size, blur, opacity, fall speed and how strongly it reacts to the cursor.
 * - Flakes are pre-rendered 6-arm dendrite crystals that tumble in 3D
 *   (spin + foreshortening around a drifting tilt axis).
 * - The cursor pushes flakes aside and swirls them; fast moves leave a wake that drags them.
 * - Near flakes settle into soft piles: along the bottom of the viewport, and on top of
 *   any element marked `data-snow-surface` (value = max pile height in px, default 8).
 *   Sweeping the cursor across a pile brushes the snow off as loose flakes.
 * - Falling flakes pass *behind* any element marked `data-snow-occluder`: they are
 *   erased over its box each frame. Piles are still drawn in front.
 * - pointer-events: none, so it never blocks the site. Disabled under prefers-reduced-motion.
 */

const SPRITE_SIZE = 64;
const SPRITE_VARIANTS = 5;
const BLUR_LEVELS = [0, 1.4, 3];

const DESKTOP_COUNT = 60;
const MOBILE_COUNT = 28;

const MIN_SIZE = 3.5;
const MAX_SIZE = 15;

const CURSOR_RADIUS = 140;
const PUSH = 900; // radial push, px/s²
const SWIRL = 650; // tangential swirl, px/s²
const WAKE = 2.6; // how much pointer velocity is transferred, 1/s
const DAMPING = 1.8; // how fast extra velocity settles back to drifting, 1/s
const MAX_EXTRA_SPEED = 600;

const NEAR_Z = 0.45; // flakes nearer than this can settle into piles
const SURFACE_CATCH = 0.55; // share of near flakes that land on elements (the rest pass in front)
const DEPOSIT_SURFACE = 0.5; // pile height per landing, × flake size
const DEPOSIT_GROUND = 0.6;

const SNOW_COL = 3; // px per pile column
const SNOW_MAX_DESKTOP = 12;
const SNOW_MAX_MOBILE = 7;
const SURFACE_MAX_DEFAULT = 8;
const SNOW_MELT = 0.12; // px/s at full height

const BRUSH_RADIUS = 18; // px of pile the cursor sweeps per pass
const BRUSH_MIN_SPEED = 80; // px/s: hovering still doesn't knock snow off
const BRUSH_PER_FLAKE = 1.4; // pile height (summed px) turned into one loose flake
const MAX_DEBRIS = 40;

type Flake = {
  x: number;
  y: number;
  z: number;
  size: number;
  alpha: number;
  fall: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  vx: number;
  vy: number;
  spin: number;
  spinSpeed: number;
  tilt: number;
  tiltSpeed: number;
  axis: number;
  axisSpeed: number;
  sprite: HTMLCanvasElement;
  /** Lands on data-snow-surface elements (always lands on the bottom drift if near) */
  catchable: boolean;
  /** Knocked off a pile: falls once, never respawns */
  debris: boolean;
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** A 1D heightmap of settled snow, `SNOW_COL` px per column, in the surface's local x. */
class Pile {
  h = new Float32Array(0);
  private scratch = new Float32Array(0);
  /** Per-column max height: lumpy noise profile, tapering to 0 over rounded corners */
  private cap = new Float32Array(0);
  width = -1;
  total = 0;
  /** Three octaves of sine noise, random per pile: [wavelength px, weight, phase] */
  private octaves: [number, number, number][];

  constructor(
    public max: number,
    private radius = 0,
  ) {
    this.octaves = [
      [rand(55, 80), 0.55, rand(0, Math.PI * 2)],
      [rand(22, 32), 0.3, rand(0, Math.PI * 2)],
      [rand(10, 14), 0.15, rand(0, Math.PI * 2)],
    ];
  }

  /** 0..1 rolling-bump profile at local x, so a full pile has soft lumps, not a flat top */
  private lump(x: number) {
    let n = 0;
    for (const [wl, weight, phase] of this.octaves) {
      n += Math.sin((x / wl) * Math.PI * 2 + phase) * weight;
    }
    return 0.5 + 0.5 * n;
  }

  setWidth(width: number) {
    if (Math.abs(width - this.width) < 0.5) return;
    const cols = Math.max(3, Math.ceil(width / SNOW_COL) + 1);
    if (cols !== this.h.length) {
      const next = new Float32Array(cols);
      next.set(this.h.subarray(0, Math.min(cols, this.h.length)));
      this.h = next;
      this.scratch = new Float32Array(cols);
      this.cap = new Float32Array(cols);
    }
    this.width = width;
    const taper = this.radius * 1.2;
    for (let i = 0; i < cols; i++) {
      const x = Math.min(i * SNOW_COL, width);
      const edge = Math.min(x, width - x);
      const edgeFade = taper > 0 ? smoothstep(0, taper, edge) : 1;
      this.cap[i] = this.max * edgeFade * (0.45 + 0.55 * this.lump(x));
      if (this.h[i] > this.cap[i]) this.h[i] = this.cap[i];
    }
  }

  heightAt(x: number) {
    const i = Math.round(x / SNOW_COL);
    return i >= 0 && i < this.h.length ? this.h[i] : 0;
  }

  /** How far the element's own top edge dips below its top at local x (rounded corners) */
  baseAt(x: number) {
    const r = Math.min(this.radius, this.width / 2);
    if (r <= 0) return 0;
    const d = x < r ? r - x : x > this.width - r ? x - (this.width - r) : 0;
    if (d <= 0) return 0;
    return r - Math.sqrt(Math.max(0, r * r - d * d));
  }

  /** Snow surface at local x, as an offset from the element's top (negative = above) */
  surfaceAt(x: number) {
    return this.baseAt(x) - this.heightAt(x);
  }

  deposit(x: number, amount: number) {
    // Clumpy landings: each flake spreads a little differently
    const center = Math.round(x / SNOW_COL) + Math.round(rand(-1, 1));
    const sigma = rand(1.4, 3.2);
    amount *= rand(0.6, 1.4);
    for (let o = -6; o <= 6; o++) {
      const i = center + o;
      if (i < 0 || i >= this.h.length) continue;
      const cap = this.cap[i];
      if (cap <= 0) continue;
      const g = Math.exp(-(o * o) / (2 * sigma * sigma));
      // Soft saturation: the pile grows slower as it nears its cap
      this.h[i] = Math.min(cap, this.h[i] + amount * g * (1 - this.h[i] / cap));
    }
  }

  /** Scoop a fraction of the snow within `radius` of x; returns the summed height removed. */
  remove(x: number, radius: number, fraction: number) {
    let removed = 0;
    const c0 = Math.max(0, Math.floor((x - radius) / SNOW_COL));
    const c1 = Math.min(this.h.length - 1, Math.ceil((x + radius) / SNOW_COL));
    for (let i = c0; i <= c1; i++) {
      const fall = 1 - Math.abs(i * SNOW_COL - x) / radius;
      if (fall <= 0) continue;
      const take = this.h[i] * fraction * fall;
      this.h[i] -= take;
      removed += take;
    }
    return removed;
  }

  update(dt: number) {
    const n = this.h.length;
    const h = this.h;
    const s = this.scratch;
    // Relax toward neighbours so the pile reads as soft powder, then melt slowly.
    // Kept gentle so it doesn't iron out the lumps.
    const k = Math.min(1, dt * 1.2);
    s[0] = h[0];
    s[n - 1] = h[n - 1];
    for (let i = 1; i < n - 1; i++) {
      const avg = (h[i - 1] + h[i] + h[i + 1]) / 3;
      s[i] = h[i] + (avg - h[i]) * k;
    }
    let total = 0;
    for (let i = 0; i < n; i++) {
      const v = Math.min(
        this.cap[i],
        s[i] - SNOW_MELT * dt * (s[i] / this.max),
      );
      h[i] = v > 0 ? v : 0;
      total += h[i];
    }
    this.total = total;
  }

  draw(ctx: CanvasRenderingContext2D, left: number, baseY: number) {
    if (this.total < 0.5) return;
    const n = this.h.length;
    const h = this.h;
    const w = this.width;
    const xs = new Float32Array(n);
    const base = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      xs[i] = Math.min(i * SNOW_COL, w);
      base[i] = baseY + this.baseAt(xs[i]);
    }

    // Smooth contour through the snow's top, run from column a to b
    const traceTop = (a: number, b: number, start: boolean) => {
      if (start) ctx.moveTo(left + xs[a], base[a] - h[a]);
      else ctx.lineTo(left + xs[a], base[a] - h[a]);
      for (let i = a + 1; i < b; i++) {
        ctx.quadraticCurveTo(
          left + xs[i],
          base[i] - h[i],
          left + (xs[i] + xs[i + 1]) / 2,
          (base[i] - h[i] + base[i + 1] - h[i + 1]) / 2,
        );
      }
      ctx.lineTo(left + xs[b], base[b] - h[b]);
    };

    // Fill between the snow's top and the element's own (curved) top edge, so the
    // pile hugs the rounded corners and bare stretches have zero area: no flat bar
    ctx.beginPath();
    traceTop(0, n - 1, true);
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(left + xs[i], base[i]);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, baseY - this.max, 0, baseY);
    grad.addColorStop(0, "rgba(240, 248, 255, 0.92)");
    grad.addColorStop(1, "rgba(200, 225, 255, 0.7)");
    ctx.fillStyle = grad;
    ctx.fill();

    // Icy rim along the top of the snow only, skipping bare stretches
    ctx.beginPath();
    let runStart = -1;
    for (let i = 0; i <= n; i++) {
      const snowy = i < n && h[i] > 0.4;
      if (snowy && runStart < 0) runStart = i;
      if (!snowy && runStart >= 0) {
        if (i - 1 > runStart) traceTop(runStart, i - 1, true);
        runStart = -1;
      }
    }
    ctx.strokeStyle = "rgba(170, 215, 255, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

/** A pile plus where it sits on screen this frame (CSS px, viewport coords). */
type Surface = {
  pile: Pile;
  left: number;
  top: number;
  visible: boolean;
  /** Snow brushed off but not yet turned into a flake */
  loose: number;
  /**
   * Element piles draw on their own canvas *inside* the element, so the browser
   * scrolls them together with it. Drawn on the fixed overlay instead, they trail a
   * frame (or more, under load) behind compositor scrolling and visibly detach.
   */
  layer?: PileLayer;
};

type PileLayer = {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  radius: number;
  cssW: number;
  cssH: number;
  dpr: number;
};

/** Room around the pile inside its layer canvas, for the rim stroke */
const LAYER_PAD = 4;

function attachLayer(
  el: HTMLElement,
  pile: Pile,
  radius: number,
): PileLayer | undefined {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  canvas.setAttribute("aria-hidden", "true");
  canvas.dataset.snowPile = "";
  // Positioned against the element's padding box: both surfaces are position: relative
  // with no border, so this lines up with their outer edge
  Object.assign(canvas.style, {
    position: "absolute",
    left: `${-LAYER_PAD}px`,
    top: `${-(pile.max + LAYER_PAD)}px`,
    pointerEvents: "none",
    zIndex: "2",
  });
  el.appendChild(canvas);
  return { canvas, ctx, radius, cssW: 0, cssH: 0, dpr: 0 };
}

function drawLayer(layer: PileLayer, pile: Pile, dpr: number) {
  // Tall enough to hold the pile plus the drop of the rounded corners
  const cssW = Math.ceil(pile.width + LAYER_PAD * 2);
  const cssH = Math.ceil(pile.max + LAYER_PAD + layer.radius + 2);
  if (cssW !== layer.cssW || cssH !== layer.cssH || dpr !== layer.dpr) {
    layer.cssW = cssW;
    layer.cssH = cssH;
    layer.dpr = dpr;
    layer.canvas.style.width = `${cssW}px`;
    layer.canvas.style.height = `${cssH}px`;
    layer.canvas.width = Math.round(cssW * dpr);
    layer.canvas.height = Math.round(cssH * dpr);
  }
  const { ctx } = layer;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  pile.draw(ctx, LAYER_PAD, pile.max + LAYER_PAD);
}

function drawDendrite(ctx: CanvasRenderingContext2D) {
  const c = SPRITE_SIZE / 2;
  const arm = SPRITE_SIZE * 0.36;

  // One branch pattern shared by all 6 arms: real crystals are symmetric
  const branchCount = Math.random() < 0.5 ? 2 : 3;
  const branches = Array.from({ length: branchCount }, (_, i) => {
    const t = lerp(0.3, 0.82, (i + rand(0.2, 0.8)) / branchCount);
    return { t, len: arm * rand(0.16, 0.38) * (1 - t * 0.45) };
  });
  const forkedTip = Math.random() < 0.5;
  const hexCore = Math.random() < 0.6;

  ctx.save();
  ctx.translate(c, c);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(244, 250, 255, 1)";
  ctx.shadowColor = "rgba(150, 205, 255, 0.95)";
  ctx.shadowBlur = 5;

  for (let k = 0; k < 6; k++) {
    ctx.save();
    ctx.rotate((k * Math.PI) / 3);

    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -arm);
    ctx.stroke();

    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const b of branches) {
      const y = -arm * b.t;
      const dx = Math.sin(Math.PI / 3) * b.len;
      const dy = Math.cos(Math.PI / 3) * b.len;
      ctx.moveTo(0, y);
      ctx.lineTo(dx, y - dy);
      ctx.moveTo(0, y);
      ctx.lineTo(-dx, y - dy);
    }
    if (forkedTip) {
      const f = arm * 0.12;
      ctx.moveTo(0, -arm);
      ctx.lineTo(f * 0.7, -arm - f);
      ctx.moveTo(0, -arm);
      ctx.lineTo(-f * 0.7, -arm - f);
    }
    ctx.stroke();
    ctx.restore();
  }

  ctx.lineWidth = 1.4;
  if (hexCore) {
    const r = SPRITE_SIZE * 0.07;
    ctx.beginPath();
    for (let k = 0; k <= 6; k++) {
      const a = (k * Math.PI) / 3 + Math.PI / 6;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  } else {
    ctx.fillStyle = "rgba(244, 250, 255, 1)";
    ctx.beginPath();
    ctx.arc(0, 0, SPRITE_SIZE * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** sprites[variant][blurLevel] */
function buildSprites(): HTMLCanvasElement[][] {
  const sprites: HTMLCanvasElement[][] = [];
  for (let v = 0; v < SPRITE_VARIANTS; v++) {
    const base = document.createElement("canvas");
    base.width = base.height = SPRITE_SIZE;
    const bctx = base.getContext("2d");
    if (!bctx) continue;
    drawDendrite(bctx);

    const levels = BLUR_LEVELS.map((blur) => {
      if (blur === 0) return base;
      const c = document.createElement("canvas");
      c.width = c.height = SPRITE_SIZE;
      const ctx = c.getContext("2d");
      if (!ctx) return base;
      // ctx.filter isn't everywhere (older Safari): fall back to the sharp sprite
      if (typeof ctx.filter === "string") ctx.filter = `blur(${blur}px)`;
      ctx.drawImage(base, 0, 0);
      return c;
    });
    sprites.push(levels);
  }
  return sprites;
}

const ChristmasSnow = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setEnabled(!mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const isMobile =
      window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;
    const count = isMobile ? MOBILE_COUNT : DESKTOP_COUNT;

    const sprites = buildSprites();
    if (sprites.length === 0) return;

    let w = 0;
    let h = 0;
    let dpr = 1;

    // The bottom-of-viewport drift is just another surface
    const ground: Surface = {
      pile: new Pile(isMobile ? SNOW_MAX_MOBILE : SNOW_MAX_DESKTOP),
      left: 0,
      top: 0,
      visible: true,
      loose: 0,
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ground.pile.setWidth(w);
      ground.top = h;
    };
    resize();

    // Elements that collect snow on their top edge
    const surfaces = new Map<HTMLElement, Surface>();
    const scanSurfaces = () => {
      const found = new Set(
        document.querySelectorAll<HTMLElement>("[data-snow-surface]"),
      );
      for (const el of found) {
        if (surfaces.has(el)) continue;
        const max = Number(el.dataset.snowSurface) || SURFACE_MAX_DEFAULT;
        const radius =
          Number.parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
        const pile = new Pile(max, radius);
        surfaces.set(el, {
          pile,
          left: 0,
          top: 0,
          visible: false,
          loose: 0,
          layer: attachLayer(el, pile, radius),
        });
      }
      for (const [el, surface] of surfaces) {
        if (found.has(el)) continue;
        surface.layer?.canvas.remove();
        surfaces.delete(el);
      }
    };
    // Elements the falling flakes pass behind (the background cards)
    let occluders: { el: HTMLElement; radius: number }[] = [];
    const scanOccluders = () => {
      occluders = Array.from(
        document.querySelectorAll<HTMLElement>("[data-snow-occluder]"),
        (el) => ({
          el,
          radius:
            Number.parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0,
        }),
      );
    };
    const scan = () => {
      scanSurfaces();
      scanOccluders();
    };
    scan();
    const scanTimer = window.setInterval(scan, 1000);

    /** Erase flakes over every on-screen occluder (ctx in CSS px) */
    const cutOccluders = () => {
      ctx.globalCompositeOperation = "destination-out";
      ctx.beginPath();
      for (const o of occluders) {
        const r = o.el.getBoundingClientRect();
        if (r.width === 0 || r.bottom < 0 || r.top > h) continue;
        ctx.roundRect(r.left, r.top, r.width, r.height, o.radius);
      }
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
    };

    const measureSurfaces = () => {
      for (const [el, s] of surfaces) {
        const r = el.getBoundingClientRect();
        s.visible =
          r.width > 0 && r.bottom > 0 && r.top - s.pile.max < h && r.top > 0;
        if (!s.visible) continue;
        s.left = r.left;
        s.top = r.top;
        s.pile.setWidth(r.width);
      }
    };

    const spawn = (f: Partial<Flake>, initial: boolean): Flake => {
      const z = f.z ?? Math.random();
      const zz = z ** 1.4;
      const blurIdx = z < 0.3 ? 2 : z < 0.55 ? 1 : 0;
      const variant = sprites[Math.floor(Math.random() * sprites.length)];
      const size = f.size ?? lerp(MIN_SIZE, MAX_SIZE, zz) * rand(0.85, 1.15);
      return {
        x: f.x ?? rand(-10, w + 10),
        y: f.y ?? (initial ? rand(-20, h) : rand(-40, -15)),
        z,
        size,
        alpha: lerp(0.28, 0.95, z),
        fall: lerp(16, 68, zz) * rand(0.85, 1.15),
        swayAmp: lerp(6, 22, z) * rand(0.7, 1.3),
        swayFreq: rand(0.3, 0.9),
        swayPhase: rand(0, Math.PI * 2),
        vx: f.vx ?? 0,
        vy: f.vy ?? 0,
        spin: rand(0, Math.PI * 2),
        spinSpeed: rand(0.25, 1.1) * (Math.random() < 0.5 ? -1 : 1),
        tilt: rand(0, Math.PI * 2),
        tiltSpeed: rand(0.35, 1.1) * (Math.random() < 0.5 ? -1 : 1),
        axis: rand(0, Math.PI * 2),
        axisSpeed: rand(-0.25, 0.25),
        sprite: variant[blurIdx] ?? variant[0],
        catchable: z > NEAR_Z && Math.random() < SURFACE_CATCH,
        debris: f.debris ?? false,
      };
    };

    const flakes: Flake[] = Array.from({ length: count }, () =>
      spawn({}, true),
    );
    // Far flakes first, so near ones draw on top. z is kept on respawn, so this order holds.
    flakes.sort((a, b) => a.z - b.z);
    const debris: Flake[] = [];

    // Pointer state, in CSS px
    const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, active: false, t: 0 };

    const onMove = (e: PointerEvent) => {
      const now = performance.now();
      if (pointer.active && pointer.t) {
        const dt = Math.max((now - pointer.t) / 1000, 1 / 240);
        // Smooth the velocity so jerky mice still feel fluid
        pointer.vx = lerp(pointer.vx, (e.clientX - pointer.x) / dt, 0.35);
        pointer.vy = lerp(pointer.vy, (e.clientY - pointer.y) / dt, 0.35);
      }
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.t = now;
      pointer.active = true;
    };
    const onLeave = () => {
      pointer.active = false;
      pointer.t = 0;
    };
    const onPointerEnd = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") onLeave();
    };
    const onMouseOut = (e: MouseEvent) => {
      if (!e.relatedTarget) onLeave();
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onMove, { passive: true });
    window.addEventListener("pointerup", onPointerEnd, { passive: true });
    window.addEventListener("pointercancel", onPointerEnd, { passive: true });
    document.addEventListener("mouseout", onMouseOut);
    window.addEventListener("blur", onLeave);
    window.addEventListener("resize", resize);

    /** Did this flake just touch the pile's surface? */
    const touches = (f: Flake, s: Surface) => {
      const lx = f.x - s.left;
      if (lx < 0 || lx > s.pile.width) return false;
      const bottom = f.y + f.size * 0.3;
      const surfaceY = s.top + s.pile.surfaceAt(lx);
      // Narrow band, so an element scrolling up past a flake doesn't scoop it
      return bottom >= surfaceY && bottom <= s.top + 6 && f.fall + f.vy > 0;
    };

    /** Cursor sweeping across a pile knocks snow loose as flakes. */
    const brush = (s: Surface, dt: number, pSpeed: number) => {
      if (!s.visible || s.pile.total < 0.5) return;
      const lx = pointer.x - s.left;
      if (lx < -BRUSH_RADIUS || lx > s.pile.width + BRUSH_RADIUS) return;
      if (pointer.y < s.top - s.pile.max - 16 || pointer.y > s.top + 10) return;

      const fraction = Math.min(1, dt * 10 * Math.min(pSpeed / 400, 2));
      s.loose += s.pile.remove(lx, BRUSH_RADIUS, fraction);

      while (s.loose >= BRUSH_PER_FLAKE && debris.length < MAX_DEBRIS) {
        s.loose -= BRUSH_PER_FLAKE;
        const x = pointer.x + rand(-BRUSH_RADIUS, BRUSH_RADIUS) * 0.6;
        debris.push(
          spawn(
            {
              z: rand(0.55, 0.8),
              size: rand(3, 6.5),
              x,
              y: s.top + s.pile.surfaceAt(x - s.left) - 2,
              // Flung along with the cursor, with a little upward puff
              vx: pointer.vx * rand(0.25, 0.55) + rand(-30, 30),
              vy: Math.min(pointer.vy * 0.3, 0) - rand(50, 130),
              debris: true,
            },
            false,
          ),
        );
      }
      if (debris.length >= MAX_DEBRIS) s.loose = 0;
    };

    const drawFlake = (f: Flake) => {
      // 3D tumble: M = R(axis) · S(1, cos(tilt)) · R(spin)
      const cosT = Math.cos(f.tilt);
      const sy = Math.sign(cosT || 1) * Math.max(Math.abs(cosT), 0.12);
      const cA = Math.cos(f.axis);
      const sA = Math.sin(f.axis);
      const cS = Math.cos(f.spin);
      const sS = Math.sin(f.spin);
      const k = (f.size / SPRITE_SIZE) * dpr;
      const a = (cA * cS - sA * sy * sS) * k;
      const b = (sA * cS + cA * sy * sS) * k;
      const c = (-cA * sS - sA * sy * cS) * k;
      const d = (-sA * sS + cA * sy * cS) * k;

      // Brighter face-on, dimmer edge-on: sells the rotation
      ctx.globalAlpha = f.alpha * (0.6 + 0.4 * Math.abs(cosT));
      ctx.setTransform(a, b, c, d, f.x * dpr, f.y * dpr);
      ctx.drawImage(f.sprite, -SPRITE_SIZE / 2, -SPRITE_SIZE / 2);
    };

    let raf = 0;
    let last = performance.now();
    let time = 0;
    let pSpeed = 0;

    /** Move one flake; returns false when it should leave the scene (landed / fell out). */
    const step = (f: Flake, dt: number): boolean => {
      const influence = 0.35 + 0.65 * f.z;

      // Cursor: push + swirl + wake
      if (pointer.active) {
        const dx = f.x - pointer.x;
        const dy = f.y - pointer.y;
        const d2 = dx * dx + dy * dy;
        const r = CURSOR_RADIUS * (0.7 + 0.5 * f.z);
        if (d2 < r * r) {
          const d = Math.sqrt(d2) || 1;
          const fallOff = (1 - d / r) ** 2;
          const nx = dx / d;
          const ny = dy / d;
          // Flakes on either side of the cursor's path curl in opposite directions
          const cross = pointer.vx * dy - pointer.vy * dx;
          const dir = pSpeed > 20 ? Math.sign(cross) || 1 : 1;
          const swirl = SWIRL * (0.5 + Math.min(pSpeed / 800, 1));
          const ax =
            (nx * PUSH - ny * dir * swirl + pointer.vx * WAKE) * fallOff;
          const ay =
            (ny * PUSH + nx * dir * swirl + pointer.vy * WAKE) * fallOff;
          f.vx += ax * influence * dt;
          f.vy += ay * influence * dt;
        }
      }

      // Settle extra velocity back to the natural drift
      const damp = Math.exp(-dt * DAMPING);
      f.vx *= damp;
      f.vy *= damp;
      const extra = Math.hypot(f.vx, f.vy);
      if (extra > MAX_EXTRA_SPEED) {
        f.vx *= MAX_EXTRA_SPEED / extra;
        f.vy *= MAX_EXTRA_SPEED / extra;
      }

      const sway = Math.sin(time * f.swayFreq + f.swayPhase) * f.swayAmp;
      f.x += (sway + f.vx) * dt;
      f.y += (f.fall + f.vy) * dt;

      f.spin += f.spinSpeed * dt;
      f.tilt += f.tiltSpeed * dt;
      f.axis += f.axisSpeed * dt;

      // Wrap horizontally, keep flakes from being flung far off the top
      if (f.x < -30) f.x += w + 60;
      else if (f.x > w + 30) f.x -= w + 60;
      if (f.y < -80) {
        f.y = -80;
        if (f.vy < 0) f.vy = 0;
      }

      // Brushed-off debris skips element piles, or it would land right back
      if (f.catchable && !f.debris) {
        for (const s of surfaces.values()) {
          if (s.visible && touches(f, s)) {
            s.pile.deposit(f.x - s.left, f.size * DEPOSIT_SURFACE);
            return false;
          }
        }
      }
      // Near flakes land on the bottom drift; far ones fall "behind" it
      if (f.z > NEAR_Z && touches(f, ground)) {
        ground.pile.deposit(f.x, f.size * DEPOSIT_GROUND);
        return false;
      }
      return f.y <= h + 30;
    };

    const frame = (now: number) => {
      // Clamp dt so a backgrounded tab doesn't teleport everything on return
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      time += dt;

      // Pointer velocity fades when the mouse stops
      const pDecay = Math.exp(-dt * 6);
      pointer.vx *= pDecay;
      pointer.vy *= pDecay;
      pSpeed = Math.hypot(pointer.vx, pointer.vy);

      measureSurfaces();
      if (pointer.active && pSpeed > BRUSH_MIN_SPEED) {
        for (const s of surfaces.values()) brush(s, dt, pSpeed);
        brush(ground, dt, pSpeed);
      }

      for (let i = 0; i < flakes.length; i++) {
        if (!step(flakes[i], dt)) flakes[i] = spawn({ z: flakes[i].z }, false);
      }
      for (let i = debris.length - 1; i >= 0; i--) {
        if (!step(debris[i], dt)) {
          debris[i] = debris[debris.length - 1];
          debris.pop();
        }
      }

      ground.pile.update(dt);
      for (const s of surfaces.values()) s.pile.update(dt);

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Element piles live on their own canvases, which scroll with the element
      for (const s of surfaces.values()) {
        if (s.visible && s.layer) drawLayer(s.layer, s.pile, dpr);
      }

      // Flakes (far to near), cut out behind the cards, then the bottom drift on top
      for (const f of flakes) drawFlake(f);
      for (const f of debris) drawFlake(f);
      ctx.globalAlpha = 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cutOccluders();
      ground.pile.draw(ctx, 0, h);

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(scanTimer);
      for (const s of surfaces.values()) s.layer?.canvas.remove();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onMove);
      window.removeEventListener("pointerup", onPointerEnd);
      window.removeEventListener("pointercancel", onPointerEnd);
      document.removeEventListener("mouseout", onMouseOut);
      window.removeEventListener("blur", onLeave);
      window.removeEventListener("resize", resize);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    // biome-ignore lint/a11y/noAriaHiddenOnFocusable: a bare canvas isn't focusable; it's purely decorative
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-20 h-full w-full"
    />
  );
};

export default ChristmasSnow;

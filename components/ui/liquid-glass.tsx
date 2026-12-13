"use client";

import {
  type ComponentPropsWithRef,
  type CSSProperties,
  type ElementType,
  type Ref,
  useCallback,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import {
  detectGlassMode,
  type GlassMode,
  getDisplacementFilter,
} from "@/lib/liquid-glass/filter";
import {
  GLASS_PRESETS,
  type GlassOptics,
  type GlassPreset,
} from "@/lib/liquid-glass/presets";
import { cn } from "@/lib/utils";

// html[data-glass] is set by GLASS_DETECT_SCRIPT before paint. If React
// re-created <html> after a hydration error the attribute is gone, so fall
// back to detecting here. The answer never changes, so it is cached.
let glassMode: GlassMode | null = null;
const subscribeGlassMode = () => () => {};
const getGlassMode = (): GlassMode => {
  if (glassMode) return glassMode;
  const attr = document.documentElement.dataset.glass;
  glassMode = attr === "refract" || attr === "frost" ? attr : detectGlassMode();
  return glassMode;
};
const getServerGlassMode = (): GlassMode => "frost";

export function useGlassMode() {
  return useSyncExternalStore(
    subscribeGlassMode,
    getGlassMode,
    getServerGlassMode,
  );
}

type GlassElement = "div" | "button" | "span" | "a";

type OwnProps<T extends GlassElement> = Partial<
  Omit<GlassOptics, "refract">
> & {
  as?: T;
  /** Glass tier. Sets the look (CSS) and the refraction optics. */
  preset?: GlassPreset;
  /** Bend the backdrop at the edges (Chromium only). Defaults to the tier's setting. Pass e.g. `refract={isHovered}` to mount the filter only when needed. */
  refract?: boolean;
  /** Liquid hover/press feedback (`.lg-press`). Defaults to on for the `button` tier. */
  press?: boolean;
  /** Corner radius in px. Defaults to the element's computed border-radius, so Tailwind `rounded-*` classes just work. */
  radius?: number;
  /** Override the tier's tint opacity, 0 to 1. */
  tint?: number;
};

export type LiquidGlassProps<T extends GlassElement = "div"> = OwnProps<T> &
  Omit<ComponentPropsWithRef<T>, keyof OwnProps<T>>;

function readRadius(el: HTMLElement, w: number, h: number) {
  const raw = getComputedStyle(el).borderTopLeftRadius;
  const value = Number.parseFloat(raw) || 0;
  return raw.endsWith("%") ? (value / 100) * Math.min(w, h) : value;
}

/**
 * Liquid Glass surface. The look (tint, rim, shadow, frosted fallback) comes
 * from the `.lg` CSS material. When refracting on Chromium, the element
 * measures itself and passes an SVG displacement filter sized to its box as
 * `--lg-filter`, which the CSS applies only under html[data-glass=refract].
 */
export function LiquidGlass<T extends GlassElement = "div">({
  as,
  preset = "bar",
  refract,
  press,
  radius,
  tint,
  scale,
  blur,
  bezel,
  chroma,
  lens,
  tone,
  className,
  style,
  children,
  ...rest
}: LiquidGlassProps<T>) {
  // The ref's element type depends on `as`; internally any HTMLElement will do.
  const { ref, ...props } = rest as unknown as {
    ref?: Ref<HTMLElement>;
  } & Record<string, unknown>;
  const Comp = (as ?? "div") as ElementType;

  const tier = GLASS_PRESETS[preset];
  const s = scale ?? tier.scale;
  const b = blur ?? tier.blur;
  const z = bezel ?? tier.bezel;
  const c = chroma ?? tier.chroma;
  const l = lens ?? tier.lens;
  const t = tone ?? tier.tone;

  const mode = useGlassMode();
  const active = mode === "refract" && (refract ?? tier.refract);

  const elRef = useRef<HTMLElement | null>(null);

  const setRef = useCallback(
    (node: HTMLElement | null) => {
      elRef.current = node;
      let cleanup: unknown;
      if (typeof ref === "function") cleanup = ref(node);
      else if (ref) ref.current = node;
      return () => {
        elRef.current = null;
        if (typeof cleanup === "function") cleanup();
        else if (typeof ref === "function") ref(null);
        else if (ref) ref.current = null;
      };
    },
    [ref],
  );

  // Only measure while refracting. The filter (--lg-filter and
  // data-lg-refract) is written straight onto the element, not through
  // React: the first build lands before the first paint, and later ones run
  // inside the ResizeObserver callback, which comes after layout and before
  // paint. So an element whose size is animating (e.g. a height transition)
  // gets a filter that matches its box on every frame, never one behind.
  useLayoutEffect(() => {
    const el = elRef.current;
    if (!active || !el) return;

    let last = "";
    const apply = () => {
      const w = Math.round(el.offsetWidth);
      const h = Math.round(el.offsetHeight);
      if (w === 0 || h === 0) return;
      // the map can't have a radius larger than half the short side
      const r = Math.min(
        Math.round(radius ?? readRadius(el, w, h)),
        w / 2,
        h / 2,
      );
      const uri = getDisplacementFilter({
        width: w,
        height: h,
        radius: r,
        depth: z,
        lens: l,
        strength: s,
        chromaticAberration: c,
      });
      // Most of the blur goes before the displacement; a heavy blur after it
      // smears the bent rim. A tiny one after rounds off the hard
      // color-fringe pixels so the chroma reads soft instead of digital.
      const filter = `blur(${b}px) url('${uri}') blur(0.5px) saturate(180%) brightness(1.05)`;
      if (filter === last) return;
      last = filter;
      el.style.setProperty("--lg-filter", filter);
      el.setAttribute("data-lg-refract", "");
    };

    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(el, { box: "border-box" });
    return () => {
      observer.disconnect();
      el.style.removeProperty("--lg-filter");
      el.removeAttribute("data-lg-refract");
    };
  }, [active, radius, s, b, z, c, l]);

  const glassStyle = {
    ...(tint !== undefined && { "--lg-tint": tint }),
    ...(radius !== undefined && { borderRadius: radius }),
    ...style,
  } as CSSProperties;

  const extra =
    Comp === "button" && !("type" in props) ? { type: "button" } : null;

  return (
    <Comp
      ref={setRef}
      data-lg={preset}
      data-lg-tone={t === "light" ? "light" : undefined}
      className={cn(
        "lg",
        (press ?? preset === "button") && "lg-press",
        className,
      )}
      style={glassStyle}
      {...extra}
      {...props}
    >
      {children}
    </Comp>
  );
}

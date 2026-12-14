/**
 * Liquid Glass tiers. Only the refraction optics live here: size and radius
 * come from the element, and the look (tint, rim, shadow, frost blur) lives
 * in the `.lg[data-lg=<tier>]` rules in app/globals.css.
 *
 * The frosted base layer (`sheet`) is not a tier of the component: it is
 * `.lg-sheet-layer`, rendered by GlassSheet.
 */
export type GlassOptics = {
  scale: number; // feDisplacementMap strength (negative bends the other way)
  blur: number; // backdrop blur around the displacement, in px
  bezel: number; // edge thickness the refraction reaches in from
  chroma: number; // chromatic aberration offset
  lens: boolean; // magnify the whole area instead of bending only the edges
  refract: boolean; // default for the component's `refract` prop
  tone: "dark" | "light"; // tint color: smoky black or white
};

// Tuned against striped and rainbow backdrops: a clear center, a thin rim
// that bends hard (the map caps `bezel` at 40% of the half short side, so on
// a 44px bar it is ~9px), and visible color fringing.
// Keep `scale` positive: negative samples from outside the shape and zigzags.
const BASE: GlassOptics = {
  scale: 140,
  blur: 2,
  bezel: 16,
  chroma: 6,
  lens: false,
  refract: true,
  tone: "dark",
};

export const GLASS_PRESETS = {
  // Navbar pill, collection tabs, /bg title toolbar, mobile controls
  bar: { ...BASE },
  // Floating round/pill buttons
  button: { ...BASE, scale: 120, bezel: 12, chroma: 5 },
  // Sidebar control groups: clear panes on the blurred sidebar, so no blur
  // of their own and a wider, stronger rim bend that actually reads
  tile: { ...BASE, scale: 150, blur: 0, bezel: 18, chroma: 3 },
  // Command palette modal: big surface, wide rim, more blur for its text
  palette: { ...BASE, scale: 160, blur: 4, bezel: 24 },
  // Select dropdown, tooltip, tools menu: CSS frost only, for legibility
  popover: { ...BASE, refract: false },
  // Notifications: dense like the popover (heavy blur, dark tint) so the
  // text reads over any background, but with the bending rim on top
  toast: { ...BASE, scale: 130, blur: 14, bezel: 14, chroma: 4 },
  // Chips/indicators/inputs inside a bar or tile: no backdrop at all
  inset: { ...BASE, refract: false },
} satisfies Record<string, GlassOptics>;

export type GlassPreset = keyof typeof GLASS_PRESETS;

/*
 * Reference only: the Liquid Glass looks from the Ninjafire playground
 * (Apple's variants as described in the ekino article). Not used.
 *
 * // Fully transparent: only the bending edges show it's there
 * clear:     { scale: 120, blur: 0, bezel: 14, chroma: 2, lens: false },
 * // Text-selection loupe: whole area zoomed, not just the edges
 * magnifier: { scale: 60,  blur: 0, bezel: 0,  chroma: 0, lens: true },
 * // Heavy blur and strong distortion, content behind is barely legible
 * frosted:   { scale: 160, blur: 8, bezel: 24, chroma: 0, lens: false },
 */

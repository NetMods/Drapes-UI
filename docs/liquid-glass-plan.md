# Liquid Glass migration plan

## Context
Drapes UI uses flat glassmorphism everywhere (`backdrop-blur-*` + `bg-white/10`). We're moving to Liquid Glass: real edge refraction (SVG displacement inside `backdrop-filter`, Chromium only), with a pretty Apple-style frosted fallback for Safari and Firefox. Different elements get different glass. Sidebars and card info strips are redesigned after macOS Control Center: a frosted base with liquid glass tiles and controls on top.

Groundwork already exists (uncommitted): `components/ui/liquid-glass.tsx`, `lib/liquid-glass/filter.ts` (`getDisplacementFilter`, `supportsSvgBackdropFilter`), `lib/liquid-glass/presets.ts`. `app/layout.tsx` already dropped the page-wide `blur(35px)`.

Decisions made: dark smoky tint with a white specular rim; Apple-style frosted fallback; liquid press/hover; no-flash detection; refraction on chrome, sidebar tiles and hovered cards; reduced-transparency mode is not in scope.

## Key technical rule: backdrop roots
An element with `backdrop-filter`, `opacity<1`, `filter`, `mask`, `clip-path` or `mix-blend-mode` becomes a **backdrop root**. Glass nested inside it only samples that element, not the page. So:
- **Frosted base = a separate absolutely-positioned blur layer** (sibling under the content), never `backdrop-filter` on the container itself. Then the tiles on top refract the *blurred* layer, as in Control Center.
- Controls inside a refracting bar (navbar chips, active tab pill, slider track inside a tile) use the **inset** tier: no backdrop-filter, only gradient and highlight.
- Ancestors of glass must not animate opacity or filter. vaul animates transform only (OK). Keep the `layout.tsx` wrapper free of backdrop-filter, filter and opacity.

## Glass tiers (presets in `lib/liquid-glass/presets.ts`)
Extend `GlassOptics` with `refract: boolean` and `tone: "dark" | "light"`. The tint becomes `rgba(10,10,10,t)` for dark.

| Tier | Refract | Used on |
|---|---|---|
| `bar` | yes (scale ~70, bezel 8) | navbar pill, collection tabs, /bg title toolbar, mobile controls |
| `button` | yes (chroma 2–3, small bezel) | floating /bg buttons (left/right/settings/code, mobile arrows), sidebar header buttons, card Preview/Code/star |
| `tile` | yes (low blur, since the base is already blurred) | sidebar control-group tiles |
| `palette` | yes (larger bezel) | command palette modal |
| `sheet` | no, CSS frosted layer (blur ~40px, saturate 180%, dark 0.45) | sidebar base, card info strip base |
| `popover` | no, CSS (higher opacity for legibility) | select dropdown, tooltip, tools-button menu |
| `inset` | no, no backdrop-filter | chips/indicators/inputs inside bar or tile |

## Implementation steps

1. **Detection (no flash)** — `lib/liquid-glass/filter.ts`: export `GLASS_DETECT_SCRIPT`, an inline string built from the `supportsSvgBackdropFilter` logic that sets `html[data-glass="refract" | "frost"]`. Inject it in the `<head>` of `app/layout.tsx` via `<script dangerouslySetInnerHTML>`. The component reads it with `useSyncExternalStore` (server snapshot `"frost"`) instead of running detection in each instance.
2. **Filter cache** — in `filter.ts`, memoize `getDisplacementFilter` results in a `Map` keyed by `w×h×r×optics`, so identical buttons share one data URI.
3. **CSS material** — `app/globals.css`: a `.lg` base plus per-tier CSS variables (`[data-lg="bar"]` …):
   - the fallback is the default look: `backdrop-filter`/`-webkit-backdrop-filter: blur() saturate(180%) brightness(1.05)`, a dark gradient tint, a `::before` gradient rim (bright top-left, dim bottom-right, via mask-composite), a top inset specular shadow, and a soft drop shadow;
   - `html[data-glass=refract]` lets the component's inline filter take over (the tint, rim and shadow stay the same);
   - `.lg-sheet-layer` (the frosted base layer) and `.lg-inset` (no backdrop);
   - `.lg-press`: hover brightens the rim and scales to 1.02, active scales to 0.97, with a spring-ish easing. Disabled under `prefers-reduced-motion`;
   - `@supports not (backdrop-filter: blur(1px))`: raise the tint opacity so it still looks solid and clean.
4. **Refactor `components/ui/liquid-glass.tsx`**:
   - polymorphic `as` (`div | button | span | a`), `preset` = tier, and `refract?: boolean` (default from the tier). This allows `refract={isHovered}` on cards and `refract={drawerSettled}` in sidebars;
   - drop the inline `EDGE_SHADOW` and background in favor of the CSS classes; inline style carries only `backdrop-filter` when refracting;
   - measure with rAF-debounced ResizeObserver; no filter is built while `refract` is false or before the element has a size.
5. **`components/ui/glass-sheet.tsx`** (new): renders `<div aria-hidden class="lg-sheet-layer absolute inset-0" />` followed by its children; the container gets no backdrop-filter.
6. **Apply to surfaces**:
   - `components/layout/navbar.tsx`: the pill becomes `LiquidGlass preset="bar"` (keep the pinned translate animation, which is transform-only); the search, GitHub and Twitter chips become `lg-inset lg-press`.
   - `components/layout/collections.tsx` (TabSection): the container becomes `bar`; the active tab becomes an `inset` pill.
   - `app/bg/page.tsx` + `app/bg/components/*` (left/right/setting/code/mobile-controls/tools-button): the floating buttons become `button`, the title toolbar `bar`, the tools menu `popover`.
   - `components/layout/command-palette/index.tsx`: the modal becomes `palette`; the dimming overlay stays a plain blur.
   - `components/ui/select.tsx`, `tooltip.tsx`: become `popover`.
7. **Card redesign** — `components/ui/card.tsx`: the info strip becomes a `GlassSheet` (frosted base over the thumbnail or canvas); Preview, Code and star become `LiquidGlass preset="button" refract={isHovered}`. Only the hovered card mounts filters. The card's `WebkitMaskImage` wrapper becomes the backdrop root, which is fine because the thumbnail is inside it.
8. **Sidebar redesign (Control Center)** — `components/ui/settings-sidebar.tsx`, `code-sidebar.tsx`:
   - `Drawer.Content` drops `backdrop-blur-3xl` and `bg-*` and wraps its content in a `GlassSheet`;
   - track `settled` through vaul's `onAnimationEnd(open)` and pass it down via context so tiles and buttons refract only after the slide-in;
   - header buttons (code, close) become `button` circles;
   - `components/ui/control-panel.tsx`: group controls into rounded `tile`s (sliders, colors, toggles, selects/inputs/media/download). Inner controls (`slider.tsx`, `toggle.tsx`, `select.tsx` trigger, `text-input.tsx`, `media-input.tsx`, `download-button.tsx`, `color-picker.tsx`) switch from `bg-base-100/10` to `lg-inset`;
   - code sidebar: the tab switcher becomes an `inset` segmented control inside a `tile`; the copy buttons become `button`; the code block stays a dark readable surface (`bg-black/60`, no glass);
   - the mobile bottom drawer works the same way (the same components with `direction="bottom"`).

## Perf guardrails
- Refraction is limited to chrome, open-sidebar tiles and one hovered card at a time; nothing refracts in the card grid at rest.
- Filters are cached; maps are rebuilt only on real size changes, rounded to whole px.
- No refraction during drawer animation.

## Verification
- `pnpm lint`, `pnpm build`.
- `pnpm dev`, then check by browser:
  - Chrome: the navbar, tabs, /bg buttons and palette bend their edges; opening a sidebar shows the frosted base with tiles refracting the blurred background after the slide-in; hovering a card makes its buttons refract.
  - Safari and Firefox (`html[data-glass=frost]`): the frosted look has the rim and highlight, with no broken `url()` filters and no flash on load.
- DevTools Performance: scroll the gallery and hover across cards, staying at about 60fps; open and close sidebars repeatedly with no long frames.
- Toggle reduced motion in emulation: press/hover scaling stops.
- Mobile viewport: the bottom drawer, mobile controls and arrows.

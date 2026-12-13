"use client";

import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Stacking order of what renders straight into <body>. The page itself sits
 * in the layout's `relative z-10` wrapper, a stacking context of its own:
 * nothing inside it can rise above these, whatever its z-index, which is
 * why things that must show over the sidebars go through TopLayer.
 */
export const LAYER = {
  palette: 50,
  /** Below the palette, so its backdrop still covers what is lifted. */
  underPalette: 40,
  sidebar: 300,
  /** /bg prev/title/next: above the sidebars' blur. */
  toolbar: 310,
  /** Tooltips and dropdown menus. */
  popover: 320,
} as const;

/** Renders its children into <body>, after mount (portals need the DOM). */
export function TopLayer({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? createPortal(children, document.body) : null;
}

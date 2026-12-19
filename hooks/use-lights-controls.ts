"use client";

import { useSyncExternalStore } from "react";
import type { LightVariant } from "@/components/ui/christmas-lights";

/**
 * One shared setting for every <ChristmasLights> on the site, remembered in
 * localStorage: "L" cycles straight → swag → coil, "T" toggles twinkle.
 * Keys are ignored while typing in a field or with a modifier held. However
 * many components use the hook, there is one store and one key listener.
 */

export type LightsSettings = { mode: LightVariant; twinkle: boolean };

const MODES: LightVariant[] = ["straight", "swag", "coil"];
const MODE_KEY = "navbar-lights-mode";
const TWINKLE_KEY = "navbar-lights-twinkle";
const DEFAULTS: LightsSettings = { mode: "straight", twinkle: false };

let settings: LightsSettings | null = null;
const listeners = new Set<() => void>();

const load = (): LightsSettings => {
  if (settings) return settings;
  settings = { ...DEFAULTS };
  try {
    const m = window.localStorage.getItem(MODE_KEY) as LightVariant;
    if (MODES.includes(m)) settings.mode = m;
    settings.twinkle = window.localStorage.getItem(TWINKLE_KEY) === "1";
  } catch {}
  return settings;
};

const save = (next: LightsSettings) => {
  settings = next;
  try {
    window.localStorage.setItem(MODE_KEY, next.mode);
    window.localStorage.setItem(TWINKLE_KEY, next.twinkle ? "1" : "0");
  } catch {}
  for (const fn of listeners) fn();
};

const isTyping = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null;
  return !!t?.closest("input, textarea, select, [contenteditable='true']");
};

const onKey = (e: KeyboardEvent) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || isTyping(e)) return;
  const key = e.key.toLowerCase();
  const cur = load();
  if (key === "l") {
    save({
      ...cur,
      mode: MODES[(MODES.indexOf(cur.mode) + 1) % MODES.length],
    });
  } else if (key === "t") {
    save({ ...cur, twinkle: !cur.twinkle });
  }
};

const subscribe = (fn: () => void) => {
  if (listeners.size === 0) window.addEventListener("keydown", onKey);
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0) window.removeEventListener("keydown", onKey);
  };
};

// The server (and hydration) render uses the defaults; saved values follow
export function useLightsControls(): LightsSettings {
  return useSyncExternalStore(subscribe, load, () => DEFAULTS);
}

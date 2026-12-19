"use client";
import {
  GithubLogoIcon,
  MagnifyingGlassIcon,
  StarIcon,
  XLogoIcon,
} from "@phosphor-icons/react/dist/ssr";
import Image from "next/image";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { useCommandPalette } from "./command-palette/context";
import { cn } from "@/lib/utils";
import { LiquidGlass } from "@/components/ui/liquid-glass";
import {
  ChristmasLights,
  type LightVariant,
} from "@/components/ui/christmas-lights";

interface NavbarProps {
  initialStars?: number;
}

// Every navbar icon shares one size and the regular weight so they read as equals
const ICON_SIZE = 20;

// Bare icons: the spotlight does the highlighting, so no fill or border
const actionClass = cn(
  "cursor-pointer inline-flex items-center justify-center rounded-lg text-white/75 outline-none",
  "transition-[color,scale] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-[0.94] active:duration-100",
  "hover:text-white focus-visible:text-white focus-visible:ring-1 focus-visible:ring-white/30",
);

const TWITTER_PROFILES = [
  "https://x.com/Dharmeshwr",
  "https://x.com/Monkey_d_aryan",
];
const TWITTER_INDEX_KEY = "twitter-profile-index";
// Fallback when localStorage is unavailable (private mode, blocked storage)
let memoryTwitterIndex = 0;

/**
 * Returns the profile to open on this click and advances to the next, so
 * clicks alternate 0, 1, 0, 1… The position lives in localStorage, so the
 * alternation carries over reloads and visits.
 */
const nextTwitterIndex = () => {
  let index = memoryTwitterIndex;
  try {
    const stored = Number(window.localStorage.getItem(TWITTER_INDEX_KEY));
    if (Number.isInteger(stored)) index = stored;
  } catch {}
  // Guards a hand-edited or stale value
  index = Math.abs(index) % TWITTER_PROFILES.length;

  const next = (index + 1) % TWITTER_PROFILES.length;
  memoryTwitterIndex = next;
  try {
    window.localStorage.setItem(TWITTER_INDEX_KEY, String(next));
  } catch {}
  return index;
};

export const Navbar = ({ initialStars = 0 }: NavbarProps) => {
  const { toggleOpen } = useCommandPalette();
  const spotlight = useSpotlight();
  const lightsVariant = useLightsVariantToggle();

  const handleTwitterLink = () => {
    const link = TWITTER_PROFILES[nextTwitterIndex()];
    window.open(link, "_blank", "noopener,noreferrer");
  };

  return (
    <div
      id="site-navbar"
      className="sticky top-0 z-50 w-full pt-4 px-2 pointer-events-none"
    >
      {/* The wrapper carries the hide-on-pin slide, so the lights leave with the bar */}
      <ChristmasLights
        sides={["bottom"]}
        variant={lightsVariant}
        className={cn(
          "w-full max-w-200 mx-auto",
          "transition-[translate,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
          "in-data-[tabs-pinned=true]:-translate-y-[calc(100%+4rem)] in-data-[tabs-pinned=true]:opacity-0",
        )}
      >
        <LiquidGlass
          ref={spotlight.ref}
          preset="bar"
          {...spotlight.handlers}
          className={cn(
            "group/spot pointer-events-auto w-full text-white font-sans p-2 px-6 rounded-full select-none",
            "in-data-[tabs-pinned=true]:pointer-events-none",
          )}
        >
          <span
            aria-hidden="true"
            className="nav-spot pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-data-[spot=on]/spot:opacity-100 group-data-[spot=on]/spot:duration-150"
          />
          <span
            aria-hidden="true"
            className="nav-spot-rim pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-data-[spot=on]/spot:opacity-100 group-data-[spot=on]/spot:duration-150"
          />

          <div className="relative flex justify-between text-md md:text-2xl items-center">
            <div className="flex items-center justify-center gap-3 text-white">
              {/* <Image src={"/logo-white.svg"} alt="logo" width={20} height={20} /> */}
              <Image
                src={"/logo-white-xmas.svg"}
                alt="logo"
                width={40}
                height={40}
              />
              Drapes UI
            </div>

            <div className="flex gap-2 items-center max-md:scale-95">
              <button
                type="button"
                onClick={toggleOpen}
                aria-label="Search backgrounds"
                className={cn(actionClass, "size-8")}
              >
                <MagnifyingGlassIcon size={ICON_SIZE} className="shrink-0" />
              </button>

              <div
                aria-hidden="true"
                className="hidden sm:block h-5 w-px bg-white/20"
              />

              <a
                href="https://github.com/Netmods/Drapes-ui"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub repository"
                className={cn(
                  actionClass,
                  initialStars > 0 ? "h-8 gap-2 px-2" : "size-8",
                )}
              >
                {initialStars > 0 && (
                  <span className="inline-flex items-center gap-1 font-mono text-xs leading-none">
                    <StarIcon size={14} weight="fill" className="shrink-0" />
                    {initialStars}
                  </span>
                )}
                <GithubLogoIcon size={ICON_SIZE} className="shrink-0" />
              </a>

              <div
                aria-hidden="true"
                className="hidden sm:block h-5 w-px bg-white/20"
              />

              <button
                type="button"
                onClick={handleTwitterLink}
                aria-label="X (Twitter)"
                className={cn(actionClass, "size-8")}
              >
                <XLogoIcon size={ICON_SIZE} className="shrink-0" />
              </button>
            </div>
          </div>
        </LiquidGlass>
      </ChristmasLights>
    </div>
  );
};

/**
 * A soft light that follows the mouse across the bar and catches its rim
 * (the look lives in .nav-spot / .nav-spot-rim). On touch it lights up under
 * the finger while pressed, then fades. Writes CSS vars and a data attribute
 * directly, so moving the pointer never re-renders.
 */
function useSpotlight() {
  const ref = useRef<HTMLDivElement>(null);

  const place = (e: PointerEvent<HTMLElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
    el.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
  };
  const show = (on: boolean) => {
    if (ref.current) ref.current.dataset.spot = on ? "on" : "off";
  };

  return {
    ref,
    handlers: {
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        place(e);
        if (e.pointerType !== "touch") show(true);
      },
      onPointerLeave: () => show(false),
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        if (e.pointerType !== "touch") return;
        place(e);
        show(true);
      },
      onPointerUp: (e: PointerEvent<HTMLElement>) => {
        if (e.pointerType === "touch") show(false);
      },
      onPointerCancel: () => show(false),
    },
  };
}

/**
 * TEMPORARY (testing only, remove later): press "L" to flip the navbar lights
 * between a straight wire and drooping swags. Ignored while typing in a field.
 */
function useLightsVariantToggle() {
  const [variant, setVariant] = useState<LightVariant>("straight");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "l" || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable='true']")) {
        return;
      }
      setVariant((v) => (v === "straight" ? "swag" : "straight"));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return variant;
}

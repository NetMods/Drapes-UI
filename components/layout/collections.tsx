"use client";
import "@/backgrounds";
import { registry } from "@/lib/registry";
import useLocalStorage from "@/hooks/use-local-storage";
import { cn } from "@/lib/utils";
import { useEffect, useMemo, useRef, useState } from "react";
import { BackgroundCard } from "../ui/card";
import { LiquidGlass } from "../ui/liquid-glass";
import { notify } from "../ui/toaster";
import { StarIcon } from "@phosphor-icons/react";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "framer-motion";
import { useCommandPalette } from "./command-palette/context";
import { analytics } from "@/lib/analytics";

export const Collections = () => {
  const [activeTab, setActiveTab] = useState<"all" | "fav">("all");
  const [favourite, setFavourite] = useLocalStorage<string[]>("favourite", []);
  let backgrounds = registry.getAll();
  const { searchQuery, handleClearFilter } = useCommandPalette();

  const toggleFavourite = (id: string) => {
    const background = backgrounds.find((bg) => bg.config.id === id);
    const isRemoving = favourite.includes(id);

    // Track the favorite toggle
    if (background) {
      analytics.toggleFavorite(
        parseInt(id),
        background.config.name,
        isRemoving ? "remove" : "add",
      );
    }

    setFavourite((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

    // Starring is confirmed; unstarring stays silent
    if (!isRemoving && background) {
      notify.success(`Starred ${background.config.name}`, {
        description: "Find it under Your Favourites.",
        icon: StarIcon,
        iconClassName: "text-amber-300",
        desktopOnly: true, // the star itself fills in on phones
      });
    }
  };

  backgrounds = useMemo(() => {
    let result =
      activeTab === "fav"
        ? backgrounds.filter(({ config }) =>
            favourite.includes(config?.id || ""),
          )
        : backgrounds;

    if (searchQuery.trim()) {
      const searchTerm = searchQuery.toLowerCase();

      result = result.filter(({ config }) => {
        const tagsMatch = config.tags?.some((tag) =>
          tag.toLowerCase().includes(searchTerm),
        );
        const nameMatch = config.name.toLowerCase().includes(searchTerm);
        const descriptionMatch = config.description
          ?.toLowerCase()
          .includes(searchTerm);

        return tagsMatch || nameMatch || descriptionMatch;
      });
    }

    return result;
  }, [searchQuery, activeTab, favourite]);

  const handleChangeTab = (tab: "all" | "fav") => {
    setActiveTab(tab);
  };

  const tabsSentinelRef = useTabsPinned();

  return (
    <div className="text-base-content w-full mb-10">
      <div ref={tabsSentinelRef} aria-hidden="true" />
      <TabSection
        activeTab={activeTab}
        filterInputValue={searchQuery}
        backgroundLength={registry.getAll().length}
        favouriteLength={favourite.length}
        handleChangeTab={handleChangeTab}
        handleClearFilter={handleClearFilter}
      />

      <div
        id="background-collections"
        className={cn(
          "w-full flex flex-wrap justify-center gap-5 px-5 md:px-10 min-h-full scroll-m-28",
          backgrounds && "min-h-[80vh]",
        )}
      >
        {/* bg-base-content/10 backdrop-blur-3xl */}
        {backgrounds.map(({ config, isNew, component: Component }, index) => (
          <BackgroundCard
            key={config.id}
            index={index}
            isNew={isNew}
            config={config}
            component={Component}
            isFavourite={favourite.includes(config?.id || "")}
            toggleFavourite={toggleFavourite}
          />
        ))}

        {activeTab === "fav" && backgrounds.length === 0 && (
          <div className="col-span-full text-center py-12 text-base-content/60 font-sans">
            <p className="text-xl">
              {searchQuery.trim()
                ? "No favourite backgrounds match your search."
                : "You haven't starred any backgrounds yet."}
            </p>
            {!searchQuery.trim() && (
              <p className="mt-2">
                Click the{" "}
                <StarIcon
                  className="inline-block size-4 mb-0.5"
                  weight="fill"
                />{" "}
                on any card to add it to your favourites.
              </p>
            )}
          </div>
        )}

        {activeTab === "all" &&
          backgrounds.length === 0 &&
          searchQuery.trim() && (
            <div className="col-span-full text-center py-12 text-base-content/60 font-sans">
              <p className="text-xl">No backgrounds match your search.</p>
            </div>
          )}
      </div>

      <p className="mt-10 text-center text-base-content/40 font-bold font-sans capitalize">
        New background every week
      </p>
      <PreFetechingScript />
    </div>
  );
};

const TabSection = ({
  activeTab,
  filterInputValue,
  backgroundLength,
  favouriteLength,
  handleClearFilter,
  handleChangeTab,
}: {
  activeTab: "all" | "fav";
  filterInputValue: string;
  backgroundLength: number;
  favouriteLength: number;
  handleClearFilter: () => void;
  handleChangeTab: (tab: "all" | "fav") => void;
}) => {
  if (filterInputValue.length > 0) {
    return (
      <div className="font-sans max-w-170 mb-10 flex justify-between mx-auto px-2">
        <div className="text-xl md:text-3xl inline-flex max-sm:flex-col font-bold text-base-content/80">
          <span className="text-base-content/70 mr-2">
            {" "}
            Filtered Results for
          </span>
          <span className="text-base-content max-w-48 sm:max-w-60 inline-block truncate">
            {" "}
            {filterInputValue}{" "}
          </span>
        </div>
        <button
          onClick={handleClearFilter}
          className="hover:underline text-sm md:text-md text-base-content/90 cursor-pointer"
        >
          Clear
        </button>
      </div>
    );
  }

  return (
    <div className="sticky flex gap-1 items-center justify-center top-4 z-40 w-full px-1">
      <LiquidGlass
        preset="bar"
        // Same soft rim as the /bg controls: dimmer than the navbar (0.5),
        // which stays the main highlight
        className="lg-rim-soft flex w-full max-w-xl mb-10 p-1 rounded-[13px] font-sans select-none"
        // Collects falling snow on its top edge (see ChristmasSnow), max pile 8px
        data-snow-surface="8"
      >
        <TabThumb index={activeTab === "all" ? 0 : 1} />

        {(["all", "fav"] as const).map((tab) => {
          const label = tab === "all" ? "Our Collections" : "Your Favourites";
          const count = tab === "all" ? backgroundLength : favouriteLength;
          const isActive = activeTab === tab;

          return (
            <button
              key={tab}
              type="button"
              onClick={() => !isActive && handleChangeTab(tab)}
              className={cn(
                "relative z-1 flex-1 p-1 rounded-[10px] text-lg font-medium transition-colors duration-300",
                "outline-none focus:outline-none focus-visible:ring-0 cursor-pointer",
                isActive
                  ? "text-base-content"
                  : "text-base-content/55 hover:text-base-content/85",
              )}
            >
              {label}{" "}
              {/* One text node on purpose: PreFetechingScript rewrites it via
                  textContent before hydration. "({count})" would be three
                  nodes, and the changed structure fails hydration. */}
              <span
                className={`ml-1 text-sm opacity-70 count-${tab}`}
                suppressHydrationWarning
              >
                {`(${count})`}
              </span>
            </button>
          );
        })}
      </LiquidGlass>
    </div>
  );
};

/** Slide spring: no bounce, so the thumb eases into place without overshoot */
const THUMB_SPRING = {
  type: "spring",
  visualDuration: 0.45,
  bounce: 0,
} as const;

/**
 * The active-tab highlight: a quiet rounded rectangle under the labels that
 * slides to the other tab when it changes.
 */
const TabThumb = ({ index }: { index: number }) => {
  const reduceMotion = useReducedMotion();
  const progress = useMotionValue(index);
  const x = useTransform(progress, (p) => `${p * 100}%`);

  useEffect(() => {
    if (progress.get() === index) return;
    if (reduceMotion) {
      progress.jump(index);
      return;
    }
    // A click mid-slide stops this one; the next starts from the current
    // position and velocity, so it never jumps.
    const anim = animate(progress, index, THUMB_SPRING);
    return () => anim.stop();
  }, [index, reduceMotion, progress]);

  return (
    <motion.span
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-y-1 left-1 z-0 w-[calc(50%-4px)] rounded-[10px]",
        "bg-white/[0.08] shadow-[inset_0_1px_0_rgb(255_255_255/0.16)]",
      )}
      style={{ x }}
    />
  );
};

/**
 * Flags <html data-tabs-pinned> once the tabs scroll up to the sticky navbar,
 * so the navbar slides away and the tabs take over the top of the viewport.
 */
const useTabsPinned = () => {
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    let frame = 0;

    const update = () => {
      frame = 0;
      const sentinel = sentinelRef.current;
      if (!sentinel) return;
      const navbarBottom =
        document.getElementById("site-navbar")?.getBoundingClientRect()
          .bottom ?? 0;
      const pinned = sentinel.getBoundingClientRect().top <= navbarBottom;
      if ((root.dataset.tabsPinned === "true") !== pinned) {
        root.dataset.tabsPinned = String(pinned);
      }
    };

    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
      delete root.dataset.tabsPinned;
    };
  }, []);

  return sentinelRef;
};

const PreFetechingScript = () => {
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `
            (function() {
              if (typeof window === 'undefined' || !window.localStorage) return;
              try {
                const favData = window.localStorage.getItem('favourite');
                const fav = favData ? JSON.parse(favData) : [];
                const count = Array.isArray(fav) ? fav.length : 0;
                const el = document.querySelector('.count-fav');
                if (el) {
                  el.textContent = '(' + count + ')';
                }
              } catch (e) {
                console.warn('Failed to load favourite count:', e);
              }
            })();
            `,
      }}
    />
  );
};

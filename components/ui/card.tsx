"use client";

import { CodeIcon, StarIcon } from "@phosphor-icons/react/dist/ssr";
import { BackgroundConfig } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { CodeSidebarData, useCodeSidebar } from "../ui/code-sidebar";
import { EyeIcon } from "@phosphor-icons/react";
import { Badge } from "./badge";
import { useState, useSyncExternalStore } from "react";
import { analytics } from "@/lib/analytics";
import { GlassFade } from "./glass-fade";
import { LiquidGlass } from "./liquid-glass";

const HOVER_QUERY = "(hover: hover) and (pointer: fine)";
const subscribeCanHover = (onChange: () => void) => {
  const mql = window.matchMedia(HOVER_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
};
const getCanHover = () => window.matchMedia(HOVER_QUERY).matches;
const getServerCanHover = () => false;

interface BackgroundCardProps {
  config: BackgroundConfig;
  component: React.ComponentType<any>;
  index: number;
  isNew?: boolean;
  isFavourite: boolean;
  toggleFavourite: (index: string) => void;
}

export const BackgroundCard = ({
  config,
  component: Component,
  isFavourite,
  isNew,
  toggleFavourite,
}: BackgroundCardProps) => {
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const router = useRouter();
  const { toggleCodeSidebar } = useCodeSidebar();
  const canHover = useSyncExternalStore(
    subscribeCanHover,
    getCanHover,
    getServerCanHover,
  );
  // Only the hovered card mounts displacement filters; the grid at rest
  // stays frosted.
  const refract = isHovered && canHover;

  const handleMouseEnter = () => {
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
  };

  const OpenPreview = () => {
    analytics.cardPreview(parseInt(config.id!), config.name);
    router.push(`/bg?id=${config.id}`);
  };

  const handleShowCode = () => {
    analytics.cardCode(parseInt(config.id!), config.name);
    const data: CodeSidebarData = {
      id: parseInt(config.id!),
      name: config.name,
      usage: config.code.usage,
      rawUsage: config.code.rawUsage,
      ts: config.code.tsx,
      js: config.code.jsx,
      rawjs: config.code.rawjsx,
      rawts: config.code.rawtsx,
    };
    toggleCodeSidebar(data, {
      type: "preview",
      callback: () => OpenPreview(),
    });
  };

  return (
    <div
      className="select-none h-fit bg-base-content/10 p-2 rounded-[24px] ring-1 ring-base-content/20 overflow-hidden relative"
      // Falling snow passes behind the card (see ChristmasSnow)
      data-snow-occluder
    >
      <div
        className={cn(
          "aspect-square shrink-0 size-72 md:size-[385px] relative overflow-hidden",
          "rounded-[18px]",
        )}
        style={{ WebkitMaskImage: "-webkit-radial-gradient(white, black)" }}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        <div className="size-full card">
          <div
            className="size-full object-cover flex relative"
            onClick={OpenPreview}
          >
            <img
              src={`/thumbnails/${config.name?.split(" ").join("-").toLowerCase()}.webp`}
              className={cn(
                "w-full h-full object-cover",
                isHovered && "hidden",
              )}
              onClick={OpenPreview}
              alt={config.name}
            />
            <div>{isHovered && <Component {...config.defaultProps} />}</div>
          </div>
          <GlassFade
            extent="3rem"
            className={cn(
              "absolute inset-x-0 bottom-0 p-2",
              isHovered
                ? "translate-y-0"
                : "translate-y-[calc(100%_+_3rem)] max-sm:translate-y-0",
            )}
            style={{
              transitionProperty: "transform",
              transition: "ease-out 100ms",
            }}
          >
            <span className="text-2xl sm:text-3xl">{config.name}</span>
            <div className="pt-2 space-x-2 font-sans">
              <LiquidGlass
                as="button"
                preset="button"
                refract={refract}
                className="inline-flex max-sm:text-sm px-3 py-1 gap-2 items-center rounded-full cursor-pointer"
                onClick={OpenPreview}
              >
                <EyeIcon weight="bold" size={15} />
                Preview
              </LiquidGlass>
              <LiquidGlass
                as="button"
                preset="button"
                refract={refract}
                // Toggles/switches the code sidebar instead of closing it
                data-sidebar-trigger="code"
                className="inline-flex max-sm:text-sm px-3 py-1 gap-2 items-center rounded-full cursor-pointer"
                onClick={handleShowCode}
              >
                <CodeIcon weight="bold" size={15} />
                Code
              </LiquidGlass>
            </div>
          </GlassFade>
        </div>
        <button
          type="button"
          className={cn(
            "absolute top-0 right-0 m-2 p-2 rounded-xl bg-base-content/20 backdrop-blur-md cursor-pointer",
            "hover:bg-base-content/30",
          )}
          data-fav-id={config.id}
          aria-label="Toggle favourite"
          onClick={() => toggleFavourite(config.id || "")}
        >
          <StarIcon
            className={cn(
              "transition-colors ease-linear",
              isFavourite && "text-yellow-500",
            )}
            weight="fill"
          />
        </button>

        <script
          dangerouslySetInnerHTML={{
            __html: `
            (function() {
              if (typeof window === 'undefined' || !window.localStorage) return;
              try {
                const favData = window.localStorage.getItem('favourite');
                const fav = favData ? JSON.parse(favData) : [];
                const isArray = Array.isArray(fav);
                const favButton = document.querySelector('[data-fav-id="${config.id}"]');
                if (favButton) {
                  const starIcon = favButton.querySelector('svg');
                  if (starIcon && isArray && fav.includes('${config.id}')) {
                    starIcon.classList.add('text-yellow-500');
                  }
                }
              } catch (e) {
                console.warn('Failed to load favourite state:', e);
              }
            })();
          `,
          }}
        />
      </div>
      {isNew && <Badge label="New" />}
    </div>
  );
};

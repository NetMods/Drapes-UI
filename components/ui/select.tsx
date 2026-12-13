"use client";

import { CaretDownIcon } from "@phosphor-icons/react/dist/ssr";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { LiquidGlass } from "./liquid-glass";
import { Tooltip } from "./tooltip";
import { LAYER, TopLayer } from "./top-layer";

interface SelectProps {
  label: string;
  value?: string;
  onChange: (value: string) => void;
  options: string[];
  description?: string;
}

const GAP = 4; // between trigger and menu
const ITEM_H = 32; // py-2 + text-xs line
const MENU_PAD = 8; // p-1, top and bottom

export const Select = ({ label, value, onChange, options, description }: SelectProps) => {
  const [localValue, setLocalValue] = useState(options[0] || '');
  const [menuStyle, setMenuStyle] = useState<CSSProperties | null>(null);
  const isOpen = menuStyle !== null;
  const effectiveValue = value !== undefined ? value : localValue;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // The menu renders in <body> (TopLayer) with fixed positioning: inside a
  // glass tile it would be clipped by the sidebar's scroll area and its
  // blur would only see the tile (the tile is its backdrop root)
  const open = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const menuH = options.length * ITEM_H + MENU_PAD;
    const fitsBelow = window.innerHeight - rect.bottom - GAP >= menuH;
    setMenuStyle({
      left: rect.left,
      width: rect.width,
      ...(fitsBelow
        ? { top: rect.bottom + GAP }
        : { bottom: window.innerHeight - rect.top + GAP }),
      zIndex: LAYER.popover,
    });
  };
  const close = () => setMenuStyle(null);

  // Close on a press outside trigger and menu, and on scroll or resize (the
  // menu is fixed and would drift away from its trigger)
  useEffect(() => {
    if (!isOpen) return;
    const shut = () => setMenuStyle(null);
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      shut();
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("scroll", shut, true);
    window.addEventListener("resize", shut);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("scroll", shut, true);
      window.removeEventListener("resize", shut);
    };
  }, [isOpen]);

  const handleSelect = (option: string) => {
    if (value === undefined) {
      setLocalValue(option);
    }
    onChange(option);
    close();
  };

  return (
    <div className="w-full">
      <div className="flex items-center justify-between text-xs w-full font-sans">
        <div className="relative inline-block group">
          <label className="font-semibold capitalize text-base-content/80 lowdpi:text-base-content/90 inline-flex justify-center items-center gap-1 cursor-help">
            {label}
            <Tooltip description={description || ""} />
          </label>
        </div>
        <button
          ref={triggerRef}
          type="button"
          onClick={isOpen ? close : open}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          className="lg-inset flex items-center justify-between gap-2 h-8 px-3 rounded-lg text-base-content/80 hover:bg-base-content/10 transition-colors min-w-[170px]"
        >
          <span className="capitalize text-xs font-medium">{effectiveValue}</span>
          <CaretDownIcon weight="bold" className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </button>
        {menuStyle && (
          <TopLayer>
            <LiquidGlass
              ref={menuRef}
              preset="popover"
              role="listbox"
              // Using it must not count as a click outside the sidebar
              data-sidebar-keep
              className="fixed flex flex-col gap-0.5 rounded-lg p-1 font-sans"
              style={menuStyle}
            >
              {options.map((option) => (
                <button
                  key={option}
                  type="button"
                  role="option"
                  aria-selected={option === effectiveValue}
                  onClick={() => handleSelect(option)}
                  className={cn(
                    "capitalize text-xs font-medium w-full text-left px-2.5 py-2 rounded-md transition-colors",
                    option === effectiveValue
                      ? "bg-white/15 text-base-content"
                      : "text-base-content/80 hover:bg-white/10 hover:text-base-content",
                  )}
                >
                  {option}
                </button>
              ))}
            </LiquidGlass>
          </TopLayer>
        )}
      </div>
    </div>
  );
};

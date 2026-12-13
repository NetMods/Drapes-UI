'use client'
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { useCommandPalette } from "./context";
import CommandPaletteDropdown from "./dropdown";
import { ArrowRightIcon } from "@phosphor-icons/react";
import { LiquidGlass } from "@/components/ui/liquid-glass";

export function CommandPalette() {
  const { isOpen, toggleOpen, inputValue, setInputValue, handleSubmit } = useCommandPalette()

  // The glass gets an explicit height that follows its content, so a CSS
  // transition can animate it when the suggestions change (auto heights
  // don't transition). It starts as auto on every open: auto -> px doesn't
  // interpolate, so the first measure lands without animating.
  const contentRef = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number>()

  useLayoutEffect(() => {
    const el = contentRef.current
    if (!isOpen || !el) return
    const measure = () => setHeight(el.offsetHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el, { box: "border-box" })
    return () => {
      observer.disconnect()
      setHeight(undefined)
    }
  }, [isOpen])

  if (!isOpen) return null;

  const Content = (
    <div
      className="fixed inset-0 z-50 flex justify-center font-sans"
      onClick={toggleOpen}
    >
      <div
        className="absolute inset-0 backdrop-blur-sm"
        style={{
          backgroundImage: `
            radial-gradient(circle, rgba(255,255,255,0.1) 1px, transparent 1px),
            url("data:image/svg+xml,%3Csvg viewBox='0 0 0 0' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='3.5' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)' opacity='0.3'/%3E%3C/svg%3E")
          `,
          backgroundSize: '3px 3px, 100% 100%',
          backgroundPosition: '0 0, 0 0',
          backgroundColor: 'rgba(0, 0, 0, 0.4)'
        }}
      />
      {/* animate-in lives on the glass itself: an ancestor animating opacity
          would become its backdrop root and it would refract nothing.
          The height transition re-fits the refraction every frame
          (LiquidGlass follows its own resizes before paint). */}
      <LiquidGlass
        preset="palette"
        className="absolute top-[20vh] animate-in overflow-hidden text-base-content rounded-2xl transition-[height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{ height }}
        onClick={(e) => e.stopPropagation()}
      >
        <div ref={contentRef} className="flex flex-col p-0.5">
          <div className="relative h-10 w-full md:w-lg md:h-14">
            <div className="w-full h-full flex justify-center items-center p-2">
              <MagnifyingGlassIcon size={22} className="mr-3 text-base-content" weight="bold" />
              <input
                autoFocus
                type="text"
                spellCheck="false"
                autoComplete="off"
                value={inputValue}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Search by tags, name or descriptions"
                className="flex-1 border-none select-none text-md sm:text-lg outline-none"
              />
              <ArrowRightIcon
                onClick={() => handleSubmit()}
                className="cursor-pointer"
                weight="bold"
                size={18}
              />
            </div>
          </div>

          <CommandPaletteDropdown />
        </div>
      </LiquidGlass>
    </div>
  )

  return createPortal(Content, document.body)
}

import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

type GlassFadeProps = ComponentPropsWithRef<"div"> & {
  /** How far the fade bleeds above the content box (any CSS length). */
  extent?: string;
  /** Extra classes for the blur layer, e.g. to change blur or tint. */
  layerClassName?: string;
};

/**
 * Progressive blur base, like macOS Control Center: densest at the bottom
 * edge, fading out upward with no hard top edge.
 *
 * One layer does it: a strong backdrop blur plus a dark tint, faded by the
 * `mask-fade-up` gradient mask (globals.css), so blur and tint thin out
 * together.
 *
 * Like GlassSheet, the layer is an aria-hidden sibling under the content, so
 * the container is never a backdrop root and glass buttons on top refract
 * the blurred result. It starts at the container's bottom edge and reaches
 * `extent` above its top.
 */
export function GlassFade({
  extent = "3rem",
  layerClassName,
  className,
  children,
  ...props
}: GlassFadeProps) {
  return (
    <div className={cn("relative isolate", className)} {...props}>
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-0 bottom-0 -z-10",
          "bg-black/40 backdrop-blur-2xl mask-fade-up",
          layerClassName,
        )}
        style={{ top: `calc(-1 * ${extent})` }}
      />
      {children}
    </div>
  );
}

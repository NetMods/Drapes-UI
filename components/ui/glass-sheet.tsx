import type { ComponentPropsWithRef, CSSProperties } from "react";
import { cn } from "@/lib/utils";

type GlassSheetProps = ComponentPropsWithRef<"div"> & {
  /** Tint color of the frosted base. */
  tone?: "dark" | "light";
  /** Override the sheet's tint opacity, 0 to 1. */
  tint?: number;
  /** Extra classes for the frosted layer itself (e.g. a different radius). */
  layerClassName?: string;
};

/**
 * Frosted base for Control Center-style surfaces (sidebars, card info strips).
 *
 * The blur lives on an aria-hidden sibling layer under the content, never on
 * the container: a container with backdrop-filter would become a backdrop
 * root, and LiquidGlass tiles inside it could only refract the container
 * instead of the blurred page. This way tiles refract the frosted layer.
 *
 * `isolate` keeps the layer's -z-10 inside this box (isolation does not make
 * a backdrop root). The layer inherits the container's border-radius.
 */
export function GlassSheet({
  tone = "dark",
  tint,
  layerClassName,
  className,
  children,
  ...props
}: GlassSheetProps) {
  const layerStyle =
    tint !== undefined ? ({ "--lg-tint": tint } as CSSProperties) : undefined;

  return (
    <div className={cn("relative isolate", className)} {...props}>
      <div
        aria-hidden="true"
        data-lg-tone={tone === "light" ? "light" : undefined}
        className={cn("lg-sheet-layer absolute inset-0 -z-10", layerClassName)}
        style={layerStyle}
      />
      {children}
    </div>
  );
}

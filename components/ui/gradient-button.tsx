import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

type GradientButtonProps = ComponentPropsWithRef<"a"> & {
  /** Extra classes for the inner face (padding, text, gap). */
  faceClassName?: string;
};

/**
 * Link styled as a rounded button with a white shimmer circling its ring and a soft
 * glow behind the bright arc. Pure CSS (see `.gradient-button` in app/globals.css), so
 * it works in server components. A real <a>, so middle-click, keyboard and
 * screen readers behave like any link.
 */
export function GradientButton({
  className,
  faceClassName,
  children,
  ...props
}: GradientButtonProps) {
  return (
    <a className={cn("gradient-button", className)} {...props}>
      <span aria-hidden="true" className="gradient-button-glow" />
      <span className={cn("gradient-button-face", faceClassName)}>
        {children}
      </span>
    </a>
  );
}

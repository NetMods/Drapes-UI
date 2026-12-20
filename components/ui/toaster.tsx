"use client";
import {
  CheckCircleIcon,
  type Icon,
  InfoIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { Toaster as Sonner, toast } from "sonner";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import { LiquidGlass } from "./liquid-glass";

type Tone = "success" | "error" | "info";

const TONES: Record<Tone, { icon: Icon; color: string; duration: number }> = {
  success: { icon: CheckCircleIcon, color: "text-emerald-400", duration: 4000 },
  info: { icon: InfoIcon, color: "text-sky-300", duration: 4000 },
  // Errors usually say what to do instead: give them longer to be read
  error: { icon: WarningCircleIcon, color: "text-red-400", duration: 6000 },
};

interface NotifyOptions {
  description?: ReactNode;
  /** Replaces the tone's icon. */
  icon?: Icon;
  /** Replaces the tone's icon color. */
  iconClassName?: string;
  /**
   * Skip on phones. Use when the control that was tapped already confirms the
   * action itself (e.g. its icon flips to a check): on a small screen a toast
   * always covers some other control.
   */
  desktopOnly?: boolean;
  /** ms before it hides itself. Default: the tone's duration. */
  duration?: number;
}

/** Same breakpoint as useMediaQuery's `isMobile`. */
const isPhone = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(max-width: 640px)").matches;

interface GlassToastProps extends NotifyOptions {
  id: string | number;
  tone: Tone;
  title: ReactNode;
}

function GlassToast({ id, tone, title, description, icon, iconClassName }: GlassToastProps) {
  const Glyph = icon ?? TONES[tone].icon;
  return (
    <LiquidGlass
      preset="toast"
      className="relative flex h-full w-full items-start gap-3 overflow-hidden rounded-2xl p-3.5 pr-10 font-sans text-base-content"
    >
      <Glyph
        size={20}
        weight="fill"
        aria-hidden
        className={cn("mt-px shrink-0", iconClassName ?? TONES[tone].color)}
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-5">{title}</p>
        {description && (
          <p className="mt-0.5 text-xs leading-4 text-base-content/70">{description}</p>
        )}
      </div>
      <button
        type="button"
        onClick={() => toast.dismiss(id)}
        aria-label="Dismiss notification"
        className="absolute top-2.5 right-2.5 flex size-6 items-center justify-center rounded-full text-base-content/50 transition-colors hover:bg-base-content/15 hover:text-base-content"
      >
        <XIcon size={13} weight="bold" />
      </button>
    </LiquidGlass>
  );
}

/** Most notifications alive at once; the oldest are dismissed past this. */
const MAX_TOASTS = 3;

const show = (tone: Tone) => (title: ReactNode, options: NotifyOptions = {}) => {
  const { desktopOnly, duration, ...rest } = options;
  if (desktopOnly && isPhone()) return undefined;
  const id = toast.custom(
    (id) => <GlassToast id={id} tone={tone} title={title} {...rest} />,
    { duration: duration ?? TONES[tone].duration },
  );
  // Sonner only hides toasts past `visibleToasts`; they stay mounted and
  // pile up under the glass. Dismiss the overflow so the stack stays capped.
  const active = toast.getToasts(); // oldest first
  for (const t of active.slice(0, Math.max(0, active.length - MAX_TOASTS))) {
    toast.dismiss(t.id);
  }
  return id;
};

/** Shows a Liquid Glass notification. Needs <Toaster /> mounted once. */
export const notify = {
  success: show("success"),
  error: show("error"),
  info: show("info"),
};

/**
 * Where notifications appear: bottom-right on desktop, top-center on
 * phones (the bottom there holds the /bg controls). Rendered straight
 * into <body>, outside the page's stacking context, so it sits above the
 * sidebars and its glass blurs the page itself.
 */
export function Toaster() {
  const { isMobile } = useMediaQuery();
  return (
    <Sonner
      className="drapes-toaster"
      theme="dark"
      position={isMobile ? "top-center" : "bottom-right"}
      visibleToasts={MAX_TOASTS}
      gap={10}
      offset={20}
      mobileOffset={12}
    />
  );
}

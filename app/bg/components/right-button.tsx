import { cn } from "@/lib/utils"
import { ArrowRightIcon } from "@phosphor-icons/react"
import { BubblyGlassButton } from "@/components/ui/bubbly-glass-button"

const RightButton = ({ action, isDisabled, className, size }: { action: () => void, isDisabled: boolean, className?: string, size?: number }) => {
  return (
    <BubblyGlassButton
      preset="button"
      onClick={action}
      className={cn("cursor-pointer rounded-full disabled:opacity-40 disabled:cursor-not-allowed", className)}
      disabled={isDisabled}
      aria-label="Next background"
      // Browsing keeps the open sidebar open
      data-sidebar-keep
    >
      <ArrowRightIcon size={size ?? 25} weight="bold" />
    </BubblyGlassButton>
  )
}

export default RightButton

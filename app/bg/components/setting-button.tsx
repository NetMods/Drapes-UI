import { GearIcon } from "@phosphor-icons/react"
import { BubblyGlassButton } from "@/components/ui/bubbly-glass-button"
import { cn } from "@/lib/utils"

const SettingsButton = ({
  action,
  className,
  preset = "button",
}: {
  action: () => void
  className?: string
  /** `inset` when the button sits inside another glass surface (e.g. mobile controls bar). */
  preset?: "button" | "inset"
}) => {
  return (
    <BubblyGlassButton
      preset={preset}
      press
      // Not inside the mobile controls bar, where it is an inset chip
      bubbly={preset === "button"}
      // Toggles the settings sidebar, so it must not count as an outside click
      data-sidebar-trigger="settings"
      className={cn("font-sans text-lg cursor-pointer p-2 md:px-4 rounded-full text-base-content/70", className)}
      onClick={action}
    >
      <span className='block md:hidden'> <GearIcon weight='bold' size={23} /> </span>
      <span className='md:block hidden'> Settings </span>
    </BubblyGlassButton>
  )
}
export default SettingsButton

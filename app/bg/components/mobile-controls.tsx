import { CaretUpIcon } from "@phosphor-icons/react"
import SettingsButton from "./setting-button";
import CodeButton from "./code-button";
import { useState } from "react";
import { LiquidGlass } from "@/components/ui/liquid-glass";


const MobileControls = ({ handleSettingSidebar, handleCodeSidebar }: { handleSettingSidebar: () => void; handleCodeSidebar: () => void }) => {
  const [isClicked, setIsClicked] = useState(false);

  return (
    <LiquidGlass
      preset="bar"
      className='lg-rim-soft rounded-2xl fixed bottom-4 left-1/2 -translate-x-1/2 text-base-content/70 sm:hidden flex gap-1 p-1'
    >
      {!isClicked && (
        <CaretUpIcon className='left-1/2 -translate-x-1/2 -top-[25px] animate-bounce absolute' weight='bold' size={24} />
      )}

      {/* Inside the bar, so inset: nested glass could only refract the bar */}
      <SettingsButton
        preset="inset"
        className="rounded-xl"
        action={() => {
          handleSettingSidebar();
          setIsClicked(true);
        }}
      />

      <CodeButton
        preset="inset"
        className="rounded-xl"
        action={() => {
          handleCodeSidebar();
          setIsClicked(true);
        }}
      />
    </LiquidGlass>
  )
}
export default MobileControls

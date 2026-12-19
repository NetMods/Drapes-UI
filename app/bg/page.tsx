'use client'
import '@/backgrounds'
import { registry } from '@/lib/registry';
import type { BackgroundEntry } from '@/lib/types';
import { ControlPanel } from '@/components/ui/control-panel';
import { CodeSidebarData, useCodeSidebar } from "@/components/ui/code-sidebar"
import { useSettingsSidebar } from "@/components/ui/settings-sidebar"
import { useSearchParams, useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react";
import { useBackgroundProps } from '@/lib/background-context';
import { SettingsButton, LeftButton, RightButton, CodeButton, MobileControls } from './components'
import ToolButton from './components/tools-button';
import { LiquidGlass } from '@/components/ui/liquid-glass';
import { ChristmasLights } from '@/components/ui/christmas-lights';
import { useLightsControls } from '@/hooks/use-lights-controls';
import { LAYER, TopLayer } from '@/components/ui/top-layer';
import { useCommandPalette } from '@/components/layout/command-palette/context';

export default function Page() {
  const searchParams = useSearchParams()
  const id = searchParams.get('id')
  const currentId = id ? parseInt(id, 10) : 0
  const entry = registry.get(String(currentId));

  const { resetProps } = useBackgroundProps();

  // Claim the props for this background; on leaving it, drop them so the
  // next one never starts from them (and its uploads are freed)
  useEffect(() => {
    if (!entry?.config.defaultProps) return;
    resetProps(currentId, entry.config.defaultProps);
    return () => resetProps(null, {});
  }, [currentId, entry, resetProps]);

  if (!currentId || !entry) {
    return (
      <div className=" flex justify-center items-center text-base-content/80 font-sans font-semibold text-xl min-h-screen">
        No background available with this id
      </div>
    )
  }

  return <BackgroundView currentId={currentId} entry={entry} />
}

// Split from Page so every hook runs unconditionally (Page returns early
// for an unknown id)
function BackgroundView({ currentId, entry }: { currentId: number; entry: BackgroundEntry }) {
  const router = useRouter()
  const totalBackground = registry.getSize()
  const { config, component: Component } = entry;

  // Until the reset above has run, the stored props are still the previous
  // background's: all media backgrounds share `mediaType` and `source`, so
  // rendering with them would load the previous upload into this one
  const { props: storedProps, ownerId } = useBackgroundProps();
  const props = ownerId === currentId ? storedProps : config.defaultProps;
  const propsRef = useRef(props);
  const [isRecording, setIsRecording] = useState(false);
  const stopRecordingRef = useRef<(() => void) | null>(null);
  const lights = useLightsControls();

  useEffect(() => { propsRef.current = props; }, [props]);

  const {
    isOpen: isSettingsOpen,
    openSettingsSidebar,
    toggleSettingsSidebar,
    closeSettingsSidebar
  } = useSettingsSidebar();
  const { isOpen: isCodeOpen, openCodeSidebar, toggleCodeSidebar, closeCodeSidebar } = useCodeSidebar();
  const { isOpen: isPaletteOpen } = useCommandPalette();

  const generateUsageCode = () => {
    const baseCode = config.code.rawUsage;

    let updatedCode = baseCode;
    Object.entries(propsRef.current).forEach(([key, value]) => {
      const propValue = typeof value === 'string' ? `'${value}'` : value;
      const regex = new RegExp(`${key}={[^}]+}`, 'g');
      updatedCode = updatedCode.replace(regex, `${key}={${propValue}}`);
    });
    return updatedCode;
  };

  // Prev/next keep the open sidebar open; it is refreshed for the new
  // background below once the id has changed
  const handleLeft = () => {
    stopRecordingRef.current?.();
    const newId = Math.max(1, currentId - 1)
    router.replace(`?id=${newId}`)
  }

  const handleRight = () => {
    stopRecordingRef.current?.();
    const newId = currentId + 1
    router.replace(`?id=${newId}`)
  }

  const getCodeData = (fresh = false): CodeSidebarData => ({
    id: currentId,
    name: config.name,
    usage: config.code.usage,
    // Right after a switch the props are this background's defaults, which
    // rawUsage is built from
    rawUsage: fresh ? config.code.rawUsage : generateUsageCode(),
    js: config.code.jsx,
    ts: config.code.tsx,
    rawjs: config.code.rawjsx,
    rawts: config.code.rawtsx
  })

  const handleSettingSidebar = () => {
    const controlpanel = <ControlPanel key={currentId} controls={config.controls} />
    openSettingsSidebar(controlpanel, handleCodeSidebar)
  }

  const handleCodeSidebar = (fresh = false) => {
    openCodeSidebar(getCodeData(fresh), { type: "settings", callback: handleSettingSidebar })
  }

  // Settings and Code buttons toggle their sidebar and close the other one
  // (one open at a time); the header buttons inside the sidebars use the
  // plain open handlers above.
  const handleSettingButton = () => {
    closeCodeSidebar()
    // Keyed by background so no control keeps state from the previous one
    toggleSettingsSidebar(<ControlPanel key={currentId} controls={config.controls} />, handleCodeSidebar)
  }

  const handleCodeButton = () => {
    closeSettingsSidebar()
    toggleCodeSidebar(getCodeData(), { type: "settings", callback: handleSettingSidebar })
  }

  // After prev/next: swap the open sidebar's content (and its header
  // callbacks, which close over this background) for the new background
  const shownIdRef = useRef(currentId);
  useEffect(() => {
    if (shownIdRef.current === currentId) return;
    shownIdRef.current = currentId;
    if (isSettingsOpen) handleSettingSidebar();
    else if (isCodeOpen) handleCodeSidebar(true);
  });

  return (
    <div>
      <div className="flex justify-between items-center p-1 text-base-content/70">
        <SettingsButton action={handleSettingButton} className='max-sm:hidden' />

        {/* Mobile title bar; on desktop it lives in the TopLayer below */}
        <div className="flex flex-1 items-center justify-start sm:hidden">
          <ChristmasLights
            sides={["bottom"]}
            variant={lights.mode}
            twinkle={lights.twinkle}
            className="w-full"
          >
          <LiquidGlass
            preset="bar"
            className="lg-rim-soft rounded-2xl px-2 py-1 font-sans text-xl w-full whitespace-nowrap flex justify-between items-center gap-2"
          >
            <span className="min-w-0 truncate font-semibold">
              {config.name}
            </span>
            <ToolButton
              mobile
              backgroundName={config.name}
              onRecordingStateChange={setIsRecording}
              onRegisterStop={(fn) => { stopRecordingRef.current = fn; }}
            />
          </LiquidGlass>
          </ChristmasLights>
        </div>

        <CodeButton action={handleCodeButton} className='max-sm:hidden' />
      </div>

      {/* Desktop prev/title/next, in <body> so it stays above the sidebars'
          blur (nothing inside the page wrapper can stack over them). Same
          spot as the row above: its top padding plus the wrapper's border.
          Drops under the command palette's backdrop while that is open. */}
      <TopLayer>
        <div
          className="pointer-events-none fixed inset-x-0 top-1.5 flex justify-center items-center gap-3 text-base-content/70 max-sm:hidden"
          style={{ zIndex: isPaletteOpen ? LAYER.underPalette : LAYER.toolbar }}
        >
          <LeftButton action={handleLeft} isDisabled={currentId === 1} className='pointer-events-auto p-2' />
          <ChristmasLights
            sides={["bottom"]}
            variant={lights.mode}
            twinkle={lights.twinkle}
          >
            <LiquidGlass
              preset="bar"
              className="pointer-events-auto lg-rim-soft p-2 px-4 rounded-full font-sans text-xl md:min-w-60 whitespace-nowrap flex justify-center items-center"
            >
              <span className="min-w-0 truncate font-semibold">
                {config.name}
              </span>
            </LiquidGlass>
          </ChristmasLights>
          <RightButton action={handleRight} isDisabled={currentId === totalBackground} className='pointer-events-auto p-2' />
        </div>
      </TopLayer>

      <div className="inset-0 fixed top-0 left-0 -z-10">
        <Component key={currentId} {...props} />
      </div>

      <LeftButton
        action={handleLeft}
        isDisabled={currentId === 1}
        className='fixed top-1/2 sm:hidden text-base-content/70 ml-1 p-1.5'
        size={23}
      />
      <RightButton
        action={handleRight}
        isDisabled={currentId === totalBackground}
        className='fixed top-1/2 right-0 sm:hidden text-base-content/70 mr-1 p-1.5'
        size={23}
      />
      <MobileControls
        handleSettingSidebar={handleSettingButton}
        handleCodeSidebar={handleCodeButton}
      />
      <div className="max-sm:hidden">
        <ToolButton
          className='sm:fixed bottom-4 left-1/2'
          backgroundName={config.name}
          onRecordingStateChange={setIsRecording}
          onRegisterStop={(fn) => { stopRecordingRef.current = fn; }}
        />
      </div>
    </div>
  )
}

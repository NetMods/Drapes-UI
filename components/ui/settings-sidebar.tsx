"use client";
import { createContext, useState, ReactNode, ReactElement, useEffect, use, useCallback } from 'react';
import { GearIcon, CodeIcon } from '@phosphor-icons/react';
import { usePathname } from 'next/navigation';
import { BlurSidebar, SidebarIconButton } from './blur-sidebar';

interface SettingsSidebarContextType {
  isOpen: boolean;
  settingsComponent: ReactElement | null;
  codeSidebarOpener: (() => void) | null;
  openSettingsSidebar: (component: ReactElement, CodeSidebarHelper: () => void) => void;
  /** Closes the sidebar if it is open, opens it otherwise. */
  toggleSettingsSidebar: (component: ReactElement, CodeSidebarHelper: () => void) => void;
  closeSettingsSidebar: () => void;
}

const SettingsSidebarContext = createContext<SettingsSidebarContextType | undefined>(undefined);

export function SettingsSidebarProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [settingsComponent, setSettingsComponent] = useState<ReactElement | null>(null);
  const [codeSidebarOpener, setCodeSidebarOpener] = useState<(() => void) | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    setIsOpen(false);
    setSettingsComponent(null);
    setCodeSidebarOpener(null);
  }, [pathname]);

  const openSettingsSidebar = (component: ReactElement, CodeSidebarHelper: () => void) => {
    setCodeSidebarOpener(() => CodeSidebarHelper);
    setSettingsComponent(component);
    setIsOpen(true);
  };

  const closeSettingsSidebar = useCallback(() => {
    setIsOpen(false);
    setCodeSidebarOpener(null);
  }, []);

  const toggleSettingsSidebar = (component: ReactElement, CodeSidebarHelper: () => void) => {
    if (isOpen) closeSettingsSidebar();
    else openSettingsSidebar(component, CodeSidebarHelper);
  };

  return (
    <SettingsSidebarContext value={{
      isOpen,
      settingsComponent,
      codeSidebarOpener,
      openSettingsSidebar,
      toggleSettingsSidebar,
      closeSettingsSidebar
    }}>
      {children}
    </SettingsSidebarContext>
  );
}

export function useSettingsSidebar() {
  const context = use(SettingsSidebarContext);
  if (context === undefined) {
    throw new Error('useSettingsSidebar must be used within a SettingsSidebarProvider');
  }
  return context;
}

export function SettingsSidebar() {
  const { isOpen, settingsComponent, closeSettingsSidebar, codeSidebarOpener } = useSettingsSidebar();

  return (
    <BlurSidebar
      id="settings"
      open={isOpen}
      onClose={closeSettingsSidebar}
      side="left"
      label="Settings"
      closeLabel="Close settings"
      widthClassName="[--panel-w:450px] xl:[--panel-w:max(450px,calc(25vw_-_50px))]"
      title={
        <span className='inline-flex items-center gap-1'>
          <GearIcon />
          Settings
        </span>
      }
      actions={
        codeSidebarOpener && (
          <SidebarIconButton
            aria-label="Show code"
            onClick={() => {
              codeSidebarOpener();
              closeSettingsSidebar();
            }}
          >
            <CodeIcon size={17} weight='bold' />
          </SidebarIconButton>
        )
      }
    >
      {settingsComponent}
    </BlurSidebar>
  );
}

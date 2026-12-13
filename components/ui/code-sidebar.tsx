"use client";
import { createContext, useState, ReactNode, useEffect, use, useCallback } from 'react';
import { PuzzlePieceIcon, FileTsxIcon, FileJsxIcon, GearIcon } from '@phosphor-icons/react';
import { usePathname } from 'next/navigation';
import Code from './code';
import { CodeIcon, EyeIcon } from '@phosphor-icons/react/dist/ssr';
import { cn } from '@/lib/utils';
import { BlurSidebar, SidebarIconButton } from './blur-sidebar';
import { LiquidGlass } from './liquid-glass';

export interface CodeSidebarData {
  id: number
  name: string;
  usage: string;
  rawUsage: string;
  js: string;
  ts: string;
  rawjs: string;
  rawts: string;
}

interface Opener {
  type: 'settings' | 'preview';
  callback: () => void;
}

interface CodeSidebarContextType {
  isOpen: boolean;
  data: CodeSidebarData | null;
  opener: Opener | null;
  openCodeSidebar: (data: CodeSidebarData, openerHelper?: Opener) => void;
  /** Closes the sidebar if it is open on the same background, opens (or switches to) it otherwise. */
  toggleCodeSidebar: (data: CodeSidebarData, openerHelper?: Opener) => void;
  closeCodeSidebar: () => void;
}

const CodeSidebarContext = createContext<CodeSidebarContextType | undefined>(undefined);

export function CodeSidebarProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [data, setData] = useState<CodeSidebarData | null>(null);
  const [opener, setOpener] = useState<Opener | null>(null);

  const pathname = usePathname();

  useEffect(() => {
    setIsOpen(false);
    setOpener(null);
  }, [pathname]);

  const openCodeSidebar = (newData: CodeSidebarData, openerHelper?: Opener) => {
    setOpener(openerHelper || null);
    setData(newData);
    setIsOpen(true);
  };

  const closeCodeSidebar = useCallback(() => {
    setIsOpen(false);
    setOpener(null);
  }, []);

  const toggleCodeSidebar = (newData: CodeSidebarData, openerHelper?: Opener) => {
    if (isOpen && data?.id === newData.id) closeCodeSidebar();
    else openCodeSidebar(newData, openerHelper);
  };

  return (
    <CodeSidebarContext
      value={{
        isOpen,
        data,
        opener,
        openCodeSidebar,
        toggleCodeSidebar,
        closeCodeSidebar
      }}
    >
      {children}
    </CodeSidebarContext>
  );
}

export function useCodeSidebar() {
  const context = use(CodeSidebarContext);
  if (context === undefined) {
    throw new Error('useCodeSidebar must be used within a CodeSidebarProvider');
  }
  return context;
}

export function CodeSidebar() {
  const { isOpen, data, closeCodeSidebar, opener } = useCodeSidebar();
  const [activeTab, setActiveTab] = useState<'ts' | 'js'>('ts');
  const pathname = usePathname();

  return (
    <BlurSidebar
      id="code"
      open={isOpen}
      onClose={closeCodeSidebar}
      side="right"
      label="Code"
      closeLabel="Close code"
      widthClassName="[--panel-w:450px] xl:[--panel-w:max(450px,calc(33.333vw_-_50px))]"
      title={
        <span className='inline-flex items-center gap-2'>
          <CodeIcon />
          {pathname === '/' ? data?.name : "Code"}
        </span>
      }
      actions={
        opener && (
          <SidebarIconButton
            aria-label={opener.type === 'settings' ? 'Open settings' : 'Open preview'}
            onClick={() => {
              opener.callback();
              closeCodeSidebar();
            }}
          >
            {opener.type === 'settings' ? (
              <GearIcon size={17} weight='bold' />
            ) : (
              <EyeIcon size={17} weight='bold' />
            )}
          </SidebarIconButton>
        )
      }
    >
      {data && <CodeSidebarContent data={data} activeTab={activeTab} setActiveTab={setActiveTab} />}
    </BlurSidebar>
  );
}

function CodeSidebarContent({ data, activeTab, setActiveTab }: {
  data: CodeSidebarData;
  activeTab: 'ts' | 'js';
  setActiveTab: (tab: 'ts' | 'js') => void;
}) {
  return (
    <>
      <div>
        <div className='font-semibold font-sans text-base-content/70 flex justify-between items-center'>
          <div className=' inline-flex justify-center items-center gap-1 '>
            <PuzzlePieceIcon size={20} weight='bold' />
            <span className='mt-0.5'> Usage </span>
          </div>
        </div>
        <div className='relative mt-1'>
          <Code
            filename={activeTab === 'js' ? 'app/page.jsx' : 'app/page.tsx'}
            language='jsx'
            dynamic={data.rawUsage}
            htmlCode={data.usage}
            code={data.rawUsage}
            backgroundId={data.id}
            backgroundName={data.name}
            codeType='usage'
          />
        </div>
      </div>
      <div className='mt-4'>
        {/* Segmented control: a refracting tile with an inset pill on
            the active tab (no backdrop-filter inside the tile) */}
        <LiquidGlass
          preset="tile"
          className="flex w-full mb-4 p-1 gap-1 rounded-xl font-sans"
        >
          {([
            { id: 'ts', label: 'Typescript', Icon: FileTsxIcon },
            { id: 'js', label: 'Javascript', Icon: FileJsxIcon },
          ] as const).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={activeTab === id}
              onClick={() => setActiveTab(id)}
              className={cn(
                'max-sm:text-[0.9rem] outline-0 cursor-pointer flex justify-center items-center font-medium gap-2 px-4 py-1 w-1/2 rounded-[9px] transition-colors',
                activeTab === id
                  ? 'lg-inset text-base-content'
                  : 'text-base-content/60 hover:text-base-content/85'
              )}
            >
              <Icon size={20} className='shrink-0' />
              {label}
            </button>
          ))}
        </LiquidGlass>
        <div className='relative'>
          <Code
            filename={activeTab === 'js' ? 'app/components/ui/background.jsx' : 'app/components/ui/background.tsx'}
            htmlCode={activeTab === 'js' ? data.js : data.ts}
            code={activeTab === 'js' ? data.rawjs : data.rawts}
            id={data.id}
            type={activeTab}
            raw
            backgroundId={data.id}
            backgroundName={data.name}
            codeType={activeTab === 'js' ? 'jsx' : 'tsx'}
          />
        </div>
      </div>
    </>
  );
}

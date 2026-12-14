'use client';
import { cn } from '@/lib/utils';
import { FolderSimpleIcon, ClipboardTextIcon, FileIcon, CheckIcon, LinkIcon } from '@phosphor-icons/react';
import { MouseEvent, useEffect, useState } from "react"
import { BundledLanguage, codeToHtml } from 'shiki';
import { analytics } from '@/lib/analytics';
import { LiquidGlass } from './liquid-glass';
import { notify } from './toaster';

type Props = {
  htmlCode: string;
  code: string;
  filename?: string;
  dynamic?: string;
  language?: string;
  type?: string;
  id?: number;
  raw?: boolean;
  backgroundId?: number;
  backgroundName?: string;
  codeType?: 'usage' | 'tsx' | 'jsx';
};

export default function Code({ htmlCode, code, filename, dynamic, language, type, id, raw, backgroundId, backgroundName, codeType }: Props) {
  const [html, setHtml] = useState<string>(htmlCode)

  useEffect(() => {
    if (dynamic) {
      codeToHtml(dynamic, { lang: language as BundledLanguage, theme: 'vesper' })
        .then((result) => setHtml(result));
    } else {
      setHtml(htmlCode)
    }
  }, [htmlCode, dynamic])

  const copyData = (e: MouseEvent<HTMLButtonElement>, raw?: boolean) => {
    const button = e.currentTarget;
    button.classList.add('clicked');
    const copied = (title: string) => () =>
      notify.success(title, { icon: ClipboardTextIcon });
    const blocked = () =>
      notify.error("Couldn't copy", { description: "The browser blocked access to the clipboard." });

    if (!raw && raw === undefined) {
      navigator.clipboard.writeText(code).then(copied("Code copied"), blocked)
    } else {
      const domain = process.env.NODE_ENV === "production" ? "drapes.cc" : "localhost:3000"
      const rawURL = `http://${domain}/api/v1/raw?id=${id}&type=${type}`
      navigator.clipboard.writeText(rawURL).then(copied("Raw URL copied"), blocked)
    }

    // Track the copy event
    if (codeType) {
      analytics.codeCopy(backgroundId, backgroundName, codeType);
    }
    setTimeout(() => button.classList.remove('clicked'), 500);
  };

  return (
    // A plain dark surface, no glass, so the code stays readable. No
    // backdrop-filter anywhere in here either: it would turn the block into
    // the copy buttons' backdrop root and stop them refracting.
    <div className='bg-black/60 rounded-xl'>
      <div
        className={cn('flex gap-2 justify-between items-center px-2 py-1.5 border-b',
          'border-white/10 bg-white/3 rounded-t-xl')}
      >
        {filename &&
          // Clipped here, not on the header: that would cut off the copy
          // buttons' shadow and hover scale
          <div className="min-w-0 overflow-hidden text-[0.70rem] sm:text-xs font-medium font-mono">
            {filename.split('/').map((item, i, arr) => (
              <span key={i} className='inline-flex justify-center items-center'>
                <span
                  className={cn(
                    'inline-flex justify-center items-center gap-1',
                    i === arr.length - 1 ? 'text-gray-100 ' : 'text-gray-500 hover:text-gray-300 transition-colors'
                  )}>
                  {i < arr.length - 1 ? (
                    <FolderSimpleIcon size={15} weight='duotone' className='inline-block' />
                  ) : (
                    <FileIcon size={15} weight='bold' className='inline-block' />
                  )}
                  {item}
                </span>
                {i < arr.length - 1 && (
                  <span className="mx-1 text-gray-600">/</span>
                )}
              </span>
            ))}
          </div>
        }
        <div className='flex justify-center items-center gap-1.5'>
          {
            raw &&
            <LiquidGlass
              as="button"
              preset="button"
              aria-label="Copy raw URL"
              onClick={(event: MouseEvent<HTMLButtonElement>) => {
                copyData(event, true)
              }}
              className="text-white cursor-pointer p-1.5 rounded-full group"
            >
              <LinkIcon size={15} weight='bold' className="group-[.clicked]:hidden" />
              <CheckIcon size={15} weight='bold' className="hidden group-[.clicked]:block" />
            </LiquidGlass>
          }
          <LiquidGlass
            as="button"
            preset="button"
            aria-label="Copy code"
            onClick={(event: MouseEvent<HTMLButtonElement>) => {
              copyData(event)
            }}
            className="text-white cursor-pointer p-1.5 rounded-full group"
          >
            <ClipboardTextIcon size={15} weight='bold' className="group-[.clicked]:hidden" />
            <CheckIcon size={15} weight='bold' className="hidden group-[.clicked]:block" />
          </LiquidGlass>
        </div>
      </div>
      {html ? (
        <div
          className={cn(
            'scrollbar overflow-hidden w-full rounded text-sm [&>pre]:overflow-x-auto [&>pre]:bg-transparent! [&>pre]:py-3',
            '[&>pre]:pl-4 [&>pre]:pr-5 [&>pre]:leading-snug [&_code]:block [&_code]:w-fit [&_code]:min-w-full',
            'sm:max-w-[500px] lg:max-w-none **:select-auto [&_code]:font-code outline-0 focus:outline-0'
          )}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <div className='w-full h-96 animate-pulse bg-base-100/10'></div>
      )}
    </div>
  );
}

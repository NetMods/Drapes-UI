'use client';
import { cn } from '@/lib/utils';
import { FolderSimpleIcon, ClipboardTextIcon, FileIcon, CheckIcon, LinkIcon } from '@phosphor-icons/react';
import { MouseEvent, useEffect, useState } from "react"
import { BundledLanguage, codeToHtml } from 'shiki';
import { analytics } from '@/lib/analytics';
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

// Plain icon buttons: no background, so nothing clashes with the header's corners
const COPY_BUTTON =
  'group p-1.5 cursor-pointer text-gray-400 transition-[color,scale] duration-150 hover:text-gray-100 active:scale-90';

/**
 * The file path on a single line, never wrapping. On narrow screens the
 * middle folders collapse to "…" (app / … / background.jsx); the full path
 * is in the tooltip.
 */
function FilePath({ path }: { path: string }) {
  const parts = path.split('/');
  const file = parts[parts.length - 1];
  const folders = parts.slice(0, -1);
  const [first, ...middle] = folders;

  const folder = (name: string) => (
    <span className='inline-flex items-center gap-1 text-gray-500'>
      <FolderSimpleIcon size={15} weight='duotone' className='shrink-0' />
      {name}
    </span>
  );
  const slash = <span className='mx-1 text-gray-600'>/</span>;

  return (
    <div
      title={path}
      className='flex min-w-0 items-center overflow-hidden whitespace-nowrap text-[0.70rem] sm:text-xs font-medium font-mono'
    >
      {first !== undefined && <>{folder(first)}{slash}</>}
      {middle.length > 0 && (
        <>
          <span className='text-gray-500 sm:hidden'>…</span>
          <span className='sm:hidden'>{slash}</span>
          {middle.map((name) => (
            <span key={name} className='hidden sm:inline-flex items-center'>
              {folder(name)}{slash}
            </span>
          ))}
        </>
      )}
      <span className='inline-flex min-w-0 items-center gap-1 text-gray-100'>
        <FileIcon size={15} weight='bold' className='shrink-0' />
        <span className='truncate'>{file}</span>
      </span>
    </div>
  );
}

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
      // The button's own check mark confirms it on phones
      notify.success(title, { icon: ClipboardTextIcon, desktopOnly: true });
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
    setTimeout(() => button.classList.remove('clicked'), 1500);
  };

  return (
    // A plain dark surface, no glass, so the code stays readable.
    <div className='bg-black/60 rounded-xl'>
      <div
        className={cn('flex gap-2 justify-between items-center px-2 py-1.5 border-b',
          'border-white/10 bg-white/3 rounded-t-xl')}
      >
        {filename && <FilePath path={filename} />}
        <div className='flex shrink-0 justify-center items-center gap-0.5'>
          {
            raw &&
            <button
              type="button"
              title="Copy raw URL"
              aria-label="Copy raw URL"
              onClick={(event: MouseEvent<HTMLButtonElement>) => {
                copyData(event, true)
              }}
              className={COPY_BUTTON}
            >
              <LinkIcon size={16} weight='bold' className="group-[.clicked]:hidden" />
              <CheckIcon size={16} weight='bold' className="hidden text-emerald-400 group-[.clicked]:block" />
            </button>
          }
          <button
            type="button"
            title="Copy code"
            aria-label="Copy code"
            onClick={(event: MouseEvent<HTMLButtonElement>) => {
              copyData(event)
            }}
            className={COPY_BUTTON}
          >
            <ClipboardTextIcon size={16} weight='bold' className="group-[.clicked]:hidden" />
            <CheckIcon size={16} weight='bold' className="hidden text-emerald-400 group-[.clicked]:block" />
          </button>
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

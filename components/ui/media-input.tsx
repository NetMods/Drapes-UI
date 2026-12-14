import { useEffect, useRef, useState } from 'react';
import { UploadIcon, XIcon } from "@phosphor-icons/react";
import { checkMedia } from '@/lib/media-check';
import { Tooltip } from './tooltip';
import { notify } from './toaster';

interface MediaInputProps {
  label: string;
  value?: string;
  onChange: (url: string) => void;
  mediaType: 'image' | 'video';
  defaultValue: string;
  description?: string;
}

// File names of uploads, by their blob: URL. Kept outside the component,
// which unmounts whenever the settings sidebar closes, while the upload
// stays on the background. The URLs themselves are freed by the background
// props store once nothing uses them.
const uploadNames = new Map<string, string>();

export const MediaInput = ({
  label,
  value,
  onChange,
  mediaType,
  defaultValue,
  description,
}: MediaInputProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  // An upload is whatever the value says, not local state, so it survives
  // the sidebar closing and never outlives a reset of the value
  const effectiveValue = value !== undefined ? value : defaultValue;
  const isCustomFile = effectiveValue.startsWith('blob:');
  const fileName = isCustomFile ? (uploadNames.get(effectiveValue) ?? `Custom ${mediaType}`) : null;

  // A file is checked before it is used, which takes a moment (decoding).
  // Each check gets a number; a newer pick, a clear, a change of media type
  // or the panel unmounting (closing the sidebar, switching background)
  // moves it on, and a check that finishes after that is dropped, so it
  // can never land on a different type or background
  const checkIdRef = useRef(0);
  const [checking, setChecking] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-runs on mediaType only to drop a pending check
  useEffect(() => () => {
    checkIdRef.current++;
    setChecking(false);
  }, [mediaType]);

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Emptied so that choosing the same file again still fires a change
    event.target.value = '';
    if (!file) return;

    const checkId = ++checkIdRef.current;
    setChecking(true);
    const result = await checkMedia(file, mediaType);
    if (checkId !== checkIdRef.current) {
      if (result.ok) URL.revokeObjectURL(result.url);
      return;
    }
    setChecking(false);

    // Rejected: whatever was showing stays
    if (!result.ok) {
      notify.error(result.title, { description: result.description });
      return;
    }
    uploadNames.set(result.url, file.name);
    onChange(result.url);
  };

  const handleClear = () => {
    checkIdRef.current++;
    setChecking(false);
    onChange(defaultValue);
  };

  const handleButtonClick = () => {
    fileInputRef.current?.click();
  };

  const truncateFileName = (name: string, maxLength: number = 20): string => {
    if (name.length <= maxLength) return name;
    const extension = name.split('.').pop();
    const nameWithoutExt = name.slice(0, name.lastIndexOf('.'));
    const truncatedName = nameWithoutExt.slice(0, maxLength - (extension?.length || 0) - 4);
    return `${truncatedName}...${extension}`;
  };

  const acceptedTypes = mediaType === 'image'
    ? 'image/*'
    : 'video/*';

  return (
    <div className="w-full">
      <div className="flex items-center justify-between w-full font-sans">
        <label className="text-xs font-semibold capitalize text-base-content/80 lowdpi:text-base-content/90 inline-flex justify-between items-center gap-1 group">
          {label}
          <Tooltip description={description || ""} />
        </label>

        {/* Same width as the selects and text inputs; with a file, the
            upload button shrinks to make room for the clear button */}
        <div className='flex gap-1 w-[170px]'>
          <input
            ref={fileInputRef}
            type="file"
            accept={acceptedTypes}
            onChange={handleFileSelect}
            className="hidden"
            aria-label={`Upload ${mediaType}`}
          />

          <button
            type="button"
            onClick={handleButtonClick}
            disabled={checking}
            className="lg-inset flex flex-1 min-w-0 items-center justify-center gap-2 h-8 px-3
                   rounded-lg text-xs font-sans font-medium
                   text-base-content/70 hover:bg-base-content/20 hover:text-base-content
                   transition-colors"
          >
            <UploadIcon size={16} weight="bold" />
            {checking ? (
              <span>Checking…</span>
            ) : fileName !== null ? (
              <span className="truncate">{truncateFileName(fileName)}</span>
            ) : (
              <span>Upload {mediaType}</span>
            )}
          </button>

          {isCustomFile && (
            <button
              type="button"
              onClick={handleClear}
              className="lg-inset size-8 flex items-center justify-center
                     rounded-lg
                     text-base-content/60 hover:text-base-content hover:bg-base-content/20
                     transition-colors"
              aria-label="Clear uploaded file"
            >
              <XIcon size={16} weight="bold" />
            </button>
          )}
        </div>

      </div>
    </div>
  );
};

import { useEffect, useRef, useState } from 'react';
import { UploadIcon, XIcon } from "@phosphor-icons/react";
import { Tooltip } from './tooltip';

interface MediaInputProps {
  label: string;
  value?: string;
  onChange: (url: string) => void;
  mediaType: 'image' | 'video';
  defaultValue: string;
  description?: string;
  defaultImage?: string;
  defaultVideo?: string;
}

export const MediaInput = ({
  label,
  value,
  onChange,
  mediaType,
  defaultValue,
  description,
  defaultImage,
  defaultVideo
}: MediaInputProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const objectUrlRef = useRef<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const prevMediaTypeRef = useRef<'image' | 'video'>(mediaType);

  const effectiveValue = value !== undefined ? value : defaultValue;
  const isCustomFile = fileName !== null;

  // Cleanup object URL on unmount or when value changes
  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  // Handle mediaType changes - switch to appropriate default
  useEffect(() => {
    if (prevMediaTypeRef.current !== mediaType) {
      // Clear custom file when media type changes since image files can't play as video and vice versa
      if (isCustomFile) {
        if (objectUrlRef.current) {
          URL.revokeObjectURL(objectUrlRef.current);
          objectUrlRef.current = null;
        }
        setFileName(null);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
      const newDefault = mediaType === 'image' ? defaultImage : defaultVideo;
      if (newDefault) {
        onChange(newDefault);
      }
    }
    prevMediaTypeRef.current = mediaType;
  }, [mediaType, isCustomFile, defaultImage, defaultVideo, onChange]);

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }

    const objectUrl = URL.createObjectURL(file);
    objectUrlRef.current = objectUrl;
    setFileName(file.name);
    onChange(objectUrl);
  };

  const handleClear = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }

    setFileName(null);
    onChange(defaultValue);

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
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
            className="lg-inset flex flex-1 min-w-0 items-center justify-center gap-2 h-8 px-3
                   rounded-lg text-xs font-sans font-medium
                   text-base-content/70 hover:bg-base-content/20 hover:text-base-content
                   transition-colors"
          >
            <UploadIcon size={16} weight="bold" />
            {isCustomFile ? (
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

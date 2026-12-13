import { useState } from 'react';
import { NumberOneIcon, NumberZeroIcon } from "@phosphor-icons/react"
import { Tooltip } from './tooltip';

interface ToggleProps {
  label: string;
  value?: boolean;
  onChange: (checked: boolean) => void;
  description?: string;
}

export const Toggle = ({ label, value, onChange, description }: ToggleProps) => {
  const [localValue, setLocalValue] = useState(false);
  const effectiveValue = value !== undefined ? value : localValue;

  const handleToggle = () => {
    const newValue = !effectiveValue;
    if (value === undefined) {
      setLocalValue(newValue);
    }
    onChange(newValue);
  };

  return (
    <div className="w-full">
      <div className="flex items-center justify-between w-full font-sans">
        <label className="text-xs font-semibold capitalize text-base-content/80 lowdpi:text-base-content/90 inline-flex justify-between items-center gap-1 group">
          {label}
          <Tooltip description={description || ""} />
        </label>
        <div className='flex justify-center items-center gap-1'>
          <button
            type="button"
            role="switch"
            aria-checked={effectiveValue}
            onClick={handleToggle}
            className={`
              lg-inset inline-flex h-7.5 w-16 items-center rounded-lg transition-colors outline-0
              ${effectiveValue ? 'bg-base-content/30' : ''}
            `}
          >
            <span
              className={`
                pointer-events-none inline-flex justify-center items-center text-[12px] size-6 transform rounded-md 
                transition-transform duration-200 ease-in-out
                ${effectiveValue
                  ? 'translate-x-[2.2rem] bg-base-content text-base-100/80'
                  : 'translate-x-[0.15rem] bg-base-100/50 text-base-content/80'}
              `}
            >
              {effectiveValue
                ? <NumberOneIcon weight='bold' />
                : <NumberZeroIcon weight='bold' />
              }
            </span>
            <span className={`${effectiveValue ? 'block' : 'hidden'}  absolute left-2 text-xs text-base-100/70`}>ON</span>
            <span className={`${effectiveValue ? 'hidden' : 'block'} absolute left-1/2 text-base-content/40 lowdpi:text-base-content/55 text-xs`}>OFF</span>
          </button>
        </div>
      </div>
    </div>
  );
};

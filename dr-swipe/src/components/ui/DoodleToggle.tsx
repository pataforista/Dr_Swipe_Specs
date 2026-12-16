import React from 'react';

interface DoodleToggleProps {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
}

/**
 * Flat notebook ink switch (GUIA_ESTETICA §4 & DEFICIENCIAS C1):
 * replaces the legacy Uiverse doodle lightbulb toggle so Settings shares
 * the exact same paper-and-ink visual language as the rest of Dr. Swipe.
 */
export const DoodleToggle: React.FC<DoodleToggleProps> = ({ id, checked, onChange, label = 'ON' }) => {
  return (
    <label
      htmlFor={id}
      className="relative inline-flex items-center cursor-pointer select-none min-h-[44px] px-1"
    >
      <input
        id={id}
        name={id}
        type="checkbox"
        role="switch"
        aria-checked={checked}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only peer"
      />
      <span
        className={`w-14 h-8 rounded-full border-2 transition-colors duration-200 flex items-center px-1 shadow-inner peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2 ${
          checked
            ? 'bg-primary border-primary justify-end'
            : 'bg-muted-200 border-muted-300 justify-start'
        }`}
      >
        <span className="sr-only">{checked ? label : 'OFF'}</span>
        <span
          aria-hidden="true"
          className={`w-5 h-5 rounded-full bg-white shadow-sm border transition-transform duration-200 flex items-center justify-center ${
            checked ? 'border-white' : 'border-muted-300'
          }`}
        />
      </span>
    </label>
  );
};

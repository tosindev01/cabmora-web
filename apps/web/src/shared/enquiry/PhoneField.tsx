import { Select } from '@cabmora/ui';

import { DIALLING_CODES } from './countries';

interface Props {
  id: string;
  label: string;
  /** Rendered in lighter type beside the label. */
  hint?: string;
  dialIso: string;
  onDialChange: (iso: string) => void;
  number: string;
  onNumberChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  tone?: 'light' | 'dark';
}

/**
 * A phone number with the country it belongs to.
 */
export function PhoneField({
  id,
  label,
  hint,
  dialIso,
  onDialChange,
  number,
  onNumberChange,
  placeholder,
  autoComplete,
  tone = 'light',
}: Props) {
  const dial = DIALLING_CODES.find((c) => c.iso === dialIso)?.dial ?? '';
  const isDark = tone === 'dark';

  const labelClass = isDark
    ? 'block text-[11px] tracking-[0.15em] uppercase text-canvas/70 font-medium mb-3'
    : 'block text-[11px] tracking-[0.15em] uppercase text-ink/60 font-medium mb-3';
  const hintClass = isDark
    ? 'text-canvas/45 normal-case tracking-normal'
    : 'text-ink/35 normal-case tracking-normal';
  const selectClass = isDark
    ? 'bg-panel-900 text-canvas border border-canvas/15 border-r-0 pl-4 pr-9 py-3 text-[14px] outline-none focus:border-gold transition-colors duration-300 shrink-0 w-[124px]'
    : 'bg-canvas text-ink border border-ink/10 border-r-0 pl-4 pr-9 py-3 text-[14px] outline-none focus:border-gold transition-colors duration-300 shrink-0 w-[124px]';
  const inputClass = isDark
    ? 'w-full min-w-0 bg-panel-900 text-canvas placeholder:text-canvas/35 border border-canvas/15 px-4 py-3 text-[14px] outline-none focus:border-gold transition-colors duration-300'
    : 'w-full min-w-0 bg-canvas text-ink border border-ink/10 px-4 py-3 text-[14px] outline-none focus:border-gold transition-colors duration-300';
  const helperClass = isDark ? 'text-[11px] text-canvas/45 mt-2' : 'text-[11px] text-ink/35 mt-2';

  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
        {hint && <span className={hintClass}> {hint}</span>}
      </label>

      <div className="flex">
        <Select
          value={dialIso}
          onChange={(e) => onDialChange(e.target.value)}
          aria-label={`Country code for ${label.toLowerCase()}`}
          className={selectClass}
          chevronClassName={isDark ? 'text-canvas/55' : 'text-ink/40'}
        >
          {DIALLING_CODES.map((country) => (
            <option key={country.iso} value={country.iso} className={isDark ? 'bg-panel-900 text-canvas' : ''}>
              {country.iso} {country.dial}
            </option>
          ))}
        </Select>

        <input
          type="tel"
          id={id}
          value={number}
          onChange={(e) => onNumberChange(e.target.value)}
          autoComplete={autoComplete}
          placeholder={placeholder}
          className={inputClass}
        />
      </div>

      <p className={helperClass}>Dialled as {dial}</p>
    </div>
  );
}

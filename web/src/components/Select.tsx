/* A drop-down with its label before it, as the design's Filter select: a pill with its arrow
   inside the outline. The one place the app has a native select. */
import { Icon } from './Icon.js';

interface SelectProps {
  label: string;
  value: string;
  options: readonly (readonly [value: string, name: string])[];
  onChange: (value: string) => void;
  /** The bar has no room for the label: it is read out, not shown. */
  unlabelled?: boolean;
  /** Takes the whole width it is given, not that of what it says. */
  wide?: boolean;
}

export function Select({ label, value, options, onChange, unlabelled = false, wide = false }: SelectProps) {
  return (
    <label className={wide ? 'pick-one is-wide' : 'pick-one'}>
      {!unlabelled && label}
      <select
        aria-label={unlabelled ? label : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map(([option, name]) => (
          <option key={option} value={option}>
            {name}
          </option>
        ))}
      </select>
      <Icon name="down" />
    </label>
  );
}

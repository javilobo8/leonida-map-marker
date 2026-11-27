import { memo } from 'react';
import { CheckIcon } from '../icons';

interface CompleteToggleProps {
  checked: boolean;
  onToggle: () => void;
  label: string;
  size?: 'sm' | 'md';
}

/** Round check used in the list rows. A real button with aria-pressed. */
function CompleteToggleImpl({ checked, onToggle, label, size = 'md' }: CompleteToggleProps) {
  return (
    <button
      type="button"
      className={`complete-toggle complete-toggle--${size}${checked ? ' is-checked' : ''}`}
      aria-pressed={checked}
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
    >
      <CheckIcon width={size === 'sm' ? 13 : 15} height={size === 'sm' ? 13 : 15} strokeWidth={3} />
    </button>
  );
}

export const CompleteToggle = memo(CompleteToggleImpl);

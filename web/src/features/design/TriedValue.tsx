/* In place of the content profile while one value is changed. */
import { tip } from '../../components/HoverLabel.js';
import type { Tried } from './trying/link.js';

export function TriedValue({ tried, onClose }: { tried: Tried; onClose: () => void }) {
  return (
    <span className="dz-triedvalue">
      <span>
        {tried.field.name} · {tried.label}
      </span>
      <button
        type="button"
        className="icon-btn"
        aria-label="Back to the content as designed"
        {...tip('Back to the content as designed')}
        onClick={onClose}
      >
        <span aria-hidden="true">×</span>
      </button>
    </span>
  );
}

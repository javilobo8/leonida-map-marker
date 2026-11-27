import { memo } from 'react';
import { useUi } from '../state/ui';
import { PinPlusIcon } from './icons';

/** Shown while waiting for the click that places a new annotation. */
function PlacingBannerImpl() {
  const placing = useUi((s) => s.placing);
  const cancel = useUi((s) => s.cancelPlacing);
  if (!placing) return null;

  return (
    <div className="placing glass" role="status">
      <PinPlusIcon width={18} height={18} className="placing__icon" />
      <span>Haz clic en el mapa para colocar la anotación</span>
      <button type="button" className="placing__cancel" onClick={cancel}>
        Cancelar <kbd>Esc</kbd>
      </button>
    </div>
  );
}

export const PlacingBanner = memo(PlacingBannerImpl);

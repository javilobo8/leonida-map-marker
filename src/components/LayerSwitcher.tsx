import { memo } from 'react';
import { MAP_LAYERS, tileUrl } from '../map/config';
import { useUi } from '../state/ui';
import { useT } from '../i18n';

/** Google-Maps-style tile: shows a preview of the layer you would switch to. */
function LayerSwitcherImpl() {
  const t = useT();
  const active = useUi((s) => s.layer);
  const setLayer = useUi((s) => s.setLayer);
  const next = MAP_LAYERS[active === 'day' ? 'night' : 'day'];
  const { z, x, y } = next.thumbnail;

  return (
    <button
      type="button"
      className="layer-switch"
      onClick={() => setLayer(next.id)}
      title={t('layer.switchTo', { layer: t(next.labelKey) })}
    >
      <img className="layer-switch__img" src={tileUrl(next, z, x, y)} alt="" draggable={false} />
      <span className="layer-switch__label">{t(next.labelKey)}</span>
    </button>
  );
}

export const LayerSwitcher = memo(LayerSwitcherImpl);

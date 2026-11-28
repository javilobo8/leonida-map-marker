import type { Map as MapLibreMap } from 'maplibre-gl';

/**
 * Layers get added in whatever order their sources become ready, so the
 * overlay layers could end up under the map tiles. This keeps `stack`
 * (bottom to top) above everything else, in that order. It only moves layers
 * when the order is wrong, so the 'styledata' it triggers is a no-op.
 */
export function keepLayerOrder(map: MapLibreMap, stack: readonly string[]): () => void {
  const fix = () => {
    const ids = map.getStyle()?.layers.map((layer) => layer.id) ?? [];
    const present = stack.filter((id) => ids.includes(id));
    const top = ids.slice(ids.length - present.length);
    if (present.every((id, i) => top[i] === id)) return;
    for (const id of present) map.moveLayer(id);
  };
  fix();
  map.on('styledata', fix);
  return () => {
    map.off('styledata', fix);
  };
}

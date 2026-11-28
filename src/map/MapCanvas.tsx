import { memo, useCallback, useState } from 'react';
import Map, { Layer, Source, type MapRef } from 'react-map-gl/maplibre';
import {
  BASE_STYLE,
  ISLAND_BOUNDS,
  MAP_LAYERS,
  MAX_BOUNDS,
  MAX_ZOOM,
  MIN_ZOOM,
  TILE_BOUNDS,
  TILE_MAX_ZOOM,
  TILE_MIN_ZOOM,
  TILE_SIZE,
  tileTemplate,
} from './config';
import { useUi } from '../state/ui';
import { MapEvents } from './MapEvents';
import { AnnotationsLayer } from '../annotations/AnnotationsLayer';
import { DraftMarker } from '../annotations/DraftMarker';
import { PinTooltip } from '../annotations/PinTooltip';
import { EGG_LAYERS, EggTooltip, EggsLayer } from '../eggs/EggsLayer';
import { ANNOTATION_LAYERS } from '../annotations/AnnotationsLayer';
import { REGION_LABEL_LAYERS, REGION_SHAPE_LAYERS, RegionsLayer } from '../regions/RegionsLayer';
import { keepLayerOrder } from './layerOrder';

/** Overlay layers above the map tiles, bottom to top. */
const LAYER_STACK = [...REGION_SHAPE_LAYERS, ...EGG_LAYERS, ...REGION_LABEL_LAYERS, ...ANNOTATION_LAYERS];
import { registerMap } from '../annotations/actions';
import { PANEL_GAP, PANEL_WIDTH, isNarrowViewport } from './camera';

const MAP_STYLE = { position: 'absolute', inset: 0 } as const;
// Frame the island in the part of the map the side panel doesn't cover.
function initialView() {
  const panelOpen = useUi.getState().panelOpen && !isNarrowViewport();
  return {
    bounds: ISLAND_BOUNDS,
    fitBoundsOptions: {
      padding: { top: 48, bottom: 48, right: 48, left: 48 + (panelOpen ? PANEL_WIDTH + PANEL_GAP : 0) },
    },
  };
}
const RASTER_PAINT = { 'raster-fade-duration': 120 } as const;

/**
 * The map itself. It only re-renders when the base layer changes; everything
 * else (pins, hover, selection, cursor readout) talks to MapLibre directly or
 * lives in small child components.
 */
function MapCanvasImpl() {
  const layer = useUi((s) => s.layer);
  const background = MAP_LAYERS[layer].background;
  const [initialViewState] = useState(initialView);

  const onLoad = useCallback((e: { target: ReturnType<MapRef['getMap']> }) => {
    const map = e.target;
    // Flat map: no rotation or tilt from touch or keyboard.
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    keepLayerOrder(map, LAYER_STACK);
    registerMap(map);
  }, []);

  return (
    <Map
      id="main"
      mapStyle={BASE_STYLE}
      initialViewState={initialViewState}
      minZoom={MIN_ZOOM}
      maxZoom={MAX_ZOOM}
      maxBounds={MAX_BOUNDS}
      renderWorldCopies={false}
      dragRotate={false}
      pitchWithRotate={false}
      touchPitch={false}
      attributionControl={false}
      hash
      style={MAP_STYLE}
      onLoad={onLoad}
      onRemove={() => registerMap(null)}
    >
      <Layer id="ocean" type="background" paint={{ 'background-color': background }} />
      {Object.values(MAP_LAYERS).map((cfg) => (
        <Source
          key={cfg.id}
          id={`tiles-${cfg.id}`}
          type="raster"
          tiles={[tileTemplate(cfg)]}
          tileSize={TILE_SIZE}
          minzoom={TILE_MIN_ZOOM}
          maxzoom={TILE_MAX_ZOOM}
          bounds={TILE_BOUNDS}
        >
          <Layer
            id={`tiles-${cfg.id}`}
            type="raster"
            layout={{ visibility: cfg.id === layer ? 'visible' : 'none' }}
            paint={RASTER_PAINT}
          />
        </Source>
      ))}
      <RegionsLayer />
      <EggsLayer />
      <AnnotationsLayer />
      <DraftMarker />
      <PinTooltip />
      <EggTooltip />
      <MapEvents />
    </Map>
  );
}

export const MapCanvas = memo(MapCanvasImpl);

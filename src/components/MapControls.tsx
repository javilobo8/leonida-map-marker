import { memo, useEffect, useState } from 'react';
import { useMap } from 'react-map-gl/maplibre';
import { FitIcon, MinusIcon, PlusIcon, ZonesIcon } from './icons';
import { ISLAND_BOUNDS, MAX_BOUNDS, MAX_ZOOM, MIN_ZOOM } from '../map/config';
import { PANEL_GAP, PANEL_WIDTH, isNarrowViewport, prefersReducedMotion } from '../map/camera';
import { useUi } from '../state/ui';
import { useT } from '../i18n';

/** Web Mercator y in 0..1 (0 = north edge of the world). */
function mercatorY(lat: number): number {
  return (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2;
}

/**
 * maxBounds keeps the viewport inside MAX_BOUNDS, which raises the effective
 * minimum zoom above MIN_ZOOM depending on the window size.
 */
function effectiveMinZoom(width: number, height: number): number {
  const [west, south, east, north] = MAX_BOUNDS;
  const byWidth = Math.log2((width * 360) / (512 * (east - west)));
  const byHeight = Math.log2(height / (512 * (mercatorY(south) - mercatorY(north))));
  return Math.max(MIN_ZOOM, byWidth, byHeight);
}

function ZonesToggle() {
  const t = useT();
  const on = useUi((s) => s.regionsOnMap);
  const setOn = useUi((s) => s.setRegionsOnMap);
  const label = on ? t('controls.zonesHide') : t('controls.zonesShow');
  return (
    <button
      type="button"
      className={on ? 'icon-btn glass is-on' : 'icon-btn glass'}
      aria-pressed={on}
      onClick={() => setOn(!on)}
      title={`${label} (Z)`}
    >
      <ZonesIcon />
      <span className="sr-only">{label}</span>
    </button>
  );
}

function MapControlsImpl() {
  const { main } = useMap();
  const t = useT();
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [floor, setFloor] = useState(MIN_ZOOM);

  useEffect(() => {
    const map = main?.getMap();
    if (!map) return;
    let frame = 0;
    const sync = () => {
      frame = 0;
      setZoom(map.getZoom());
      const el = map.getContainer();
      setFloor(effectiveMinZoom(el.clientWidth, el.clientHeight));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(sync);
    };
    map.on('zoom', schedule);
    map.on('resize', schedule);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      map.off('zoom', schedule);
      map.off('resize', schedule);
    };
  }, [main]);

  const duration = (ms: number) => (prefersReducedMotion() ? 0 : ms);
  const map = () => main?.getMap();
  const progress = Math.min(1, Math.max(0, (zoom - floor) / (MAX_ZOOM - floor)));

  const fit = () => {
    const panelOpen = useUi.getState().panelOpen;
    const wide = !isNarrowViewport();
    map()?.fitBounds(ISLAND_BOUNDS, {
      padding: {
        top: 48,
        bottom: 48,
        right: 48,
        left: 48 + (panelOpen && wide ? PANEL_WIDTH + PANEL_GAP : 0),
      },
      duration: duration(700),
    });
  };

  return (
    <div className="controls" role="group" aria-label={t('controls.group')}>
      <ZonesToggle />
      <button type="button" className="icon-btn glass" onClick={fit} title={t('controls.fit')}>
        <FitIcon />
        <span className="sr-only">{t('controls.fit')}</span>
      </button>

      <div className="zoom glass">
        <button
          type="button"
          className="icon-btn"
          onClick={() => map()?.zoomIn({ duration: duration(250) })}
          disabled={zoom >= MAX_ZOOM - 0.01}
          title={`${t('controls.zoomIn')} (+)`}
        >
          <PlusIcon />
          <span className="sr-only">{t('controls.zoomIn')}</span>
        </button>
        <div
          className="zoom__track"
          role="meter"
          aria-label={t('status.zoomLevel')}
          aria-valuemin={Number(floor.toFixed(1))}
          aria-valuemax={MAX_ZOOM}
          aria-valuenow={Number(zoom.toFixed(1))}
        >
          <div className="zoom__fill" style={{ transform: `scaleY(${progress})` }} />
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={() => map()?.zoomOut({ duration: duration(250) })}
          disabled={zoom <= floor + 0.01}
          title={`${t('controls.zoomOut')} (−)`}
        >
          <MinusIcon />
          <span className="sr-only">{t('controls.zoomOut')}</span>
        </button>
      </div>
    </div>
  );
}

export const MapControls = memo(MapControlsImpl);

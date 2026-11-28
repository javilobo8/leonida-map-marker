import { memo, useEffect, useState } from 'react';
import { useMap } from 'react-map-gl/maplibre';
import { CopyIcon } from './icons';
import { formatCoords, type LngLatLike } from './format';
import { copyCoords } from '../annotations/actions';
import { useT } from '../i18n';
import { regionAt, useRegions } from '../regions/data';

interface Readout {
  cursor: LngLatLike | null;
  center: LngLatLike;
  zoom: number;
}

/** "Downtown · Vice City": the zone under the cursor (or the map centre). */
function ZoneName({ lng, lat }: LngLatLike) {
  const t = useT();
  const ready = useRegions((s) => s.doc !== null);
  const region = ready ? regionAt(lng, lat) : null;
  if (!region) return null;
  return (
    <>
      <span className="status__zone" title={t('status.zone')}>
        <span className="status__zone-name">{region.name}</span>
        {region.parent && <span className="status__zone-parent">{region.parent}</span>}
      </span>
      <span className="status__sep" aria-hidden="true" />
    </>
  );
}

/**
 * Cursor/centre coordinates and zoom. Subscribes to the map itself and
 * updates at most once per animation frame, so only this tiny component
 * re-renders while the mouse moves or the map animates.
 */
function StatusBarImpl() {
  const { main } = useMap();
  const t = useT();
  const [readout, setReadout] = useState<Readout | null>(null);

  useEffect(() => {
    const map = main?.getMap();
    if (!map) return;
    let frame = 0;
    let cursor: LngLatLike | null = null;
    const flush = () => {
      frame = 0;
      const c = map.getCenter();
      setReadout({ cursor, center: { lng: c.lng, lat: c.lat }, zoom: map.getZoom() });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(flush);
    };
    const onMouseMove = (e: { lngLat: LngLatLike }) => {
      cursor = { lng: e.lngLat.lng, lat: e.lngLat.lat };
      schedule();
    };
    const onMouseOut = () => {
      cursor = null;
      schedule();
    };
    map.on('mousemove', onMouseMove);
    map.on('mouseout', onMouseOut);
    map.on('move', schedule);
    flush();
    return () => {
      cancelAnimationFrame(frame);
      map.off('mousemove', onMouseMove);
      map.off('mouseout', onMouseOut);
      map.off('move', schedule);
    };
  }, [main]);

  if (!readout) return null;
  const coords = readout.cursor ?? readout.center;

  return (
    <div className="status glass">
      <ZoneName lng={coords.lng} lat={coords.lat} />
      <button
        type="button"
        className="status__coords"
        onClick={() => copyCoords(coords.lng, coords.lat)}
        title={readout.cursor ? t('status.copyCursor') : t('status.copyCenter')}
      >
        <span className="status__value">{formatCoords(coords)}</span>
        <CopyIcon width={15} height={15} />
      </button>
      <span className="status__sep" aria-hidden="true" />
      <span className="status__zoom" title={t('status.zoomLevel')}>
        {t('status.zoom')} <span className="status__value">{readout.zoom.toFixed(1)}</span>
      </span>
    </div>
  );
}

export const StatusBar = memo(StatusBarImpl);

import { memo, useEffect, useState } from 'react';
import { MapProvider } from 'react-map-gl/maplibre';
import { MapCanvas } from './map/MapCanvas';
import { MAP_LAYERS } from './map/config';
import { useUi } from './state/ui';
import { useShortcuts } from './hooks/useShortcuts';
import { Panel } from './components/panel/Panel';
import { MapControls } from './components/MapControls';
import { LayerSwitcher } from './components/LayerSwitcher';
import { StatusBar } from './components/StatusBar';
import { ContextMenu } from './components/ContextMenu';
import { Toast } from './components/Toast';
import { PlacingBanner } from './components/PlacingBanner';
import { CollapseIcon, ExpandIcon } from './components/icons';

const FullscreenButton = memo(function FullscreenButton() {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggle = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      useUi.getState().showToast('El navegador no permite pantalla completa aquí.');
    }
  };

  const label = isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa';
  return (
    <button type="button" className="icon-btn glass fullscreen" onClick={toggle} title={label}>
      {isFullscreen ? <CollapseIcon /> : <ExpandIcon />}
      <span className="sr-only">{label}</span>
    </button>
  );
});

function Shell() {
  const panelOpen = useUi((s) => s.panelOpen);
  const ocean = useUi((s) => MAP_LAYERS[s.layer].background);
  useShortcuts();

  return (
    <div
      className={panelOpen ? 'app has-panel' : 'app'}
      style={{ ['--ocean' as string]: ocean }}
    >
      <MapCanvas />
      <Panel />
      <FullscreenButton />
      <PlacingBanner />
      <LayerSwitcher />
      <MapControls />
      <StatusBar />
      <p className="attribution">
        Imagen del mapa: Rockstar Games, vía{' '}
        <a href="https://mapgenie.io/grand-theft-auto-6/maps/leonida" target="_blank" rel="noreferrer">
          MapGenie
        </a>
      </p>
      <ContextMenu />
      <Toast />
    </div>
  );
}

export default function App() {
  return (
    <MapProvider>
      <Shell />
    </MapProvider>
  );
}

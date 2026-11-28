import './map/worker';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'maplibre-gl/dist/maplibre-gl.css';
import './styles.css';
import App from './App';
import { startPersistence } from './annotations/persistence';
import { loadEggs } from './eggs/data';
import { loadRegions } from './regions/data';

void startPersistence();
loadEggs();
loadRegions();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

import type { Map as MapLibreMap } from 'maplibre-gl';
import { CATEGORIES } from './types';

/** Logical size of a pin icon in CSS pixels. */
export const PIN_WIDTH = 30;
export const PIN_HEIGHT = 40;
const PIXEL_RATIO = 2;

export function pinImageId(category: string, completed: boolean): string {
  return `pin-${category}${completed ? '-done' : ''}`;
}

function pinPath(ctx: CanvasRenderingContext2D, w: number, h: number) {
  // Teardrop: circle head whose sides meet at the tip (bottom centre).
  const cx = w / 2;
  const r = w / 2 - 3;
  const cy = r + 3;
  const tipY = h - 4;
  const angle = Math.asin(r / (tipY - cy));
  ctx.beginPath();
  ctx.moveTo(cx, tipY);
  ctx.arc(cx, cy, r, Math.PI / 2 + angle, Math.PI / 2 - angle);
  ctx.closePath();
  return { cx, cy, r };
}

function drawPin(color: string, completed: boolean): ImageData {
  const w = PIN_WIDTH * PIXEL_RATIO;
  const h = PIN_HEIGHT * PIXEL_RATIO;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(PIXEL_RATIO, PIXEL_RATIO);

  // Contact shadow so pins read on any background.
  ctx.fillStyle = 'rgba(4, 12, 20, 0.35)';
  ctx.beginPath();
  ctx.ellipse(PIN_WIDTH / 2, PIN_HEIGHT - 3.5, 6, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();

  const { cx, cy } = pinPath(ctx, PIN_WIDTH, PIN_HEIGHT);
  ctx.shadowColor = 'rgba(4, 12, 20, 0.45)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.stroke();

  if (completed) {
    // Dark disc with a white check: done, but the category colour stays.
    ctx.fillStyle = '#0f1d2b';
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 3.4, cy + 0.2);
    ctx.lineTo(cx - 0.9, cy + 2.7);
    ctx.lineTo(cx + 3.6, cy - 2.6);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#0f1d2b';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.6, 0, Math.PI * 2);
    ctx.fill();
  }

  return ctx.getImageData(0, 0, w, h);
}

const cache = new Map<string, ImageData>();

function imageFor(id: string): ImageData | null {
  const cached = cache.get(id);
  if (cached) return cached;
  const completed = id.endsWith('-done');
  const categoryId = id.replace(/^pin-/, '').replace(/-done$/, '');
  const category = CATEGORIES.find((c) => c.id === categoryId);
  if (!category) return null;
  const data = drawPin(category.color, completed);
  cache.set(id, data);
  return data;
}

export function addPinImage(map: MapLibreMap, id: string) {
  if (map.hasImage(id)) return;
  const data = imageFor(id);
  if (data) map.addImage(id, data, { pixelRatio: PIXEL_RATIO });
}

/** Registers every pin variant up front so the symbol layer never misses one. */
export function addAllPinImages(map: MapLibreMap) {
  for (const category of CATEGORIES) {
    addPinImage(map, pinImageId(category.id, false));
    addPinImage(map, pinImageId(category.id, true));
  }
}

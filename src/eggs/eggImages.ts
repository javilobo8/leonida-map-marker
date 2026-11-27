import type { Map as MapLibreMap } from 'maplibre-gl';

/**
 * Egg-shaped markers, drawn once on a canvas. Gold so they never read as an
 * annotation pin; an approximate location adds a dashed ring ("somewhere
 * around here"); found eggs turn pale with a check.
 */
const SIZE = 34;
const PIXEL_RATIO = 2;

export const EGG_GOLD = '#f4c95d';
export const EGG_INK = '#0f1d2b';

export type EggImageId = 'egg-exact' | 'egg-exact-found' | 'egg-area' | 'egg-area-found';

export function eggImageId(precision: 'exact' | 'area', found: boolean): EggImageId {
  return `egg-${precision}${found ? '-found' : ''}` as EggImageId;
}

function eggPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number) {
  // Narrower on top, like an egg: two half-ellipses of different heights.
  const top = h * 0.58;
  const bottom = h - top;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy);
  ctx.bezierCurveTo(cx - w / 2, cy - top * 0.75, cx - w * 0.28, cy - top, cx, cy - top);
  ctx.bezierCurveTo(cx + w * 0.28, cy - top, cx + w / 2, cy - top * 0.75, cx + w / 2, cy);
  ctx.bezierCurveTo(cx + w / 2, cy + bottom * 0.75, cx + w * 0.28, cy + bottom, cx, cy + bottom);
  ctx.bezierCurveTo(cx - w * 0.28, cy + bottom, cx - w / 2, cy + bottom * 0.75, cx - w / 2, cy);
  ctx.closePath();
}

function draw(id: EggImageId): ImageData {
  const area = id.startsWith('egg-area');
  const found = id.endsWith('-found');
  const canvas = document.createElement('canvas');
  canvas.width = SIZE * PIXEL_RATIO;
  canvas.height = SIZE * PIXEL_RATIO;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(PIXEL_RATIO, PIXEL_RATIO);
  const c = SIZE / 2;

  if (area) {
    ctx.setLineDash([3.2, 2.6]);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = found ? 'rgba(234, 244, 247, 0.55)' : 'rgba(244, 201, 93, 0.95)';
    ctx.beginPath();
    ctx.arc(c, c, c - 1.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 29, 43, 0.35)';
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const w = area ? 15 : 19;
  const h = area ? 20 : 25;
  eggPath(ctx, c, c + 1, w, h);
  ctx.shadowColor = 'rgba(4, 12, 20, 0.5)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;
  ctx.fillStyle = found ? '#c9d6dc' : EGG_GOLD;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2;
  ctx.strokeStyle = EGG_INK;
  ctx.stroke();

  if (found) {
    ctx.strokeStyle = EGG_INK;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(c - 3.6, c + 1.4);
    ctx.lineTo(c - 1, c + 4);
    ctx.lineTo(c + 3.8, c - 1.8);
    ctx.stroke();
  } else {
    // Small highlight so the egg reads as a solid object at any size.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.ellipse(c - w * 0.18, c - h * 0.2, w * 0.12, h * 0.16, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

const IDS: EggImageId[] = ['egg-exact', 'egg-exact-found', 'egg-area', 'egg-area-found'];

export function addEggImage(map: MapLibreMap, id: string) {
  if (!IDS.includes(id as EggImageId) || map.hasImage(id)) return;
  map.addImage(id, draw(id as EggImageId), { pixelRatio: PIXEL_RATIO });
}

export function addAllEggImages(map: MapLibreMap) {
  for (const id of IDS) addEggImage(map, id);
}

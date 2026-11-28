/*
 * Water mask read from the local map tiles (day layer, zoom 14: about
 * 0.00009 degrees, a few metres in game, per pixel). Tiles are decoded with
 * ImageMagick (`magick`), many per call, and only where they are needed.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export const Z = 14;
const TILE = 256;
const WORLD = TILE * 2 ** Z;

/** lng/lat to global pixel coordinates at zoom Z (Web Mercator). */
export function toPx(lng: number, lat: number): [number, number] {
  const x = ((lng + 180) / 360) * WORLD;
  const s = Math.sin((lat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * WORLD;
  return [x, y];
}

export function toLngLat(x: number, y: number): [number, number] {
  const lng = (x / WORLD) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / WORLD;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return [lng, lat];
}

/**
 * The map draws water in a light, saturated blue; land is green, roads and
 * buildings grey or blue-grey (checked on river, marsh and city tiles).
 */
function isWaterColor(r: number, g: number, b: number): boolean {
  return b - r > 45 && b - g > 5;
}

export class WaterMask {
  private tiles = new Map<string, Uint8Array | null>();
  private readonly dir: string;

  constructor(dir: string) {
    this.dir = dir;
  }

  static available(dir: string): boolean {
    return existsSync(join(dir, String(Z)));
  }

  private path(tx: number, ty: number) {
    return join(this.dir, String(Z), String(ty), `${tx}.jpg`);
  }

  /** Decodes every tile touching the pixel rectangle that isn't cached yet. */
  load(x0: number, y0: number, x1: number, y1: number) {
    const missing: [number, number][] = [];
    for (let ty = Math.floor(y0 / TILE); ty <= Math.floor(y1 / TILE); ty++) {
      for (let tx = Math.floor(x0 / TILE); tx <= Math.floor(x1 / TILE); tx++) {
        const key = `${tx}/${ty}`;
        if (this.tiles.has(key)) continue;
        if (existsSync(this.path(tx, ty))) missing.push([tx, ty]);
        else this.tiles.set(key, null);
      }
    }
    for (let i = 0; i < missing.length; i += 64) {
      const batch = missing.slice(i, i + 64);
      const raw = execFileSync('magick', [...batch.map(([tx, ty]) => this.path(tx, ty)), '-depth', '8', 'rgb:-'], {
        maxBuffer: 1 << 30,
      });
      batch.forEach(([tx, ty], index) => {
        const mask = new Uint8Array(TILE * TILE);
        const base = index * TILE * TILE * 3;
        for (let p = 0; p < TILE * TILE; p++) {
          const s = base + p * 3;
          mask[p] = isWaterColor(raw[s], raw[s + 1], raw[s + 2]) ? 1 : 0;
        }
        this.tiles.set(`${tx}/${ty}`, mask);
      });
    }
  }

  /** Global pixel → water? Unknown tiles count as land. */
  at(x: number, y: number): boolean {
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    const tile = this.tiles.get(`${tx}/${ty}`);
    if (!tile) return false;
    return tile[(y - ty * TILE) * TILE + (x - tx * TILE)] === 1;
  }
}

/** A rectangular window of the mask, with handy per-cell arrays. */
export class Grid {
  readonly water: Uint8Array;
  readonly x0: number;
  readonly y0: number;
  readonly w: number;
  readonly h: number;

  constructor(x0: number, y0: number, w: number, h: number, mask: WaterMask) {
    this.x0 = x0;
    this.y0 = y0;
    this.w = w;
    this.h = h;
    mask.load(x0, y0, x0 + w - 1, y0 + h - 1);
    this.water = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) this.water[y * w + x] = mask.at(x0 + x, y0 + y) ? 1 : 0;
  }

  index(gx: number, gy: number): number {
    const x = Math.round(gx) - this.x0;
    const y = Math.round(gy) - this.y0;
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? -1 : y * this.w + x;
  }
}

/**
 * Two-pass chamfer distance (in pixels) from every cell to the nearest cell
 * where `source` is 1. Good enough for "how far to the bank" and corridors.
 */
export function distanceTransform(source: Uint8Array, w: number, h: number): Float32Array {
  const INF = 1e9;
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = source[i] ? 0 : INF;
  const a = 1;
  const b = Math.SQRT2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + a);
      if (y > 0) {
        v = Math.min(v, d[i - w] + a);
        if (x > 0) v = Math.min(v, d[i - w - 1] + b);
        if (x < w - 1) v = Math.min(v, d[i - w + 1] + b);
      }
      d[i] = v;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      let v = d[i];
      if (x < w - 1) v = Math.min(v, d[i + 1] + a);
      if (y < h - 1) {
        v = Math.min(v, d[i + w] + a);
        if (x < w - 1) v = Math.min(v, d[i + w + 1] + b);
        if (x > 0) v = Math.min(v, d[i + w - 1] + b);
      }
      d[i] = v;
    }
  }
  return d;
}

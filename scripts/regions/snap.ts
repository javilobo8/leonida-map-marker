/*
 * Moves zone borders that follow a river or canal onto the middle of the
 * water, using the map tiles. MapGenie's borders are drawn with few points,
 * so along winding rivers they cut across the banks.
 *
 * For each border: find the cheapest path through a corridor around the
 * original line, where the centre of a channel is cheapest, the banks cost
 * more and land (bridges, gaps in the mask) a lot. The new line is kept only
 * if it really runs along a river: mostly on water, narrow water (not the
 * sea or a lake), and the original border was close to that water anyway.
 */
import { distanceTransform, Grid, toLngLat, toPx, WaterMask } from './water.ts';
import { ringArea, ringCoords, selfIntersects, type Coord, type Topology } from './topology.ts';

/** Corridor half-width around the original border, in pixels (≈ 0.012°). */
const CORRIDOR = 140;
/** How far a border's end may move to reach the water, in pixels. */
const END_RADIUS = 90;
/** Water wider than twice this (pixels from the bank) is open water, not a river. */
const RIVER_HALF_WIDTH = 45;
const LAND_COST = 40;
const BANK_COST = 8;
const MAX_CELLS = 9_000_000;

export interface SnapStats {
  candidates: number;
  snapped: number;
  movedNodes: number;
  skippedLarge: number;
}

interface Route {
  path: [number, number][]; // global pixels
  waterFraction: number;
  medianHalfWidth: number;
  length: number;
}

/** Binary min-heap of cell indices keyed by a Float64 cost array. */
class Heap {
  private items: number[] = [];
  private readonly cost: Float64Array;
  constructor(cost: Float64Array) {
    this.cost = cost;
  }
  get size() {
    return this.items.length;
  }
  push(i: number) {
    const a = this.items;
    a.push(i);
    let c = a.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (this.cost[a[p]] <= this.cost[a[c]]) break;
      [a[p], a[c]] = [a[c], a[p]];
      c = p;
    }
  }
  pop(): number {
    const a = this.items;
    const top = a[0];
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      let p = 0;
      for (;;) {
        const l = 2 * p + 1;
        const r = l + 1;
        let m = p;
        if (l < a.length && this.cost[a[l]] < this.cost[a[m]]) m = l;
        if (r < a.length && this.cost[a[r]] < this.cost[a[m]]) m = r;
        if (m === p) break;
        [a[p], a[m]] = [a[m], a[p]];
        p = m;
      }
    }
    return top;
  }
}

function rasterize(seed: Uint8Array, grid: Grid, points: [number, number][]) {
  for (let i = 0; i + 1 < points.length; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[i + 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)));
    for (let s = 0; s <= steps; s++) {
      const idx = grid.index(ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps);
      if (idx >= 0) seed[idx] = 1;
    }
  }
}

function polylineLength(points: [number, number][]) {
  let len = 0;
  for (let i = 1; i < points.length; i++) len += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  return len;
}

/** Douglas-Peucker, then two rounds of Chaikin smoothing (ends kept). */
function tidy(points: [number, number][], tolerance = 1.2): [number, number][] {
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    const [ax, ay] = points[s];
    const [bx, by] = points[e];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let worst = -1;
    let at = -1;
    for (let i = s + 1; i < e; i++) {
      const d = Math.abs((bx - ax) * (ay - points[i][1]) - (ax - points[i][0]) * (by - ay)) / len;
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (worst > tolerance && at > 0) {
      keep[at] = 1;
      stack.push([s, at], [at, e]);
    }
  }
  let out = points.filter((_, i) => keep[i]);
  for (let round = 0; round < 2 && out.length > 2; round++) {
    const next: [number, number][] = [out[0]];
    for (let i = 0; i + 1 < out.length; i++) {
      const [ax, ay] = out[i];
      const [bx, by] = out[i + 1];
      if (i > 0) next.push([0.75 * ax + 0.25 * bx, 0.75 * ay + 0.25 * by]);
      if (i + 1 < out.length - 1) next.push([0.25 * ax + 0.75 * bx, 0.25 * ay + 0.75 * by]);
    }
    next.push(out[out.length - 1]);
    out = next;
  }
  return out;
}

interface Window {
  grid: Grid;
  cost: Float32Array;
  halfWidth: Float32Array;
  corridor: Float32Array;
}

function buildWindow(mask: WaterMask, original: [number, number][]): Window | null {
  const xs = original.map((p) => p[0]);
  const ys = original.map((p) => p[1]);
  const x0 = Math.floor(Math.min(...xs)) - CORRIDOR - 2;
  const y0 = Math.floor(Math.min(...ys)) - CORRIDOR - 2;
  const w = Math.ceil(Math.max(...xs)) + CORRIDOR + 2 - x0;
  const h = Math.ceil(Math.max(...ys)) + CORRIDOR + 2 - y0;
  if (w * h > MAX_CELLS) return null;
  const grid = new Grid(x0, y0, w, h, mask);

  const land = new Uint8Array(w * h);
  for (let i = 0; i < land.length; i++) land[i] = grid.water[i] ? 0 : 1;
  const halfWidth = distanceTransform(land, w, h); // in water: distance to the bank

  const seed = new Uint8Array(w * h);
  rasterize(seed, grid, original);
  const corridor = distanceTransform(seed, w, h);

  const cost = new Float32Array(w * h);
  for (let i = 0; i < cost.length; i++) {
    cost[i] = grid.water[i] ? 1 + BANK_COST / (1 + halfWidth[i]) : LAND_COST;
  }
  return { grid, cost, halfWidth, corridor };
}

/**
 * Cheapest path from near `start` to near `end` (within `radius` pixels of
 * each; 0 = exactly there), staying inside the corridor.
 */
function route(win: Window, start: [number, number], end: [number, number], radius: number): Route | null {
  const { grid, cost, corridor, halfWidth } = win;
  const { w, h } = grid;
  const dist = new Float64Array(w * h).fill(Infinity);
  const prev = new Int32Array(w * h).fill(-1);
  const heap = new Heap(dist);

  const sx = start[0] - grid.x0;
  const sy = start[1] - grid.y0;
  const ex = end[0] - grid.x0;
  const ey = end[1] - grid.y0;
  const r = Math.max(radius, 0.5);
  for (let y = Math.max(0, Math.floor(sy - r)); y <= Math.min(h - 1, Math.ceil(sy + r)); y++) {
    for (let x = Math.max(0, Math.floor(sx - r)); x <= Math.min(w - 1, Math.ceil(sx + r)); x++) {
      const d = Math.hypot(x - sx, y - sy);
      if (d > r) continue;
      const i = y * w + x;
      // Moving an end costs like crossing a bit of bank, so it only moves for water.
      dist[i] = d * 2;
      heap.push(i);
    }
  }

  let best = Infinity;
  let bestCell = -1;
  const steps = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
    [-1, -1, Math.SQRT2],
  ];
  while (heap.size) {
    const i = heap.pop();
    const d = dist[i];
    if (d >= best) break;
    const x = i % w;
    const y = (i - x) / w;
    const toEnd = Math.hypot(x - ex, y - ey);
    if (toEnd <= r) {
      const total = d + toEnd * 2;
      if (total < best) {
        best = total;
        bestCell = i;
      }
    }
    for (const [dx, dy, len] of steps) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (corridor[j] > CORRIDOR) continue;
      const nd = d + len * (cost[i] + cost[j]) * 0.5;
      if (nd < dist[j]) {
        dist[j] = nd;
        prev[j] = i;
        heap.push(j);
      }
    }
  }
  if (bestCell < 0) return null;

  const cells: number[] = [];
  for (let i = bestCell; i >= 0; i = prev[i]) cells.push(i);
  cells.reverse();
  let water = 0;
  const widths: number[] = [];
  for (const i of cells) {
    if (grid.water[i]) {
      water++;
      widths.push(halfWidth[i]);
    }
  }
  widths.sort((a, b) => a - b);
  const path = cells.map((i): [number, number] => [grid.x0 + (i % w), grid.y0 + Math.floor(i / w)]);
  return {
    path,
    waterFraction: water / cells.length,
    medianHalfWidth: widths.length ? widths[widths.length >> 1] : Infinity,
    length: polylineLength(path),
  };
}

/** Share of the original border that runs within `px` of water. */
function nearWater(win: Window, original: [number, number][], px: number): number {
  const { grid } = win;
  const toWater = distanceTransform(grid.water, grid.w, grid.h);
  let near = 0;
  let total = 0;
  for (let i = 0; i + 1 < original.length; i++) {
    const [ax, ay] = original[i];
    const [bx, by] = original[i + 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 4));
    for (let s = 0; s < steps; s++) {
      const idx = grid.index(ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps);
      if (idx < 0) continue;
      total++;
      if (toWater[idx] <= px) near++;
    }
  }
  return total ? near / total : 0;
}

/**
 * Share of water in a band around the new line. A river between banks
 * leaves most of the band dry; a marsh, a bay or the sea do not.
 */
function bandWater(win: Window, path: [number, number][], px = 50): number {
  const { grid } = win;
  const seed = new Uint8Array(grid.w * grid.h);
  rasterize(seed, grid, path);
  const d = distanceTransform(seed, grid.w, grid.h);
  let water = 0;
  let total = 0;
  for (let i = 0; i < d.length; i++) {
    if (d[i] > px) continue;
    total++;
    water += grid.water[i];
  }
  return total ? water / total : 1;
}

/** Mean distance from the original border to the new line, in pixels. */
function deviation(win: Window, original: [number, number][], path: [number, number][]): number {
  const { grid } = win;
  const seed = new Uint8Array(grid.w * grid.h);
  rasterize(seed, grid, path);
  const d = distanceTransform(seed, grid.w, grid.h);
  let sum = 0;
  let n = 0;
  for (let i = 0; i + 1 < original.length; i++) {
    const [ax, ay] = original[i];
    const [bx, by] = original[i + 1];
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 4));
    for (let k = 0; k < steps; k++) {
      const idx = grid.index(ax + ((bx - ax) * k) / steps, ay + ((by - ay) * k) / steps);
      if (idx < 0) continue;
      sum += d[idx];
      n++;
    }
  }
  return n ? sum / n : Infinity;
}

/**
 * A new line is a river border only if it runs mostly on water, the water
 * is narrow (not the sea), the band around it is mostly dry (a channel, not
 * a marsh or a bay), it isn't a big detour and it stays near the original.
 */
function acceptable(win: Window, found: Route, original: [number, number][]): boolean {
  return (
    found.waterFraction >= 0.7 &&
    found.medianHalfWidth <= RIVER_HALF_WIDTH &&
    found.length <= Math.max(1, polylineLength(original)) * 2.8 &&
    bandWater(win, found.path) <= 0.45 &&
    deviation(win, original, found.path) <= 70
  );
}

/** Do two arcs cross anywhere other than at a shared end? */
function arcsCross(a: Coord[], b: Coord[]): boolean {
  const box = (c: Coord[]) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of c) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    return [x0, y0, x1, y1];
  };
  const ba = box(a);
  const bb = box(b);
  if (ba[2] < bb[0] || bb[2] < ba[0] || ba[3] < bb[1] || bb[3] < ba[1]) return false;
  const orient = (p: Coord, q: Coord, r: Coord) =>
    Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  const same = (p: Coord, q: Coord) => p[0] === q[0] && p[1] === q[1];
  for (let i = 0; i + 1 < a.length; i++) {
    for (let j = 0; j + 1 < b.length; j++) {
      const [p1, p2, q1, q2] = [a[i], a[i + 1], b[j], b[j + 1]];
      if (same(p1, q1) || same(p1, q2) || same(p2, q1) || same(p2, q2)) continue;
      const o1 = orient(p1, p2, q1), o2 = orient(p1, p2, q2), o3 = orient(q1, q2, p1), o4 = orient(q1, q2, p2);
      if (o1 * o2 < 0 && o3 * o4 < 0) return true;
    }
  }
  return false;
}

/**
 * Edits the topology in place: river borders follow the water, and the
 * junctions where they meet move into the water with them. Anything that
 * would leave a zone self-intersecting, overlapping a neighbour or much
 * smaller/larger than before is put back as it was.
 */
export function snapToRivers(topology: Topology, mask: WaterMask, log = console.log): SnapStats {
  const stats: SnapStats = { candidates: 0, snapped: 0, movedNodes: 0, skippedLarge: 0 };
  const px = (c: Coord) => toPx(c[0], c[1]);
  const originalArcs = topology.arcs.map((arc) => arc.map((c) => [...c] as Coord));
  const originalNodes = topology.nodes.map((c) => [...c] as Coord);
  const originalAreas = topology.rings.map((ring) => ringArea(ringCoords(topology, ring)));
  const windows = new Map<number, Window>();
  const proposals = new Map<number, [number, number][]>();
  const river = new Set<number>();

  // Pass 1: free ends. Which borders follow a river, and where do their ends want to be?
  topology.arcs.forEach((arc, a) => {
    const original = arc.map(px);
    if (polylineLength(original) < 25) return;
    const win = buildWindow(mask, original);
    if (!win) {
      stats.skippedLarge++;
      return;
    }
    if (nearWater(win, original, 50) < 0.5) return;
    stats.candidates++;
    const found = route(win, original[0], original[original.length - 1], END_RADIUS);
    if (!found || !acceptable(win, found, original)) return;
    river.add(a);
    windows.set(a, win);
    const [n0, n1] = topology.arcEnds[a];
    for (const [node, point] of [
      [n0, found.path[0]],
      [n1, found.path[found.path.length - 1]],
    ] as const) {
      if (!proposals.has(node)) proposals.set(node, []);
      proposals.get(node)!.push(point);
    }
  });

  // Junctions: the average of where their river borders want them.
  const nodePx = topology.nodes.map(px);
  for (const [node, points] of proposals) {
    const x = points.reduce((s, p) => s + p[0], 0) / points.length;
    const y = points.reduce((s, p) => s + p[1], 0) / points.length;
    nodePx[node] = [Math.round(x), Math.round(y)];
    topology.nodes[node] = toLngLat(x, y);
  }

  // Pass 2: fixed ends, so every border meets its neighbours exactly.
  const snapped = new Set<number>();
  topology.arcs.forEach((_, a) => {
    const [n0, n1] = topology.arcEnds[a];
    if (river.has(a)) {
      const original = originalArcs[a].map(px);
      const found = route(windows.get(a)!, nodePx[n0], nodePx[n1], 0);
      if (found && acceptable(windows.get(a)!, found, original)) {
        const coords = tidy(found.path).map(([x, y]) => toLngLat(x, y));
        topology.arcs[a] = coords.map(([lng, lat]) => [Number(lng.toFixed(6)), Number(lat.toFixed(6))]);
        snapped.add(a);
      }
    }
    // Every border, changed or not, ends exactly on its (possibly moved) junctions.
    topology.arcs[a][0] = [...topology.nodes[n0]];
    topology.arcs[a][topology.arcs[a].length - 1] = [...topology.nodes[n1]];
  });

  // Undo, one border at a time, whatever breaks a zone: borders crossing each
  // other (or themselves), or a zone whose area changes too much.
  const nodeMoved = (n: number) =>
    topology.nodes[n][0] !== originalNodes[n][0] || topology.nodes[n][1] !== originalNodes[n][1];
  const fitEnds = (a: number) => {
    const [n0, n1] = topology.arcEnds[a];
    topology.arcs[a][0] = [...topology.nodes[n0]];
    topology.arcs[a][topology.arcs[a].length - 1] = [...topology.nodes[n1]];
  };
  const unsnap = (a: number) => {
    snapped.delete(a);
    topology.arcs[a] = originalArcs[a].map((c) => [...c] as Coord);
    fitEnds(a);
  };
  const resetNode = (n: number) => {
    topology.nodes[n] = [...originalNodes[n]];
    topology.arcEnds.forEach(([n0, n1], a) => {
      if (n0 === n || n1 === n) fitEnds(a);
    });
  };
  /** Fix one problem border: straighten it back, or else put its moved ends back. */
  const undo = (a: number) => {
    if (snapped.has(a)) return unsnap(a);
    const [n0, n1] = topology.arcEnds[a];
    if (nodeMoved(n0)) resetNode(n0);
    if (nodeMoved(n1)) resetNode(n1);
  };
  const touched = (a: number) => snapped.has(a) || topology.arcEnds[a].some(nodeMoved);

  for (let round = 0; round < 60; round++) {
    const culprits = new Set<number>();
    for (let i = 0; i < topology.arcs.length; i++) {
      if (!touched(i)) continue;
      if (arcsCross(topology.arcs[i], topology.arcs[i])) culprits.add(i);
      for (let j = 0; j < topology.arcs.length; j++) {
        if (j === i || (touched(j) && j < i)) continue;
        if (!arcsCross(topology.arcs[i], topology.arcs[j])) continue;
        // Prefer undoing a rerouted border over moving junctions back.
        if (snapped.has(i) || !snapped.has(j)) culprits.add(i);
        else culprits.add(j);
      }
    }
    topology.rings.forEach((ring, r) => {
      const ratio = ringArea(ringCoords(topology, ring)) / (originalAreas[r] || 1);
      if (ratio >= 0.75 && ratio <= 1.33) return;
      for (const { arc } of ring) if (touched(arc)) culprits.add(arc);
    });
    if (culprits.size === 0) break;
    for (const a of culprits) undo(a);
  }
  const broken = topology.rings.filter((ring) => selfIntersects(ringCoords(topology, ring))).length;
  if (broken > 0) log(`Aviso: ${broken} zonas siguen cruzándose consigo mismas.`);

  stats.snapped = snapped.size;
  stats.movedNodes = topology.nodes.filter((c, n) => c[0] !== originalNodes[n][0] || c[1] !== originalNodes[n][1]).length;
  log(
    `Bordes junto al agua: ${stats.candidates}; ajustados al río: ${stats.snapped}; uniones movidas: ${stats.movedNodes}` +
      (stats.skippedLarge ? `; demasiado largos: ${stats.skippedLarge}` : ''),
  );
  return stats;
}

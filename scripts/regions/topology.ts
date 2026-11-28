/*
 * Turns the zone polygons into shared borders ("arcs"), so each border can be
 * corrected once and every zone that uses it (neighbours, and the county or
 * area it belongs to) gets exactly the same line: no gaps, no overlaps.
 */

export type Coord = [number, number];

export interface Topology {
  /** Arc coordinates, node to node. Editing these edits every ring using them. */
  arcs: Coord[][];
  /** Node index at each end of each arc. */
  arcEnds: [number, number][];
  nodes: Coord[];
  /** Per input ring: the arcs that make it up, in order. */
  rings: { arc: number; reversed: boolean }[][];
}

const keyOf = ([lng, lat]: Coord) => `${lng.toFixed(6)},${lat.toFixed(6)}`;

/** Distance from p to segment ab, and where along ab (0..1) it projects. */
function project(p: Coord, a: Coord, b: Coord): { d: number; t: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2;
  const cx = a[0] + Math.max(0, Math.min(1, t)) * dx;
  const cy = a[1] + Math.max(0, Math.min(1, t)) * dy;
  return { d: Math.hypot(p[0] - cx, p[1] - cy), t };
}

/**
 * @param rings outer rings of the zones (closed or not)
 * @param tolerance a vertex closer than this to another ring's edge is
 *   inserted into that edge, so borders drawn with different vertices
 *   become shared too (map degrees)
 */
export function buildTopology(rings: Coord[][], tolerance = 5e-5): Topology {
  // 1. Unique vertices.
  const points: Coord[] = [];
  const index = new Map<string, number>();
  const vertexId = (c: Coord) => {
    const key = keyOf(c);
    let id = index.get(key);
    if (id === undefined) {
      id = points.length;
      points.push([Number(c[0].toFixed(6)), Number(c[1].toFixed(6))]);
      index.set(key, id);
    }
    return id;
  };
  let vrings = rings.map((ring) => {
    const ids = ring.map(vertexId);
    if (ids.length > 1 && ids[0] === ids[ids.length - 1]) ids.pop();
    return ids.filter((id, i) => id !== ids[(i + ids.length - 1) % ids.length]);
  });

  // 2. Noding: put every vertex that lies on an edge into that edge.
  vrings = vrings.map((ring) => {
    const out: number[] = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      out.push(a);
      const pa = points[a];
      const pb = points[b];
      const minX = Math.min(pa[0], pb[0]) - tolerance;
      const maxX = Math.max(pa[0], pb[0]) + tolerance;
      const minY = Math.min(pa[1], pb[1]) - tolerance;
      const maxY = Math.max(pa[1], pb[1]) + tolerance;
      const inserts: { id: number; t: number }[] = [];
      for (let v = 0; v < points.length; v++) {
        if (v === a || v === b) continue;
        const p = points[v];
        if (p[0] < minX || p[0] > maxX || p[1] < minY || p[1] > maxY) continue;
        const { d, t } = project(p, pa, pb);
        if (d <= tolerance && t > 1e-6 && t < 1 - 1e-6) inserts.push({ id: v, t });
      }
      inserts.sort((x, y) => x.t - y.t);
      for (const { id } of inserts) out.push(id);
    }
    return out;
  });

  // 3. Which rings use each (undirected) edge.
  const edgeKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  const users = new Map<string, Set<number>>();
  const neighbours = new Map<number, Set<number>>();
  vrings.forEach((ring, r) => {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const key = edgeKey(a, b);
      if (!users.has(key)) users.set(key, new Set());
      users.get(key)!.add(r);
      if (!neighbours.has(a)) neighbours.set(a, new Set());
      if (!neighbours.has(b)) neighbours.set(b, new Set());
      neighbours.get(a)!.add(b);
      neighbours.get(b)!.add(a);
    }
  });
  const signature = (a: number, b: number) => [...users.get(edgeKey(a, b))!].sort((x, y) => x - y).join(',');

  // 4. Nodes: where borders meet or the set of zones on the border changes.
  const isNode = new Set<number>();
  for (const [v, set] of neighbours) {
    if (set.size !== 2) {
      isNode.add(v);
      continue;
    }
    const [n1, n2] = [...set];
    if (signature(v, n1) !== signature(v, n2)) isNode.add(v);
  }
  for (const ring of vrings) if (!ring.some((v) => isNode.has(v))) isNode.add(ring[0]);

  // 5. Arcs: runs of vertices between nodes, stored once.
  const arcs: number[][] = [];
  const arcIndex = new Map<string, number>();
  const ringArcs = vrings.map((ring) => {
    const start = ring.findIndex((v) => isNode.has(v));
    const rotated = [...ring.slice(start), ...ring.slice(0, start), ring[start]];
    const parts: { arc: number; reversed: boolean }[] = [];
    let current = [rotated[0]];
    for (let i = 1; i < rotated.length; i++) {
      current.push(rotated[i]);
      if (isNode.has(rotated[i])) {
        const forward = current.join(' ');
        const backward = [...current].reverse().join(' ');
        let id = arcIndex.get(forward);
        let reversed = false;
        if (id === undefined) {
          id = arcIndex.get(backward);
          reversed = id !== undefined;
        }
        if (id === undefined) {
          id = arcs.length;
          arcs.push(current);
          arcIndex.set(forward, id);
        }
        parts.push({ arc: id, reversed });
        current = [rotated[i]];
      }
    }
    return parts;
  });

  const nodeIds = [...isNode];
  const nodeIndex = new Map(nodeIds.map((v, i) => [v, i]));
  return {
    arcs: arcs.map((arc) => arc.map((v) => [...points[v]] as Coord)),
    arcEnds: arcs.map((arc) => [nodeIndex.get(arc[0])!, nodeIndex.get(arc[arc.length - 1])!]),
    nodes: nodeIds.map((v) => [...points[v]] as Coord),
    rings: ringArcs,
  };
}

/** Closed ring coordinates from arcs. */
export function ringCoords(topology: Topology, ring: { arc: number; reversed: boolean }[]): Coord[] {
  const out: Coord[] = [];
  for (const { arc, reversed } of ring) {
    const coords = reversed ? [...topology.arcs[arc]].reverse() : topology.arcs[arc];
    for (let i = out.length === 0 ? 0 : 1; i < coords.length; i++) out.push(coords[i]);
  }
  if (out.length > 0) {
    const [a, b] = [out[0], out[out.length - 1]];
    if (a[0] !== b[0] || a[1] !== b[1]) out.push([a[0], a[1]]);
  }
  return out;
}

/** Shoelace area (map degrees², planar). */
export function ringArea(ring: Coord[]): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  }
  return Math.abs(sum / 2);
}

function segmentsCross(a: Coord, b: Coord, c: Coord, d: Coord): boolean {
  const orient = (p: Coord, q: Coord, r: Coord) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  return o1 !== o2 && o3 !== o4 && o1 !== 0 && o2 !== 0 && o3 !== 0 && o4 !== 0;
}

/** True if any two non-adjacent edges of the ring cross. */
export function selfIntersects(ring: Coord[]): boolean {
  const n = ring.length - 1;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsCross(ring[i], ring[i + 1], ring[j], ring[j + 1])) return true;
    }
  }
  return false;
}

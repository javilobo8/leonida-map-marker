/*
 * Sorting, grouping and quick filters for the easter egg list. Pure
 * functions, no React or DOM: query.ts wires them to the stores, and
 * listing.test.ts runs them under `node --test`.
 */
import type { EasterEgg, EggLocation } from './types.ts';

export type EggSort = 'pending' | 'discovered' | 'discoveredOld' | 'added' | 'zone' | 'title';
export const EGG_SORTS: readonly EggSort[] = ['pending', 'discovered', 'discoveredOld', 'added', 'zone', 'title'];

/** Quick filters that can be combined (all must pass). */
export type EggToggle = 'new' | 'inView' | 'exact' | 'noReqs' | 'confirmed';
export const EGG_TOGGLES: readonly EggToggle[] = ['new', 'inView', 'exact', 'noReqs', 'confirmed'];

export interface Bounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface ListContext {
  isFound: (egg: EasterEgg) => boolean;
  label: (egg: EasterEgg) => string;
  compare: (a: string, b: string) => number;
}

export type EggGroup =
  | { kind: 'all'; key: string; eggs: EasterEgg[] }
  | { kind: 'day' | 'month'; key: string; time: number; eggs: EasterEgg[] }
  | { kind: 'unknown'; key: string; eggs: EasterEgg[] }
  | { kind: 'zone'; key: string; area: string; county: string | null; eggs: EasterEgg[] }
  | { kind: 'nozone'; key: string; eggs: EasterEgg[] };

const statusOrder = { confirmed: 0, unconfirmed: 1, debunked: 2 } as const;

/** "Key Lento" (in Mariana County), the second level of the area path. */
function zoneOf(egg: EasterEgg): { area: string; county: string | null } | null {
  if (egg.area.length === 0) return null;
  return egg.area.length > 1 ? { area: egg.area[1], county: egg.area[0] } : { area: egg.area[0], county: null };
}

/** The date a date sort orders by: when it was first reported, or added to the guide. */
export function dateOf(egg: EasterEgg, sort: EggSort): number | null {
  return sort === 'added' ? egg.firstSeenAt : egg.discoveredAt;
}

export function sortEggs(eggs: readonly EasterEgg[], sort: EggSort, ctx: ListContext): EasterEgg[] {
  const byLabel = (a: EasterEgg, b: EasterEgg) => ctx.compare(ctx.label(a), ctx.label(b));
  const pendingFirst = (a: EasterEgg, b: EasterEgg) => Number(ctx.isFound(a)) - Number(ctx.isFound(b));
  const byDate = (direction: 1 | -1) => (a: EasterEgg, b: EasterEgg) => {
    const x = dateOf(a, sort);
    const y = dateOf(b, sort);
    // Undated eggs always go last, whichever way the dates run.
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return (x - y) * direction;
  };

  const compare: Record<EggSort, (a: EasterEgg, b: EasterEgg) => number> = {
    pending: (a, b) => pendingFirst(a, b) || statusOrder[a.status] - statusOrder[b.status] || byLabel(a, b),
    discovered: (a, b) => byDate(-1)(a, b) || byLabel(a, b),
    discoveredOld: (a, b) => byDate(1)(a, b) || byLabel(a, b),
    added: (a, b) => byDate(-1)(a, b) || byLabel(a, b),
    zone: (a, b) => {
      const x = zoneOf(a);
      const y = zoneOf(b);
      if (!x || !y) return x === y ? pendingFirst(a, b) || byLabel(a, b) : x ? -1 : 1;
      return ctx.compare(x.area, y.area) || pendingFirst(a, b) || byLabel(a, b);
    },
    title: byLabel,
  };
  return [...eggs].sort(compare[sort]);
}

/** Within this many days of the newest date, groups are days; further back, months. */
const DAY_GROUPS_SPAN = 45 * 86_400_000;

const localDay = (time: number) => {
  const d = new Date(time);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};
const localMonth = (time: number) => {
  const d = new Date(time);
  return `${d.getFullYear()}-${d.getMonth() + 1}`;
};

/** Splits an already sorted list into headed sections (one section when the sort has none). */
export function groupEggs(sorted: readonly EasterEgg[], sort: EggSort): EggGroup[] {
  if (sort === 'pending' || sort === 'title') return [{ kind: 'all', key: 'all', eggs: [...sorted] }];
  const groups: EggGroup[] = [];
  const push = (group: EggGroup, egg: EasterEgg) => {
    const last = groups.at(-1);
    if (last && last.key === group.key) last.eggs.push(egg);
    else groups.push({ ...group, eggs: [egg] });
  };

  if (sort === 'zone') {
    for (const egg of sorted) {
      const zone = zoneOf(egg);
      if (zone) push({ kind: 'zone', key: `zone:${zone.area}`, ...zone, eggs: [] }, egg);
      else push({ kind: 'nozone', key: 'nozone', eggs: [] }, egg);
    }
    return groups;
  }

  const dates = sorted.map((egg) => dateOf(egg, sort)).filter((time): time is number => time !== null);
  const newest = dates.length ? Math.max(...dates) : 0;
  for (const egg of sorted) {
    const time = dateOf(egg, sort);
    if (time === null) push({ kind: 'unknown', key: 'unknown', eggs: [] }, egg);
    else if (newest - time <= DAY_GROUPS_SPAN) push({ kind: 'day', key: `day:${localDay(time)}`, time, eggs: [] }, egg);
    else push({ kind: 'month', key: `month:${localMonth(time)}`, time, eggs: [] }, egg);
  }
  return groups;
}

/**
 * Is an egg in view? A point must be inside the box. A zone counts when its
 * centre is in view, or when the view sits inside the zone (zoomed in on
 * part of it); a big zone that only clips an edge of the view doesn't.
 */
export function inBounds(location: EggLocation, box: Bounds): boolean {
  const inside = (lng: number, lat: number) => lng >= box.west && lng <= box.east && lat >= box.south && lat <= box.north;
  if (inside(location.lng, location.lat)) return true;
  if (location.precision === 'exact' || location.radius === 0) return false;
  const centreLng = (box.west + box.east) / 2;
  const centreLat = (box.south + box.north) / 2;
  return Math.hypot(location.lng - centreLng, location.lat - centreLat) <= location.radius;
}

export interface ToggleOptions {
  toggles: ReadonlySet<EggToggle>;
  /** Eggs added after this are new to the viewer; null on a first visit. */
  newSince: number | null;
  /** Part of the map in view; null until the map reports it. */
  bounds: Bounds | null;
}

export function isNewEgg(egg: EasterEgg, newSince: number | null): boolean {
  return newSince !== null && egg.firstSeenAt > newSince;
}

export function passesToggles(egg: EasterEgg, { toggles, newSince, bounds }: ToggleOptions): boolean {
  if (toggles.has('new') && !isNewEgg(egg, newSince)) return false;
  if (toggles.has('exact') && egg.location?.precision !== 'exact') return false;
  if (toggles.has('noReqs') && egg.requirements.length > 0) return false;
  if (toggles.has('confirmed') && egg.status !== 'confirmed') return false;
  if (toggles.has('inView')) {
    if (!egg.location) return false;
    if (bounds && !inBounds(egg.location, bounds)) return false;
  }
  return true;
}

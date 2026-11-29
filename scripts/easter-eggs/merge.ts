/*
 * Turns the model's records into dataset entries and merges them into the
 * existing dataset. Never deletes an egg and never changes an id, so the
 * user's progress (stored by id) survives every update.
 */
import { sanitizeEgg } from '../../src/eggs/schema.ts';
import type { EasterEgg, EasterEggsDocument, EggLocation, EggSource } from '../../src/eggs/types.ts';
import { MAX_RUNS, MAX_SOURCES } from '../../src/eggs/types.ts';
import type { Places } from './places.ts';

export interface ModelEgg {
  existingId: string | null;
  key: string;
  status: string;
  region: string;
  placeId: string | null;
  label: unknown;
  start: unknown;
  requirements: unknown;
  name: unknown;
  summary: unknown;
  steps: unknown;
  reward: unknown;
  notes: unknown;
  sources: unknown;
}

export interface MergeResult {
  doc: EasterEggsDocument;
  added: EasterEgg[];
  updated: EasterEgg[];
  skipped: number;
}

const slug = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

const normalizeName = (value: string) => slug(value).replace(/-/g, '');

/**
 * A named place gives an exact pin, but only if it is plausibly where the
 * sources say: inside or near the region the model picked (MapGenie files
 * places near a border under either side). Otherwise the region's area.
 */
function resolveLocation(record: ModelEgg, places: Places | null): { area: string[]; location: EggLocation | null } {
  if (!places) return { area: [], location: null };
  const region = places.regions.find((r) => r.name === record.region);
  const place = record.placeId ? places.places.find((p) => p.id === record.placeId) : undefined;
  if (place) {
    const placeRegion = places.regions.find((r) => r.name === place.region);
    const near =
      !region ||
      Math.hypot(place.lat - region.lat, place.lng - region.lng) <= region.radius * 2 + 0.01 ||
      Boolean(placeRegion && (placeRegion.path.includes(region.name) || region.path.includes(placeRegion.name)));
    if (near) {
      return {
        area: region?.path ?? placeRegion?.path ?? [],
        location: { lat: place.lat, lng: place.lng, precision: 'exact', radius: 0 },
      };
    }
  }
  if (region) {
    return { area: region.path, location: { lat: region.lat, lng: region.lng, precision: 'area', radius: region.radius } };
  }
  return { area: [], location: null };
}

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

/** Same egg under a slightly different name ("The X" vs "X (Y)")? */
function sameName(a: string, b: string): boolean {
  const x = normalizeName(a);
  const y = normalizeName(b);
  return Boolean(x && y) && (x === y || x.includes(y) || y.includes(x));
}

function mergeSources(next: EggSource[], previous: EggSource[]): EggSource[] {
  const seen = new Set<string>();
  const out: EggSource[] = [];
  for (const source of [...next, ...previous]) {
    if (seen.has(source.url)) continue;
    seen.add(source.url);
    out.push(source);
  }
  return out.slice(0, MAX_SOURCES);
}

/** Content without bookkeeping, to tell whether an update changed anything. */
function content(egg: EasterEgg): string {
  const { firstSeenAt: _first, updatedAt: _updated, ...rest } = egg;
  return JSON.stringify(rest);
}

export function mergeEggs(
  current: EasterEggsDocument,
  records: ModelEgg[],
  places: Places | null,
  run: { model: string; durationMs: number; focus?: string },
  now = Date.now(),
): MergeResult {
  const eggs = current.eggs.map((egg) => ({ ...egg }));
  // Ids of merged duplicates point at the egg they were merged into.
  const byId = new Map(eggs.flatMap((egg) => [egg.id, ...egg.aliases].map((id) => [id, egg] as const)));
  const byName = new Map(eggs.map((egg) => [normalizeName(egg.name.en), egg]));
  const added: EasterEgg[] = [];
  const updated: EasterEgg[] = [];
  const touched = new Set<string>();
  let skipped = 0;

  for (const record of records) {
    const nameEn =
      record.name && typeof record.name === 'object' ? String((record.name as { en?: unknown }).en ?? '') : '';
    // An explicit id wins. A key that happens to equal an existing id only
    // counts when the names agree too, so a new egg never overwrites another.
    let target = record.existingId ? byId.get(record.existingId) : undefined;
    if (!target) {
      const byKey = byId.get(slug(record.key));
      if (byKey && nameEn && sameName(byKey.name.en, nameEn)) target = byKey;
    }
    if (!target && nameEn) target = byName.get(normalizeName(nameEn));

    if (target && touched.has(target.id)) {
      skipped++; // the model returned the same egg twice: keep the first
      continue;
    }

    let id = target?.id;
    if (!id) {
      const base = slug(record.key) || slug(nameEn) || 'easter-egg';
      id = base;
      for (let n = 2; byId.has(id); n++) id = `${base}-${n}`;
    }

    const { area, location } = resolveLocation(record, places);
    const egg = sanitizeEgg(
      {
        ...record,
        id,
        area,
        location,
        firstSeenAt: target?.firstSeenAt ?? now,
        updatedAt: now,
      },
      now,
    );
    if (!egg || egg.sources.length === 0) {
      skipped++;
      continue;
    }

    touched.add(id);
    if (target) {
      // A worse location must not replace a better one from an earlier run.
      const rank = (location: EggLocation | null) => (!location ? 0 : location.precision === 'area' ? 1 : 2);
      const last = (area: string[]) => area.at(-1) ?? '';
      const sameSpot = egg.area.length === 0 || target.area.includes(last(egg.area)) || egg.area.includes(last(target.area));
      if (rank(target.location) > rank(egg.location) && sameSpot) {
        egg.location = target.location;
        egg.area = target.area;
      }
      egg.sources = mergeSources(egg.sources, target.sources);
      egg.aliases = target.aliases;
      // Worked out from the sources' pages by dates.ts, never by the model.
      egg.discoveredAt = target.discoveredAt;
    }
    // "Confirmed" needs two different sites, whatever the model says.
    if (egg.status === 'confirmed' && new Set(egg.sources.map((source) => hostOf(source.url))).size < 2) {
      egg.status = 'unconfirmed';
    }
    if (target) {
      if (content(egg) === content(target)) continue;
      Object.assign(target, egg);
      updated.push(target);
    } else {
      eggs.push(egg);
      byId.set(id, egg);
      byName.set(normalizeName(egg.name.en), egg);
      added.push(egg);
    }
  }

  const doc: EasterEggsDocument = {
    version: 1,
    updatedAt: now,
    eggs,
    runs: [
      {
        at: now,
        added: added.length,
        updated: updated.length,
        model: run.model,
        durationMs: run.durationMs,
        ...(run.focus ? { focus: run.focus } : {}),
      },
      ...current.runs,
    ].slice(0, MAX_RUNS),
  };
  return { doc, added, updated, skipped };
}

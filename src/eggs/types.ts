/*
 * Easter eggs found by the research tool (`npm run eggs:update`).
 *
 * Every egg is split in two halves:
 *   - spoiler-free: `label`, `start`, `requirements`, `region`, `location`.
 *     Enough to go there and begin, without knowing what will happen.
 *   - spoilers: `name`, `summary`, `steps`, `reward`, `notes`. Only shown
 *     after the user asks for them.
 *
 * The dataset lives in `public/easter-eggs.json`; the user's own progress
 * (found / revealed) is stored separately, keyed by egg id.
 */

export interface Localized {
  es: string;
  en: string;
}

/**
 * confirmed: several independent sources, or one with clear video/screens.
 * unconfirmed: a single source, or sources that disagree.
 * debunked: shown to be fake or pre-release speculation; hidden by default.
 */
export type EggStatus = 'confirmed' | 'unconfirmed' | 'debunked';

export const EGG_STATUSES: readonly EggStatus[] = ['confirmed', 'unconfirmed', 'debunked'];

export type RequirementKind = 'time' | 'weather' | 'story' | 'character' | 'item' | 'other';

export const REQUIREMENT_KINDS: readonly RequirementKind[] = [
  'time',
  'weather',
  'story',
  'character',
  'item',
  'other',
];

export interface EggRequirement {
  kind: RequirementKind;
  text: Localized;
}

export interface EggSource {
  url: string;
  title: string;
  /** Publisher or site name, e.g. "GameSpot". */
  site: string;
}

/**
 * Where to put the egg on the map, resolved by the update script from a
 * known place (exact) or from the region it is in (area, a circle).
 * Coordinates are in the map's own lat/lng space.
 */
export interface EggLocation {
  lat: number;
  lng: number;
  precision: 'exact' | 'area';
  /** Circle radius in map degrees for `area`; 0 for `exact`. */
  radius: number;
}

export interface EasterEgg {
  /** Stable slug, never reused. */
  id: string;
  status: EggStatus;
  /** Region path from county down, e.g. ["Vice-Dale County", "Vice City", "Downtown"]. */
  area: string[];
  location: EggLocation | null;

  label: Localized;
  start: Localized;
  requirements: EggRequirement[];

  name: Localized;
  summary: Localized;
  steps: Localized[];
  reward: Localized | null;
  notes: Localized | null;

  sources: EggSource[];
  /** Ids of duplicates merged into this egg; progress saved under them still counts. */
  aliases: string[];
  /**
   * When it was first reported publicly: the earliest publication date among
   * its sources that write about it specifically (see
   * scripts/easter-eggs/dates.ts). null when no source gives a usable date.
   */
  discoveredAt: number | null;
  /** When the research tool added it to this guide. */
  firstSeenAt: number;
  updatedAt: number;
}

/** Nothing about GTA VI was public before its first trailer (December 2023). */
export const EARLIEST_DISCOVERY = Date.UTC(2023, 11, 1);

export interface EggRun {
  at: number;
  added: number;
  updated: number;
  model: string;
  durationMs: number;
  /** Theme the run dug into (`--focus`), if any. */
  focus?: string;
}

export interface EasterEggsDocument {
  version: 1;
  updatedAt: number;
  eggs: EasterEgg[];
  /** Most recent first, capped. */
  runs: EggRun[];
}

export const TEXT_MAX = 2000;
export const MAX_STEPS = 20;
export const MAX_SOURCES = 12;
export const MAX_RUNS = 30;

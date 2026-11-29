/*
 * Validation for the easter eggs dataset, shared by the browser and the
 * update script. No DOM or Node APIs in here.
 */
import {
  EARLIEST_DISCOVERY,
  EGG_STATUSES,
  MAX_RUNS,
  MAX_SOURCES,
  MAX_STEPS,
  REQUIREMENT_KINDS,
  TEXT_MAX,
  type EasterEgg,
  type EasterEggsDocument,
  type EggLocation,
  type EggRequirement,
  type EggRun,
  type EggSource,
  type EggStatus,
  type Localized,
  type RequirementKind,
} from './types.ts';

type Raw = Record<string, unknown>;

const isObject = (value: unknown): value is Raw => Boolean(value) && typeof value === 'object';
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function text(value: unknown, max = TEXT_MAX): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** Both languages, falling back to the other one when a side is missing. */
export function sanitizeLocalized(value: unknown, max = TEXT_MAX): Localized | null {
  if (!isObject(value)) return null;
  const es = text(value.es, max);
  const en = text(value.en, max);
  if (!es && !en) return null;
  return { es: es || en, en: en || es };
}

export function sanitizeUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

function sanitizeSources(value: unknown): EggSource[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: EggSource[] = [];
  for (const item of value) {
    if (!isObject(item)) continue;
    const url = sanitizeUrl(item.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    let site = text(item.site, 80);
    if (!site) site = new URL(url).hostname.replace(/^www\./, '');
    out.push({ url, title: text(item.title, 200) || site, site });
    if (out.length >= MAX_SOURCES) break;
  }
  return out;
}

function sanitizeRequirements(value: unknown): EggRequirement[] {
  if (!Array.isArray(value)) return [];
  const out: EggRequirement[] = [];
  for (const item of value) {
    if (!isObject(item)) continue;
    const kind = REQUIREMENT_KINDS.includes(item.kind as RequirementKind) ? (item.kind as RequirementKind) : 'other';
    const label = sanitizeLocalized(item.text, 300);
    if (label) out.push({ kind, text: label });
    if (out.length >= 10) break;
  }
  return out;
}

/** A plausible "first reported" date: after the first trailer, not in the future. */
export function sanitizeDiscoveredAt(value: unknown, now = Date.now()): number | null {
  if (!isNumber(value)) return null;
  return value >= EARLIEST_DISCOVERY && value <= now + 86_400_000 ? value : null;
}

function sanitizeLocation(value: unknown): EggLocation | null {
  if (!isObject(value) || !isNumber(value.lat) || !isNumber(value.lng)) return null;
  if (Math.abs(value.lat) > 85 || Math.abs(value.lng) > 180) return null;
  const precision = value.precision === 'exact' ? 'exact' : 'area';
  const radius = precision === 'area' && isNumber(value.radius) ? Math.min(Math.max(value.radius, 0), 1) : 0;
  return { lat: value.lat, lng: value.lng, precision, radius };
}

export function sanitizeEgg(value: unknown, now = Date.now()): EasterEgg | null {
  if (!isObject(value)) return null;
  const id = text(value.id, 80);
  const label = sanitizeLocalized(value.label, 160);
  const name = sanitizeLocalized(value.name, 160);
  const start = sanitizeLocalized(value.start);
  const summary = sanitizeLocalized(value.summary);
  if (!id || !label || !name || !start || !summary) return null;

  const steps = Array.isArray(value.steps)
    ? value.steps.map((step) => sanitizeLocalized(step)).filter((step): step is Localized => step !== null)
    : [];
  const firstSeenAt = isNumber(value.firstSeenAt) ? value.firstSeenAt : now;

  return {
    id,
    status: EGG_STATUSES.includes(value.status as EggStatus) ? (value.status as EggStatus) : 'unconfirmed',
    area: Array.isArray(value.area) ? value.area.map((part) => text(part, 80)).filter(Boolean).slice(0, 4) : [],
    location: sanitizeLocation(value.location),
    label,
    start,
    requirements: sanitizeRequirements(value.requirements),
    name,
    summary,
    steps: steps.slice(0, MAX_STEPS),
    reward: sanitizeLocalized(value.reward),
    notes: sanitizeLocalized(value.notes),
    sources: sanitizeSources(value.sources),
    aliases: Array.isArray(value.aliases)
      ? value.aliases.map((alias) => text(alias, 80)).filter((alias) => alias && alias !== id).slice(0, 10)
      : [],
    discoveredAt: sanitizeDiscoveredAt(value.discoveredAt, now),
    firstSeenAt,
    updatedAt: isNumber(value.updatedAt) ? value.updatedAt : firstSeenAt,
  };
}

function sanitizeRuns(value: unknown): EggRun[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isObject)
    .filter((run) => isNumber(run.at))
    .map((run) => ({
      at: run.at as number,
      added: isNumber(run.added) ? run.added : 0,
      updated: isNumber(run.updated) ? run.updated : 0,
      model: text(run.model, 80),
      durationMs: isNumber(run.durationMs) ? run.durationMs : 0,
      ...(typeof run.focus === 'string' && run.focus ? { focus: text(run.focus, 400) } : {}),
    }))
    .slice(0, MAX_RUNS);
}

export function emptyEggsDocument(): EasterEggsDocument {
  return { version: 1, updatedAt: 0, eggs: [], runs: [] };
}

/** Returns null when the input is not an easter eggs document at all. */
export function parseEggsDocument(input: unknown): EasterEggsDocument | null {
  if (!isObject(input) || !Array.isArray(input.eggs)) return null;
  const seen = new Set<string>();
  const eggs: EasterEgg[] = [];
  for (const item of input.eggs) {
    const egg = sanitizeEgg(item);
    if (!egg || seen.has(egg.id)) continue;
    seen.add(egg.id);
    eggs.push(egg);
  }
  return {
    version: 1,
    updatedAt: isNumber(input.updatedAt) ? input.updatedAt : 0,
    eggs,
    runs: sanitizeRuns(input.runs),
  };
}

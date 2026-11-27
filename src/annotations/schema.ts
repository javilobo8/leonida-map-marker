/*
 * Validation shared by the browser and the dev-server API. No DOM or Node
 * APIs in here: it is imported from both sides.
 */
import {
  CATEGORIES,
  DEFAULT_CATEGORY,
  DESCRIPTION_MAX,
  TITLE_MAX,
  type Annotation,
  type AnnotationsDocument,
  type CategoryId,
  type EggProgress,
} from './types.ts';

const CATEGORY_IDS = new Set<string>(CATEGORIES.map((c) => c.id));

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function toTimestamp(value: unknown, fallback: number): number {
  return isFiniteNumber(value) && value > 0 ? value : fallback;
}

/** Returns a clean annotation, or null if the input can't be one. */
export function sanitizeAnnotation(input: unknown, now = Date.now()): Annotation | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Record<string, unknown>;

  const id = typeof raw.id === 'string' ? raw.id.trim().slice(0, 64) : '';
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, TITLE_MAX) : '';
  if (!id || !title) return null;
  if (!isFiniteNumber(raw.lat) || !isFiniteNumber(raw.lng)) return null;
  if (Math.abs(raw.lat) > 85 || Math.abs(raw.lng) > 180) return null;

  const category: CategoryId =
    typeof raw.category === 'string' && CATEGORY_IDS.has(raw.category)
      ? (raw.category as CategoryId)
      : DEFAULT_CATEGORY;
  const completed = raw.completed === true;
  const createdAt = toTimestamp(raw.createdAt, now);

  return {
    id,
    lat: raw.lat,
    lng: raw.lng,
    title,
    description: typeof raw.description === 'string' ? raw.description.slice(0, DESCRIPTION_MAX) : '',
    category,
    completed,
    createdAt,
    updatedAt: toTimestamp(raw.updatedAt, createdAt),
    completedAt: completed ? toTimestamp(raw.completedAt, createdAt) : null,
  };
}

/** Drops invalid entries and duplicate ids (first one wins). */
export function sanitizeAnnotations(input: unknown): Annotation[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: Annotation[] = [];
  for (const item of input) {
    const annotation = sanitizeAnnotation(item);
    if (!annotation || seen.has(annotation.id)) continue;
    seen.add(annotation.id);
    out.push(annotation);
  }
  return out;
}

/** Found easter eggs, by id. Anything malformed is dropped. */
export function sanitizeEggProgress(input: unknown): Record<string, EggProgress> {
  const out: Record<string, EggProgress> = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  for (const [id, value] of Object.entries(input as Record<string, unknown>)) {
    if (!id || id.length > 80 || !value || typeof value !== 'object') continue;
    const foundAt = (value as Record<string, unknown>).foundAt;
    if (isFiniteNumber(foundAt) && foundAt > 0) out[id] = { foundAt };
  }
  return out;
}

/**
 * Accepts the document format, or a bare array (hand-written or older
 * exports). Returns null when the input is not recognisable at all.
 */
export function parseDocument(input: unknown): AnnotationsDocument | null {
  if (Array.isArray(input)) {
    return { version: 1, updatedAt: 0, annotations: sanitizeAnnotations(input), eggs: {} };
  }
  if (!input || typeof input !== 'object') return null;
  const raw = input as Record<string, unknown>;
  if (!Array.isArray(raw.annotations)) return null;
  return {
    version: 1,
    updatedAt: isFiniteNumber(raw.updatedAt) ? raw.updatedAt : 0,
    annotations: sanitizeAnnotations(raw.annotations),
    eggs: sanitizeEggProgress(raw.eggs),
  };
}

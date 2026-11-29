#!/usr/bin/env node
/*
 * Works out when each easter egg was first reported publicly, from the
 * publication dates of its sources' pages. Deterministic and free: no model,
 * just the dates the pages declare about themselves.
 *
 *   npm run eggs:dates              # fetch pages not seen yet, update dates
 *   npm run eggs:dates -- --refetch # fetch every page again
 *   npm run eggs:dates -- --reset   # recompute from scratch (dates may move later)
 *
 * `npm run eggs:update` runs it after saving, so new eggs get a date too.
 *
 * A page only dates an egg when it is about that egg:
 *   - not a hub page (HUB_PAGES), and cited by at most two eggs: a page that
 *     lists many eggs was usually written before most of them were found;
 *   - not reworked long after publishing (modified more than a week later),
 *     because the egg may have been added in that update.
 * The egg takes the earliest such date. A known date only moves earlier
 * (an earlier article turns up), so dates don't jump around between runs.
 *
 * Page dates are cached in data/easter-eggs/source-dates.json (local only).
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { parseEggsDocument, sanitizeDiscoveredAt } from '../../src/eggs/schema.ts';
import type { EasterEggsDocument } from '../../src/eggs/types.ts';
import { HUB_PAGES } from './sources.ts';

const DAY = 86_400_000;
/** A page reworked later than this after publishing no longer dates its content. */
const MAX_REWORK_MS = 7 * DAY;
/** Pages cited by more eggs than this are lists, whatever they look like. */
const MAX_EGGS_PER_PAGE = 2;
/** Pages that failed are tried again after this long. */
const RETRY_FAILED_MS = DAY;
const FETCH_TIMEOUT_MS = 15_000;
const MAX_HTML = 800_000;
const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

export interface PageDates {
  published: number | null;
  modified: number | null;
}

interface CachedPage extends PageDates {
  /** HTTP status of the last fetch; 0 when there was no answer. */
  status: number;
  checkedAt: number;
}

type Cache = Record<string, CachedPage>;

/* ---------------- reading a page's own dates ---------------- */

const PUBLISHED_META = [
  'article:published_time',
  'og:published_time',
  'datepublished',
  'parsely-pub-date',
  'sailthru.date',
  'publish-date',
  'publish_date',
  'pubdate',
  'dc.date.issued',
];
const MODIFIED_META = ['article:modified_time', 'og:updated_time', 'datemodified'];

function toTime(value: unknown, now: number): number | null {
  if (typeof value !== 'string' || !/\d{4}/.test(value)) return null;
  const time = Date.parse(value.trim());
  return Number.isFinite(time) ? sanitizeDiscoveredAt(time, now) : null;
}

function metaTags(html: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const key = /\b(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
    const content = /\bcontent\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1];
    if (key && content && !out.has(key)) out.set(key, content);
  }
  return out;
}

/** datePublished / dateModified anywhere in the page's JSON-LD blocks. */
function jsonLdDates(html: string): { published: string[]; modified: string[] } {
  const published: string[] = [];
  const modified: string[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === 'object') {
      const record = node as Record<string, unknown>;
      if (typeof record.datePublished === 'string') published.push(record.datePublished);
      if (typeof record.dateModified === 'string') modified.push(record.dateModified);
      for (const value of Object.values(record)) if (value && typeof value === 'object') walk(value);
    }
  };
  for (const [, body] of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      walk(JSON.parse(body));
    } catch {
      /* broken JSON-LD: the meta tags may still have it */
    }
  }
  return { published, modified };
}

/**
 * The publication and last-modified dates a page declares (meta tags,
 * JSON-LD, or a <time> marked as the publication date). A bare <time> is
 * ignored: it may belong to a comment or a sidebar.
 */
export function extractPageDates(html: string, now = Date.now()): PageDates {
  const meta = metaTags(html);
  const ld = jsonLdDates(html);
  const first = (values: (string | undefined)[]) => {
    for (const value of values) {
      const time = toTime(value, now);
      if (time !== null) return time;
    }
    return null;
  };
  const timeTag = [...html.matchAll(/<time\b[^>]*>/gi)]
    .map(([tag]) => tag)
    .find((tag) => /itemprop\s*=\s*["']datePublished["']|\bpubdate\b|class\s*=\s*["'][^"']*\b(?:published|entry-date|post-date)\b/i.test(tag));
  const timeValue = timeTag ? /\bdatetime\s*=\s*["']([^"']+)["']/i.exec(timeTag)?.[1] : undefined;

  const published = first([...PUBLISHED_META.map((key) => meta.get(key)), ...ld.published, timeValue]);
  const modified = first([...MODIFIED_META.map((key) => meta.get(key)), ...ld.modified]);
  return { published, modified: modified !== null && published !== null && modified < published ? null : modified };
}

/** The date a page's content can be trusted to be from, if any. */
export function usableDate(page: PageDates): number | null {
  if (page.published === null) return null;
  if (page.modified !== null && page.modified - page.published > MAX_REWORK_MS) return null;
  return page.published;
}

/* ---------------- dating the eggs ---------------- */

/** New `discoveredAt` per egg id. */
export function computeDiscoveredAt(
  doc: EasterEggsDocument,
  pages: ReadonlyMap<string, PageDates>,
  hubs: ReadonlySet<string>,
  { reset = false } = {},
): Map<string, number | null> {
  const citedBy = new Map<string, number>();
  for (const egg of doc.eggs) {
    for (const url of new Set(egg.sources.map((source) => source.url))) citedBy.set(url, (citedBy.get(url) ?? 0) + 1);
  }
  const out = new Map<string, number | null>();
  for (const egg of doc.eggs) {
    let best: number | null = null;
    for (const { url } of egg.sources) {
      if (hubs.has(url) || (citedBy.get(url) ?? 0) > MAX_EGGS_PER_PAGE) continue;
      const page = pages.get(url);
      const time = page ? usableDate(page) : null;
      if (time !== null && (best === null || time < best)) best = time;
    }
    const previous = reset ? null : egg.discoveredAt;
    out.set(egg.id, previous === null ? best : best === null ? previous : Math.min(previous, best));
  }
  return out;
}

/* ---------------- fetching and caching ---------------- */

async function fetchPage(url: string, now: number): Promise<CachedPage> {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return { status: res.status, published: null, modified: null, checkedAt: now };
    const html = (await res.text()).slice(0, MAX_HTML);
    return { status: res.status, ...extractPageDates(html, now), checkedAt: now };
  } catch {
    return { status: 0, published: null, modified: null, checkedAt: now };
  }
}

async function readCache(file: string): Promise<Cache> {
  try {
    const raw = JSON.parse(await readFile(file, 'utf8')) as Cache;
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

export interface DateRefresh {
  doc: EasterEggsDocument;
  /** Eggs whose date changed. */
  changed: number;
  dated: number;
  fetched: number;
}

/**
 * Fetches the pages it has no date for yet and sets every egg's
 * `discoveredAt`. Only the document's `updatedAt` moves when something
 * changed (so open tabs reload); the eggs' own `updatedAt` stays, since
 * their information didn't change.
 */
export async function refreshDiscoveryDates(
  doc: EasterEggsDocument,
  { workDir, reset = false, refetch = false, now = Date.now() }: { workDir: string; reset?: boolean; refetch?: boolean; now?: number },
): Promise<DateRefresh> {
  const cacheFile = join(workDir, 'source-dates.json');
  const cache = await readCache(cacheFile);
  const urls = [...new Set(doc.eggs.flatMap((egg) => egg.sources.map((source) => source.url)))];
  const stale = (entry: CachedPage | undefined) =>
    refetch || !entry || ((entry.status < 200 || entry.status >= 400) && now - entry.checkedAt > RETRY_FAILED_MS);
  const queue = urls.filter((url) => stale(cache[url]));

  let next = 0;
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      while (next < queue.length) {
        const url = queue[next++];
        const page = await fetchPage(url, now);
        const previous = cache[url];
        // A failed fetch never erases dates read before.
        cache[url] = page.status === 0 && previous ? { ...previous, checkedAt: now } : page;
      }
    }),
  );
  if (queue.length) {
    await mkdir(workDir, { recursive: true });
    const tmp = `${cacheFile}.${process.pid}.tmp`;
    await writeFile(tmp, `${JSON.stringify(cache, null, 1)}\n`, 'utf8');
    await rename(tmp, cacheFile);
  }

  const pages = new Map(Object.entries(cache));
  const dates = computeDiscoveredAt(doc, pages, new Set(HUB_PAGES), { reset });
  let changed = 0;
  const eggs = doc.eggs.map((egg) => {
    const discoveredAt = dates.get(egg.id) ?? null;
    if (discoveredAt === egg.discoveredAt) return egg;
    changed++;
    return { ...egg, discoveredAt };
  });
  return {
    doc: changed ? { ...doc, eggs, updatedAt: now } : doc,
    changed,
    dated: eggs.filter((egg) => egg.discoveredAt !== null).length,
    fetched: queue.length,
  };
}

/* ---------------- command line ---------------- */

async function main() {
  const { values: args } = parseArgs({
    options: { reset: { type: 'boolean', default: false }, refetch: { type: 'boolean', default: false } },
  });
  const root = resolve(import.meta.dirname, '../..');
  const dataset = resolve(root, process.env.EGGS_DATASET ?? 'public/easter-eggs.json');
  const workDir = resolve(root, process.env.EGGS_WORK_DIR ?? 'data/easter-eggs');
  const doc = parseEggsDocument(JSON.parse(await readFile(dataset, 'utf8')));
  if (!doc) throw new Error(`${dataset} no es un archivo de easter eggs`);

  const result = await refreshDiscoveryDates(doc, { workDir, reset: args.reset, refetch: args.refetch });
  if (result.changed) {
    const tmp = join(workDir, `easter-eggs.dates.${process.pid}.tmp`);
    await mkdir(workDir, { recursive: true });
    await writeFile(tmp, `${JSON.stringify(result.doc, null, 2)}\n`, 'utf8');
    await rename(tmp, dataset);
  }
  console.log(
    `Fechas de descubrimiento: ${result.dated} de ${doc.eggs.length} eggs con fecha · ` +
      `${result.changed} cambiadas · ${result.fetched} páginas consultadas.`,
  );
}

if (import.meta.filename === resolve(process.argv[1] ?? '')) {
  main().catch((err: Error) => {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  });
}

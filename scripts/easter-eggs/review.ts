#!/usr/bin/env node
/*
 * Review of public/easter-eggs.json against the last commit (or another git
 * ref), to run after `npm run eggs:update` and before publishing:
 *
 *   npm run eggs:review                 # report only
 *   npm run eggs:review -- --since HEAD~1
 *   npm run eggs:review -- --fix-links  # also drop sources that no longer exist
 *
 * The report has spoilers (real names): it is for whoever curates the list,
 * not for the person playing.
 *
 * 1. Totals, and what is new or updated since the ref.
 * 2. Possible duplicates: the same egg under another name. Similar names, and
 *    every area that got a new egg listed next to the eggs already there.
 *    Decide by hand; merge with `npm run eggs:merge -- <keep> <duplicate>`.
 * 3. Spoiler check: words from the real name that leak into the visible
 *    label, start or requirements of new eggs.
 * 4. Links: every source of new or updated eggs is requested. 404/410 and
 *    unreachable hosts are dead (403/405/429 just means "no bots").
 * 5. Pages that contributed to new eggs and aren't hub pages yet
 *    (candidates for HUB_PAGES in sources.ts).
 */
import { execFileSync } from 'node:child_process';
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { parseEggsDocument } from '../../src/eggs/schema.ts';
import type { EasterEgg, EasterEggsDocument } from '../../src/eggs/types.ts';
import { HUB_PAGES } from './sources.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const DATASET = 'public/easter-eggs.json';
const PLACES = join(ROOT, 'data/places.json');
const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

const { values: args } = parseArgs({
  options: {
    since: { type: 'string', default: 'HEAD' },
    'fix-links': { type: 'boolean', default: false },
  },
});

const log = (line = '') => console.log(line);
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const STOP = new Set(
  'the a an of in on at to and or with for from by gta vi easter egg eggs reference nod secret hidden la el los las de del en un una y o con por para al lo se su sus que es mision chapter capitulo night noche house casa'.split(
    ' ',
  ),
);
const words = (s: string, min = 3) =>
  new Set([...norm(s).matchAll(new RegExp(`[a-z0-9]{${min},}`, 'g'))].map((m) => m[0]).filter((w) => !STOP.has(w)));

function load(json: string): EasterEggsDocument {
  const doc = parseEggsDocument(JSON.parse(json));
  if (!doc) throw new Error('No es un archivo de easter eggs válido.');
  return doc;
}

function baseline(): EasterEggsDocument | null {
  try {
    return load(execFileSync('git', ['show', `${args.since}:${DATASET}`], { cwd: ROOT, encoding: 'utf8' }));
  } catch {
    return null;
  }
}

const count = <T,>(items: T[], key: (item: T) => string) =>
  Object.entries(items.reduce<Record<string, number>>((acc, item) => ((acc[key(item)] = (acc[key(item)] ?? 0) + 1), acc), {}))
    .map(([k, v]) => `${k} ${v}`)
    .join(', ');

const area = (egg: EasterEgg) => egg.area.at(-1) ?? '(sin zona)';

function duplicates(fresh: EasterEgg[], all: EasterEgg[]) {
  log('\n== Posibles duplicados (nombres parecidos)');
  let found = 0;
  for (const egg of fresh) {
    const a = words(`${egg.name.en} ${egg.summary.en}`);
    for (const other of all) {
      if (other.id === egg.id) continue;
      const b = words(`${other.name.en} ${other.summary.en}`);
      const shared = [...a].filter((w) => b.has(w)).length;
      const jaccard = shared / Math.max(1, new Set([...a, ...b]).size);
      const sameArea = egg.area.length > 0 && area(egg) === area(other);
      if (jaccard >= 0.3 || (sameArea && jaccard >= 0.18)) {
        found++;
        log(`  ${jaccard.toFixed(2)}${sameArea ? ' misma zona' : ''}: ${egg.id} ↔ ${other.id}`);
        log(`        ${egg.name.en}`);
        log(`        ${other.name.en}`);
      }
    }
  }
  if (!found) log('  ninguno por nombre');

  log('\n== Zonas con eggs nuevos (compara a mano: mismo sitio + misma idea = duplicado)');
  const freshIds = new Set(fresh.map((egg) => egg.id));
  const byArea = new Map<string, EasterEgg[]>();
  for (const egg of all) byArea.set(area(egg), [...(byArea.get(area(egg)) ?? []), egg]);
  for (const [name, eggs] of [...byArea].sort((x, y) => y[1].length - x[1].length)) {
    if (eggs.length < 2 || !eggs.some((egg) => freshIds.has(egg.id))) continue;
    log(`  [${name}]`);
    for (const egg of eggs) log(`    ${freshIds.has(egg.id) ? 'NUEVO ' : '      '}${egg.id} | ${egg.name.en}`);
  }
}

async function spoilers(fresh: EasterEgg[]) {
  log('\n== Spoilers: palabras del nombre real en la parte visible (nuevos y textos visibles cambiados)');
  const placeWords = new Set<string>();
  try {
    const places = JSON.parse(await readFile(PLACES, 'utf8')) as { regions: { name: string }[]; places: { name: string }[] };
    for (const item of [...places.regions, ...places.places]) for (const w of words(item.name, 1)) placeWords.add(w);
  } catch {
    /* without the place table, place names show up as hits too */
  }
  let hits = 0;
  for (const egg of fresh) {
    for (const lang of ['es', 'en'] as const) {
      const visible = norm(
        [egg.label[lang], egg.start[lang], ...egg.requirements.map((r) => r.text[lang])].join(' '),
      );
      const leaked = [...words(egg.name[lang], 4)].filter(
        (w) => !placeWords.has(w) && new RegExp(`\\b${w}\\b`).test(visible),
      );
      if (leaked.length === 0) continue;
      hits++;
      log(`  ${egg.id} [${lang}] ${leaked.join(', ')} | «${egg.label[lang]}»`);
    }
  }
  if (!hits) log('  nada');
  log('  (una palabra de lugar u objeto que hay que mirar está bien; el qué-es no)');
}

async function status(url: string): Promise<number> {
  for (const method of ['HEAD', 'GET']) {
    try {
      const res = await fetch(url, {
        method,
        redirect: 'follow',
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(15_000),
      });
      if (method === 'HEAD' && (res.status === 405 || res.status === 403 || res.status >= 500)) continue;
      return res.status;
    } catch {
      if (method === 'GET') return 0;
    }
  }
  return 0;
}

async function links(eggs: EasterEgg[]): Promise<Set<string>> {
  log('\n== Enlaces de fuentes (nuevos y actualizados)');
  const urls = [...new Set(eggs.flatMap((egg) => egg.sources.map((s) => s.url)))];
  const results = new Map<string, number>();
  let next = 0;
  await Promise.all(
    Array.from({ length: 16 }, async () => {
      while (next < urls.length) {
        const url = urls[next++];
        results.set(url, await status(url));
      }
    }),
  );
  const dead = new Set([...results].filter(([, code]) => code === 404 || code === 410 || code === 0).map(([url]) => url));
  const ok = [...results.values()].filter((code) => code >= 200 && code < 400).length;
  log(`  ${urls.length} enlaces: ${ok} bien, ${urls.length - ok - dead.size} sin acceso para bots, ${dead.size} muertos`);
  for (const url of dead) log(`  muerto (${results.get(url) || 'sin respuesta'}): ${url}`);
  return dead;
}

/** Things that must never happen; any line here blocks publishing. */
function integrity(doc: EasterEggsDocument, rawCount: number, base: EasterEggsDocument | null) {
  const problems: string[] = [];
  const warnings: string[] = [];
  if (rawCount !== doc.eggs.length) problems.push(`${rawCount - doc.eggs.length} eggs no pasan la validación`);
  const ids = doc.eggs.map((egg) => egg.id);
  if (new Set(ids).size !== ids.length) problems.push('hay ids repetidos');
  if (base) {
    const now = new Map(doc.eggs.map((egg) => [egg.id, egg]));
    const aliases = new Set(doc.eggs.flatMap((egg) => egg.aliases));
    const rank = (egg: EasterEgg) => (!egg.location ? 0 : egg.location.precision === 'area' ? 1 : 2);
    for (const old of base.eggs) {
      const egg = now.get(old.id);
      if (!egg) {
        if (!aliases.has(old.id)) problems.push(`${old.id} ha desaparecido sin alias`);
        continue;
      }
      for (const alias of old.aliases) if (!egg.aliases.includes(alias)) problems.push(`${egg.id} ha perdido el alias ${alias}`);
      if (rank(egg) < rank(old)) problems.push(`${egg.id}: posición peor que antes`);
      if (old.status === 'confirmed' && egg.status !== 'confirmed') warnings.push(`${egg.id}: deja de estar confirmado (revisa si tiene sentido)`);
    }
  }
  log('\n== Integridad');
  if (!base) log('  ⚠ sin versión anterior en git: no se ha podido comparar');
  if (problems.length === 0) log('  bien');
  for (const problem of problems) log(`  ✗ ${problem}`);
  for (const warning of warnings) log(`  ⚠ ${warning}`);
}

function newHubs(fresh: EasterEgg[]) {
  const counts = new Map<string, number>();
  for (const egg of fresh) for (const s of egg.sources) counts.set(s.url, (counts.get(s.url) ?? 0) + 1);
  const hubs = new Set(HUB_PAGES);
  const candidates = [...counts].filter(([url, n]) => n >= 3 && !hubs.has(url)).sort((a, b) => b[1] - a[1]);
  log('\n== Páginas que aportaron 3+ eggs nuevos y no están en HUB_PAGES');
  if (candidates.length === 0) log('  ninguna');
  for (const [url, n] of candidates) log(`  ${n}  ${url}`);
}

async function main() {
  const path = join(ROOT, DATASET);
  const rawJson = await readFile(path, 'utf8');
  const doc = load(rawJson);
  const rawCount = (JSON.parse(rawJson) as { eggs: unknown[] }).eggs.length;
  const base = baseline();
  const before = new Map((base?.eggs ?? []).map((egg) => [egg.id, egg]));
  const fresh = doc.eggs.filter((egg) => !before.has(egg.id));
  const updated = doc.eggs.filter((egg) => before.has(egg.id) && before.get(egg.id)!.updatedAt !== egg.updatedAt);

  log(`Total: ${doc.eggs.length} · ${count(doc.eggs, (egg) => egg.status)}`);
  log(`Posición: ${count(doc.eggs, (egg) => egg.location?.precision ?? 'ninguna')}`);
  log(`Fecha de descubrimiento: ${doc.eggs.filter((egg) => egg.discoveredAt !== null).length} de ${doc.eggs.length} (npm run eggs:dates)`);
  log(`Respecto a ${args.since}: ${fresh.length} nuevos, ${updated.length} actualizados${base ? '' : ' (sin versión anterior en git)'}`);
  integrity(doc, rawCount, base);

  duplicates(fresh, doc.eggs);
  // An update (or a merge) can rewrite the visible text of a published egg too.
  const visible = (egg: EasterEgg) => JSON.stringify([egg.label, egg.start, egg.requirements]);
  const rewritten = updated.filter((egg) => visible(egg) !== visible(before.get(egg.id)!));
  await spoilers([...fresh, ...rewritten]);
  const dead = await links([...fresh, ...updated]);
  newHubs(fresh);

  if (args['fix-links'] && dead.size > 0) {
    let touched = 0;
    for (const egg of doc.eggs) {
      const kept = egg.sources.filter((s) => !dead.has(s.url));
      if (kept.length === egg.sources.length || kept.length === 0) continue;
      egg.sources = kept;
      const sites = new Set(kept.map((s) => new URL(s.url).hostname.replace(/^www\./, '')));
      if (egg.status === 'confirmed' && sites.size < 2) egg.status = 'unconfirmed';
      touched++;
    }
    const tmp = join(ROOT, `data/easter-eggs.review.${process.pid}.tmp`);
    await writeFile(tmp, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
    await rename(tmp, path);
    log(`\nEnlaces muertos quitados de ${touched} eggs (los que se quedarían sin fuentes se dejan para revisar a mano).`);
  }
}

main().catch((err: Error) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});

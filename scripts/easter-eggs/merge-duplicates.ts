#!/usr/bin/env node
/*
 * Merges an easter egg that turned out to be a duplicate into another one.
 *
 *   npm run eggs:merge -- <keep-id> <duplicate-id>
 *
 * The kept egg takes the better-sourced description of the two (more
 * different sites), all sources of both, the earliest "first seen" and
 * discovery dates, and the best map position. The duplicate's id becomes an
 * alias, so anyone who had marked it as found keeps that progress, and a
 * later update that finds it again lands on the kept egg.
 */
import { readFile, rename, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseEggsDocument } from '../../src/eggs/schema.ts';
import type { EasterEgg } from '../../src/eggs/types.ts';
import { MAX_SOURCES } from '../../src/eggs/types.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const DATASET = resolve(ROOT, process.env.EGGS_DATASET ?? 'public/easter-eggs.json');

const sites = (egg: EasterEgg) => new Set(egg.sources.map((s) => new URL(s.url).hostname.replace(/^www\./, ''))).size;
const rank = (egg: EasterEgg) => (!egg.location ? 0 : egg.location.precision === 'area' ? 1 : 2);
const earliest = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.min(a, b));

async function main() {
  const [keepId, dropId] = process.argv.slice(2);
  if (!keepId || !dropId || keepId === dropId) throw new Error('Uso: npm run eggs:merge -- <id-que-se-queda> <id-duplicado>');
  const doc = parseEggsDocument(JSON.parse(await readFile(DATASET, 'utf8')));
  if (!doc) throw new Error(`${DATASET} no es un archivo de easter eggs`);
  const keep = doc.eggs.find((egg) => egg.id === keepId);
  const drop = doc.eggs.find((egg) => egg.id === dropId);
  if (!keep || !drop) throw new Error(`No existe ${!keep ? keepId : dropId}`);

  const content = sites(drop) > sites(keep) ? drop : keep;
  const seen = new Set<string>();
  const merged: EasterEgg = {
    ...content,
    id: keep.id,
    status: keep.status === 'confirmed' || drop.status === 'confirmed' ? 'confirmed' : content.status,
    location: rank(drop) > rank(keep) ? drop.location : keep.location,
    area: rank(drop) > rank(keep) ? drop.area : keep.area,
    sources: [...content.sources, ...keep.sources, ...drop.sources]
      .filter((s) => !seen.has(s.url) && Boolean(seen.add(s.url)))
      .slice(0, MAX_SOURCES),
    aliases: [...new Set([...keep.aliases, drop.id, ...drop.aliases])].filter((id) => id !== keep.id),
    discoveredAt: earliest(keep.discoveredAt, drop.discoveredAt),
    firstSeenAt: Math.min(keep.firstSeenAt, drop.firstSeenAt),
    updatedAt: Date.now(),
  };
  doc.eggs = doc.eggs.filter((egg) => egg.id !== drop.id).map((egg) => (egg.id === keep.id ? merged : egg));
  doc.updatedAt = Date.now();

  const tmp = join(ROOT, `data/easter-eggs.merge.${process.pid}.tmp`);
  await writeFile(tmp, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
  await rename(tmp, DATASET);
  console.log(`Fusionados: ${drop.id} → ${keep.id} (${merged.sources.length} fuentes, alias: ${merged.aliases.join(', ')}). Total: ${doc.eggs.length}.`);
}

main().catch((err: Error) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});

#!/usr/bin/env node
/*
 * Looks for GTA VI easter eggs on the web and merges them into
 * public/easter-eggs.json.
 *
 *   npm run eggs:update                        # default model (sonnet)
 *   npm run eggs:update -- --model opus        # more thorough, slower
 *   npm run eggs:update -- --budget 6          # spending cap per run in USD (default 10)
 *   npm run eggs:update -- --dry-run           # research, but don't save
 *   npm run eggs:update -- --replay <file>     # merge a saved run again
 *   npm run eggs:update -- --refresh-places    # re-download place names
 *   npm run eggs:update -- --verbose           # show each search and page (spoilers!)
 *   npm run eggs:update -- --focus "film references"  # dig into one kind of egg
 *   npm run eggs:update -- --focus auto        # the theme searched least recently
 *
 * The research is done by Claude Code in headless mode (`claude -p`), with
 * web search and web fetch as its only tools, in two phases:
 *   1. discovery: one broad pass listing candidate easter eggs;
 *   2. details: candidates researched in small batches, in parallel, and
 *      written up with the spoiler-free / spoiler split.
 * Answers are validated against JSON schemas, then merged by merge.ts:
 * nothing is deleted and ids never change.
 */
import { spawn } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { emptyEggsDocument, parseEggsDocument, sanitizeUrl } from '../../src/eggs/schema.ts';
import type { EasterEgg, EasterEggsDocument } from '../../src/eggs/types.ts';
import { mergeEggs, type ModelEgg } from './merge.ts';
import { refreshDiscoveryDates } from './dates.ts';
import { loadPlaces } from './places.ts';
import { THEMES } from './sources.ts';
import {
  buildDetailPrompt,
  buildDetailSchema,
  buildDiscoveryPrompt,
  describeBatch,
  discoverySchema,
  type Candidate,
} from './prompt.ts';

const ROOT = resolve(import.meta.dirname, '../..');
// Overridable so a test instance can work on scratch copies.
const DATASET = resolve(ROOT, process.env.EGGS_DATASET ?? 'public/easter-eggs.json');
const WORK_DIR = resolve(ROOT, process.env.EGGS_WORK_DIR ?? 'data/easter-eggs');
const PLACES = join(ROOT, 'data/places.json');
const LOCK = join(WORK_DIR, 'update.lock');
const CALL_TIMEOUT_MS = 40 * 60 * 1000;
const BATCH_SIZE = 3;
/** Known-but-unconfirmed eggs re-checked per run, oldest first. */
const RECHECK_PER_RUN = 15;

const { values: args } = parseArgs({
  options: {
    model: { type: 'string', default: process.env.EGGS_MODEL ?? 'sonnet' },
    budget: { type: 'string', default: process.env.EGGS_BUDGET_USD ?? '10' },
    parallel: { type: 'string', default: '4' },
    'max-candidates': { type: 'string', default: '60' },
    focus: { type: 'string' },
    effort: { type: 'string' },
    'dry-run': { type: 'boolean', default: false },
    replay: { type: 'string' },
    'refresh-places': { type: 'boolean', default: false },
    verbose: { type: 'boolean', default: false },
  },
});

const log = (message: string) => console.log(message);

interface CallResult<T> {
  output: T;
  costUsd: number;
}

interface SavedRun {
  model: string;
  focus?: string;
  startedAt: number;
  candidates: Candidate[];
  records: ModelEgg[];
  reports: string[];
  searches: number;
  pages: number;
  costUsd: number;
  failedBatches: number;
  /** Per Claude call, to tune budgets. */
  calls?: { label: string; ok: boolean; costUsd: number; durationMs: number; eggs: number }[];
}

/* ---------------- dataset I/O ---------------- */

async function readDataset(): Promise<EasterEggsDocument> {
  try {
    const doc = parseEggsDocument(JSON.parse(await readFile(DATASET, 'utf8')));
    if (!doc) throw new Error(`${DATASET} is not an easter eggs dataset`);
    return doc;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return emptyEggsDocument();
    throw err;
  }
}

async function writeDataset(doc: EasterEggsDocument, { backup = true } = {}) {
  await mkdir(WORK_DIR, { recursive: true });
  if (backup) {
    await copyFile(DATASET, join(WORK_DIR, 'easter-eggs.bak.json')).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== 'ENOENT') throw err;
    });
  }
  const tmp = join(WORK_DIR, `easter-eggs.${process.pid}.tmp`);
  await writeFile(tmp, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
  await rename(tmp, DATASET);
}

/** One update at a time: a second one (e.g. from the app) is refused. */
async function acquireLock(): Promise<() => Promise<void>> {
  await mkdir(WORK_DIR, { recursive: true });
  try {
    const pid = Number(await readFile(LOCK, 'utf8'));
    if (pid && pid !== process.pid) {
      try {
        process.kill(pid, 0);
        throw new Error(`Ya hay una actualización en marcha (proceso ${pid}).`);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'ESRCH') throw err;
      }
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
  await writeFile(LOCK, String(process.pid), 'utf8');
  return () => rm(LOCK, { force: true });
}

/* ---------------- Claude calls ---------------- */

const counters = { searches: 0, pages: 0 };
/** Every URL the model fetched or got in search results during this run. */
const seenUrls = new Set<string>();

const urlKey = (url: string) => {
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, '').toLowerCase()}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return url;
  }
};

function collectUrls(value: unknown) {
  for (const match of JSON.stringify(value).matchAll(/https?:\/\/[^\s"'<>\\)\]]+/g)) seenUrls.add(urlKey(match[0]));
}

/**
 * Counts only, by default: search queries and page addresses name the eggs.
 * The local server parses these "Progreso:" lines for the app.
 */
function progress() {
  log(`Progreso: ${counters.searches} búsquedas, ${counters.pages} páginas leídas`);
}

async function callClaude<T>(prompt: string, schema: object, budgetUsd: number, label: string): Promise<CallResult<T>> {
  const cwd = await mkdtemp(join(tmpdir(), 'leonida-eggs-'));
  const cliArgs = [
    '-p',
    '--output-format',
    'stream-json',
    '--verbose',
    '--json-schema',
    JSON.stringify(schema),
    '--model',
    args.model,
    '--max-budget-usd',
    budgetUsd.toFixed(2),
    // No CLAUDE.md, plugins, hooks or MCP servers: a clean, predictable run.
    '--safe-mode',
    '--strict-mcp-config',
    '--tools',
    'WebSearch,WebFetch',
    '--allowedTools',
    'WebSearch,WebFetch',
    '--no-session-persistence',
  ];
  if (args.effort) cliArgs.push('--effort', args.effort);

  const child = spawn(process.env.CLAUDE_BIN ?? 'claude', cliArgs, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
  child.stdin.end(prompt);
  let stderr = '';
  child.stderr.on('data', (chunk: Buffer) => {
    stderr = (stderr + chunk.toString()).slice(-4000);
  });
  const timer = setTimeout(() => child.kill('SIGTERM'), CALL_TIMEOUT_MS);

  let final: Record<string, unknown> | null = null;
  try {
    for await (const line of createInterface({ input: child.stdout })) {
      if (!line.trim()) continue;
      let event: Record<string, unknown>;
      try {
        event = JSON.parse(line);
      } catch {
        continue;
      }
      if (event.type === 'result') {
        final = event;
        continue;
      }
      // Tool results: search result lists and fetched pages.
      if (event.type === 'user') {
        collectUrls(event.message);
        continue;
      }
      if (event.type !== 'assistant') continue;
      const message = event.message as { content?: { type: string; name?: string; input?: Record<string, unknown> }[] };
      for (const block of message?.content ?? []) {
        if (block.type !== 'tool_use') continue;
        if (block.name === 'WebSearch') counters.searches++;
        else if (block.name === 'WebFetch') {
          counters.pages++;
          if (typeof block.input?.url === 'string') seenUrls.add(urlKey(block.input.url));
        } else continue;
        if (args.verbose) {
          const input = block.input ?? {};
          log(`[${label}] ${block.name === 'WebSearch' ? `Buscando: ${input.query}` : `Leyendo: ${input.url}`}`);
        }
        progress();
      }
    }
    const code: number | null = await new Promise((done) => {
      if (child.exitCode !== null) done(child.exitCode);
      else child.on('close', done);
    });

    if (!final) throw new Error(`${label}: Claude terminó sin resultado (código ${code}). ${stderr.trim()}`.trim());
    const costUsd = typeof final.total_cost_usd === 'number' ? final.total_cost_usd : 0;
    if (final.is_error || final.subtype !== 'success') {
      throw new Error(`${label}: Claude no pudo terminar (${String(final.subtype)}). ${String(final.result ?? '').slice(0, 300)}`);
    }
    const output = (final.structured_output ?? JSON.parse(String(final.result))) as T;
    return { output, costUsd };
  } finally {
    clearTimeout(timer);
    if (child.exitCode === null) child.kill('SIGTERM');
    await rm(cwd, { recursive: true, force: true });
  }
}

async function inParallel<T, R>(items: T[], limit: number, run: (item: T, index: number) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      try {
        results[index] = { status: 'fulfilled', value: await run(items[index], index) };
      } catch (reason) {
        results[index] = { status: 'rejected', reason };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/* ---------------- the two phases ---------------- */

const normalizeName = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '');

function cleanCandidates(raw: Candidate[], existing: EasterEgg[], max: number): Candidate[] {
  const known = new Set(existing.map((egg) => egg.id));
  const seen = new Set<string>();
  const out: Candidate[] = [];
  for (const candidate of raw) {
    const name = String(candidate.name ?? '').trim();
    const key = candidate.knownId && known.has(candidate.knownId) ? `id:${candidate.knownId}` : `name:${normalizeName(name)}`;
    if (!name || seen.has(key)) continue;
    seen.add(key);
    const sources = (candidate.sources ?? []).map(sanitizeUrl).filter((url): url is string => url !== null).slice(0, 6);
    if (sources.length === 0) continue;
    out.push({
      knownId: candidate.knownId && known.has(candidate.knownId) ? candidate.knownId : null,
      name: name.slice(0, 160),
      where: String(candidate.where ?? '').slice(0, 300),
      sources,
    });
  }
  // Known eggs that are still unconfirmed get another look, oldest first.
  const listed = new Set(out.map((candidate) => candidate.knownId).filter(Boolean));
  const recheck = existing
    .filter((egg) => egg.status === 'unconfirmed' && !listed.has(egg.id))
    .sort((a, b) => a.updatedAt - b.updatedAt)
    .slice(0, RECHECK_PER_RUN)
    .map((egg) => ({
      knownId: egg.id,
      name: egg.name.en,
      where: [...egg.area].reverse().join(', ') || 'unknown',
      sources: egg.sources.map((source) => source.url).slice(0, 4),
    }));
  return [...out.slice(0, max), ...recheck];
}

/** `--focus auto`: the theme from sources.ts searched least recently (never searched first). */
function pickFocus(current: EasterEggsDocument): string | undefined {
  if (!args.focus) return undefined;
  if (args.focus !== 'auto') return args.focus;
  const lastRun = new Map<string, number>();
  for (const run of current.runs) if (run.focus && !lastRun.has(run.focus)) lastRun.set(run.focus, run.at);
  return [...THEMES].sort((a, b) => (lastRun.get(a) ?? 0) - (lastRun.get(b) ?? 0))[0];
}

async function research(
  current: EasterEggsDocument,
  places: Awaited<ReturnType<typeof loadPlaces>>,
  focus: string | undefined,
): Promise<SavedRun> {
  const startedAt = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  const budget = Number(args.budget) || 10;
  // Discovery reads a lot (especially with --focus); running out of budget
  // loses its whole answer, so it gets a generous share.
  const discoveryBudget = Math.max(3.5, budget * 0.4);
  const reports: string[] = [];
  const calls: NonNullable<SavedRun['calls']> = [];
  let costUsd = 0;

  log('Fase 1 de 2: buscando easter eggs nuevos…');
  const discovery = await callClaude<{ candidates: Candidate[]; report: string }>(
    buildDiscoveryPrompt({ today, existing: current.eggs, focus }),
    discoverySchema,
    discoveryBudget,
    'descubrimiento',
  );
  costUsd += discovery.costUsd;
  calls.push({
    label: 'discovery',
    ok: true,
    costUsd: discovery.costUsd,
    durationMs: Date.now() - startedAt,
    eggs: discovery.output.candidates?.length ?? 0,
  });
  reports.push(`discovery: ${discovery.output.report}`);
  const candidates = cleanCandidates(discovery.output.candidates ?? [], current.eggs, Number(args['max-candidates']) || 60);
  const fresh = candidates.filter((candidate) => !candidate.knownId).length;
  log(`Candidatos: ${fresh} nuevos y ${candidates.length - fresh} ya conocidos para revisar.`);

  const batches: Candidate[][] = [];
  for (let i = 0; i < candidates.length; i += BATCH_SIZE) batches.push(candidates.slice(i, i + BATCH_SIZE));
  const records: ModelEgg[] = [];
  let failedBatches = 0;

  if (batches.length > 0) {
    log(`Fase 2 de 2: verificando y redactando en ${batches.length} ${batches.length === 1 ? 'grupo' : 'grupos'}…`);
    const byId = new Map(current.eggs.map((egg) => [egg.id, egg]));
    const schema = buildDetailSchema(places?.regions.map((region) => region.name) ?? []);
    // A batch costs about 0.3-0.5 USD, and one that hits its own cap is lost:
    // give each room to spare. The run's total is enforced below.
    const batchBudget = 1.5;
    // Stop starting batches once the budget is spent; the candidates left
    // over are not in the dataset, so the next run finds them again.
    let spent = costUsd;
    let deferred = 0;
    const results = await inParallel(batches, Math.max(1, Number(args.parallel) || 4), async (batch, index) => {
      if (spent >= budget) {
        deferred++;
        return null;
      }
      const callStart = Date.now();
      const label = `grupo ${index + 1}`;
      try {
        const result = await callClaude<{ eggs: ModelEgg[]; report: string }>(
          buildDetailPrompt(today, places, describeBatch(batch, byId)),
          schema,
          batchBudget,
          label,
        );
        spent += result.costUsd;
        const eggs = result.output.eggs?.length ?? 0;
        calls.push({ label, ok: true, costUsd: result.costUsd, durationMs: Date.now() - callStart, eggs });
        log(`Grupo ${index + 1} de ${batches.length} terminado.`);
        return result;
      } catch (err) {
        calls.push({ label, ok: false, costUsd: 0, durationMs: Date.now() - callStart, eggs: 0 });
        throw err;
      }
    });
    for (const result of results) {
      if (result.status === 'fulfilled') {
        if (!result.value) continue;
        costUsd += result.value.costUsd;
        records.push(...(result.value.output.eggs ?? []));
        reports.push(result.value.output.report);
      } else {
        failedBatches++;
        log(`Un grupo falló: ${(result.reason as Error).message}`);
      }
    }
    if (deferred > 0) {
      log(`Presupuesto agotado: ${deferred} ${deferred === 1 ? 'grupo queda' : 'grupos quedan'} para la próxima búsqueda.`);
    }
  }

  // Sources must be pages the model actually saw in this run, not addresses
  // it made up or remembered. Candidate URLs from phase 1 count as seen.
  let droppedSources = 0;
  for (const record of records) {
    if (!Array.isArray(record.sources)) continue;
    const kept = (record.sources as { url?: unknown }[]).filter(
      (source) => typeof source?.url === 'string' && seenUrls.has(urlKey(source.url)),
    );
    droppedSources += record.sources.length - kept.length;
    record.sources = kept;
  }
  if (droppedSources > 0) log(`Fuentes descartadas por no haberse consultado: ${droppedSources}.`);

  return {
    model: args.model,
    focus,
    startedAt,
    candidates,
    records,
    reports,
    searches: counters.searches,
    pages: counters.pages,
    costUsd,
    failedBatches,
    calls,
  };
}

/* ---------------- main ---------------- */

const where = (egg: EasterEgg) => egg.area.at(-1) ?? 'sin zona';

async function main() {
  const startedAt = Date.now();
  const release = await acquireLock();
  try {
    const current = await readDataset();
    const places = await loadPlaces(PLACES, args['refresh-places'], log);

    let run: SavedRun;
    if (args.replay) {
      const saved = JSON.parse(await readFile(resolve(args.replay), 'utf8'));
      // Also accepts the single-phase format of the first version.
      run = saved.records
        ? (saved as SavedRun)
        : {
            model: saved.model ?? args.model,
            startedAt,
            candidates: [],
            records: saved.output?.eggs ?? [],
            reports: [saved.output?.report ?? ''],
            searches: saved.searches ?? 0,
            pages: saved.pages ?? 0,
            costUsd: saved.costUsd ?? 0,
            failedBatches: 0,
          };
      log(`Reutilizando la búsqueda guardada en ${args.replay}.`);
    } else {
      const focus = pickFocus(current);
      log(
        `Buscando easter eggs con Claude (${args.model}, límite ${args.budget} USD). ` +
          `Ya conocidos: ${current.eggs.length}. Suele tardar entre 5 y 15 minutos.`,
      );
      if (focus) log(`Tema de esta búsqueda: ${focus}`);
      run = await research(current, places, focus);
      const runFile = join(WORK_DIR, 'runs', `${new Date(startedAt).toISOString().replace(/[:.]/g, '-')}.json`);
      await mkdir(join(WORK_DIR, 'runs'), { recursive: true });
      await writeFile(runFile, `${JSON.stringify(run, null, 2)}\n`, 'utf8');
      log(`Respuesta guardada en ${runFile}.`);
    }

    const merged = mergeEggs(current, run.records, places, {
      model: run.model,
      durationMs: Date.now() - startedAt,
      focus: run.focus,
    });
    if (!args['dry-run']) await writeDataset(merged.doc);

    // Dates come from the sources' own pages. Saved separately, after the
    // research: a slow or failing site must never cost a paid run.
    let datesLine = '';
    if (!args['dry-run']) {
      try {
        const dates = await refreshDiscoveryDates(merged.doc, { workDir: WORK_DIR });
        if (dates.changed) await writeDataset(dates.doc, { backup: false });
        datesLine = `Fechas de descubrimiento: ${dates.dated} de ${dates.doc.eggs.length} con fecha (${dates.changed} cambiadas).`;
      } catch (err) {
        datesLine = `Fechas de descubrimiento sin actualizar (${(err as Error).message}); prueba con npm run eggs:dates.`;
      }
    }

    log('');
    log(
      `Búsquedas: ${run.searches} · páginas leídas: ${run.pages} · coste estimado: ${run.costUsd.toFixed(2)} USD` +
        (run.failedBatches ? ` · grupos fallidos: ${run.failedBatches}` : ''),
    );
    log(
      `Nuevos: ${merged.added.length} · actualizados: ${merged.updated.length} · descartados: ${merged.skipped} · total: ${merged.doc.eggs.length}`,
    );
    // Only spoiler-free labels here: the terminal is visible to anyone.
    for (const egg of merged.added) log(`  + ${egg.label.es} (${where(egg)})`);
    for (const egg of merged.updated) log(`  ~ ${egg.label.es} (${where(egg)})`);
    if (datesLine) log(datesLine);
    if (args['dry-run']) log('Modo de prueba: no se ha guardado nada.');
    else log(`Guardado en ${DATASET}.`);
  } finally {
    await release();
  }
}

main().catch((err: Error) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});

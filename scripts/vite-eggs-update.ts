import { spawn, type ChildProcess } from 'node:child_process';
import { resolve } from 'node:path';
import type { ServerResponse } from 'node:http';
import type { Connect, Plugin } from 'vite';

interface Status {
  running: boolean;
  startedAt: number | null;
  finishedAt: number | null;
  ok: boolean | null;
  searches: number;
  pages: number;
  added: number;
  updated: number;
  error: string | null;
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

/**
 * Lets the app start `npm run eggs:update` ("Check for new ones") and follow
 * its progress. Only on the local dev/preview server: a static build has no
 * such endpoint and hides the button.
 *
 *   GET  /api/easter-eggs/update  -> current status
 *   POST /api/easter-eggs/update  -> start a run (needs the X-Leonida-Map header)
 *
 * The run's output is mirrored to this terminal, so errors are visible here.
 */
export function eggsUpdateApi({ route = '/api/easter-eggs/update' } = {}): Plugin {
  let root = process.cwd();
  let child: ChildProcess | null = null;
  const status: Status = {
    running: false,
    startedAt: null,
    finishedAt: null,
    ok: null,
    searches: 0,
    pages: 0,
    added: 0,
    updated: 0,
    error: null,
  };

  function onLine(line: string) {
    const progress = /^Progreso: (\d+) búsquedas, (\d+) páginas/.exec(line);
    if (progress) {
      status.searches = Number(progress[1]);
      status.pages = Number(progress[2]);
      return;
    }
    const totals = /^Nuevos: (\d+) · actualizados: (\d+)/.exec(line);
    if (totals) {
      status.added = Number(totals[1]);
      status.updated = Number(totals[2]);
    }
    const error = /^Error: (.*)$/.exec(line);
    if (error) status.error = error[1];
  }

  function start() {
    Object.assign(status, {
      running: true,
      startedAt: Date.now(),
      finishedAt: null,
      ok: null,
      searches: 0,
      pages: 0,
      added: 0,
      updated: 0,
      error: null,
    });
    const script = resolve(root, 'scripts/easter-eggs/update.ts');
    const proc = spawn(process.execPath, [script], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
    child = proc;
    let buffer = '';
    const read = (chunk: Buffer, sink: NodeJS.WriteStream) => {
      sink.write(`[eggs] ${chunk.toString().replace(/\n(?!$)/g, '\n[eggs] ')}`);
      buffer += chunk.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) onLine(line.trim());
    };
    proc.stdout?.on('data', (chunk: Buffer) => read(chunk, process.stdout));
    proc.stderr?.on('data', (chunk: Buffer) => read(chunk, process.stderr));
    proc.on('close', (code) => {
      if (buffer) onLine(buffer.trim());
      status.running = false;
      status.finishedAt = Date.now();
      status.ok = code === 0;
      if (code !== 0 && !status.error) status.error = `exit code ${code}`;
      child = null;
    });
    proc.on('error', (err) => {
      status.running = false;
      status.finishedAt = Date.now();
      status.ok = false;
      status.error = err.message;
      child = null;
    });
  }

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    if (req.url?.split('?')[0] !== route) return next();
    if (req.method === 'GET') {
      sendJson(res, 200, status);
      return;
    }
    if (req.method === 'POST') {
      // Browsers can't send a custom header cross-site without a CORS
      // preflight, which this route never answers: only the app can start runs.
      if (req.headers['x-leonida-map'] !== '1') {
        sendJson(res, 403, { error: 'Missing X-Leonida-Map header' });
        return;
      }
      if (!child) start();
      sendJson(res, child ? 202 : 500, status);
      return;
    }
    res.setHeader('Allow', 'GET, POST');
    sendJson(res, 405, { error: 'Method not allowed' });
  };

  return {
    name: 'eggs-update-api',
    configResolved(config) {
      root = config.root;
    },
    configureServer(server) {
      server.middlewares.use(middleware);
      server.httpServer?.on('close', () => child?.kill('SIGTERM'));
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
      server.httpServer?.on('close', () => child?.kill('SIGTERM'));
    },
  };
}

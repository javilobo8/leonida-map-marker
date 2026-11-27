import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Connect, Plugin } from 'vite';
import { parseDocument } from '../src/annotations/schema.ts';
import type { AnnotationsDocument } from '../src/annotations/types.ts';

interface AnnotationsApiOptions {
  /** JSON file the annotations are stored in, relative to the project root. */
  file: string;
  route?: string;
}

const MAX_BODY_BYTES = 20 * 1024 * 1024;

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolveBody, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolveBody(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/**
 * Small JSON API so annotations live in a real file on disk instead of only
 * in browser storage (which differs per browser/origin and can be cleared).
 *
 *   GET  /api/annotations  -> the stored document (empty one if none yet)
 *   PUT  /api/annotations  -> replace the document (POST too, for sendBeacon)
 *
 * Writes are validated, serialised, atomic (temp file + rename) and keep the
 * previous version next to it as `<file>.bak`.
 */
export function annotationsApi({ file, route = '/api/annotations' }: AnnotationsApiOptions): Plugin {
  let path = resolve(file);
  let queue: Promise<unknown> = Promise.resolve();

  async function load(): Promise<AnnotationsDocument> {
    try {
      const doc = parseDocument(JSON.parse(await readFile(path, 'utf8')));
      if (!doc) throw new Error(`${path} is not an annotations document`);
      return doc;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return { version: 1, updatedAt: 0, annotations: [], eggs: {} };
      }
      throw err;
    }
  }

  async function save(doc: AnnotationsDocument) {
    await mkdir(dirname(path), { recursive: true });
    const tmp = `${path}.${process.pid}.tmp`;
    await writeFile(tmp, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
    await copyFile(path, `${path}.bak`).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== 'ENOENT') throw err;
    });
    await rename(tmp, path);
  }

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const url = req.url?.split('?')[0];
    if (url !== route) return next();

    if (req.method === 'GET') {
      load().then(
        (doc) => sendJson(res, 200, doc),
        (err: Error) => sendJson(res, 500, { error: err.message }),
      );
      return;
    }

    if (req.method === 'PUT' || req.method === 'POST') {
      readBody(req)
        .then((body) => {
          const doc = parseDocument(JSON.parse(body));
          if (!doc) {
            sendJson(res, 400, { error: 'Expected { annotations: [...] }' });
            return;
          }
          const stored: AnnotationsDocument = { ...doc, updatedAt: doc.updatedAt || Date.now() };
          const write = queue.then(() => save(stored));
          queue = write.catch(() => undefined);
          return write.then(() =>
            sendJson(res, 200, { ok: true, count: stored.annotations.length, updatedAt: stored.updatedAt }),
          );
        })
        .catch((err: Error) => sendJson(res, err instanceof SyntaxError ? 400 : 500, { error: err.message }));
      return;
    }

    res.setHeader('Allow', 'GET, PUT, POST');
    sendJson(res, 405, { error: 'Method not allowed' });
  };

  return {
    name: 'annotations-api',
    configResolved(config) {
      path = resolve(config.root, file);
    },
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

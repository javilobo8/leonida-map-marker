import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import type { Connect, Plugin } from 'vite';

interface LocalTilesOptions {
  /** Folder with the mirrored tiles, relative to the project root. */
  dir: string;
  /** URL prefix the app requests tiles from. */
  route: string;
}

/**
 * Serves the mirrored tile folder (outside public/, so builds don't copy
 * ~175k files into dist) in both `vite` and `vite preview`.
 */
export function localTiles({ dir, route }: LocalTilesOptions): Plugin {
  let root = resolve(dir);

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const url = req.url?.split('?')[0] ?? '';
    if (!url.startsWith(`${route}/`) || !url.endsWith('.jpg')) return next();

    const file = resolve(root, decodeURIComponent(url.slice(route.length + 1)));
    if (!file.startsWith(root + sep)) {
      res.statusCode = 403;
      return res.end();
    }

    stat(file).then(
      (info) => {
        if (!info.isFile()) return next();
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Content-Length', info.size);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        createReadStream(file).pipe(res);
      },
      () => {
        res.statusCode = 404;
        res.end();
      },
    );
  };

  return {
    name: 'local-tiles',
    configResolved(config) {
      root = resolve(config.root, dir);
    },
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

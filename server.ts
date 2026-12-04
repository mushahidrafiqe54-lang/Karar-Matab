import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import app from './server/app.js';

const isProd = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;
const disableHmr = process.env.DISABLE_HMR === 'true';

async function start() {
  const httpServer = http.createServer(app);

  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
        ws: disableHmr ? false : { server: httpServer },
      },
      appType: 'spa',
    });

    // In AI Studio preview (DISABLE_HMR=true), Vite 8's client still invokes
    // transport.connect(...) unconditionally unless guarded, causing spurious
    // "WebSocket closed without opened." rejections against port 24678.
    if (disableHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result) return next();
          const code = result.code
            .replace(
              /transport\.connect\(createHMRHandler\(handleMessage\)\);?/,
              '/* HMR disabled via DISABLE_HMR=true */'
            )
            .replace(
              /else throw new SendBeforeConnectError\([^)]*\);/g,
              'else return;'
            );
          res.status(200).set('Content-Type', 'application/javascript; charset=utf-8').send(code);
        } catch (err) {
          next(err);
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        const indexFile = path.join(distPath, 'index.html');
        if (fs.existsSync(indexFile)) {
          res.sendFile(indexFile);
        } else {
          res.status(404).send('Not Found');
        }
      });
    }
  }

  if (!process.env.VERCEL) {
    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`Karar Matab full-stack server running on http://0.0.0.0:${PORT}`);
    });
  }
}

start();

export default app;

import { dbConnect, dbDisconnect } from './config/db.ts';
import { env } from './config/env.ts';
import { app } from './app.ts';

// Support single-server local startup (`--serve-static`) on Windows/Unix without shell env syntax issues.
if (process.argv.includes('--serve-static') && !env.isVercel) {
  process.env.SERVE_STATIC = 'true';
}

// Start an HTTP listener only outside Vercel serverless environments.
if (!env.isVercel) {
  dbConnect()
    .then(() => {
      const server = app.listen(env.port, () => {
        console.log(`Server listening on http://localhost:${env.port} (${env.nodeEnv})`);
      });

      const shutdown = async () => {
        server.close(async () => {
          await dbDisconnect();
          process.exit(0);
        });
      };

      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
    })
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      console.error('Failed to start backend server:', message);
      process.exit(1);
    });
}

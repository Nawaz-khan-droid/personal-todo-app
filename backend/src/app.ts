import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express, type Request } from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { env } from './config/env.ts';
import { requireJsonContentType } from './middleware/contentType.ts';
import { ensureDb } from './middleware/ensureDb.ts';
import { errorHandler } from './middleware/errorHandler.ts';
import { requestContext } from './middleware/requestContext.ts';
import authRoutes from './routes/auth.routes.ts';
import profileRoutes from './routes/profile.routes.ts';
import taskRoutes from './routes/task.routes.ts';
import { AppError } from './utils/errors.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolvePublicOrigin(req: Request): string {
  const rawProto = env.trustProxy
    ? req.header('x-forwarded-proto')?.split(',')[0]?.trim()
    : req.protocol;
  const proto = rawProto === 'http' || rawProto === 'https' ? rawProto : 'https';
  const rawHost = env.trustProxy
    ? req.header('x-forwarded-host')?.split(',')[0]?.trim() || req.header('host')
    : req.header('host');
  const safeHost = (rawHost || 'localhost:5000').replace(/[^a-zA-Z0-9.:-]/g, '');
  return `${proto}://${safeHost}`;
}

export function createApp(): Express {
  const app = express();

  // Trust Vercel's single edge proxy so req.ip and X-Forwarded-Proto HTTPS detection work cleanly.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(requestContext);
  app.use(
    helmet({
      frameguard: { action: 'deny' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      hsts:
        env.isProduction || env.isVercel
          ? { maxAge: 31536000, includeSubDomains: true }
          : false,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          fontSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
        },
      },
    })
  );

  const allowedOrigins = new Set(
    env.corsOrigin
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean)
  );
  if (process.env.VERCEL_URL) {
    allowedOrigins.add(`https://${process.env.VERCEL_URL}`);
  }

  app.use(
    cors((req, callback) => {
      const origin = req.get('origin');
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, { origin: true, credentials: true });
        return;
      }

      // Only trust X-Forwarded-Host behind Vercel edge or explicit TRUST_PROXY=true to prevent CORS header spoofing.
      const forwardedHost = req.header('x-forwarded-host');
      const rawHost = req.header('host');
      const requestHost = env.trustProxy ? forwardedHost || rawHost : rawHost;
      try {
        if (requestHost && new URL(origin).host === requestHost) {
          callback(null, { origin: true, credentials: true });
          return;
        }
      } catch {
        // Malformed Origin header falls through to 403 rejection.
      }

      callback(new AppError(403, 'CORS_FORBIDDEN', 'Origin not allowed by CORS policy'));
    })
  );

  app.use(cookieParser());
  app.use('/api', requireJsonContentType);
  app.use(express.json({ limit: '32kb' }));

  // Public crawl discovery endpoints (mounted before ensureDb so crawlers do not block on DB).
  app.get(['/robots.txt', '/api/robots.txt'], (req, res) => {
    const origin = resolvePublicOrigin(req);
    const body = [
      'User-agent: *',
      'Allow: /',
      'Allow: /about',
      'Allow: /privacy-terms',
      'Disallow: /api/',
      'Disallow: /dashboard',
      'Disallow: /calendar',
      'Disallow: /profile',
      'Disallow: /login',
      'Disallow: /register',
      '',
      `Sitemap: ${origin}/sitemap.xml`,
      '',
    ].join('\n');
    res.status(200).type('text/plain; charset=utf-8').send(body);
  });

  app.get(['/sitemap.xml', '/api/sitemap.xml'], (req, res) => {
    const origin = resolvePublicOrigin(req);
    const lastMod = '2026-12-18';
    const urls = [
      { path: '/', changefreq: 'weekly', priority: '1.0' },
      { path: '/about', changefreq: 'monthly', priority: '0.8' },
      { path: '/privacy-terms', changefreq: 'monthly', priority: '0.6' },
    ];
    const items = urls
      .map(
        (u) =>
          `  <url>\n    <loc>${origin}${u.path}</loc>\n    <lastmod>${lastMod}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
      )
      .join('\n');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</urlset>\n`;
    res.status(200).type('application/xml; charset=utf-8').send(xml);
  });

  // Verify DB readiness for all /api routes (cold-start safe on Vercel Fluid Compute).
  app.use('/api', ensureDb);

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      dbState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/profile', profileRoutes);
  app.use('/api/tasks', taskRoutes);

  app.use('/api', (_req, _res, next) => {
    next(new AppError(404, 'ROUTE_NOT_FOUND', 'API endpoint not found'));
  });

  // Serve Vite production bundle only in standalone/Docker mode; Vercel routes static assets separately.
  if (
    (process.env.SERVE_STATIC === 'true' || process.argv.includes('--serve-static')) &&
    !env.isVercel
  ) {
    const distDir = path.resolve(__dirname, '../../frontend/dist');
    if (fs.existsSync(distDir)) {
      app.use(
        express.static(distDir, {
          setHeaders(res, filePath) {
            if (filePath.endsWith('.webmanifest')) {
              res.type('application/manifest+json; charset=utf-8');
            }
          },
        })
      );
      app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.use(errorHandler);

  return app;
}

export const app: Express = createApp();
export default app;

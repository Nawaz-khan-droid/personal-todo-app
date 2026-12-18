import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const failures = [];
const passes = [];

function check(condition, label, detail = '') {
  if (condition) {
    passes.push(`PASS: ${label}`);
  } else {
    failures.push(`FAIL: ${label}${detail ? ` (${detail})` : ''}`);
  }
}

function readText(relPath) {
  const fullPath = path.join(ROOT_DIR, relPath);
  return fs.existsSync(fullPath) ? fs.readFileSync(fullPath, 'utf8') : null;
}

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

// 1. .gitignore, .vercelignore & private local exclude hygiene
const gitignore = readText('.gitignore') || '';
check(
  /^\.env$/m.test(gitignore) &&
    /^\.env\.\*$/m.test(gitignore) &&
    !/AGENTS\.md|\.cursor|\.claude|\.windsurf/i.test(gitignore),
  '.gitignore excludes .env and .env.* without advertising AI tool patterns'
);
const vercelignore = readText('.vercelignore') || '';
check(
  /^\.env$/m.test(vercelignore) && !/AGENTS\.md|\.cursor|\.claude|\.windsurf/i.test(vercelignore),
  '.vercelignore excludes .env without advertising AI tool patterns'
);
const gitLocalExclude = readText('.git/info/exclude') || '';
check(
  !fs.existsSync(path.join(ROOT_DIR, '.git')) || /^AGENTS\.md$/m.test(gitLocalExclude),
  '.git/info/exclude keeps AGENTS.md excluded locally'
);

// 2. .env key & format audit (never prints secret values)
const envText = readText('.env');
if (envText !== null) {
  const envMap = {};
  for (const line of envText.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/);
    if (match) envMap[match[1]] = match[2].trim();
  }
  const mongoUrl = envMap.MONGODB_URL || '';
  const jwtSecret = envMap.JWT_SECRET || '';
  check(Boolean(envMap.GITHUB_PAT), '.env defines GITHUB_PAT');
  check(
    /^mongodb(\+srv)?:\/\//.test(mongoUrl) && !/<.*>/.test(mongoUrl),
    '.env MONGODB_URL has valid scheme and no placeholder'
  );
  check(
    jwtSecret.length >= 32 && !/\s/.test(jwtSecret),
    '.env JWT_SECRET meets minimum strength (>=32 chars, no whitespace)'
  );
} else {
  passes.push('INFO: .env not present in CI environment (skipping local .env check)');
}

// 3. Git tracked files check for leaked .env or embedded credentials across .ts/.tsx/.js
let trackedFiles = [];
try {
  const out = execSync('git ls-files', { cwd: ROOT_DIR, encoding: 'utf8' });
  trackedFiles = out.split(/\r?\n/).filter(Boolean);
} catch {
  trackedFiles = [];
}
check(
  !trackedFiles.some(
    (f) => path.basename(f) === '.env' || /^\.env\.(?!example)/.test(path.basename(f))
  ),
  'No .env files are tracked by Git'
);
check(
  !trackedFiles.some((f) =>
    /^(?:AGENTS\.md|\.cursor.*|\.claude.*|\.windsurf.*)$/i.test(path.basename(f))
  ),
  'Zero AI/IDE instruction files tracked by Git'
);

const secretPatterns = [
  { name: 'GitHub PAT literal', regex: /\b(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/ },
  {
    name: 'Embedded MongoDB credential URI',
    regex: /mongodb(?:\+srv)?:\/\/(?!<db_user>)[^:\s]+:[^@\s<]+@[^\s]+/,
  },
];

const trackedLeaks = [];
for (const rel of trackedFiles) {
  if (rel === 'scripts/verify-security.mjs' || rel === '.env.example') continue;
  const content = readText(rel);
  if (!content) continue;
  for (const pat of secretPatterns) {
    if (pat.regex.test(content)) {
      trackedLeaks.push(`${rel} [${pat.name}]`);
    }
  }
}
check(
  trackedLeaks.length === 0,
  'Zero credential literals in tracked repository files',
  trackedLeaks.join(', ')
);

// 4. Full-stack TypeScript isolation, zero-`any`, and leak scan across frontend/, backend/, and api/
const backendTsConfig = readText('backend/tsconfig.json') || '';
const apiTsConfig = readText('api/tsconfig.json') || '';
const frontendTsConfig = readText('frontend/tsconfig.json') || '';

check(
  !fs.existsSync(path.join(ROOT_DIR, 'tsconfig.json')) &&
    Boolean(frontendTsConfig) &&
    Boolean(backendTsConfig) &&
    Boolean(apiTsConfig),
  'Strict per-workspace tsconfigs exist (frontend/, backend/, api/) without conflicting root tsconfig.json'
);

check(
  backendTsConfig.includes('"erasableSyntaxOnly": true') &&
    backendTsConfig.includes('"verbatimModuleSyntax": true') &&
    backendTsConfig.includes('"allowImportingTsExtensions": true') &&
    backendTsConfig.includes('"noEmit": true'),
  'backend/tsconfig.json enforces erasableSyntaxOnly, verbatimModuleSyntax, allowImportingTsExtensions, and noEmit'
);

const frontendFiles = walkFiles(path.join(ROOT_DIR, 'frontend'));
const backendFiles = walkFiles(path.join(ROOT_DIR, 'backend'));
const apiFiles = walkFiles(path.join(ROOT_DIR, 'api'));

const strayJs = [];
const frontendIssues = [];
const anyEscapes = [];
const credentialLeaksAll = [];

for (const fullPath of [...frontendFiles, ...backendFiles, ...apiFiles]) {
  const rel = path.relative(ROOT_DIR, fullPath).replace(/\\/g, '/');
  const isCode = rel.endsWith('.ts') || rel.endsWith('.tsx') || rel.endsWith('.js') || rel.endsWith('.jsx');

  if (
    (rel.startsWith('frontend/src/') ||
      rel.startsWith('backend/src/') ||
      rel.startsWith('backend/tests/') ||
      rel === 'api/index.js') &&
    (rel.endsWith('.js') || rel.endsWith('.jsx'))
  ) {
    strayJs.push(rel);
  }

  if (!isCode) continue;
  const content = fs.readFileSync(fullPath, 'utf8');

  if (rel.startsWith('frontend/')) {
    if (/\bdotenv\b/.test(content)) frontendIssues.push(`${rel}: dotenv`);
    if (/backend\/src|backend\\src/.test(content)) frontendIssues.push(`${rel}: backend import`);
    if (/VITE_(?:JWT|MONGO|GITHUB|SECRET)/i.test(content)) {
      frontendIssues.push(`${rel}: secret VITE_* var`);
    }
    if (/dangerouslySetInnerHTML|\beval\s*\(|\binnerHTML\b/.test(content)) {
      frontendIssues.push(`${rel}: unsafe XSS/eval sink`);
    }
    if (
      (rel.startsWith('frontend/src/') || rel.startsWith('frontend/public/')) &&
      /https?:\/\/localhost|127\.0\.0\.1|:5000|:5173/.test(content)
    ) {
      frontendIssues.push(`${rel}: hardcoded localhost or dev port`);
    }
  }

  if (rel.endsWith('.ts') || rel.endsWith('.tsx')) {
    if (/:\s*any\b|\bas\s+any\b|<any>/.test(content)) {
      anyEscapes.push(rel);
    }
  }

  for (const pat of secretPatterns) {
    if (pat.regex.test(content)) {
      credentialLeaksAll.push(`${rel} [${pat.name}]`);
    }
  }
}

check(
  strayJs.length === 0,
  'Zero obsolete .js/.jsx source duplicates in frontend/src, backend/src, backend/tests, or api/',
  strayJs.join(', ')
);
check(
  anyEscapes.length === 0,
  'Zero explicit TypeScript `any` annotations or assertions across frontend/, backend/, and api/',
  anyEscapes.join(', ')
);
check(
  frontendIssues.length === 0,
  'frontend/ (.ts/.tsx) contains zero secret env refs, dotenv, or backend imports',
  frontendIssues.join(', ')
);
check(
  credentialLeaksAll.length === 0,
  'Zero credential literals across workspace .ts/.tsx files',
  credentialLeaksAll.join(', ')
);

const aiTextMatches = [];
for (const rel of trackedFiles) {
  if (rel === 'scripts/verify-security.mjs') continue;
  if (/\.(png|jpg|jpeg|webp|ico|woff2?)$/i.test(rel)) continue;
  const content = readText(rel);
  if (!content) continue;
  if (/AGENTS\.md|\bMCP\b|Phase\s+[0-4]|Co-authored-by:|Generated by\b/i.test(content)) {
    aiTextMatches.push(rel);
  }
}
check(
  aiTextMatches.length === 0,
  'Zero AI/agent prompt or phase references across tracked repository files',
  aiTextMatches.join(', ')
);

const distDir = path.join(ROOT_DIR, 'frontend', 'dist');
const distIssues = [];
if (fs.existsSync(distDir)) {
  for (const fullPath of walkFiles(distDir)) {
    if (!/\.(html|js|css|txt|webmanifest|xml)$/i.test(fullPath)) continue;
    const rel = path.relative(ROOT_DIR, fullPath).replace(/\\/g, '/');
    const content = fs.readFileSync(fullPath, 'utf8');
    if (/localhost:(?:5000|5173)|127\.0\.0\.1|:5000|:5173/.test(content)) {
      distIssues.push(`${rel}: localhost/port`);
    }
    for (const pat of secretPatterns) {
      if (pat.regex.test(content)) distIssues.push(`${rel}: ${pat.name}`);
    }
  }
}
check(
  distIssues.length === 0,
  'frontend/dist contains zero hardcoded localhost URLs or credential literals',
  distIssues.join(', ')
);

// 5. Backend security & serverless config invariants
const envTs = readText('backend/src/config/env.ts') || '';
check(
  envTs.includes('process.env.MONGODB_URL') &&
    !envTs.includes('MONGODB_URI') &&
    envTs.includes("'personal_todo_app'"),
  "env.ts uses process.env.MONGODB_URL exclusively and defaults dbName to 'personal_todo_app'"
);

const dbTs = readText('backend/src/config/db.ts') || '';
check(
  dbTs.includes('maxPoolSize: 5') &&
    dbTs.includes('maxIdleTimeMS: 10000') &&
    dbTs.includes('bufferCommands: false') &&
    dbTs.includes('attachDatabasePool') &&
    dbTs.includes('autoIndex: !env.isProduction'),
  'db.ts enforces M0 pool settings, bufferCommands: false, attachDatabasePool, and disables autoIndex in production'
);

const cookiesTs = readText('backend/src/utils/cookies.ts') || '';
check(
  cookiesTs.includes('httpOnly: true') && cookiesTs.includes("sameSite: 'lax'"),
  "cookies.ts enforces httpOnly: true and sameSite: 'lax'"
);

const userTs = readText('backend/src/models/User.ts') || '';
check(
  /passwordHash:\s*\{[\s\S]*select:\s*false/.test(userTs),
  'User.ts excludes passwordHash from default projections (select: false)'
);

const appTs = readText('backend/src/app.ts') || '';
check(
  appTs.includes("'trust proxy', 1") &&
    appTs.includes("limit: '32kb'") &&
    appTs.includes('env.trustProxy') &&
    appTs.includes('contentSecurityPolicy') &&
    appTs.includes("scriptSrc: [\"'self'\"]") &&
    appTs.includes('referrerPolicy') &&
    appTs.includes('hsts:'),
  "app.ts configures Helmet CSP (script-src 'self'), HSTS, Referrer-Policy, trust proxy, 32kb limit, and CORS proxy guard"
);

const lockRaw = readText('package-lock.json') || '{}';
const lockJson = JSON.parse(lockRaw);
const nonNpmUrls = Object.entries(lockJson.packages || {})
  .filter(
    ([, pkg]) =>
      !pkg.link && pkg.resolved && !pkg.resolved.startsWith('https://registry.npmjs.org/')
  )
  .map(([name]) => name);
check(
  nonNpmUrls.length === 0,
  'package-lock.json tarballs resolve exclusively from https://registry.npmjs.org/',
  nonNpmUrls.join(', ')
);

// 6. Vercel config audit
const vercelRaw = readText('vercel.json') || '{}';
let vercelJson = {};
try {
  vercelJson = JSON.parse(vercelRaw);
} catch {
  vercelJson = {};
}
check(
  Array.isArray(vercelJson.regions) &&
    vercelJson.regions.length === 1 &&
    vercelJson.regions[0] === 'bom1',
  'vercel.json pins Hobby single region to bom1'
);
check(
  Array.isArray(vercelJson.rewrites) &&
    vercelJson.rewrites.some((r) => r.source === '/api/(.*)' && r.destination === '/api') &&
    vercelJson.rewrites.some((r) => r.destination === '/index.html') &&
    Array.isArray(vercelJson.headers) &&
    vercelJson.headers.some((h) =>
      Array.isArray(h.headers) &&
      h.headers.some((pair) => pair.key === 'Content-Security-Policy') &&
      h.headers.some((pair) => pair.key === 'X-Frame-Options')
    ),
  'vercel.json configures rewrites, SPA fallback, and CSP/frame security headers'
);

for (const msg of passes) console.log(msg);
for (const msg of failures) console.error(msg);

if (failures.length > 0) {
  console.error(`\nSecurity verification failed (${failures.length} check(s)).`);
  process.exit(1);
}

console.log(`\nSecurity verification passed (${passes.length} checks).`);

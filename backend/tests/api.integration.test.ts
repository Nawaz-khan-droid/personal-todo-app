import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import type http from 'node:http';
import net from 'node:net';
import { after, before, describe, it } from 'node:test';
import mongoose from 'mongoose';

// Force isolated test DB and quiet structured logs before dynamically importing app modules.
process.env.NODE_ENV = 'test';
process.env.MONGODB_DB_NAME = 'personal_todo_app_test';
process.env.LOG_SILENT = 'true';

const { dbConnect, dbDisconnect } = await import('../src/config/db.ts');
const { app } = await import('../src/app.ts');
const { User } = await import('../src/models/User.ts');
const { Session } = await import('../src/models/Session.ts');
const { LoginAttempt } = await import('../src/models/LoginAttempt.ts');
const { Task } = await import('../src/models/Task.ts');

interface RequestOptions {
  method?: string;
  body?: unknown;
  cookie?: string;
  bearer?: string;
  headers?: Record<string, string>;
}

interface HttpTestResponse<T = Record<string, unknown>> {
  res: globalThis.Response;
  status: number;
  json: T;
  setCookie: string | null;
}

function extractCookieToken(setCookieHeader: string | null, cookieName = 'ptodo_auth'): string {
  assert.ok(setCookieHeader, 'Expected Set-Cookie header to be present');
  const escaped = cookieName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = setCookieHeader.match(new RegExp(`${escaped}=([^;]+)`));
  assert.ok(match && match[1], `Expected cookie ${cookieName} in Set-Cookie`);
  return match[1];
}

async function requestJson<T = Record<string, unknown>>(
  baseUrl: string,
  path: string,
  { method = 'GET', body, cookie, bearer, headers = {} }: RequestOptions = {}
): Promise<HttpTestResponse<T>> {
  const reqHeaders: Record<string, string> = { ...headers };
  let payload: string | undefined;
  if (body !== undefined) {
    payload = typeof body === 'string' ? body : JSON.stringify(body);
    if (!reqHeaders['Content-Type'] && !reqHeaders['content-type']) {
      reqHeaders['Content-Type'] = 'application/json';
    }
  }
  if (cookie) reqHeaders.Cookie = `ptodo_auth=${cookie}`;
  if (bearer) reqHeaders.Authorization = `Bearer ${bearer}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: reqHeaders,
    body: payload,
  });

  const text = await res.text();
  let json: T;
  try {
    json = (text ? JSON.parse(text) : {}) as T;
  } catch {
    json = { raw: text } as unknown as T;
  }
  return { res, status: res.status, json, setCookie: res.headers.get('set-cookie') };
}

interface UserAuthJson {
  user: {
    id: string;
    name: string;
    email: string;
    version: number;
    passwordHash?: unknown;
    tokenVersion?: unknown;
  };
}

interface TaskItemJson {
  id: string;
  title: string;
  status: 'pending' | 'completed';
  dueAt: string | null;
  isAllDay: boolean;
  completedAt: string | null;
  version: number;
}

interface TaskSingleJson {
  task: TaskItemJson;
}

interface TaskListJson {
  tasks: TaskItemJson[];
}

interface TaskSummaryJson {
  summary: {
    total: number;
    pending: number;
    completed: number;
    overdue: number;
    upcoming: number;
    undatedPending: number;
    dueTodayPending: number;
    completedToday: number;
    tags: string[];
  };
}

interface ErrorJson {
  error: {
    code: string;
    message: string;
  };
}

describe('Personal To-Do App Multi-User API & Protocol Security Suite', () => {
  let server: http.Server | undefined;
  let baseUrl = '';

  let userAId = '';
  let userBId = '';
  let userACookie = '';
  let userASession2Cookie = '';
  let userABearer2 = '';
  let userBCookie = '';
  let overdueTaskId = '';
  let overdueTaskVersion = 0;
  let userBTaskId = '';

  const userAEmail = 'alice.test@example.com';
  const userBEmail = 'bob.test@example.com';
  const passwordA1 = 'AlicePass123!';
  const passwordA2 = 'AliceNewPass456!';
  const passwordB = 'BobPass123!';

  before(async () => {
    await dbConnect();
    assert.equal(mongoose.connection.name, 'personal_todo_app_test');

    await mongoose.connection.dropDatabase();
    await Promise.all([
      User.syncIndexes(),
      Session.syncIndexes(),
      LoginAttempt.syncIndexes(),
      Task.syncIndexes(),
    ]);

    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server?.once('listening', () => resolve()));
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    if (server) {
      const srv = server;
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
    if (mongoose.connection.readyState === 1 && mongoose.connection.name === 'personal_todo_app_test') {
      await mongoose.connection.dropDatabase();
    }
    await dbDisconnect();
  });

  it('emits security headers, correlation ID, and Secure/HttpOnly/SameSite=Lax flags behind HTTPS proxy', async () => {
    const health = await requestJson<{ dbState: string }>(baseUrl, '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.json.dbState, 'connected');
    assert.equal(health.res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(health.res.headers.get('x-frame-options'), 'DENY');
    assert.equal(health.res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    const csp = health.res.headers.get('content-security-policy') ?? '';
    assert.match(csp, /script-src 'self'/);
    assert.doesNotMatch(csp, /script-src[^;]*'unsafe-inline'/);
    assert.ok(health.res.headers.get('x-request-id'));

    const robotsRes = await fetch(`${baseUrl}/robots.txt`);
    assert.equal(robotsRes.status, 200);
    assert.match(robotsRes.headers.get('content-type') ?? '', /^text\/plain/i);
    const robotsTxt = await robotsRes.text();
    assert.match(robotsTxt, /Allow:\s*\/about/);
    assert.match(robotsTxt, /Disallow:\s*\/dashboard/);
    assert.match(robotsTxt, /Sitemap:\s*http:\/\/127\.0\.0\.1:\d+\/sitemap\.xml/);

    const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
    assert.equal(sitemapRes.status, 200);
    assert.match(sitemapRes.headers.get('content-type') ?? '', /^application\/xml/i);
    const sitemapXml = await sitemapRes.text();
    assert.match(sitemapXml, /<loc>http:\/\/127\.0\.0\.1:\d+\/<\/loc>/);
    assert.match(sitemapXml, /<loc>http:\/\/127\.0\.0\.1:\d+\/about<\/loc>/);
    assert.match(sitemapXml, /<loc>http:\/\/127\.0\.0\.1:\d+\/privacy-terms<\/loc>/);
    assert.doesNotMatch(sitemapXml, /\/dashboard|\/login|\/register/);

    const regA = await requestJson<UserAuthJson>(baseUrl, '/api/auth/register', {
      method: 'POST',
      headers: { 'X-Forwarded-Proto': 'https' },
      body: { name: 'Alice', email: userAEmail, password: passwordA1, rememberMe: false },
    });

    assert.equal(regA.status, 201);
    assert.ok(regA.json.user.id);
    assert.equal(regA.json.user.passwordHash, undefined);
    assert.equal(regA.json.user.tokenVersion, undefined);
    assert.match(regA.setCookie ?? '', /HttpOnly/);
    assert.match(regA.setCookie ?? '', /SameSite=Lax/);
    assert.match(regA.setCookie ?? '', /Path=\//);
    assert.match(regA.setCookie ?? '', /Secure/);
    assert.doesNotMatch(regA.setCookie ?? '', /Max-Age=/i);

    userAId = regA.json.user.id;
    userACookie = extractCookieToken(regA.setCookie);
  });

  it('enforces rememberMe=true Max-Age=30d and triggers MongoDB TTL 429 login lockout', async () => {
    const lockedEmail = 'bruteforce.target@example.com';
    for (let i = 0; i < 5; i += 1) {
      const failRes = await requestJson(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { email: lockedEmail, password: 'WrongPassword1!' },
      });
      assert.equal(failRes.status, 401);
    }

    const sixth = await requestJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: lockedEmail, password: 'WrongPassword1!' },
    });
    assert.equal(sixth.status, 429);
    assert.ok(Number(sixth.res.headers.get('retry-after')) >= 1);

    const login2 = await requestJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      headers: { 'X-Forwarded-Proto': 'https' },
      body: { email: userAEmail, password: passwordA1, rememberMe: true },
    });
    assert.equal(login2.status, 200);
    assert.match(login2.setCookie ?? '', /Max-Age=2592000/i);
    assert.match(login2.setCookie ?? '', /HttpOnly/);
    assert.match(login2.setCookie ?? '', /Secure/);

    userASession2Cookie = extractCookieToken(login2.setCookie);
    userABearer2 = userASession2Cookie;
  });

  it('rejects protocol abuse (415 non-JSON, 400 malformed JSON, 413 oversized payload, 403 CORS & spoofed X-Forwarded-Host)', async () => {
    const nonJson = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain',
        Cookie: `ptodo_auth=${userACookie}`,
      },
      body: '{"title":"Plaintext attack"}',
    });
    assert.equal(nonJson.status, 415);

    const malformed = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `ptodo_auth=${userACookie}`,
      },
      body: '{"title": "Broken JSON',
    });
    assert.equal(malformed.status, 400);

    const huge = await requestJson(baseUrl, '/api/tasks', {
      method: 'POST',
      cookie: userACookie,
      body: { title: 'Big', description: 'x'.repeat(40 * 1024) },
    });
    assert.equal(huge.status, 413);

    const badCors = await requestJson(baseUrl, '/api/tasks', {
      cookie: userACookie,
      headers: { Origin: 'https://malicious.example.com' },
    });
    assert.equal(badCors.status, 403);

    const spoofedForwardedHost = await requestJson(baseUrl, '/api/tasks', {
      cookie: userACookie,
      headers: {
        Origin: 'https://malicious.example.com',
        'X-Forwarded-Host': 'malicious.example.com',
      },
    });
    assert.equal(spoofedForwardedHost.status, 403);

    const sameHostOrigin = await requestJson(baseUrl, '/api/health', {
      headers: { Origin: baseUrl },
    });
    assert.equal(sameHostOrigin.status, 200);
    assert.equal(sameHostOrigin.res.headers.get('access-control-allow-origin'), baseUrl);
  });

  it('supports task overview buckets, null-safe dueAt sorting, search, toggle, and 409 OCC race condition', async () => {
    const now = Date.now();
    const yesterdayIso = new Date(now - 24 * 60 * 60 * 1000).toISOString();
    const tomorrowIso = new Date(now + 24 * 60 * 60 * 1000).toISOString();

    const t1 = await requestJson<TaskSingleJson>(baseUrl, '/api/tasks', {
      method: 'POST',
      cookie: userACookie,
      body: {
        title: 'Submit Sprint Report',
        description: 'Finalize slides',
        priority: 'high',
        dueAt: yesterdayIso,
      },
    });
    assert.equal(t1.status, 201);
    overdueTaskId = t1.json.task.id;
    overdueTaskVersion = t1.json.task.version;
    assert.equal(overdueTaskVersion, 1);

    const t2 = await requestJson<TaskSingleJson>(baseUrl, '/api/tasks', {
      method: 'POST',
      cookie: userACookie,
      body: {
        title: 'Doctor Appointment',
        description: 'Clinic visit',
        priority: 'medium',
        dueAt: tomorrowIso,
      },
    });
    assert.equal(t2.status, 201);

    const t3 = await requestJson<TaskSingleJson>(baseUrl, '/api/tasks', {
      method: 'POST',
      cookie: userACookie,
      body: {
        title: 'Buy Coffee Beans',
        description: 'Dark roast arabica',
        priority: 'low',
        dueAt: null,
      },
    });
    assert.equal(t3.status, 201);

    const summary = await requestJson<TaskSummaryJson>(baseUrl, '/api/tasks/summary', {
      cookie: userACookie,
    });
    assert.equal(summary.status, 200);
    assert.deepEqual(summary.json.summary, {
      total: 3,
      pending: 3,
      completed: 0,
      overdue: 1,
      upcoming: 1,
      undatedPending: 1,
      dueTodayPending: 0,
      completedToday: 0,
      tags: [],
    });

    // Verify priority 'none', tags, and subtasks checklist support
    const taggedTask = await requestJson<TaskSingleJson>(baseUrl, '/api/tasks', {
      method: 'POST',
      cookie: userACookie,
      body: {
        title: 'Quick Sync Note',
        priority: 'none',
        tags: ['Work', 'Planning', 'work'],
        subtasks: [
          { id: 'st-1', title: 'Draft agenda', completed: true },
          { id: 'st-2', title: 'Share notes', completed: false },
        ],
      },
    });
    assert.equal(taggedTask.status, 201);
    const taggedFilter = await requestJson<TaskListJson>(baseUrl, '/api/tasks?tag=work', {
      cookie: userACookie,
    });
    assert.equal(taggedFilter.status, 200);
    assert.equal(taggedFilter.json.tasks.length, 1);
    assert.equal(taggedFilter.json.tasks[0]?.title, 'Quick Sync Note');
    await requestJson(baseUrl, `/api/tasks/${taggedTask.json.task.id}`, {
      method: 'DELETE',
      cookie: userACookie,
    });

    const sortedByDue = await requestJson<TaskListJson>(baseUrl, '/api/tasks?sort=dueAt', {
      cookie: userACookie,
    });
    assert.equal(sortedByDue.status, 200);
    assert.deepEqual(
      sortedByDue.json.tasks.map((t) => t.title),
      ['Submit Sprint Report', 'Doctor Appointment', 'Buy Coffee Beans']
    );

    const searchRes = await requestJson<TaskListJson>(baseUrl, '/api/tasks?search=arabica', {
      cookie: userACookie,
    });
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.json.tasks.length, 1);
    assert.equal(searchRes.json.tasks[0]?.title, 'Buy Coffee Beans');

    const [race1, race2] = await Promise.all([
      requestJson<TaskSingleJson>(baseUrl, `/api/tasks/${overdueTaskId}`, {
        method: 'PATCH',
        cookie: userACookie,
        body: { title: 'Submit Sprint Report v2-A', version: overdueTaskVersion },
      }),
      requestJson<TaskSingleJson>(baseUrl, `/api/tasks/${overdueTaskId}`, {
        method: 'PATCH',
        cookie: userACookie,
        body: { title: 'Submit Sprint Report v2-B', version: overdueTaskVersion },
      }),
    ]);

    const statuses = [race1.status, race2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [200, 409]);
    const winner = race1.status === 200 ? race1 : race2;
    overdueTaskVersion = winner.json.task.version;
    assert.equal(overdueTaskVersion, 2);

    const completed = await requestJson<TaskSingleJson>(
      baseUrl,
      `/api/tasks/${overdueTaskId}/toggle`,
      {
        method: 'PATCH',
        cookie: userACookie,
        body: { version: overdueTaskVersion },
      }
    );
    assert.equal(completed.status, 200);
    assert.equal(completed.json.task.status, 'completed');
    assert.ok(completed.json.task.completedAt);

    const reopened = await requestJson<TaskSingleJson>(
      baseUrl,
      `/api/tasks/${overdueTaskId}/toggle`,
      {
        method: 'PATCH',
        cookie: userACookie,
        body: { version: completed.json.task.version },
      }
    );
    assert.equal(reopened.status, 200);
    assert.equal(reopened.json.task.status, 'pending');
    assert.equal(reopened.json.task.completedAt, null);
    overdueTaskVersion = reopened.json.task.version;
  });

  it('strictly isolates User B from reading, editing, toggling, or deleting User A tasks (404)', async () => {
    const regB = await requestJson<UserAuthJson>(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Bob', email: userBEmail, password: passwordB },
    });
    assert.equal(regB.status, 201);
    userBId = regB.json.user.id;
    userBCookie = extractCookieToken(regB.setCookie);

    const taskB = await requestJson<TaskSingleJson>(baseUrl, '/api/tasks', {
      method: 'POST',
      cookie: userBCookie,
      body: { title: 'Bob Private Task', priority: 'high' },
    });
    assert.equal(taskB.status, 201);
    userBTaskId = taskB.json.task.id;

    const getA = await requestJson(baseUrl, `/api/tasks/${overdueTaskId}`, { cookie: userBCookie });
    assert.equal(getA.status, 404);

    const patchA = await requestJson(baseUrl, `/api/tasks/${overdueTaskId}`, {
      method: 'PATCH',
      cookie: userBCookie,
      body: { title: 'Hijacked', version: overdueTaskVersion },
    });
    assert.equal(patchA.status, 404);

    const toggleA = await requestJson(baseUrl, `/api/tasks/${overdueTaskId}/toggle`, {
      method: 'PATCH',
      cookie: userBCookie,
      body: { version: overdueTaskVersion },
    });
    assert.equal(toggleA.status, 404);

    const deleteA = await requestJson(baseUrl, `/api/tasks/${overdueTaskId}`, {
      method: 'DELETE',
      cookie: userBCookie,
    });
    assert.equal(deleteA.status, 404);

    const listB = await requestJson<TaskListJson>(baseUrl, '/api/tasks', { cookie: userBCookie });
    assert.equal(listB.status, 200);
    assert.equal(listB.json.tasks.length, 1);
    assert.equal(listB.json.tasks[0]?.id, userBTaskId);
  });

  it('revokes single session on /logout (blocks copied cookie + Bearer replay) and all sessions on password change', async () => {
    const logout2 = await requestJson(baseUrl, '/api/auth/logout', {
      method: 'POST',
      cookie: userASession2Cookie,
    });
    assert.equal(logout2.status, 200);

    const replayCookie = await requestJson(baseUrl, '/api/tasks', { cookie: userASession2Cookie });
    assert.equal(replayCookie.status, 401);

    const replayBearer = await requestJson(baseUrl, '/api/tasks', { bearer: userABearer2 });
    assert.equal(replayBearer.status, 401);

    const device1StillWorks = await requestJson<UserAuthJson>(baseUrl, '/api/auth/me', {
      cookie: userACookie,
    });
    assert.equal(device1StillWorks.status, 200);

    const duplicateEmail = await requestJson(baseUrl, '/api/profile', {
      method: 'PATCH',
      cookie: userACookie,
      body: { email: userBEmail, version: device1StillWorks.json.user.version },
    });
    assert.equal(duplicateEmail.status, 409);

    const profileOk = await requestJson<UserAuthJson>(baseUrl, '/api/profile', {
      method: 'PATCH',
      cookie: userACookie,
      body: { name: 'Alice Updated', version: device1StillWorks.json.user.version },
    });
    assert.equal(profileOk.status, 200);
    assert.equal(profileOk.json.user.version, 2);

    const staleProfile = await requestJson(baseUrl, '/api/profile', {
      method: 'PATCH',
      cookie: userACookie,
      body: { name: 'Stale Name', version: 1 },
    });
    assert.equal(staleProfile.status, 409);

    const badPwdChange = await requestJson(baseUrl, '/api/profile/password', {
      method: 'PATCH',
      cookie: userACookie,
      body: { currentPassword: 'WrongPassword1!', newPassword: passwordA2 },
    });
    assert.equal(badPwdChange.status, 401);

    const okPwdChange = await requestJson(baseUrl, '/api/profile/password', {
      method: 'PATCH',
      cookie: userACookie,
      body: { currentPassword: passwordA1, newPassword: passwordA2 },
    });
    assert.equal(okPwdChange.status, 200);

    const oldDevice1Replay = await requestJson(baseUrl, '/api/tasks', { cookie: userACookie });
    assert.equal(oldDevice1Replay.status, 401);

    const relogin = await requestJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: userAEmail, password: passwordA2, rememberMe: false },
    });
    assert.equal(relogin.status, 200);
    userACookie = extractCookieToken(relogin.setCookie);
  });

  it('supports isAllDay tasks and bounded calendar date-range queries while enforcing range guardrails', async () => {
    const dayStart = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    dayStart.setUTCHours(23, 59, 59, 999);
    const allDayRes = await requestJson<TaskSingleJson>(baseUrl, '/api/tasks', {
      method: 'POST',
      cookie: userACookie,
      body: {
        title: 'All-day Calendar Event',
        priority: 'medium',
        dueAt: dayStart.toISOString(),
        isAllDay: true,
      },
    });
    assert.equal(allDayRes.status, 201);
    assert.equal(allDayRes.json.task.isAllDay, true);

    const undatedAllDayRes = await requestJson<TaskSingleJson>(baseUrl, '/api/tasks', {
      method: 'POST',
      cookie: userACookie,
      body: {
        title: 'Undated Ignores AllDay',
        dueAt: null,
        isAllDay: true,
      },
    });
    assert.equal(undatedAllDayRes.status, 201);
    assert.equal(undatedAllDayRes.json.task.isAllDay, false);

    const fromBound = new Date(dayStart.getTime() - 24 * 60 * 60 * 1000).toISOString();
    const toBound = new Date(dayStart.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const calRes = await requestJson<TaskListJson>(
      baseUrl,
      `/api/tasks?view=calendar&from=${encodeURIComponent(fromBound)}&to=${encodeURIComponent(toBound)}&limit=200`,
      { cookie: userACookie }
    );
    assert.equal(calRes.status, 200);
    assert.ok(calRes.json.tasks.some((t) => t.id === allDayRes.json.task.id));
    assert.ok(!calRes.json.tasks.some((t) => t.id === undatedAllDayRes.json.task.id));

    const clearDueRes = await requestJson<TaskSingleJson>(
      baseUrl,
      `/api/tasks/${allDayRes.json.task.id}`,
      {
        method: 'PATCH',
        cookie: userACookie,
        body: { version: allDayRes.json.task.version, dueAt: null },
      }
    );
    assert.equal(clearDueRes.status, 200);
    assert.equal(clearDueRes.json.task.dueAt, null);
    assert.equal(clearDueRes.json.task.isAllDay, false);

    const missingTo = await requestJson<ErrorJson>(
      baseUrl,
      `/api/tasks?view=calendar&from=${encodeURIComponent(fromBound)}`,
      { cookie: userACookie }
    );
    assert.equal(missingTo.status, 400);
    assert.equal(missingTo.json.error.code, 'VALIDATION_ERROR');

    const reversedBounds = await requestJson<ErrorJson>(
      baseUrl,
      `/api/tasks?view=calendar&from=${encodeURIComponent(toBound)}&to=${encodeURIComponent(fromBound)}`,
      { cookie: userACookie }
    );
    assert.equal(reversedBounds.status, 400);

    const tooWide = await requestJson<ErrorJson>(
      baseUrl,
      `/api/tasks?view=calendar&from=${encodeURIComponent(fromBound)}&to=${encodeURIComponent(
        new Date(dayStart.getTime() + 60 * 24 * 60 * 60 * 1000).toISOString()
      )}`,
      { cookie: userACookie }
    );
    assert.equal(tooWide.status, 400);

    const limitWithoutRange = await requestJson<ErrorJson>(
      baseUrl,
      '/api/tasks?view=all&limit=100',
      { cookie: userACookie }
    );
    assert.equal(limitWithoutRange.status, 400);
  });

  it('blocks MongoDB NoSQL operator injection and unknown keys across auth, profile, and tasks at Zod boundary (400)', async () => {
    const loginInj = await requestJson<ErrorJson>(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: { $gt: '' }, password: { $gt: '' } },
    });
    assert.equal(loginInj.status, 400);
    assert.equal(loginInj.json.error.code, 'VALIDATION_ERROR');

    const regInj = await requestJson<ErrorJson>(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { email: { $gt: '' }, password: { $gt: '' } },
    });
    assert.equal(regInj.status, 400);
    assert.equal(regInj.json.error.code, 'VALIDATION_ERROR');

    const regExtraKey = await requestJson<ErrorJson>(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Mallory',
        email: 'mallory@example.com',
        password: 'Password123!',
        tokenVersion: 99,
      },
    });
    assert.equal(regExtraKey.status, 400);
    assert.equal(regExtraKey.json.error.code, 'VALIDATION_ERROR');

    const createTaskOp = await requestJson<ErrorJson>(baseUrl, '/api/tasks', {
      method: 'POST',
      cookie: userACookie,
      body: { title: { $ne: null } },
    });
    assert.equal(createTaskOp.status, 400);
    assert.equal(createTaskOp.json.error.code, 'VALIDATION_ERROR');

    const createTaskOwnershipInject = await requestJson<ErrorJson>(baseUrl, '/api/tasks', {
      method: 'POST',
      cookie: userACookie,
      body: { title: 'Legit Title', userId: userBId },
    });
    assert.equal(createTaskOwnershipInject.status, 400);
    assert.equal(createTaskOwnershipInject.json.error.code, 'VALIDATION_ERROR');

    const patchTaskOp = await requestJson<ErrorJson>(baseUrl, `/api/tasks/${overdueTaskId}`, {
      method: 'PATCH',
      cookie: userACookie,
      body: { title: 'Updated', version: { $gt: -1 } },
    });
    assert.equal(patchTaskOp.status, 400);
    assert.equal(patchTaskOp.json.error.code, 'VALIDATION_ERROR');

    const invalidIdParam = await requestJson<ErrorJson>(
      baseUrl,
      '/api/tasks/not-a-valid-objectid',
      { cookie: userACookie }
    );
    assert.equal(invalidIdParam.status, 400);
    assert.equal(invalidIdParam.json.error.code, 'VALIDATION_ERROR');

    const queryBothInj = await requestJson<ErrorJson>(
      baseUrl,
      '/api/tasks?search[$regex]=.*&status[$ne]=completed',
      { cookie: userACookie }
    );
    assert.equal(queryBothInj.status, 400);
    assert.equal(queryBothInj.json.error.code, 'VALIDATION_ERROR');

    const queryUnknownOp = await requestJson<ErrorJson>(
      baseUrl,
      '/api/tasks?status[$ne]=completed',
      { cookie: userACookie }
    );
    assert.equal(queryUnknownOp.status, 400);
    assert.equal(queryUnknownOp.json.error.code, 'VALIDATION_ERROR');

    const profileInj = await requestJson<ErrorJson>(baseUrl, '/api/profile', {
      method: 'PATCH',
      cookie: userACookie,
      body: { name: { $ne: '' }, version: 2 },
    });
    assert.equal(profileInj.status, 400);
    assert.equal(profileInj.json.error.code, 'VALIDATION_ERROR');
  });

  it('atomically deletes User A tasks, sessions, and account via DELETE /api/profile while keeping User B intact', async () => {
    const wrongDelete = await requestJson(baseUrl, '/api/profile', {
      method: 'DELETE',
      cookie: userACookie,
      body: { currentPassword: 'WrongPassword1!' },
    });
    assert.equal(wrongDelete.status, 401);

    const okDelete = await requestJson<{ deleted: boolean }>(baseUrl, '/api/profile', {
      method: 'DELETE',
      cookie: userACookie,
      headers: { 'X-Forwarded-Proto': 'https' },
      body: { currentPassword: passwordA2 },
    });
    assert.equal(okDelete.status, 200);
    assert.equal(okDelete.json.deleted, true);
    assert.match(okDelete.setCookie ?? '', /ptodo_auth=;/);

    const postDeleteCookie = await requestJson(baseUrl, '/api/tasks', { cookie: userACookie });
    assert.equal(postDeleteCookie.status, 401);
    const postDeleteBearer = await requestJson(baseUrl, '/api/tasks', { bearer: userACookie });
    assert.equal(postDeleteBearer.status, 401);

    const [aUsers, aTasks, aSessions] = await Promise.all([
      User.countDocuments({ _id: userAId }),
      Task.countDocuments({ userId: userAId }),
      Session.countDocuments({ userId: userAId }),
    ]);
    assert.equal(aUsers, 0);
    assert.equal(aTasks, 0);
    assert.equal(aSessions, 0);

    const [bUsers, bTasks, bSessions] = await Promise.all([
      User.countDocuments({ _id: userBId }),
      Task.countDocuments({ userId: userBId }),
      Session.countDocuments({ userId: userBId }),
    ]);
    assert.equal(bUsers, 1);
    assert.equal(bTasks, 1);
    assert.ok(bSessions >= 1);
  });

  it('persists rememberMe=true sessions across full server restarts and port changes in production localhost mode', async () => {
    async function allocateFreePort(): Promise<number> {
      return new Promise((resolve, reject) => {
        const probe = net.createServer();
        probe.once('error', reject);
        probe.listen(0, '127.0.0.1', () => {
          const addr = probe.address();
          probe.close((err) => {
            if (err) reject(err);
            else if (addr && typeof addr === 'object') resolve(addr.port);
            else reject(new Error('Failed to allocate free port'));
          });
        });
      });
    }

    async function spawnServerOnPort(port: number): Promise<ChildProcess> {
      const child = spawn(process.execPath, ['src/server.ts'], {
        cwd: process.cwd(),
        env: {
          ...process.env,
          NODE_ENV: 'production',
          PORT: String(port),
          MONGODB_DB_NAME: 'personal_todo_app_test',
          LOG_SILENT: 'true',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let stderr = '';
      child.stderr?.on('data', (chunk: Buffer) => {
        stderr += chunk.toString();
      });

      const deadline = Date.now() + 15_000;
      while (Date.now() < deadline) {
        if (child.exitCode !== null) {
          throw new Error(`Spawned server exited early (${child.exitCode}): ${stderr}`);
        }
        try {
          const res = await fetch(`http://localhost:${port}/api/health`);
          if (res.ok) return child;
        } catch {
          // Server still starting up.
        }
        await new Promise((r) => setTimeout(r, 150));
      }

      child.kill();
      throw new Error(`Timed out waiting for server on port ${port}: ${stderr}`);
    }

    async function stopChild(child: ChildProcess | null): Promise<void> {
      if (!child || child.exitCode !== null) return;
      await new Promise<void>((resolve) => {
        child.once('exit', () => resolve());
        child.kill();
        setTimeout(resolve, 3000);
      });
    }

    const port1 = await allocateFreePort();
    const port2 = await allocateFreePort();
    let proc1: ChildProcess | null = null;
    let proc2: ChildProcess | null = null;

    try {
      proc1 = await spawnServerOnPort(port1);

      const prodHealth = await fetch(`http://localhost:${port1}/api/health`);
      assert.equal(prodHealth.status, 200);
      assert.match(
        prodHealth.headers.get('strict-transport-security') ?? '',
        /max-age=31536000/
      );

      const login1 = await requestJson<UserAuthJson & { session: { rememberMe: boolean } }>(
        `http://localhost:${port1}`,
        '/api/auth/login',
        {
          method: 'POST',
          body: { email: userBEmail, password: passwordB, rememberMe: true },
        }
      );
      assert.equal(login1.status, 200);
      assert.equal(login1.json.session.rememberMe, true);
      assert.match(login1.setCookie ?? '', /Max-Age=2592000/i);
      assert.match(login1.setCookie ?? '', /HttpOnly/i);
      assert.match(login1.setCookie ?? '', /SameSite=Lax/i);
      assert.doesNotMatch(login1.setCookie ?? '', /;\s*Secure\b/i);

      const persistedCookie = extractCookieToken(login1.setCookie);

      await stopChild(proc1);
      proc1 = null;

      proc2 = await spawnServerOnPort(port2);

      const me2 = await requestJson<UserAuthJson & { session: { rememberMe: boolean } }>(
        `http://localhost:${port2}`,
        '/api/auth/me',
        { cookie: persistedCookie }
      );
      assert.equal(me2.status, 200);
      assert.equal(me2.json.user.email, userBEmail);
      assert.equal(me2.json.session.rememberMe, true);
    } finally {
      await stopChild(proc1);
      await stopChild(proc2);
    }
  });
});

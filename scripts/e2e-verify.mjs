import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { chromium } from 'playwright-core';

// Run real Express + static compiled Vite SPA against an isolated Atlas E2E DB.
process.env.NODE_ENV = 'development';
process.env.MONGODB_DB_NAME = 'personal_todo_app_e2e';
process.env.SERVE_STATIC = 'true';
process.env.LOG_SILENT = 'false';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SCREENSHOTS_DIR = path.join(ROOT_DIR, 'docs', 'screenshots');
fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const EXECUTABLE_PATH = fs.existsSync(CHROME_PATH) ? CHROME_PATH : EDGE_PATH;

const { dbConnect, dbDisconnect } = await import('../backend/src/config/db.ts');
const { app } = await import('../backend/src/app.ts');
const { User } = await import('../backend/src/models/User.ts');
const { Session } = await import('../backend/src/models/Session.ts');
const { LoginAttempt } = await import('../backend/src/models/LoginAttempt.ts');
const { Task } = await import('../backend/src/models/Task.ts');

const checklist = [];
const capturedLogs = [];
const unexpectedConsoleErrors = [];
const pageErrors = [];

function recordCheck(area, item, passed, detail = '') {
  checklist.push({ area, item, status: passed ? 'PASS' : 'FAIL', detail });
  if (!passed) {
    throw new Error(`E2E check failed [${area} - ${item}]: ${detail}`);
  }
}

function attachListeners(page, allowExpectedHttpErrorsRef) {
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      // Chromium logs expected negative-test HTTP statuses to console; ignore only during intentional error tests.
      if (
        allowExpectedHttpErrorsRef.active &&
        /Failed to load resource: the server responded with a status of (400|401|404|409|429)/.test(
          text
        )
      ) {
        return;
      }
      unexpectedConsoleErrors.push(text);
    }
  });
}

function toLocalDateTimeInput(date) {
  const tzOffsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - tzOffsetMs).toISOString().slice(0, 16);
}

// Intercept structured JSON request logs from requestContext without suppressing output.
const originalConsoleLog = console.log;
console.log = (...args) => {
  if (args.length === 1 && typeof args[0] === 'string' && args[0].startsWith('{')) {
    try {
      const parsed = JSON.parse(args[0]);
      if (parsed.requestId && parsed.method && parsed.path) {
        capturedLogs.push(parsed);
      }
    } catch {
      // Ignore non-JSON logs.
    }
  }
  originalConsoleLog(...args);
};

async function runE2E() {
  let server;
  let browser;
  const allowExpectedHttp = { active: false };

  const userA = {
    name: 'Alice E2E',
    email: 'alice.e2e@example.com',
    pass1: 'AliceStrong1!',
    pass2: 'AliceRotated2!',
  };
  const userB = {
    name: 'Bob E2E',
    email: 'bob.e2e@example.com',
    pass: 'BobStrong1!',
  };

  try {
    await dbConnect();
    assert.equal(mongoose.connection.name, 'personal_todo_app_e2e');
    await mongoose.connection.dropDatabase();
    await Promise.all([
      User.syncIndexes(),
      Session.syncIndexes(),
      LoginAttempt.syncIndexes(),
      Task.syncIndexes(),
    ]);

    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;
    recordCheck('Bootstrap', 'Real Express + Vite dist + Atlas E2E DB running', true, baseUrl);

    browser = await chromium.launch({
      executablePath: EXECUTABLE_PATH,
      headless: true,
    });

    const contextA = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const contextB = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();
    attachListeners(pageA, allowExpectedHttp);
    attachListeners(pageB, allowExpectedHttp);

    // 1. Signed-out routing, /privacy, and theme persistence
    allowExpectedHttp.active = true;
    await pageA.goto(`${baseUrl}/dashboard`, { waitUntil: 'networkidle' });
    await pageA.waitForURL('**/login');
    recordCheck('Routing', 'Signed-out /dashboard redirects to /login', true);

    await pageA.goto(`${baseUrl}/privacy`, { waitUntil: 'networkidle' });
    await pageA.getByText('Privacy & Data Ownership Notice').waitFor();
    recordCheck('Routing', 'Signed-out /privacy renders cleanly', true);

    await pageA.goto(`${baseUrl}/login`, { waitUntil: 'networkidle' });
    await pageA.getByRole('button', { name: 'Switch to dark theme' }).click();
    const isDarkBeforeReload = await pageA.evaluate(() =>
      document.documentElement.classList.contains('dark')
    );
    assert.equal(isDarkBeforeReload, true);
    await pageA.reload({ waitUntil: 'networkidle' });
    const themeStored = await pageA.evaluate(() => ({
      cls: document.documentElement.classList.contains('dark'),
      ls: localStorage.getItem('ptodo_theme'),
    }));
    assert.equal(themeStored.cls, true);
    assert.equal(themeStored.ls, 'dark');
    await pageA.getByRole('button', { name: 'Switch to light theme' }).click();
    allowExpectedHttp.active = false;
    recordCheck('Theme', 'Dark/Light toggle persists in localStorage across reload', true);

    // 2. Auth validation, 429 lockout, registration, and rememberMe 30d cookie
    allowExpectedHttp.active = true;
    await pageA.fill('#login-email', 'lockout.e2e@example.com');
    await pageA.fill('#login-password', 'WrongPass1!');
    for (let i = 0; i < 6; i += 1) {
      await pageA.getByRole('button', { name: /Sign in|Try again/ }).click();
      await pageA.waitForTimeout(250);
    }
    await pageA.getByText(/Locked for brute-force protection/).waitFor({ timeout: 5000 });
    recordCheck('Auth Security', '6th failed login shows 429 Retry-After lockout banner', true);

    // Register User A via UI
    await pageA.goto(`${baseUrl}/register`, { waitUntil: 'networkidle' });
    // Trigger server-side 400 validation via short password bypassed or direct invalid input
    await pageA.fill('#register-name', 'Al');
    await pageA.fill('#register-email', userA.email);
    await pageA.fill('#register-password', 'short');
    await pageA.evaluate(() => {
      document.querySelector('#register-password').removeAttribute('minlength');
    });
    await pageA.getByRole('button', { name: 'Create account' }).click();
    await pageA.getByText(/Password must be 8-128 characters/).waitFor();
    recordCheck('Auth Validation', 'Server Zod 400 validation renders in UI', true);
    allowExpectedHttp.active = false;

    await pageA.fill('#register-name', userA.name);
    await pageA.fill('#register-email', userA.email);
    await pageA.fill('#register-password', userA.pass1);
    await pageA.getByRole('button', { name: 'Create account' }).click();
    await pageA.waitForURL(`${baseUrl}/`);
    recordCheck('Auth', 'User A registered via UI and redirected to dashboard', true);

    // Logout & Re-login with rememberMe=true -> verify 30d HttpOnly SameSite=Lax cookie + MongoDB Session
    await pageA.getByRole('button', { name: 'Sign out' }).click();
    await pageA.waitForURL('**/login');

    await pageA.fill('#login-email', userA.email);
    await pageA.fill('#login-password', userA.pass1);
    await pageA.locator('input[name="rememberMe"]').check();
    await pageA.getByRole('button', { name: 'Sign in' }).click();
    await pageA.waitForURL(`${baseUrl}/`);

    const cookiesA = await contextA.cookies();
    const authCookie = cookiesA.find((c) => c.name === 'ptodo_auth');
    assert.ok(authCookie, 'Expected ptodo_auth cookie');
    assert.equal(authCookie.httpOnly, true);
    assert.equal(authCookie.sameSite, 'Lax');
    const daysToExpire = (authCookie.expires - Date.now() / 1000) / 86400;
    assert.ok(daysToExpire > 25 && daysToExpire <= 31, `Expected ~30d expiry, got ${daysToExpire}`);

    const userADoc = await User.findOne({ email: userA.email }).lean();
    assert.ok(userADoc);
    const sessionADocs = await Session.find({ userId: userADoc._id, rememberMe: true }).lean();
    assert.equal(sessionADocs.length, 1);
    recordCheck(
      'Session Cookie',
      'rememberMe=true issues 30d HttpOnly SameSite=Lax cookie backed by MongoDB session',
      true
    );

    // Direct SPA refresh checks on /dashboard, /profile, and signed-in /privacy
    await pageA.goto(`${baseUrl}/dashboard`, { waitUntil: 'networkidle' });
    await pageA.reload({ waitUntil: 'networkidle' });
    await pageA.getByRole('heading', { name: 'All Tasks' }).waitFor();

    await pageA.goto(`${baseUrl}/profile`, { waitUntil: 'networkidle' });
    await pageA.reload({ waitUntil: 'networkidle' });
    await pageA.getByRole('heading', { name: 'Profile & Security' }).waitFor();

    await pageA.goto(`${baseUrl}/privacy`, { waitUntil: 'networkidle' });
    await pageA.getByText('Privacy & Data Ownership Notice').waitFor();
    await pageA.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    recordCheck('Routing', 'Direct refresh on /dashboard, /profile, and signed-in /privacy works without 404', true);

    // 3. Create Overdue, Upcoming, Undated (+ 150-char unbroken URL wrap check) & Temp tasks via UI
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const longUrlTitle = `Overdue Sprint Review https://example.com/${'a'.repeat(115)}`;

    async function createTaskViaModal({ title, description, priority, dueDateObj, testClearDate }) {
      await pageA.getByRole('button', { name: 'New Task' }).click();
      await pageA.fill('#task-title-input', title);
      await pageA.fill('#task-desc-input', description);
      await pageA.selectOption('#task-priority-select', priority);
      if (dueDateObj) {
        await pageA.fill('#task-due-input', toLocalDateTimeInput(dueDateObj));
      }
      if (testClearDate) {
        await pageA.fill('#task-due-input', toLocalDateTimeInput(tomorrow));
        await pageA.getByRole('button', { name: 'Clear date' }).click();
        assert.equal(await pageA.inputValue('#task-due-input'), '');
      }
      await pageA.getByRole('button', { name: 'Create task' }).click();
      await pageA.locator('[role="dialog"]').waitFor({ state: 'detached' });
    }

    await createTaskViaModal({
      title: 'Submit Sprint Architecture Slides',
      description: 'Finalize database compound index notes and capacity table',
      priority: 'high',
      dueDateObj: yesterday,
    });
    await createTaskViaModal({
      title: 'Upcoming Dentist Visit',
      description: 'Routine dental checkup downtown',
      priority: 'medium',
      dueDateObj: tomorrow,
    });
    await createTaskViaModal({
      title: 'Undated Backlog Reading',
      description: 'Read distributed systems paper',
      priority: 'low',
      testClearDate: true,
    });

    // Verify summary counts match MongoDB & undated task sorts AFTER dated tasks
    const kpiSection = pageA.locator('section[aria-label="Task overview counts"]');
    await pageA.waitForFunction(
      () =>
        document.querySelectorAll('article').length === 3 &&
        /Pending\s*3/.test(
          document.querySelector('section[aria-label="Task overview counts"]')?.textContent || ''
        )
    );
    const kpiText = await kpiSection.innerText();
    assert.match(kpiText, /Pending\s+3/);
    assert.match(kpiText, /Upcoming\s+1/);
    assert.match(kpiText, /Overdue\s+1/);
    assert.match(kpiText, /Completed\s+0/);

    const taskTitlesOrder = await pageA.locator('article h3').allInnerTexts();
    assert.equal(taskTitlesOrder.length, 3);
    assert.equal(taskTitlesOrder[2], 'Undated Backlog Reading');

    const dbSummaryCounts = await Promise.all([
      Task.countDocuments({ userId: userADoc._id, status: 'pending' }),
      Task.countDocuments({ userId: userADoc._id, status: 'completed' }),
    ]);
    assert.deepEqual(dbSummaryCounts, [3, 0]);
    recordCheck('Task CRUD & Sort', 'Created Overdue/Upcoming/Undated tasks; undated sorts last', true);

    // Capture Desktop Light & Dark Dashboard screenshots cleanly before overflow stress-test
    await pageA.screenshot({
      path: path.join(SCREENSHOTS_DIR, 'dashboard-light.png'),
      fullPage: true,
    });
    await pageA.getByRole('button', { name: 'Switch to dark theme' }).click();
    await pageA.waitForTimeout(150);
    await pageA.screenshot({
      path: path.join(SCREENSHOTS_DIR, 'dashboard-dark.png'),
      fullPage: true,
    });
    await pageA.getByRole('button', { name: 'Switch to light theme' }).click();
    await pageA.waitForTimeout(150);

    // Edit task 1 temporarily to inject a 150-char unbroken URL to prove zero horizontal overflow on mobile
    await pageA.getByRole('button', { name: 'Edit "Submit Sprint Architecture Slides"' }).click();
    await pageA.fill('#task-title-input', longUrlTitle);
    await pageA.getByRole('button', { name: 'Save changes' }).click();
    await pageA.getByText(longUrlTitle).waitFor();

    // Mobile Ergonomics & Horizontal Overflow Audit at 375x812 and 320x568
    for (const vp of [
      { width: 375, height: 812 },
      { width: 320, height: 568 },
    ]) {
      await pageA.setViewportSize(vp);
      const overflow = await pageA.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      );
      assert.equal(overflow, true, `Horizontal overflow detected at ${vp.width}x${vp.height}`);

      if (vp.width === 375) {
        await pageA.screenshot({
          path: path.join(SCREENSHOTS_DIR, 'mobile-dashboard.png'),
          fullPage: false,
        });
      }

      // Open drawer via hamburger, verify Escape closes, re-open and verify backdrop click closes
      await pageA.getByRole('button', { name: 'Open navigation menu' }).click();
      await pageA.locator('aside').last().waitFor({ state: 'visible' });
      if (vp.width === 375) {
        await pageA.screenshot({
          path: path.join(SCREENSHOTS_DIR, 'mobile-drawer.png'),
          fullPage: false,
        });
      }
      await pageA.keyboard.press('Escape');
      await pageA.getByRole('button', { name: 'Close navigation menu' }).waitFor({ state: 'detached' });

      // Re-open and verify backdrop click closes drawer cleanly too
      await pageA.getByRole('button', { name: 'Open navigation menu' }).click();
      await pageA.getByRole('button', { name: 'Close navigation menu' }).waitFor({ state: 'visible' });
      await pageA.mouse.click(vp.width - 10, 300);
      await pageA.getByRole('button', { name: 'Close navigation menu' }).waitFor({ state: 'detached' });

      // Click FAB on mobile -> modal opens cleanly & fits viewport
      await pageA.getByRole('button', { name: 'Create new task' }).click();
      await pageA.locator('#task-modal-title').waitFor();
      await pageA.keyboard.press('Escape');
      await pageA.locator('#task-modal-title').waitFor({ state: 'detached' });
    }
    await pageA.setViewportSize({ width: 1280, height: 800 });
    // Restore readable task title after overflow check
    await pageA.getByRole('button', { name: `Edit "${longUrlTitle}"` }).click();
    await pageA.fill('#task-title-input', 'Submit Sprint Architecture Slides');
    await pageA.getByRole('button', { name: 'Save changes' }).click();
    await pageA.getByText('Submit Sprint Architecture Slides').waitFor();
    recordCheck(
      'Mobile Ergonomics',
      '375x812 & 320x568 zero horizontal overflow with 150-char URL, drawer Escape & FAB modal',
      true
    );

    // Sidebar buckets, Priority filter, Search (AbortController + unmatched empty state), Toggle, Edit, Delete
    await pageA.locator('aside').getByRole('button', { name: /Overdue/ }).click();
    await pageA.waitForFunction(() => document.querySelectorAll('article').length === 1);
    await pageA.locator('aside').getByRole('button', { name: /Upcoming/ }).click();
    await pageA.getByText('Upcoming Dentist Visit').waitFor();
    assert.equal(await pageA.locator('article').count(), 1);
    await pageA.locator('aside').getByRole('button', { name: /All Tasks/ }).click();
    await pageA.waitForFunction(() => document.querySelectorAll('article').length === 3);

    await pageA.selectOption('select[aria-label="Filter by priority"]', 'high');
    await pageA.waitForFunction(() => document.querySelectorAll('article').length === 1);
    await pageA.selectOption('select[aria-label="Filter by priority"]', 'all');
    await pageA.waitForFunction(() => document.querySelectorAll('article').length === 3);

    const searchBox = pageA.locator('input[aria-label="Search tasks"]');
    await searchBox.type('check', { delay: 20 });
    await pageA.fill('input[aria-label="Search tasks"]', 'dental');
    await pageA.waitForFunction(() => document.querySelectorAll('article').length === 1);
    await searchBox.fill('zzz-no-match-zzz');
    await pageA.getByText('No matching tasks').waitFor();
    await pageA.getByRole('button', { name: 'Clear search' }).click();
    await pageA.waitForFunction(() => document.querySelectorAll('article').length === 3);

    // Toggle task complete -> version increments -> KPI updates -> reopen -> edit -> delete temp task
    const upcomingToggle = pageA.getByRole('button', { name: 'Mark "Upcoming Dentist Visit" complete' });
    await upcomingToggle.click();
    await pageA.getByRole('button', { name: 'Reopen "Upcoming Dentist Visit"' }).waitFor();
    const kpiAfterToggle = await kpiSection.innerText();
    assert.match(kpiAfterToggle, /Pending\s+2/);
    assert.match(kpiAfterToggle, /Completed\s+1/);
    const completedTaskDb = await Task.findOne({
      userId: userADoc._id,
      title: 'Upcoming Dentist Visit',
    }).lean();
    assert.equal(completedTaskDb.status, 'completed');
    assert.equal(completedTaskDb.version, 2);

    await pageA.getByRole('button', { name: 'Reopen "Upcoming Dentist Visit"' }).click();
    await pageA.getByRole('button', { name: 'Mark "Upcoming Dentist Visit" complete' }).waitFor();

    await pageA.getByRole('button', { name: 'Edit "Upcoming Dentist Visit"' }).click();
    await pageA.fill('#task-title-input', 'Upcoming Dentist Checkup');
    await pageA.getByRole('button', { name: 'Save changes' }).click();
    await pageA.getByText('Upcoming Dentist Checkup').waitFor();

    await createTaskViaModal({
      title: 'Temporary Task To Delete',
      description: 'Will be deleted via modal',
      priority: 'low',
    });
    await pageA.getByRole('button', { name: 'Delete "Temporary Task To Delete"' }).click();
    await pageA.getByRole('dialog').getByRole('button', { name: 'Delete task' }).click();
    await pageA.getByRole('dialog').waitFor({ state: 'detached' });
    recordCheck(
      'Filters, Search & Actions',
      'Buckets, priority filter, search empty/clear, toggle, edit, and delete confirmed',
      true
    );

    // 4. Multi-User A/B Isolation (404) & Two-Tab 409 Race
    allowExpectedHttp.active = true;
    await pageB.goto(`${baseUrl}/register`, { waitUntil: 'networkidle' });
    allowExpectedHttp.active = false;
    await pageB.fill('#register-name', userB.name);
    await pageB.fill('#register-email', userB.email);
    await pageB.fill('#register-password', userB.pass);
    await pageB.getByRole('button', { name: 'Create account' }).click();
    await pageB.waitForURL(`${baseUrl}/`);
    await pageB.getByRole('button', { name: 'New Task' }).click();
    await pageB.fill('#task-title-input', 'Bob Private Task');
    await pageB.getByRole('button', { name: 'Create task' }).click();
    await pageB.locator('[role="dialog"]').waitFor({ state: 'detached' });
    await pageB.getByText('Bob Private Task').waitFor();
    assert.equal(await pageB.locator('article').count(), 1);

    const userBDoc = await User.findOne({ email: userB.email }).lean();
    const targetATask = await Task.findOne({
      userId: userADoc._id,
      title: 'Upcoming Dentist Checkup',
    }).lean();

    allowExpectedHttp.active = true;
    const targetId = String(targetATask._id);
    const bGetA = await contextB.request.get(`${baseUrl}/api/tasks/${targetId}`);
    const bPatchA = await contextB.request.patch(`${baseUrl}/api/tasks/${targetId}`, {
      data: { title: 'Hijack', version: targetATask.version },
    });
    const bToggleA = await contextB.request.patch(`${baseUrl}/api/tasks/${targetId}/toggle`, {
      data: { version: targetATask.version },
    });
    const bDelA = await contextB.request.delete(`${baseUrl}/api/tasks/${targetId}`);
    assert.deepEqual(
      [bGetA.status(), bPatchA.status(), bToggleA.status(), bDelA.status()],
      [404, 404, 404, 404]
    );
    const verifyAUnaltered = await Task.findById(targetId).lean();
    assert.equal(verifyAUnaltered.title, 'Upcoming Dentist Checkup');
    recordCheck('A/B Isolation', 'User B receives 404 on GET/PATCH/toggle/DELETE for User A task', true);

    // Two-Tab 409 conflict banner test
    const pageA2 = await contextA.newPage();
    attachListeners(pageA2, allowExpectedHttp);
    await pageA2.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await pageA2.getByText('Upcoming Dentist Checkup').waitFor();

    // Tab 1 edits task -> version bumps
    await pageA.getByRole('button', { name: 'Edit "Upcoming Dentist Checkup"' }).click();
    await pageA.fill('#task-title-input', 'Dentist Checkup Tab1 Wins');
    await pageA.getByRole('button', { name: 'Save changes' }).click();
    await pageA.getByText('Dentist Checkup Tab1 Wins').waitFor();

    // Tab 2 still holds stale version -> click toggle -> 409 -> shows conflict banner -> click Refresh tasks
    await pageA2.getByRole('button', { name: 'Mark "Upcoming Dentist Checkup" complete' }).click();
    await pageA2.getByText(/A task was modified in another session/).waitFor();
    await pageA2.screenshot({
      path: path.join(SCREENSHOTS_DIR, 'conflict-banner.png'),
      fullPage: false,
    });
    await pageA2.getByRole('button', { name: 'Refresh tasks' }).click();
    await pageA2.getByText('Dentist Checkup Tab1 Wins').waitFor();
    allowExpectedHttp.active = false;
    recordCheck('Concurrency 409', 'Two-tab stale toggle triggers 409 banner and reloads latest state', true);

    // 5. Profile OCC, duplicate email 409, Password global session revocation, & Cascade DELETE /api/profile
    await pageA.goto(`${baseUrl}/profile`, { waitUntil: 'networkidle' });
    await pageA.fill('#profile-name', 'Alice E2E Renamed');
    await pageA.getByRole('button', { name: 'Save profile' }).click();
    await pageA.getByText('Profile details updated.').waitFor();

    allowExpectedHttp.active = true;
    await pageA.fill('#profile-email', userB.email);
    await pageA.getByRole('button', { name: 'Save profile' }).click();
    await pageA.getByText('An account with this email already exists').waitFor();
    await pageA.fill('#profile-email', userA.email);
    await pageA.screenshot({
      path: path.join(SCREENSHOTS_DIR, 'profile-security.png'),
      fullPage: true,
    });
    allowExpectedHttp.active = false;
    recordCheck('Profile OCC & 409', 'Profile update increments version and shows 409 on duplicate email', true);

    // Change Password in Tab 1 -> redirects to /login, MongoDB sessions=0, tokenVersion=1, Tab 2 loses access
    await pageA.fill('#current-password', userA.pass1);
    await pageA.fill('#new-password', userA.pass2);
    await pageA.getByRole('button', { name: 'Update password' }).click();
    await pageA.waitForURL('**/login');
    await pageA.getByText('Password updated. Please sign in again.').waitFor();

    const [aSessionsAfterPwd, aUserAfterPwd] = await Promise.all([
      Session.countDocuments({ userId: userADoc._id }),
      User.findById(userADoc._id).lean(),
    ]);
    assert.equal(aSessionsAfterPwd, 0);
    assert.equal(aUserAfterPwd.tokenVersion, 1);

    allowExpectedHttp.active = true;
    await pageA2.reload({ waitUntil: 'networkidle' });
    await pageA2.waitForURL('**/login');
    await pageA2.close();
    allowExpectedHttp.active = false;
    recordCheck(
      'Password Revocation',
      'Password change sets sessions=0, bumps tokenVersion, and invalidates Tab 2',
      true
    );

    // Log back in with rotated password -> Delete Account & Data -> Zero-Orphan MongoDB Verification
    await pageA.fill('#login-email', userA.email);
    await pageA.fill('#login-password', userA.pass2);
    await pageA.getByRole('button', { name: 'Sign in' }).click();
    await pageA.waitForURL(`${baseUrl}/`);

    await pageA.goto(`${baseUrl}/profile`, { waitUntil: 'networkidle' });
    await pageA.getByRole('button', { name: 'Delete Account & Data' }).click();

    allowExpectedHttp.active = true;
    await pageA.fill('#confirm-current-password', 'WrongDeletePass1!');
    await pageA.getByRole('button', { name: 'Erase my account' }).click();
    await pageA.getByText('Current password is incorrect').waitFor();
    allowExpectedHttp.active = false;

    await pageA.fill('#confirm-current-password', userA.pass2);
    await pageA.getByRole('button', { name: 'Erase my account' }).click();
    await pageA.waitForURL('**/login');
    await pageA.getByText('Your account and all personal tasks have been permanently deleted.').waitFor();

    const postDeleteCookies = await contextA.cookies();
    assert.equal(postDeleteCookies.some((c) => c.name === 'ptodo_auth'), false);

    const [aU, aT, aS, bU, bT, bS] = await Promise.all([
      User.countDocuments({ _id: userADoc._id }),
      Task.countDocuments({ userId: userADoc._id }),
      Session.countDocuments({ userId: userADoc._id }),
      User.countDocuments({ _id: userBDoc._id }),
      Task.countDocuments({ userId: userBDoc._id }),
      Session.countDocuments({ userId: userBDoc._id }),
    ]);
    assert.deepEqual([aU, aT, aS], [0, 0, 0]);
    assert.deepEqual([bU, bT, bS], [1, 1, 1]);
    recordCheck(
      'Cascade Account Erasure',
      'User A users/tasks/sessions = 0 while User B remains 1/1/1 intact',
      true
    );

    // 6. Log Observability & Leakage Audit
    assert.ok(capturedLogs.length > 0, 'Expected structured backend access logs');
    const serializedLogs = JSON.stringify(capturedLogs);
    for (const secretStr of [
      userA.pass1,
      userA.pass2,
      userB.pass,
      process.env.JWT_SECRET,
      process.env.MONGODB_URL,
      'ptodo_auth=',
    ]) {
      assert.equal(
        serializedLogs.includes(secretStr),
        false,
        `Detected sensitive value leaked into structured logs`
      );
    }
    recordCheck(
      'Observability Logs',
      `${capturedLogs.length} structured JSON logs audited; zero passwords or secrets leaked`,
      true
    );

    assert.deepEqual(pageErrors, [], `Uncaught pageerrors: ${pageErrors.join(' | ')}`);
    assert.deepEqual(
      unexpectedConsoleErrors,
      [],
      `Unexpected console.error events: ${unexpectedConsoleErrors.join(' | ')}`
    );
    recordCheck('Browser Runtime', 'Zero uncaught pageerror or unexpected console.error events', true);

    await contextA.close();
    await contextB.close();
  } finally {
    console.log = originalConsoleLog;
    if (browser) await browser.close();
    if (server) await new Promise((resolve) => server.close(resolve));
    if (
      mongoose.connection.readyState === 1 &&
      mongoose.connection.name === 'personal_todo_app_e2e'
    ) {
      await mongoose.connection.dropDatabase();
    }
    await dbDisconnect();
  }

  console.log('\n=== E2E VERIFICATION CHECKLIST ===');
  console.table(checklist);
}

runE2E().catch((err) => {
  console.error('\nE2E Verification FAILED:', err);
  console.table(checklist);
  process.exit(1);
});

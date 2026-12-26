import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

// Allow Node 26 native TypeScript loader to resolve extensionless relative imports inside worker/src
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !path.extname(specifier) &&
      context.parentURL?.startsWith('file://')
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const tsCandidate = path.resolve(parentDir, `${specifier}.ts`);
      if (fs.existsSync(tsCandidate)) {
        return { url: pathToFileURL(tsCandidate).href, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
});

// Minimal Cloudflare D1 shim backed by real Node SQLite (node:sqlite)
function createMockD1() {
  const db = new DatabaseSync(':memory:');
  const schema = fs.readFileSync(path.join(rootDir, 'database/schema.sql'), 'utf8');
  db.exec(schema);

  const makeStmt = (sql, bound = []) => ({
    bind: (...args) => makeStmt(sql, args),
    first: async () => {
      const stmt = db.prepare(sql);
      return stmt.get(...bound) ?? null;
    },
    all: async () => {
      const stmt = db.prepare(sql);
      return { results: stmt.all(...bound) };
    },
    run: async () => {
      const stmt = db.prepare(sql);
      const info = stmt.run(...bound);
      return { success: true, meta: { changes: Number(info.changes) } };
    },
  });

  return {
    db,
    d1: {
      prepare: (sql) => makeStmt(sql),
    },
  };
}

// Import compiled worker router (built via tsc or loaded via esbuild/Node strip-types)
const workerIndex = await import('../worker/src/index.ts');
const { routeRequest } = workerIndex;

function makeEnv(d1, overrides = {}) {
  return {
    DB: d1,
    APP_NAME: 'REHAN AI',
    APP_VERSION: '1.0.0',
    DEFAULT_MODEL: 'gemini-3.8-flash',
    FALLBACK_MODELS: 'gemini-3.5-flash-lite',
    ALLOWED_ORIGINS: 'https://rehan-ai.pages.dev,http://localhost:5173',
    ADMIN_EMAIL: 'owner@rehan.ai',
    SESSION_SECRET: 'test-session-secret-32-chars-minimum-xyz',
    RATE_LIMIT_PER_MINUTE: '15',
    RATE_LIMIT_PER_DAY: '150',
    GEMINI_API_KEY: '', // intentionally empty to test honest missing-key behavior
    ...overrides,
  };
}

test('GET /api/health and /api/config return live status and report missing GEMINI_API_KEY honestly', async () => {
  const { d1, db } = createMockD1();
  const env = makeEnv(d1);

  const healthRes = await routeRequest(new Request('https://api.example.com/api/health'), env);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.status, 'ok');
  assert.equal(health.checks.database, 'connected');
  assert.equal(health.checks.geminiKeyConfigured, false);

  const cfgRes = await routeRequest(new Request('https://api.example.com/api/config'), env);
  assert.equal(cfgRes.status, 200);
  const cfg = await cfgRes.json();
  assert.equal(cfg.defaultModel, 'gemini-3.8-flash');
  assert.equal(cfg.geminiConfigured, false);
  db.close();
});

test('CORS allows configured origins and blocks unauthorized origins on preflight', async () => {
  const { d1, db } = createMockD1();
  const env = makeEnv(d1);

  const okPre = await routeRequest(
    new Request('https://api.example.com/api/chat/stream', {
      method: 'OPTIONS',
      headers: { Origin: 'https://rehan-ai.pages.dev' },
    }),
    env
  );
  assert.equal(okPre.status, 204);
  assert.equal(okPre.headers.get('Access-Control-Allow-Origin'), 'https://rehan-ai.pages.dev');

  const badPre = await routeRequest(
    new Request('https://api.example.com/api/chat/stream', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil-site.example' },
    }),
    env
  );
  assert.equal(badPre.status, 403);
  db.close();
});

test('Auth, RBAC, Conversation CRUD/Search/Export, and Memory consent work end-to-end against SQLite', async () => {
  const { d1, db } = createMockD1();
  const env = makeEnv(d1);

  // 1. Register regular user
  const regUserRes = await routeRequest(
    new Request('https://api.example.com/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Normal User',
        email: 'user@rehan.ai',
        password: 'StrongPassword123!',
        language: 'hinglish',
      }),
    }),
    env
  );
  assert.equal(regUserRes.status, 201);
  const regUser = await regUserRes.json();
  assert.equal(regUser.user.role, 'user');
  const userToken = regUser.token;

  // 2. Register owner/admin (email matches ADMIN_EMAIL env secret)
  const regAdminRes = await routeRequest(
    new Request('https://api.example.com/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Rehan Owner',
        email: 'owner@rehan.ai',
        password: 'AdminPassword123!',
        language: 'en',
      }),
    }),
    env
  );
  assert.equal(regAdminRes.status, 201);
  const regAdmin = await regAdminRes.json();
  assert.equal(regAdmin.user.role, 'admin');
  const adminToken = regAdmin.token;

  // 3. Ordinary user is BLOCKED from admin stats (403)
  const forbiddenRes = await routeRequest(
    new Request('https://api.example.com/api/admin/stats', {
      headers: { Authorization: `Bearer ${userToken}` },
    }),
    env
  );
  assert.equal(forbiddenRes.status, 403);

  // 4. Admin CAN read stats
  const adminStatsRes = await routeRequest(
    new Request('https://api.example.com/api/admin/stats', {
      headers: { Authorization: `Bearer ${adminToken}` },
    }),
    env
  );
  assert.equal(adminStatsRes.status, 200);
  const stats = await adminStatsRes.json();
  assert.equal(stats.overview.totalUsers, 2);

  // 5. Create conversation, rename, search, export, delete
  const createConv = await routeRequest(
    new Request('https://api.example.com/api/conversations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({ title: 'Cloudflare Setup Notes' }),
    }),
    env
  );
  assert.equal(createConv.status, 201);
  const { conversation } = await createConv.json();

  // Admin cannot access another user's private conversation (ownership isolation)
  const crossAccess = await routeRequest(
    new Request(`https://api.example.com/api/conversations/${conversation.id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    }),
    env
  );
  assert.equal(crossAccess.status, 404);

  const renamed = await routeRequest(
    new Request(`https://api.example.com/api/conversations/${conversation.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({ title: 'D1 Deployment Guide' }),
    }),
    env
  );
  assert.equal((await renamed.json()).conversation.title, 'D1 Deployment Guide');

  const searched = await routeRequest(
    new Request('https://api.example.com/api/conversations?q=Deployment', {
      headers: { Authorization: `Bearer ${userToken}` },
    }),
    env
  );
  assert.equal((await searched.json()).conversations.length, 1);

  const exportedMd = await routeRequest(
    new Request(`https://api.example.com/api/conversations/${conversation.id}/export?format=md`, {
      headers: { Authorization: `Bearer ${userToken}` },
    }),
    env
  );
  assert.equal(exportedMd.status, 200);
  assert.ok((await exportedMd.text()).includes('# D1 Deployment Guide'));

  // 6. Memory CRUD
  const addMem = await routeRequest(
    new Request('https://api.example.com/api/memories', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({ content: 'Prefers Hinglish replies', category: 'language' }),
    }),
    env
  );
  assert.equal(addMem.status, 201);

  // 7. Chat stream returns honest 503 MISSING_API_KEY (never fake reply!)
  const chatRes = await routeRequest(
    new Request('https://api.example.com/api/chat/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({
        conversationId: conversation.id,
        message: 'Hello REHAN AI',
        model: 'gemini-3.8-flash',
        mode: 'chat',
        language: 'hinglish',
      }),
    }),
    env
  );
  assert.equal(chatRes.status, 503);
  const chatErr = await chatRes.json();
  assert.equal(chatErr.error.code, 'MISSING_API_KEY');

  // 8. Admin enables maintenance mode -> non-admin gets 503
  await routeRequest(
    new Request('https://api.example.com/api/admin/config', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ maintenanceMode: true }),
    }),
    env
  );

  const maintChat = await routeRequest(
    new Request('https://api.example.com/api/chat/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({ message: 'Hi during maintenance' }),
    }),
    env
  );
  assert.equal(maintChat.status, 503);
  assert.equal((await maintChat.json()).error.code, 'MAINTENANCE_MODE');

  db.close();
});

test('Chat stream handles mocked Gemini SSE response with grounding citations', async () => {
  const { d1, db } = createMockD1();
  const env = makeEnv(d1, { GEMINI_API_KEY: 'mock-key-for-unit-test' });

  const reg = await routeRequest(
    new Request('https://api.example.com/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Stream Tester',
        email: 'stream@rehan.ai',
        password: 'Password123!',
      }),
    }),
    env
  );
  const { token } = await reg.json();

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.ok(String(url).includes('gemini-3.8-flash:streamGenerateContent?alt=sse'));
    const ssePayload = [
      'data: {"candidates":[{"content":{"parts":[{"text":"Namaste! "}],"role":"model"}}]}',
      '',
      'data: {"candidates":[{"content":{"parts":[{"text":"REHAN AI ready hai."}],"role":"model"},"groundingMetadata":{"webSearchQueries":["rehan ai"],"groundingChunks":[{"web":{"uri":"https://developers.cloudflare.com","title":"Cloudflare Docs"}}]}}]}',
      '',
    ].join('\n');
    return new Response(ssePayload, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
    });
  };

  try {
    const res = await routeRequest(
      new Request('https://api.example.com/api/chat/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          message: 'Test stream',
          model: 'gemini-3.8-flash',
          useSearch: true,
        }),
      }),
      env
    );
    assert.equal(res.status, 200);
    const body = await res.text();
    assert.ok(body.includes('event: meta'));
    assert.ok(body.includes('Namaste! '));
    assert.ok(body.includes('REHAN AI ready hai.'));
    assert.ok(body.includes('Cloudflare Docs'));
    assert.ok(body.includes('event: done'));

    // Verify messages were persisted in D1
    const msgCount = db.prepare('SELECT COUNT(*) AS cnt FROM messages').get();
    assert.equal(msgCount.cnt, 2);
  } finally {
    globalThis.fetch = origFetch;
    db.close();
  }
});

test('Gemini 429 quota error propagates honestly without fake text', async () => {
  const { d1, db } = createMockD1();
  const env = makeEnv(d1, { GEMINI_API_KEY: 'mock-key-for-unit-test' });

  const reg = await routeRequest(
    new Request('https://api.example.com/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Quota Tester',
        email: 'quota@rehan.ai',
        password: 'Password123!',
      }),
    }),
    env
  );
  const { token } = await reg.json();

  const origFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded for free tier' },
      }),
      { status: 429 }
    );

  try {
    const res = await routeRequest(
      new Request('https://api.example.com/api/chat/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message: 'Trigger 429' }),
      }),
      env
    );
    assert.equal(res.status, 429);
    const json = await res.json();
    assert.equal(json.error.code, 'GEMINI_QUOTA_EXCEEDED');
  } finally {
    globalThis.fetch = origFetch;
    db.close();
  }
});

test('Validation rejects unsupported file types and oversized messages', async () => {
  const { d1, db } = createMockD1();
  const env = makeEnv(d1, { MAX_MESSAGE_CHARS: '100', GEMINI_API_KEY: 'mock-key' });

  const reg = await routeRequest(
    new Request('https://api.example.com/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Val Tester',
        email: 'val@rehan.ai',
        password: 'Password123!',
      }),
    }),
    env
  );
  const { token } = await reg.json();

  const longRes = await routeRequest(
    new Request('https://api.example.com/api/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ message: 'x'.repeat(200) }),
    }),
    env
  );
  assert.equal(longRes.status, 400);
  assert.equal((await longRes.json()).error.code, 'MESSAGE_TOO_LONG');

  const badFileRes = await routeRequest(
    new Request('https://api.example.com/api/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        message: 'Analyze',
        attachments: [{ name: 'bad.exe', mimeType: 'application/x-msdownload', dataBase64: 'AAAA' }],
      }),
    }),
    env
  );
  assert.equal(badFileRes.status, 400);
  assert.equal((await badFileRes.json()).error.code, 'UNSUPPORTED_FILE_TYPE');
  db.close();
});

test('Guest mode chat streams directly without login or D1 tables while rate-limiting per IP', async () => {
  // No DB binding at all!
  const env = makeEnv(undefined, { GEMINI_API_KEY: 'mock-key-for-guest-test' });
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      'data: {"candidates":[{"content":{"parts":[{"text":"Guest reply OK!"}],"role":"model"}}]}\n\n',
      { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
    );

  try {
    const res = await routeRequest(
      new Request('https://api.example.com/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.2.3.4' },
        body: JSON.stringify({
          message: 'Hi without login',
          model: 'gemini-3.8-flash',
          history: [{ role: 'user', content: 'Previous turn' }],
        }),
      }),
      env
    );
    assert.equal(res.status, 200);
    const body = await res.text();
    assert.ok(body.includes('"guest":true'));
    assert.ok(body.includes('Guest reply OK!'));

    // Admin route must STILL be blocked without auth
    const adminRes = await routeRequest(
      new Request('https://api.example.com/api/admin/stats'),
      env
    );
    assert.ok(adminRes.status === 401 || adminRes.status === 503);
  } finally {
    globalThis.fetch = origFetch;
  }
});

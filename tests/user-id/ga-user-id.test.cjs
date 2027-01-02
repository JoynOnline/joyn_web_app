// GA4 user_id for the website (GTM container GTM-M38NC33N, dataLayer key "user_id").
// Runs the REAL js/api.js and js/auth.js inside a sandbox with fake storage and a fake fetch.
// No network, no real accounts: all IDs below are fake test values.
// Run from the website root:  node --test tests/user-id/ga-user-id.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const API_JS = path.join(ROOT, 'js', 'api.js');
const AUTH_JS = path.join(ROOT, 'js', 'auth.js');

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const BIZ = '33333333-3333-4333-8333-333333333333';

function makeStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

function makeEnv(storage, responder) {
  const ctx = {
    console: { log() {}, warn() {}, error() {} },
    setTimeout, clearTimeout, AbortController,
    JSON, Object, String, Number, Map, Promise, Error, Date, Math, RegExp, Array,
  };
  ctx.window = ctx;
  ctx.window.JOYN = { TOKEN_STORAGE: 'session', API_BASE_URL: 'https://api.test.invalid/api/v1' };
  ctx.sessionStorage = storage.session;
  ctx.localStorage = storage.local;
  ctx.dataLayer = [];
  ctx.fetch = async (url, opts) => responder(url, opts);
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(API_JS, 'utf8'), ctx, { filename: 'api.js' });
  vm.runInContext(fs.readFileSync(AUTH_JS, 'utf8'), ctx, { filename: 'auth.js' });
  return ctx;
}

const reply = (status, body) => async () => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => null },
  json: async () => body,
});

// Every push that carries user_id, in order.
const userIdPushes = (ctx) => ctx.dataLayer.filter((o) => o && Object.prototype.hasOwnProperty.call(o, 'user_id')).map((o) => o.user_id);
const lastUserId = (ctx) => { const p = userIdPushes(ctx); return p.length ? p[p.length - 1] : undefined; };

const authBody = (id, extra = {}) => ({
  success: true,
  accessToken: 'test-token-' + (id || 'none'),
  user: id ? { id, fullName: 'Test User', phoneNumber: '9876543210', email: 'test.user@example.test' } : undefined,
  businesses: [],
  is_new_user: true,
  ...extra,
});

// ---------------------------------------------------------------------------
test('syntax: api.js and auth.js parse', () => {
  for (const f of [API_JS, AUTH_JS]) {
    const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${path.basename(f)}: ${r.stderr}`);
  }
});

test('phone OTP login pushes the backend user.id as user_id', async () => {
  const storage = { session: makeStorage(), local: makeStorage() };
  const ctx = makeEnv(storage, reply(200, authBody(USER_A)));
  const res = await ctx.JoynAuth.verifyOtp('9876543210', '123456');
  assert.equal(res.isNewUser, true);
  assert.equal(lastUserId(ctx), USER_A);
});

test('Google login pushes the backend user.id as user_id', async () => {
  const storage = { session: makeStorage(), local: makeStorage() };
  const ctx = makeEnv(storage, reply(200, authBody(USER_A, { is_new_user: false })));
  const res = await ctx.JoynAuth.googleSignIn('test-auth-code');
  assert.equal(res.isNewUser, false);
  assert.equal(lastUserId(ctx), USER_A);
});

test('signup (new user) and login (existing user) both use the same backend id', async () => {
  const storage = { session: makeStorage(), local: makeStorage() };
  const ctx = makeEnv(storage, reply(200, authBody(USER_A, { is_new_user: true })));
  await ctx.JoynAuth.verifyOtp('9876543210', '123456');
  ctx.dataLayer = [];
  ctx.fetch = reply(200, authBody(USER_A, { is_new_user: false }));
  await ctx.JoynAuth.verifyOtp('9876543210', '123456');
  assert.equal(lastUserId(ctx), USER_A);
});

test('the value is exactly the backend id: no phone, email, business or other field is used', async () => {
  const storage = { session: makeStorage(), local: makeStorage() };
  const ctx = makeEnv(storage, reply(200, authBody(USER_A)));
  ctx.JoynApi.setBusiness(BIZ);
  await ctx.JoynAuth.verifyOtp('9876543210', '123456');
  const pushes = userIdPushes(ctx);
  assert.ok(pushes.length > 0);
  for (const v of pushes) {
    assert.ok([USER_A, null].includes(v), 'unexpected user_id value');
    assert.notEqual(v, BIZ);
    assert.ok(!String(v).includes('@'));
    assert.ok(!/^\d{10}$/.test(String(v)));
  }
  // Our code pushes nothing but user_id: no email or phone in any push.
  for (const o of ctx.dataLayer) {
    if (o && Object.prototype.hasOwnProperty.call(o, 'user_id')) assert.deepEqual(Object.keys(o), ['user_id']);
  }
});

test('a response without user.id is never fabricated: user_id is cleared, not guessed', async () => {
  const storage = { session: makeStorage(), local: makeStorage() };
  const ctx = makeEnv(storage, reply(200, authBody(USER_A)));
  await ctx.JoynAuth.verifyOtp('9876543210', '123456');
  assert.equal(lastUserId(ctx), USER_A);
  ctx.fetch = reply(200, authBody(null));
  await ctx.JoynAuth.verifyOtp('9876543210', '123456');
  assert.equal(lastUserId(ctx), null, 'previous id must not remain active');
});

test('account switching: the new account replaces the previous id', async () => {
  const storage = { session: makeStorage(), local: makeStorage() };
  const ctx = makeEnv(storage, reply(200, authBody(USER_A)));
  await ctx.JoynAuth.verifyOtp('9876543210', '123456');
  ctx.fetch = reply(200, authBody(USER_B));
  await ctx.JoynAuth.verifyOtp('8123456789', '123456');
  assert.equal(lastUserId(ctx), USER_B);
  const afterSwitch = userIdPushes(ctx).slice(userIdPushes(ctx).indexOf(USER_B));
  assert.ok(!afterSwitch.includes(USER_A), 'previous account must not be active after the switch');
});

test('logout clears user_id', async () => {
  const storage = { session: makeStorage(), local: makeStorage() };
  const ctx = makeEnv(storage, reply(200, authBody(USER_A)));
  await ctx.JoynAuth.verifyOtp('9876543210', '123456');
  assert.equal(lastUserId(ctx), USER_A);
  await ctx.JoynAuth.logout();
  assert.equal(lastUserId(ctx), null);
});

test('an expired session (401) clears user_id', async () => {
  const storage = { session: makeStorage(), local: makeStorage() };
  const ctx = makeEnv(storage, reply(200, authBody(USER_A)));
  await ctx.JoynAuth.verifyOtp('9876543210', '123456');
  ctx.fetch = reply(401, { success: false, message: 'expired' });
  await assert.rejects(ctx.JoynApi.request('/business/my-businesses', { business: false }), (e) => e.kind === 'unauthorized');
  assert.equal(lastUserId(ctx), null);
});

test('page refresh with a signed-in user re-pushes the same id before any page event', () => {
  const storage = { session: makeStorage(), local: makeStorage() };
  const first = makeEnv(storage, reply(200, authBody(USER_A)));
  return first.JoynAuth.verifyOtp('9876543210', '123456').then(() => {
    // Same tab: new page load = new dataLayer, same sessionStorage.
    const refreshed = makeEnv(storage, reply(200, {}));
    assert.equal(userIdPushes(refreshed)[0], USER_A);
    assert.equal(lastUserId(refreshed), USER_A);
  });
});

test('page refresh with no session pushes no user_id at all', () => {
  const storage = { session: makeStorage(), local: makeStorage() };
  const ctx = makeEnv(storage, reply(200, {}));
  assert.equal(userIdPushes(ctx).length, 0);
});

test('whitespace-only or empty ids are treated as missing', () => {
  const storage = { session: makeStorage(), local: makeStorage() };
  const ctx = makeEnv(storage, reply(200, {}));
  ctx.JoynApi.setSession('tok-x', { id: '   ' });
  assert.equal(lastUserId(ctx), null);
  ctx.JoynApi.setSession('tok-y', { id: ` ${USER_A} ` });
  assert.equal(lastUserId(ctx), USER_A);
});

test('storage keys do not change: the token and user session are still written as before', async () => {
  const storage = { session: makeStorage(), local: makeStorage() };
  const ctx = makeEnv(storage, reply(200, authBody(USER_A)));
  await ctx.JoynAuth.verifyOtp('9876543210', '123456');
  assert.equal(storage.session.getItem('joyn:tok'), 'test-token-' + USER_A);
  assert.equal(JSON.parse(storage.session.getItem('joyn:user')).id, USER_A);
});

// Public marketing pages load only config.js and api.js (no auth.js). A signed-in visitor must still
// have the same backend user_id in dataLayer before GTM's page_view.
test('public page (config + api only, no auth.js) pushes the stored user_id on load', () => {
  const storage = { session: makeStorage(), local: makeStorage() };
  storage.session.setItem('joyn:tok', 'test-token-public');
  storage.session.setItem('joyn:user', JSON.stringify({ id: USER_A, email: 'x@example.test' }));
  const ctx = {
    console: { log() {}, warn() {}, error() {} },
    setTimeout, clearTimeout, AbortController,
    JSON, Object, String, Number, Map, Promise, Error, Date, Math, RegExp, Array,
  };
  ctx.window = ctx;
  ctx.window.JOYN = { TOKEN_STORAGE: 'session', API_BASE_URL: 'https://api.test.invalid/api/v1' };
  ctx.sessionStorage = storage.session;
  ctx.localStorage = storage.local;
  ctx.dataLayer = [];
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(API_JS, 'utf8'), ctx, { filename: 'api.js' });
  assert.equal(ctx.JoynAuth, undefined, 'auth.js is not loaded on public pages');
  assert.equal(lastUserId(ctx), USER_A);
  assert.equal(userIdPushes(ctx).length, 1);
});

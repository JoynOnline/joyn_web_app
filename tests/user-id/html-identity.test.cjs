// Page-level checks for GA4 user_id: every page that loads GTM must set the identity BEFORE GTM starts.
// js/api.js reads the stored session and pushes user_id into dataLayer when it loads, so it must
// load (with config.js) before the GTM snippet on every page, and exactly once per page.
// Run from the website root:  node --test tests/user-id/html-identity.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

const ROOT = path.resolve(__dirname, '..', '..');
const GTM_MARK = '<!-- Google Tag Manager -->';
const GTM_SRC = 'googletagmanager.com/gtm.js';

const pages = fs
  .readdirSync(ROOT)
  .filter((f) => f.endsWith('.html'))
  .filter((f) => fs.readFileSync(path.join(ROOT, f), 'utf8').includes(GTM_SRC));

const apiTags = (html) => [...html.matchAll(/<script[^>]*src="js\/api\.js[^"]*"[^>]*><\/script>/g)];
const configTags = (html) => [...html.matchAll(/<script[^>]*src="js\/config\.js[^"]*"[^>]*><\/script>/g)];

test('the GTM pages are found (sanity)', () => {
  assert.ok(pages.length >= 14, `found ${pages.length} pages`);
  assert.ok(pages.includes('index.html'));
  assert.ok(pages.includes('app.html'));
});

for (const page of pages) {
  test(`${page}: config.js and api.js load before the GTM snippet, once`, () => {
    const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
    const gtmAt = html.indexOf(GTM_MARK);
    assert.notEqual(gtmAt, -1, 'GTM marker missing');
    const api = apiTags(html);
    assert.equal(api.length, 1, `api.js tags: ${api.length}`);
    assert.ok(api[0].index < gtmAt, 'api.js must come before GTM');
    const cfg = configTags(html);
    assert.ok(cfg.length >= 1, 'config.js missing');
    assert.ok(cfg[0].index < api[0].index, 'config.js must come before api.js');
    assert.ok(api[0].index < html.indexOf('</head>'), 'api.js must sit in the head');
  });
}

test('the GTM container id is unchanged on every page', () => {
  for (const page of pages) {
    const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
    assert.ok(html.includes('gtm.js?id=GTM-M38NC33N'), `${page} GTM id changed or missing`);
  }
});

test('no page pushes an identity other than through api.js', () => {
  for (const page of pages) {
    const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
    assert.doesNotMatch(html, /user_id\s*:/, `${page} sets user_id inline`);
  }
});

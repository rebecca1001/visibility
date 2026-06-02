// ════════════════════════════════════════════════════════════════════════
// Strategically — Page Render Service
// Headless-Chromium endpoint that fetches a live product page from a
// non-sandbox IP, returning rendered HTML + JSON-LD schema + (optional)
// a full-page screenshot. This is what bypasses Shopify's 403 on
// datacenter fetches and powers the truthful health score.
// ════════════════════════════════════════════════════════════════════════
const express = require('express');
const { chromium } = require('playwright');

const app = express();
const PORT = process.env.PORT || 10000;
// Optional shared secret — set RENDER_API_KEY in Render env vars, then the
// tool must send the same value as ?key=... . Leave unset to allow open access.
const API_KEY = process.env.RENDER_API_KEY || '';

// CORS — allow the tool (Netlify / localhost) to call this cross-origin
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// Single shared browser instance, launched lazily and reused across requests
let browserPromise = null;
function getBrowser() {
  if (!browserPromise) {
    browserPromise = chromium.launch({
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
    });
  }
  return browserPromise;
}

app.get('/health', (req, res) => res.json({ ok: true, service: 'page-render', ts: Date.now() }));

app.get('/', (req, res) => res.json({
  service: 'Strategically Page Render',
  endpoints: { '/health': 'liveness', '/render?url=...': 'render a page' }
}));

// ── Main endpoint ────────────────────────────────────────────────────────
// GET /render?url=https://store.com/products/handle&screenshot=true&key=...
app.get('/render', async (req, res) => {
  const target = req.query.url;
  const wantShot = req.query.screenshot === 'true';

  if (API_KEY && req.query.key !== API_KEY) {
    return res.status(401).json({ error: 'invalid or missing key' });
  }
  if (!target || !/^https?:\/\//.test(target)) {
    return res.status(400).json({ error: 'missing or invalid url param' });
  }

  let context, page;
  try {
    const browser = await getBrowser();
    context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
                 '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      viewport: { width: 1280, height: 1800 },
      locale: 'en-US'
    });
    page = await context.newPage();

    const resp = await page.goto(target, { waitUntil: 'networkidle', timeout: 30000 });
    const status = resp ? resp.status() : 0;
    const finalUrl = page.url();

    // Pull all JSON-LD schema blocks
    const jsonld = await page.$$eval(
      'script[type="application/ld+json"]',
      els => els.map(e => e.textContent).filter(Boolean)
    );

    // Rendered HTML
    const html = await page.content();

    // Deterministic FAQ / review presence signals (cheap, no vision needed)
    const text = await page.evaluate(() => document.body ? document.body.innerText : '');
    const lower = text.toLowerCase();
    const signals = {
      hasFaqHeading: /frequently asked|faqs?\b/i.test(text),
      hasReviewsText: /reviews?\b|rating|stars?\b/i.test(lower),
      hasQuestionMarks: (text.match(/\?/g) || []).length,
      jsonldTypes: jsonld.flatMap(block => {
        try { const o = JSON.parse(block); return [].concat(o['@type'] || o['@graph']?.map(x => x['@type']) || []); }
        catch { return []; }
      })
    };

    let screenshot = null;
    if (wantShot) {
      const buf = await page.screenshot({ fullPage: true, type: 'jpeg', quality: 60 });
      screenshot = buf.toString('base64');
    }

    res.json({ url: target, finalUrl, status, jsonld, signals, html, screenshot });
  } catch (e) {
    res.status(500).json({ error: e.message, url: target });
  } finally {
    if (page) await page.close().catch(() => {});
    if (context) await context.close().catch(() => {});
  }
});

app.listen(PORT, () => console.log('Page render service listening on ' + PORT));

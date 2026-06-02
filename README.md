# Strategically Page Render Service

Headless-Chromium endpoint that fetches live product pages from Render's IPs
(not the blocked sandbox), returning rendered HTML + JSON-LD schema + optional
screenshot. Powers the truthful per-product health score.

## Deploy on Render (Docker — recommended)

Your existing service `visibility-tqyf` was likely created as a Node service.
Playwright needs system libraries that the native Node environment lacks, so
the clean path is **Docker**:

1. In the Render dashboard, open the `visibility-tqyf` service → **Settings**
2. If **Runtime/Environment** can be changed to **Docker**, do that. If not,
   create a **New → Web Service**, connect the repo containing these files,
   and choose **Docker** as the runtime. Delete the old empty one.
3. Render auto-detects the `Dockerfile`. No build/start command needed.
4. **Instance type**: free works for testing but cold-starts (~30-60s).
   For production use **Starter ($7/mo)** so it stays warm.
5. (Optional) Add env var `RENDER_API_KEY` = some-long-secret, so only your
   tool can call it. The tool then appends `&key=some-long-secret`.
6. Deploy.

## Endpoints

- `GET /health` → `{ ok: true }`
- `GET /render?url=<page-url>&screenshot=true&key=<key>` →
  `{ url, finalUrl, status, jsonld:[...], signals:{...}, html, screenshot }`

## Test once deployed

```
https://visibility-tqyf.onrender.com/render?url=https://abstractocean.com/products/tesla-model-3-screen-protector
```

If `status` is 200 and `jsonld` is populated, Render's IP gets through
Shopify's bot detection and we're set. If it's 403, we switch to a
residential-proxy scraper (ScrapingBee/Urlbox) — same endpoint shape.

# REHAN AI — Troubleshooting Guide

## 1. `503 MISSING_API_KEY` when chatting
- **Cause:** `GEMINI_API_KEY` secret is not set on the Cloudflare Worker (or missing from `worker/.dev.vars` locally).
- **Fix:**
  ```bash
  cd worker
  npx wrangler secret put GEMINI_API_KEY
  ```

## 2. `502 MODEL_UNAVAILABLE` (`gemini-3.8-flash` not found)
- **Cause:** Your specific Google AI Studio project/key does not have access to the configured model string.
- **Fix:** Sign in as Admin → **Admin Dashboard → Verify Live Gemini Models** to inspect the exact models accessible to your key. Switch Default Model to `gemini-3.5-flash-lite` or another listed model.

## 3. `429 GEMINI_QUOTA_EXCEEDED`
- **Cause:** Free-tier Requests Per Minute (RPM) or Requests Per Day (RPD) limit reached.
- **Fix:** Wait 60 seconds and tap **Retry**, or switch to `gemini-3.5-flash-lite` which typically allows higher RPM on free tier.

## 4. `CORS` errors in browser console
- **Cause:** Frontend URL (`Origin`) is not listed in Worker `ALLOWED_ORIGINS`.
- **Fix:** Update `ALLOWED_ORIGINS` in `worker/wrangler.toml` (comma-separated, no trailing slashes) and redeploy with `wrangler deploy`.

## 5. Login succeeds but refreshes back to logged-out state on mobile
- **Cause:** Cross-origin cookie blocked by browser privacy settings when Pages and Workers are on different domains.
- **Fix:**
  - REHAN AI includes a `sessionStorage` Bearer token fallback automatically during the session.
  - For full persistent cookies across reloads on every browser, attach both Pages and Worker to subdomains of the same domain (or route `example.com/api/*` to the Worker).

## 6. PWA Update banner doesn't appear after deploy
- **Cause:** Browser cached `sw.js` or `version.json` wasn't bumped.
- **Fix:** Confirm `_headers` is deployed in `frontend/dist` (`Cache-Control: no-cache` on `/sw.js` and `/version.json`), bump `version` in `version.json` + `CACHE_VERSION` in `sw.js` + `VITE_APP_VERSION`.

## 7. Image Generation returns `501 IMAGE_MODEL_NOT_CONFIGURED` or billing error
- **Cause:** Image generation models on the Gemini API are optional and typically require a paid billing account on Google AI Studio.
- **Fix:** Leave `IMAGE_MODEL` empty to stay 100% free tier, or enable billing and set `image_model` in Admin Dashboard.

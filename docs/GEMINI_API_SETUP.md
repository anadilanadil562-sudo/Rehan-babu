# Gemini API Setup & Model Verification (Free Tier)

## 1. Get a Free-Tier Gemini API Key
1. Open **Google AI Studio**: https://aistudio.google.com/apikey
2. Sign in with your Google account.
3. Click **Create API key** and copy it.
4. Keep this key strictly private — **NEVER** paste it into frontend code, `.env` committed to git, or browser `localStorage`.

## 2. Store the Key in Cloudflare Workers Secrets
```bash
cd worker
npx wrangler secret put GEMINI_API_KEY
# Paste your key when prompted
```

For local dev only, copy `worker/.dev.vars.example` to `worker/.dev.vars` (gitignored) and put `GEMINI_API_KEY=...` there.

## 3. Model Availability (`gemini-3.8-flash`)
- **Default model**: `gemini-3.8-flash` (available on Google AI Studio free tier with stricter RPM/RPD limits).
- **Recommended fast fallback**: `gemini-3.5-flash-lite` (higher RPM / lower latency for high-volume free-tier use).
- **Avoid legacy strings**: `gemini-2.0-flash` has been retired and `gemini-2.5-flash` is superseded.

### Verify Live Availability for YOUR API Key
1. Sign in to REHAN AI as the owner account (email matching `ADMIN_EMAIL` secret).
2. Open **Sidebar → Admin Dashboard**.
3. Click **Verify Live Gemini Models**.
4. The backend calls `GET /v1beta/models` with your secret key and reports which configured models (`gemini-3.8-flash`, `gemini-3.5-flash-lite`, etc.) are accessible.

## 4. Google Search Grounding
- Toggle **Web Search** in the chat composer.
- Backend sends `tools: [{ google_search: {} }]` to `streamGenerateContent?alt=sse`.
- Grounding citations from `groundingMetadata.groundingChunks` render as clickable source pills under the AI reply.

## 5. Optional Image Generation (Important Free-Tier Notice)
- Gemini API image generation models (such as `gemini-nano-banana-2.1`) generally **do not** have a permanent free-tier API allocation and require a Google Cloud billing account enabled on AI Studio.
- Because REHAN AI avoids paid APIs by default, `IMAGE_MODEL` is **empty (disabled)** out of the box.
- To enable it later with a billing-enabled key, set `image_model` in **Admin Dashboard** (e.g. `gemini-nano-banana-2.1`) or in `worker/wrangler.toml`.

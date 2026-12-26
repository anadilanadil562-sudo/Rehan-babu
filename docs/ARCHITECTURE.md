# REHAN AI — Architecture

```
Android (Vivo Chrome PWA) / Desktop Web
            │  HTTPS (Cookies / Bearer fallback)
            ▼
┌──────────────────────────────────────────┐
│   Cloudflare Pages (frontend/dist)       │
│   - React 19 + Vite + Tailwind CSS v4    │
│   - Safe Service Worker (sw.js)          │
│   - NO API keys in browser bundle        │
└───────────────────┬──────────────────────┘
                    │  REST + SSE (/api/*)
                    ▼
┌──────────────────────────────────────────┐
│   Cloudflare Worker (worker/src)         │
│   - Security headers & CORS allowlist    │
│   - PBKDF2-SHA256 Auth & D1 Sessions     │
│   - D1-backed Rate Limiter               │
│   - Request / MIME / Size Validation     │
│   - Owner-only Admin RBAC                │
│   - Secret: GEMINI_API_KEY               │
└──────┬───────────────────────────┬───────┘
       │                           │
       ▼                           ▼
┌─────────────────────┐   ┌───────────────────────────────┐
│   Cloudflare D1     │   │   Google Gemini REST API      │
│   (SQLite Edge DB)  │   │   - streamGenerateContent SSE │
│   - users           │   │   - google_search grounding   │
│   - sessions        │   │   - inlineData (Image / PDF)  │
│   - conversations   │   │   - /v1beta/models verify     │
│   - messages        │   │   - Optional IMAGE_MODEL      │
│   - memories        │   └───────────────────────────────┘
│   - usage_logs      │
│   - rate_limits     │
│   - app_config      │
└─────────────────────┘
```

## Key Design Decisions
1. **Zero runtime deps in Worker**: Pure Web Standards (`fetch`, `crypto.subtle`, `ReadableStream`, `TextDecoder`) guarantee fast cold starts, tiny bundles, and easy security audits.
2. **D1-backed rate limiting**: Works consistently across Cloudflare edge isolates without requiring paid Redis/Durable Objects.
3. **Consent-gated memory**: User memories stored in `memories` are NEVER injected into Gemini system instructions unless `users.memory_enabled = 1` AND `memories.approved = 1`.
4. **Honest error propagation**: The Worker calls Gemini BEFORE opening the SSE stream so missing keys (`503`), quota limits (`429`), unavailable models (`502`), and auth errors (`502`) return real HTTP statuses and structured JSON error payloads.
5. **Safe PWA updates**: `sw.js` caches only static app-shell assets under `rehan-ai-static-v*`. It bypasses `/api/*`, `/sw.js`, and `/version.json`, and never deletes IndexedDB or user settings.

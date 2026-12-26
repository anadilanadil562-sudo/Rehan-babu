# REHAN AI — Complete AI Assistant

> **"Your AI. Your Assistant. Your Intelligence."**

A production-oriented, zero-cost-tier AI assistant powered by **Google Gemini API**, hosted on **Cloudflare Pages + Cloudflare Workers + Cloudflare D1**, and installable on **Android (including Vivo Chrome)** as a **Progressive Web App (PWA)**.

---

## Features Implemented

### 1. Premium ChatGPT-Inspired UI
- **Dark & Light & System themes** with purple/blue accent gradients.
- **Android-first responsive design** with safe-area padding & smooth animations.
- **Hindi, English & Hinglish** UI and AI reply language switching.
- **Sidebar** with New Chat, chat history, search, rename, delete, export (`.md`, `.json`, `.txt`), memory, install guide, settings, and owner-only admin dashboard.
- **Rich Markdown + GFM + Syntax-Highlighted Code Blocks** with one-tap Copy buttons.
- **Message Actions**: Copy, Regenerate, Stop Generation, Listen (TTS), Stop Speaking, Retry on Error.

### 2. Real Google Gemini Backend (Cloudflare Workers)
- Default model: `gemini-3.8-flash` (configurable fallback: `gemini-3.5-flash-lite`).
- **Real-time SSE streaming** via `streamGenerateContent?alt=sse`.
- **Multi-turn context** persisted in Cloudflare D1 with safe window trimming.
- **Multimodal attachments**: Image understanding (`PNG/JPEG/WebP/GIF`), PDF upload & analysis, and text/code file analysis (4 MB limit).
- **Web Search Grounding**: Optional toggle using Gemini's `google_search` tool with clickable citations.
- **Consent-Gated Memory**: Saved user memories in D1 are ONLY sent when `memoryEnabled` is explicitly turned ON.
- **Prompt Modes**: Chat, Code, Explain, Math, Translate, Summarize, Writing, Troubleshooting/Debug.
- **Optional Image Generation**: `/api/tools/image` using configurable `IMAGE_MODEL`. Clearly flagged as optional because Gemini API image generation models typically require billing (no permanent free-tier API quota).
- **Zero fake responses**: Missing API keys, 429 quota limits, invalid models, or network failures return honest error messages with retry buttons.

### 3. Security & Auth
- Server-side `GEMINI_API_KEY` stored as a **Cloudflare Worker Secret** (never exposed to browser JS or `localStorage`).
- **PBKDF2-SHA256** password hashing (100,000 iterations — Cloudflare Workers Web Crypto limit) with random salts.
- **256-bit opaque session tokens** stored SHA-256 hashed in D1 (`HttpOnly; Secure; SameSite=None` cookies + optional Bearer header fallback).
- **D1-backed rate limiting** (per-minute per-user, per-IP, and per-day per-user).
- Strict **CORS allowlist**, security headers, input length caps, MIME/size validation, and strict `user_id` ownership checks.
- **Owner-only Admin Dashboard** gated by `ADMIN_EMAIL` secret — never self-assignable during signup.

### 4. Android Installable PWA & Auto Updates
- Valid `manifest.json` (`display: standalone`), real PNG icons (`192`, `512`, `maskable-512`), SVG logo, and safe service worker (`sw.js`).
- **Safe updates**: Service worker never wipes chat history or caches `/api/*`. Detects new versions and displays an **Update & Reload** banner.
- Honest note: This is a **PWA** (not a native APK). An optional `capacitor/` config is included for future Android Studio APK builds.

---

## Quick Start (Local Development)

> Package manager: **`pnpm`**

```bash
# 1. Generate PWA icons (already generated in frontend/public/icons/)
pnpm icons

# 2. Install dependencies
pnpm --dir worker install
pnpm --dir frontend install

# 3. Configure local Worker secrets
cp worker/.dev.vars.example worker/.dev.vars
# Edit worker/.dev.vars and add your GEMINI_API_KEY + ADMIN_EMAIL

# 4. Initialize local D1 database
pnpm --dir worker db:init:local

# 5. Run Worker API (http://127.0.0.1:8787) and Frontend (http://localhost:5173)
pnpm dev:worker
# In a second terminal:
pnpm dev:frontend
```

## Verification & Tests

```bash
pnpm typecheck   # TypeScript check for Worker + Frontend
pnpm test        # Runs Schema, PWA, and Worker integration tests (Node built-in SQLite)
pnpm build       # Builds production frontend bundle into frontend/dist
pnpm verify      # Runs all three above
```

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [Gemini API Setup & Model Verification](docs/GEMINI_API_SETUP.md)
- [Cloudflare D1, Workers & Pages Deployment](docs/CLOUDFLARE_DEPLOY.md)
- [GitHub Setup & Auto-Deployment](docs/GITHUB_SETUP.md)
- [Android (Vivo Chrome) PWA Installation](docs/ANDROID_PWA_INSTALL.md)
- [Troubleshooting Guide](docs/TROUBLESHOOTING.md)
- [Optional Capacitor APK Path](capacitor/README.md)

## Create Downloadable ZIP
```bash
pnpm zip
# Outputs ../rehan-ai.zip excluding node_modules, dist, .env, .dev.vars
```

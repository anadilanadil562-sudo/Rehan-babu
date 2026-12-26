# Optional Future Native Android (Capacitor) Build Path

> **Important:** The default deliverable is an installable **Progressive Web App (PWA)**, NOT a native APK.
> Use this optional Capacitor setup only if you later want to wrap REHAN AI into an Android APK / Play Store bundle.

## Prerequisites
- Node.js 20+
- Android Studio / JDK 17 + Android SDK (not required for PWA hosting)
- Live deployed Cloudflare Worker HTTPS API URL set as `VITE_API_BASE_URL`

## Steps
```bash
# 1. Build the web app pointing to your live Worker URL
cd ../frontend
VITE_API_BASE_URL=https://rehan-ai-api.<your-subdomain>.workers.dev pnpm build

# 2. Initialize Capacitor inside this folder
cd ../capacitor
pnpm init
pnpm add @capacitor/core @capacitor/android
pnpm add -D @capacitor/cli
npx cap add android
npx cap sync android

# 3. Open in Android Studio to sign & build APK/AAB
npx cap open android
```

Make sure your Cloudflare Worker `ALLOWED_ORIGINS` includes `https://localhost` (Capacitor Android WebView origin).

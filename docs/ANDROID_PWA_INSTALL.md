# Installing REHAN AI on Android (Vivo Chrome PWA)

> **Clarification:** REHAN AI is delivered as an installable **Progressive Web App (PWA)** — NOT a native `.apk` file. It runs full-screen in standalone mode via Chrome with its own home screen icon and splash screen. For a future native APK build, see `capacitor/README.md`.

## Requirements
- Deployed public **HTTPS** URL (e.g. `https://rehan-ai.pages.dev`).
- Google Chrome installed on your Vivo Android phone.

## Step-by-Step Installation (Vivo Android / Funtouch OS / OriginOS)
1. Open **Google Chrome** on your Vivo phone.
2. Navigate to your deployed REHAN AI **HTTPS** URL.
3. Tap the **⋮ (three dots menu)** in the top-right corner of Chrome.
4. Tap **Add to Home screen** or **Install app**.
   - *(Tip: If Chrome shows "Create shortcut", wait 3 seconds after page load or reload once so the service worker finishes registering, then retry.)*
5. Confirm by tapping **Install** / **Add**.
6. Launch **REHAN AI** from your Vivo home screen — it opens in full-screen standalone mode without the browser address bar!

## Voice Input & Output on Android
- Chrome on Android supports Web Speech API (`SpeechRecognition` + `speechSynthesis`) with **`hi-IN`** (Hindi/Hinglish) and **`en-IN`** (English India).
- If prompted, allow **Microphone** permission for the site.
- If a specific browser WebView doesn't support Speech Recognition, REHAN AI shows a clear message instead of failing silently.

## Updating the Installed App
- Whenever you deploy a new version to Cloudflare Pages, the service worker detects the update in the background.
- An **Update & Reload** banner appears at the bottom of the screen.
- Tapping **Update & Reload** safely refreshes only static app files — **your Cloudflare D1 chat history, memories, and preferences are preserved.**

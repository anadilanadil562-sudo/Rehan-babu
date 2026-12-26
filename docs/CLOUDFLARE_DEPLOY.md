# Cloudflare Free Hosting Deployment Guide (D1 + Workers + Pages)

All three services operate on **Cloudflare's free tier** with public HTTPS URLs.

## Prerequisites
- A free Cloudflare account: https://dash.cloudflare.com/sign-up
- Node.js 22+ and `pnpm`
- Authenticate Wrangler once:
  ```bash
  npx wrangler login
  ```

---

## Step 1: Create the Cloudflare D1 Database
```bash
cd worker
npx wrangler d1 create rehan-ai-db
```
Copy the printed `database_id` UUID and replace `00000000-0000-0000-0000-000000000000` in `worker/wrangler.toml`.

Apply the SQL migrations remotely:
```bash
npx wrangler d1 migrations apply rehan-ai-db --remote
```
Verify tables exist:
```bash
npx wrangler d1 execute rehan-ai-db --remote --command "SELECT name FROM sqlite_master WHERE type='table';"
```

---

## Step 2: Set Cloudflare Worker Secrets
Never put secrets inside `wrangler.toml`! Set them encrypted via Wrangler:
```bash
cd worker
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put ADMIN_EMAIL        # Your email — grants Admin Dashboard on signup/login
npx wrangler secret put SESSION_SECRET     # Generate with: openssl rand -hex 32
```

---

## Step 3: Deploy the Cloudflare Worker Backend
```bash
cd worker
npx wrangler deploy
```
Note the public HTTPS URL printed, e.g.:
```
https://rehan-ai-api.<your-subdomain>.workers.dev
```
Verify health:
```bash
curl https://rehan-ai-api.<your-subdomain>.workers.dev/api/health
```

---

## Step 4: Deploy the Frontend PWA on Cloudflare Pages
Build pointing to your deployed Worker URL:
```bash
cd frontend
VITE_API_BASE_URL=https://rehan-ai-api.<your-subdomain>.workers.dev \
VITE_APP_VERSION=1.0.0 \
pnpm build

npx wrangler pages project create rehan-ai --production-branch main
npx wrangler pages deploy dist --project-name rehan-ai --branch main
```
Copy your Pages HTTPS URL (e.g. `https://rehan-ai.pages.dev`).

---

## Step 5: Update `ALLOWED_ORIGINS`
In `worker/wrangler.toml`, set `ALLOWED_ORIGINS` to match your exact Pages URL (and any custom domain), then redeploy the Worker:
```toml
ALLOWED_ORIGINS = "https://rehan-ai.pages.dev"
```
```bash
cd worker && npx wrangler deploy
```

---

## Rollback Support
### Worker rollback
```bash
cd worker
npx wrangler deployments list
npx wrangler rollback <deployment-id>
```
### Pages rollback
In Cloudflare Dashboard → **Workers & Pages → rehan-ai → Deployments**, click the **⋮** menu next to any previous deployment → **Rollback to this deployment**.

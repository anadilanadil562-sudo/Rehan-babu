# GitHub Setup & Automatic Production Deployment

## 1. Push Code to a New GitHub Repository
```bash
cd rehan-ai
git init -b main
git add .
git status   # Confirm NO .env, .dev.vars, or API keys are staged!
git commit -m "Initial REHAN AI release"
git remote add origin https://github.com/<your-username>/rehan-ai.git
git push -u origin main
```

## 2. Create a Scoped Cloudflare API Token
1. Open Cloudflare Dashboard → **My Profile → API Tokens → Create Token**.
2. Grant permissions:
   - **Account → Cloudflare Pages → Edit**
   - **Account → Workers Scripts → Edit**
   - **Account → D1 → Edit**
3. Copy the token and your **Account ID** (found on the Workers & Pages overview sidebar).

## 3. Add GitHub Actions Secrets & Variables
Go to your GitHub repo → **Settings → Secrets and variables → Actions**:

### Repository Secrets
| Name | Value |
|------|-------|
| `CLOUDFLARE_API_TOKEN` | Scoped token created above |
| `CLOUDFLARE_ACCOUNT_ID` | Your Cloudflare Account ID |

### Repository Variables
| Name | Value |
|------|-------|
| `VITE_API_BASE_URL` | `https://rehan-ai-api.<your-subdomain>.workers.dev` |
| `PAGES_PROJECT_NAME` | `rehan-ai` |
| `VITE_APP_VERSION` | `1.0.0` (bump to trigger PWA update banner!) |

## 4. Automatic Updates Workflow
Whenever you push to `main`, `.github/workflows/deploy.yml` automatically:
1. Installs Worker & Frontend dependencies with `pnpm`.
2. Runs `pnpm typecheck`, `pnpm test`, and `pnpm --dir frontend build`.
3. Applies pending D1 migrations (`wrangler d1 migrations apply rehan-ai-db --remote`).
4. Deploys the Cloudflare Worker API.
5. Deploys the updated PWA to Cloudflare Pages.

To notify existing Android PWA users of a new release, bump `version` in:
- `frontend/public/version.json`
- `frontend/public/sw.js` (`CACHE_VERSION`)
- `VITE_APP_VERSION` variable in GitHub Actions

Users will see an **Update & Reload** banner while keeping all D1 chat history and settings safe.

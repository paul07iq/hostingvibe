---
name: deploy
description: Put the current project online with HostingVibe (website, API, bot or full-stack app). Use when the user wants to deploy, host, publish or "put online" their project, connect or buy a domain, check logs, or manage hosting credit.
---

# Deploy with HostingVibe

HostingVibe runs the project in a sandboxed container on a server and gives it a free subdomain
(`https://<app>-<username>.84-247-181-66.sslip.io`). Billing is prepaid and usage-based.

## Flow

1. `hv_account`. If it says "Not logged in", ask the user for a username and whether they accept
   the terms (https://hostingvibe.84-247-181-66.sslip.io/terms), then `hv_register`.
2. If `balance_eur` is below 0.5, call `hv_topup` (suggest 5 EUR) and give the user the link.
   Wait until they say they paid, then check `hv_account` again.
3. Prepare the project (see checklist), then `hv_deploy` with the project folder.
4. Report the URL. If the deploy failed, read `message` / `build_log_tail`, fix the code, and deploy again.
   For runtime errors use `hv_logs`.

## Checklist before deploying

- The server must listen on host `0.0.0.0` and port `process.env.PORT` / `os.environ["PORT"]` (value 3000).
  Not `localhost`, not a hardcoded port.
- Node: `package.json` needs a `start` script for servers (e.g. `"start": "node server.js"`).
  Frontend-only projects (Vite/React/Vue/Astro) need only a `build` script; the output in
  `dist/`, `build/` or `out/` is served as a static site.
- Next.js: `"build": "next build"`, `"start": "next start"` works as is.
- Python: `requirements.txt` with all packages. FastAPI/Flask in `main.py` or `app.py` is detected;
  otherwise add a `Procfile` with `web: <command>` or `hv.json` with `"start"`.
- Files that must survive restarts and redeploys (SQLite database, uploads) go in `/data`,
  e.g. `DATABASE_PATH=/data/app.db`. Everything else is replaced on each deploy.
- Secrets: never hardcode. Set them with `hv_env_set` (or `hv_deploy` with `env_from_dotenv: true`
  if the user agrees to upload their `.env`).
- Optional `hv.json` in the project root:
  `{"type":"node|python|static","install":"...","build":"...","start":"...","static_dir":"dist","port":3000,"size":"small|medium|large"}`

## Domains

- Rent: `hv_domain_search` -> show domain and yearly price -> only after the user explicitly says yes:
  `hv_domain_buy` with `confirm_price_eur`. The price is charged from credit and is non-refundable.
- Own domain: `hv_domain_connect`, tell the user the DNS records, call it again once they are set.

## Limits

Sizes: small (0.25 vCPU / 256 MB, default), medium (0.5 / 512 MB), large (1 / 1 GB) via `hv_app_action resize`.
Outgoing SMTP port 25 is blocked (use an email API like Resend/Postmark). Max 5 apps per account.
Upload max 100 MB (node_modules, .git, .env are excluded automatically).

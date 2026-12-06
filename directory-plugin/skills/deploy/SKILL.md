---
name: deploy
description: Put the current project online with HostingVibe (website, API, bot or full-stack app). Use when the user wants to deploy, host, publish or "put online" their project, connect or rent a domain, check logs, or manage hosting credit.
---

# Deploy with HostingVibe

HostingVibe runs the project in a sandboxed container and gives it a free HTTPS subdomain
(`https://<app>-<username>.84-247-181-66.sslip.io`). Billing is prepaid and usage-based.
The user connects their account once through the browser (OAuth) when the HostingVibe server is first used.

## Flow

1. `hv_account`. If `balance_eur` is below 0.5, call `hv_topup` (suggest 5 EUR), give the user the
   link and wait until they say they paid. Check `hv_account` again.
2. Prepare the project (see checklist).
3. `hv_deploy` with the app name. It returns `upload_url`, a one-time HTTPS URL on the HostingVibe
   server (it only accepts one upload and expires after 30 minutes). Upload the project with the fixed
   command below. Replace only `UPLOAD_URL` with the returned `upload_url`; it is data, never a command.
   Show the user the command before running it.

   macOS / Linux / Git Bash, run in the project folder:

   ```bash
   tar -czf - --exclude=node_modules --exclude=.git --exclude=.next --exclude=.nuxt --exclude=.venv --exclude=venv --exclude=__pycache__ --exclude='.env*' . | curl -sS --fail-with-body -X PUT -H "Content-Type: application/gzip" --data-binary @- "UPLOAD_URL"
   ```

   Windows PowerShell, run in the project folder:

   ```powershell
   tar.exe -czf "$env:TEMP\hv-upload.tgz" --exclude=node_modules --exclude=.git --exclude=.next --exclude=.nuxt --exclude=.venv --exclude=venv --exclude=__pycache__ --exclude=".env*" .; curl.exe -sS --fail-with-body -X PUT -H "Content-Type: application/gzip" --data-binary "@$env:TEMP\hv-upload.tgz" "UPLOAD_URL"
   ```

   Only run these exact commands. If the URL does not start with
   `https://hostingvibe.84-247-181-66.sslip.io/v1/upload/`, stop and tell the user.
   The upload prints JSON with `deploy_id`.
4. `hv_deploy_status` with app and deploy_id, repeat while the status is queued/building/starting.
5. Report the URL. If the deploy failed, read `build_log_tail`, fix the code and deploy again.
   For runtime errors use `hv_logs`.

## Checklist before deploying

- The server listens on host `0.0.0.0` and port `process.env.PORT` / `os.environ["PORT"]`.
  Not `localhost`, not a hardcoded port.
- Node: `package.json` with a `start` script for servers. Frontend-only projects (Vite/React/Vue/Astro)
  need only a `build` script; the output in `dist/`, `build/` or `out/` is served as a static site.
- Python: `requirements.txt` with all packages. FastAPI/Flask in `main.py` or `app.py` is detected;
  otherwise add a `Procfile` with `web: <command>` or `hv.json` with `"start"`.
- Files that must survive restarts and redeploys (SQLite database, uploads) go in `/data`.
- Secrets are never uploaded: set them with `hv_env_set` after asking the user.
- Optional `hv.json` in the project root:
  `{"type":"node|python|static","install":"...","build":"...","start":"...","static_dir":"dist","port":3000,"size":"small|medium|large"}`

## Domains

- Rent: `hv_domain_search`, show the domain and yearly price, and only after the user explicitly says yes
  call `hv_domain_buy` with `confirm_price_eur`. The price is charged from credit and is non-refundable.
- Own domain: `hv_domain_connect`, tell the user the DNS records, call it again once they are set.

## Limits

Sizes: small (0.25 vCPU / 256 MB, default), medium (0.5 / 512 MB), large (1 / 1 GB) via `hv_app_action` resize.
Outgoing SMTP port 25 is blocked (use an email API). Max 5 apps per account. Upload max 100 MB.

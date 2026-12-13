---
name: deploy
description: Put the current project online with HostingVibe (website, API, bot or full-stack app). Use when the user wants to deploy, host, publish or put their project online, connect or rent a domain, check logs, or manage hosting credit.
---

# Deploy with HostingVibe

HostingVibe runs the project in its own sandbox and gives it a free HTTPS address.
Billing is prepaid and based on real usage. The user connects their account once in the browser
the first time a HostingVibe tool is used.

## Flow

1. Call `hv_account`. If the balance is below 0.10 EUR, call `hv_topup` (suggest 5 EUR), give the user
   the payment link and wait until they say they paid. Then check `hv_account` again.
2. Prepare the project with the checklist below.
3. Read the project files and send them with `hv_upload_files`:
   - first call with `reset` set to true, then more calls until every file is sent
   - keep each call below about 2 MB of content
   - text files as utf8, images, fonts and other binary files as base64
   - leave out dependency folders, build caches, version control folders and secret files
   For big projects you can instead call `hv_upload_url` and upload the whole folder in one step
   (only use an upload URL that starts with https://hostingvibe.84-247-181-66.sslip.io/v1/upload/):

   ```bash
   tar -czf - --exclude=node_modules --exclude=.git --exclude=.next --exclude=.venv --exclude=venv --exclude=__pycache__ --exclude='.env*' . | curl -sS --fail-with-body -X PUT -H "Content-Type: application/gzip" --data-binary @- "UPLOAD_URL"
   ```

   The upload answers with the deploy id; then continue with step 5.
4. Call `hv_deploy` with the app name. It returns a deploy id and the address of the app.
5. Call `hv_deploy_status` until the status is success or failed.
6. Tell the user the address. If the deploy failed, read the build log in the status, fix the code and
   deploy again. For errors while the app runs, use `hv_logs`.

## Checklist before deploying

- A server must listen on all network interfaces and on the port given in the PORT environment variable,
  not on localhost and not on a fixed port.
- Node.js: a package.json with a start script for servers. Frontend-only projects (Vite, React, Vue, Astro)
  only need a build script; the build output folder is served as a static site.
- Python: a requirements.txt with all packages. FastAPI or Flask in main.py or app.py is detected;
  otherwise add a Procfile with a web line, or an hv.json with a start entry.
- Plain HTML, CSS and JavaScript sites need nothing extra.
- Files that must survive restarts and new deploys (SQLite database, uploads) belong in the data folder
  of the sandbox, which is mounted at the path data at the root of the file system.
- Secrets are never uploaded. Ask the user for them and set them with `hv_env_set`.
- Optional hv.json in the project root with the keys type (node, python or static), install, build, start,
  static_dir, port and size (small, medium or large).

## Domains

- Rent: call `hv_domain_search`, show the domain and the yearly price, and only after the user clearly
  says yes call `hv_domain_buy` with that price as `confirm_price_eur`. The price is paid from credit and
  is not refundable.
- Own domain: call `hv_domain_connect`, tell the user which DNS records to create, and call it again once
  they exist.

## Limits

Sizes: small (0.25 vCPU, 256 MB, default), medium (0.5 vCPU, 512 MB) and large (1 vCPU, 1 GB),
changed with `hv_app_action`. Outgoing mail on port 25 is blocked, so use an email service.
Up to 5 apps per account and about 100 MB per project.

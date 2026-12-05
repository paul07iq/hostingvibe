# HostingVibe

**Your AI wrote the app. Now let it put it online.**

HostingVibe is a plugin / MCP server for Claude Code, Codex, Grok CLI, Cursor, Claude Desktop and every
other MCP-capable coding agent. Say *"deploy this with HostingVibe"* and your agent ships your website,
API, bot or full-stack app to a sandboxed server with a free HTTPS subdomain.

- **Pay only for what you use**: real CPU time, memory, traffic and storage. Prepaid credit, no subscription.
  A small idle API costs roughly 0.30-1.00 EUR per month. Static sites only pay traffic and storage.
- **Backends welcome**: Node.js (Express, Next.js, Fastify, bots...) and Python (FastAPI, Flask, Django...),
  plus static sites and frontend builds (Vite, React, Vue, Astro).
- **Real sandbox**: every app runs in its own gVisor sandbox with CPU/memory/process limits and a persistent `/data` folder.
- **Domains**: rent a domain right from your agent, or connect one you already own.

Website, pricing and terms: https://hostingvibe.84-247-181-66.sslip.io

## Install

### Claude Code (plugin, recommended)

```
/plugin marketplace add paul07iq/hostingvibe
/plugin install hostingvibe@hostingvibe
```

### Remote MCP (no install: claude.ai, Claude Desktop, any client with remote MCP)

Add a custom connector / remote MCP server with this URL and log in once in the browser:

```
https://hostingvibe.84-247-181-66.sslip.io/mcp
```

Claude Code: `claude mcp add --transport http hostingvibe https://hostingvibe.84-247-181-66.sslip.io/mcp`.
The plugin in [`directory-plugin/`](directory-plugin) wraps this remote server.

### Claude Code (local MCP)

```
claude mcp add hostingvibe -- npx -y github:paul07iq/hostingvibe
```

### Codex CLI

```
codex mcp add hostingvibe -- npx -y github:paul07iq/hostingvibe
```

### Claude Desktop

Download `hostingvibe.mcpb` from the [latest release](https://github.com/paul07iq/hostingvibe/releases/latest) and double-click it (or drag it into Settings > Extensions).

### Grok CLI, Cursor, Windsurf, VS Code and others

Add an MCP server (stdio):

```json
{
  "mcpServers": {
    "hostingvibe": { "command": "npx", "args": ["-y", "github:paul07iq/hostingvibe"] }
  }
}
```

Requires Node.js 18+ and `tar` (built into Windows 10+, macOS and Linux).

## Use

Just talk to your agent:

> Put this project online with HostingVibe.

The agent creates your account (you pick a username), gives you a payment link to top up credit (min. 5 EUR)
and deploys. Your app gets `https://<app>-<username>.84-247-181-66.sslip.io`.

Tools: `hv_register`, `hv_login`, `hv_account`, `hv_topup`, `hv_deploy`, `hv_apps`, `hv_status`, `hv_logs`,
`hv_env_set`, `hv_app_action`, `hv_domain_search`, `hv_domain_buy`, `hv_domain_connect`, `hv_domains`.

### Project requirements

- Your server listens on `0.0.0.0` and the port from the `PORT` env var.
- Node: `start` script in `package.json` (frontend-only projects just need `build`).
- Python: `requirements.txt` plus `main.py`/`app.py` (FastAPI/Flask detected) or a `Procfile`.
- Persistent files (SQLite, uploads) go to `/data`.
- Optional `hv.json`: `{"type","install","build","start","static_dir","port","size"}`.

Your API key is stored in `~/.hostingvibe/config.json` (or set `HOSTINGVIBE_API_KEY`).

## License

MIT (this plugin). The hosting service has its own [terms](https://hostingvibe.84-247-181-66.sslip.io/terms).

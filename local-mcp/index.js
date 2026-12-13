#!/usr/bin/env node
'use strict';
// HostingVibe MCP server (stdio). Zero dependencies, Node >= 18.
// Lets any MCP-capable coding agent (Claude Code, Codex, Grok CLI, Cursor, ...) deploy the
// current project to HostingVibe, manage env vars, logs, credit and domains.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const readline = require('readline');

const VERSION = '0.1.0';
const API = (process.env.HOSTINGVIBE_API || 'https://hostingvibe.84-247-181-66.sslip.io').replace(/\/$/, '');
const CONF_DIR = path.join(os.homedir(), '.hostingvibe');
const CONF_FILE = path.join(CONF_DIR, 'config.json');

// ---------------- config ----------------
function loadConf() {
  try {
    return JSON.parse(fs.readFileSync(CONF_FILE, 'utf8'));
  } catch {
    return {};
  }
}
function saveConf(c) {
  fs.mkdirSync(CONF_DIR, { recursive: true });
  fs.writeFileSync(CONF_FILE, JSON.stringify(c, null, 2), { mode: 0o600 });
}
function apiKey() {
  return process.env.HOSTINGVIBE_API_KEY || loadConf().api_key;
}

// ---------------- http ----------------
async function call(method, p, { body, raw, auth = true } = {}) {
  const headers = {};
  if (auth) {
    const k = apiKey();
    if (!k) throw new Error('Not logged in. Use hv_register to create an account or hv_login with an existing API key.');
    headers.Authorization = `Bearer ${k}`;
  }
  let payload;
  if (raw) {
    headers['Content-Type'] = 'application/gzip';
    payload = raw;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(API + p, { method, headers, body: payload });
  const text = await res.text();
  let j;
  try {
    j = JSON.parse(text);
  } catch {
    j = { error: text.slice(0, 500) };
  }
  if (!res.ok) throw new Error(j.error || `HTTP ${res.status}`);
  return j;
}

// ---------------- packaging ----------------
const EXCLUDES = [
  'node_modules', '.git', '.hg', '.svn', '.next', '.nuxt', '.turbo', '.cache', '.parcel-cache', '.vercel', '.netlify',
  '__pycache__', '.venv', 'venv', 'env', '.mypy_cache', '.pytest_cache', '.DS_Store', '*.log', '.hvdeps',
  '.env', '.env.*', '.idea', '.vscode', 'coverage',
];

// Packs the folder to a gzip tarball in memory. Uses the system tar (Windows 10+ ships bsdtar).
// Paths are relative (cwd = project dir, output on stdout) so drive letters never confuse GNU tar.
function tarDir(dir, includeEnv) {
  return new Promise((resolve, reject) => {
    const ex = EXCLUDES.filter((e) => !(includeEnv && e.startsWith('.env')));
    const args = ['-czf', '-'];
    for (const e of ex) args.push(`--exclude=${e}`);
    args.push('.');
    let bin = 'tar';
    if (process.platform === 'win32') {
      const sys = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
      if (fs.existsSync(sys)) bin = sys;
    }
    const p = spawn(bin, args, { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks = [];
    let size = 0;
    let err = '';
    p.stdout.on('data', (d) => {
      size += d.length;
      if (size > 100 * 1024 * 1024) p.kill();
      else chunks.push(d);
    });
    p.stderr.on('data', (d) => (err += d));
    p.on('error', (e) => reject(new Error(`tar not available: ${e.message}`)));
    p.on('close', (code) => {
      if (size > 100 * 1024 * 1024) return reject(new Error('Project is larger than 100 MB compressed. Remove large files or build output.'));
      if (code !== 0) return reject(new Error(`tar failed: ${err.slice(-500)}`));
      resolve(Buffer.concat(chunks));
    });
  });
}

function readDotEnv(dir) {
  const p = path.join(dir, '.env');
  if (!fs.existsSync(p)) return null;
  const out = {};
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let v = m[2];
    if (/^".*"$/.test(v) || /^'.*'$/.test(v)) v = v.slice(1, -1);
    out[m[1]] = v;
  }
  return out;
}

function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'app';
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------- tools ----------------
const tools = [
  {
    name: 'hv_register',
    description: 'Create a HostingVibe account. Returns and stores an API key locally (~/.hostingvibe). The user must accept the terms at https://hostingvibe.84-247-181-66.sslip.io/terms. Ask the user for a username first.',
    inputSchema: {
      type: 'object',
      properties: {
        username: { type: 'string', description: '3-20 chars: a-z, 0-9, "-". Becomes part of the free subdomain.' },
        accept_terms: { type: 'boolean', description: 'Must be true. Only set after the user agreed to the terms.' },
      },
      required: ['username', 'accept_terms'],
    },
    run: async ({ username, accept_terms }) => {
      const r = await call('POST', '/v1/register', { auth: false, body: { username, accept_terms } });
      saveConf({ ...loadConf(), api_key: r.api_key, username: r.username, api: API });
      return { ...r, api_key: r.api_key.slice(0, 7) + '... (saved to ~/.hostingvibe/config.json)', next: 'Top up credit with hv_topup before deploying.' };
    },
  },
  {
    name: 'hv_login',
    description: 'Log in with an existing HostingVibe API key (stores it in ~/.hostingvibe/config.json).',
    inputSchema: { type: 'object', properties: { api_key: { type: 'string' } }, required: ['api_key'] },
    run: async ({ api_key }) => {
      saveConf({ ...loadConf(), api_key, api: API });
      const me = await call('GET', '/v1/me');
      saveConf({ ...loadConf(), username: me.username });
      return { logged_in_as: me.username, balance_eur: me.balance_eur };
    },
  },
  {
    name: 'hv_account',
    description: 'Show the account: credit balance, spending in the last 24h, estimated days left, usage per app and pricing.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => call('GET', '/v1/me'),
  },
  {
    name: 'hv_topup',
    description: 'Create a Stripe payment link to add prepaid credit (EUR). Give the link to the user to open in their browser. Hosting is billed from this credit by actual usage.',
    inputSchema: { type: 'object', properties: { amount_eur: { type: 'number', description: 'Amount in EUR (min 5, max 200)' } }, required: ['amount_eur'] },
    run: async ({ amount_eur }) => call('POST', '/v1/billing/checkout', { body: { amount_eur } }),
  },
  {
    name: 'hv_deploy',
    description:
      'Deploy a project folder to HostingVibe and wait until it is live. Supports Node.js (package.json; uses "build" and "start" scripts, frontend-only builds are served as static), Python (requirements.txt/pyproject + main.py/app.py or Procfile) and static sites (index.html). The app must listen on 0.0.0.0 and the port from env PORT (3000). Persistent files go to /data. Optional hv.json in the project root: {"type","install","build","start","static_dir","port","size":"small|medium|large"}. node_modules, .git and .env are not uploaded; use hv_env_set for secrets (or set upload_env_file).',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Project folder (absolute path). Defaults to the current working directory.' },
        app: { type: 'string', description: 'App name (a-z, 0-9, -). Defaults to the folder name.' },
        env_from_dotenv: { type: 'boolean', description: 'If true, read the local .env and set its variables as app env vars before deploying.' },
        wait: { type: 'boolean', description: 'Wait for the deploy to finish (default true).' },
      },
    },
    run: async ({ path: p, app, env_from_dotenv, wait = true }) => {
      const dir = path.resolve(p || process.cwd());
      if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new Error(`Folder not found: ${dir}`);
      const name = slug(app || path.basename(dir));
      const dotenv = readDotEnv(dir);
      const buf = await tarDir(dir, false);
      const sizeMb = (buf.length / 1e6).toFixed(1);
      const start = await call('PUT', `/v1/apps/${name}/deploy`, { raw: buf });
      if (env_from_dotenv && dotenv && Object.keys(dotenv).length) {
        await call('PUT', `/v1/apps/${name}/env`, { body: { set: dotenv } }).catch(() => {});
      }
      if (!wait) return { ...start, upload_mb: sizeMb };
      const end = Date.now() + 14 * 60 * 1000;
      let st;
      while (Date.now() < end) {
        await sleep(3000);
        st = await call('GET', `/v1/apps/${name}/deploys/${start.deploy_id}`);
        if (st.status === 'success' || st.status === 'failed') break;
      }
      const result = {
        app: name,
        status: st && st.status,
        url: st && st.url,
        message: st && st.message,
        upload_mb: sizeMb,
      };
      if (st && st.status === 'failed' && st.build_log_tail) result.build_log_tail = st.build_log_tail;
      if (dotenv && !env_from_dotenv) {
        result.note = `.env found with ${Object.keys(dotenv).length} variable(s) but not uploaded. Set them with hv_env_set (or redeploy with env_from_dotenv=true) if the app needs them.`;
      }
      if (st && st.status !== 'success' && st.status !== 'failed') result.note = 'Still deploying, check later with hv_status.';
      return result;
    },
  },
  {
    name: 'hv_apps',
    description: 'List all apps with status and URL.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => call('GET', '/v1/apps'),
  },
  {
    name: 'hv_status',
    description: 'Status of one app including the last deploy result.',
    inputSchema: { type: 'object', properties: { app: { type: 'string' } }, required: ['app'] },
    run: async ({ app }) => call('GET', `/v1/apps/${app}`),
  },
  {
    name: 'hv_logs',
    description: 'Runtime logs (stdout/stderr) of an app.',
    inputSchema: { type: 'object', properties: { app: { type: 'string' }, lines: { type: 'number' } }, required: ['app'] },
    run: async ({ app, lines = 200 }) => call('GET', `/v1/apps/${app}/logs?lines=${lines}`),
  },
  {
    name: 'hv_env_set',
    description: 'Set or remove environment variables (secrets, API keys, DATABASE_URL...) for an app. Restarts the app.',
    inputSchema: {
      type: 'object',
      properties: {
        app: { type: 'string' },
        set: { type: 'object', additionalProperties: { type: 'string' }, description: 'Variables to set' },
        unset: { type: 'array', items: { type: 'string' }, description: 'Variable names to remove' },
      },
      required: ['app'],
    },
    run: async ({ app, set, unset }) => call('PUT', `/v1/apps/${app}/env`, { body: { set: set || {}, unset: unset || [] } }),
  },
  {
    name: 'hv_app_action',
    description: 'Restart, stop or delete an app, or change its size (small 0.25 vCPU/256MB, medium 0.5/512MB, large 1/1GB). Delete removes code and /data permanently: confirm with the user first.',
    inputSchema: {
      type: 'object',
      properties: {
        app: { type: 'string' },
        action: { type: 'string', enum: ['restart', 'stop', 'delete', 'resize'] },
        size: { type: 'string', enum: ['small', 'medium', 'large'] },
      },
      required: ['app', 'action'],
    },
    run: async ({ app, action, size }) => {
      if (action === 'delete') return call('DELETE', `/v1/apps/${app}`);
      if (action === 'resize') return call('PUT', `/v1/apps/${app}/size`, { body: { size } });
      return call('POST', `/v1/apps/${app}/${action}`);
    },
  },
  {
    name: 'hv_domain_search',
    description: 'Search domains the user can rent through HostingVibe. Shows availability and the price in EUR (first year and renewal) paid from credit.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'A domain (myshop.com) or keywords' } }, required: ['query'] },
    run: async ({ query }) => call('GET', `/v1/domains/search?q=${encodeURIComponent(query)}`),
  },
  {
    name: 'hv_domain_buy',
    description: 'Rent a domain for 1 year (paid from credit, non-refundable) and connect it to an app with HTTPS. ALWAYS show the user the domain and price and get an explicit yes before calling. confirm_price_eur must equal the price from hv_domain_search.',
    inputSchema: {
      type: 'object',
      properties: { domain: { type: 'string' }, app: { type: 'string' }, confirm_price_eur: { type: 'number' } },
      required: ['domain', 'confirm_price_eur'],
    },
    run: async (a) => call('POST', '/v1/domains/buy', { body: a }),
  },
  {
    name: 'hv_domain_connect',
    description: 'Connect a domain the user already owns to an app. Returns the DNS records to create (TXT for verification + A record). Call again after the records exist to finish.',
    inputSchema: { type: 'object', properties: { domain: { type: 'string' }, app: { type: 'string' } }, required: ['domain', 'app'] },
    run: async (a) => call('POST', '/v1/domains/attach', { body: a }),
  },
  {
    name: 'hv_domains',
    description: 'List the user\'s domains (rented and connected).',
    inputSchema: { type: 'object', properties: {} },
    run: async () => call('GET', '/v1/domains'),
  },
];

// ---------------- MCP stdio protocol ----------------
const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\n');
const rl = readline.createInterface({ input: process.stdin });
rl.on('line', async (line) => {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return;
  }
  const { id, method, params } = msg;
  if (id === undefined) return; // notification
  try {
    if (method === 'initialize') {
      return send({
        jsonrpc: '2.0', id,
        result: {
          protocolVersion: (params && params.protocolVersion) || '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name: 'hostingvibe', version: VERSION },
          instructions: 'HostingVibe deploys the user\'s project to a sandboxed server with a free subdomain. Flow: hv_account (or hv_register if not logged in) -> hv_topup if balance < 0.5 EUR -> hv_deploy. Apps must listen on 0.0.0.0:$PORT. Never buy a domain without the user\'s explicit confirmation of name and price.',
        },
      });
    }
    if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
    if (method === 'tools/list') {
      return send({ jsonrpc: '2.0', id, result: { tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } });
    }
    if (method === 'tools/call') {
      const t = tools.find((x) => x.name === params.name);
      if (!t) return send({ jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool ${params.name}` } });
      try {
        const out = await t.run(params.arguments || {});
        return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] } });
      } catch (e) {
        return send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: `Error: ${e.message}` }], isError: true } });
      }
    }
    if (method === 'resources/list') return send({ jsonrpc: '2.0', id, result: { resources: [] } });
    if (method === 'prompts/list') return send({ jsonrpc: '2.0', id, result: { prompts: [] } });
    send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
  } catch (e) {
    send({ jsonrpc: '2.0', id, error: { code: -32603, message: e.message } });
  }
});

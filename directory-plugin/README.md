# HostingVibe (remote plugin)

Same features as the main plugin, but the MCP server runs remotely at
`https://hostingvibe.84-247-181-66.sslip.io/mcp`, so nothing is installed locally.
You connect your HostingVibe account once in the browser (OAuth). Deploys upload the project with `tar` and `curl`.

Also usable as a custom connector in claude.ai / Claude Desktop: add the URL above under Settings > Connectors.

The same folder is a Codex plugin (`.codex-plugin/plugin.json`):
`codex plugin marketplace add paul07iq/hostingvibe`, then `codex plugin add hostingvibe@hostingvibe`.

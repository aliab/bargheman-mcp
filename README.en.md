# bargheman-mcp

[![CI](https://github.com/aliab/bargheman-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/aliab/bargheman-mcp/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/aliab/bargheman-mcp)](https://github.com/aliab/bargheman-mcp/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[فارسی](README.md) · **English**

An [MCP](https://modelcontextprotocol.io) server that connects AI assistants (Claude, ChatGPT, Cursor, VS Code,
…) to your [bargheman.com](https://bargheman.com) (برق من) electricity account: **planned power outages
(خاموشی)**, bills, payments, consumption, meter readings, notifications and service requests.

> "When is the next planned outage at home?" · "How does this month's usage compare to last month?" ·
> "Have I paid my last bill?"

## Quick start

### Option 1: Claude Desktop (easiest, no terminal)

1. Install [Claude Desktop](https://claude.ai/download) if you don't have it.
2. Download **[bargheman.mcpb](https://github.com/aliab/bargheman-mcp/releases/latest/download/bargheman.mcpb)**.
3. Double-click the file and click **Install** in Claude Desktop. If it doesn't open, go to
   *Settings → Extensions* and drag the file into the window.
4. In a new chat, say **"Log me in to Bargheman."** A browser window opens. Log in with your mobile number and
   SMS code, and the window closes by itself.
5. Ask away: "What's the outage schedule for my home this week?"

### Option 2: Any other app (ChatGPT desktop, Cursor, VS Code, Claude Code, …)

You need [Node.js 22+](https://nodejs.org) and Chrome, Edge or Brave. In a terminal, run:

```bash
npx -y github:aliab/bargheman-mcp setup
```

1. **Log in.** A browser window opens on bargheman.com. Log in as usual; the window closes by itself.
2. **Connect.** Setup finds the AI apps installed on your computer. Press Enter to connect all of them.
3. **Restart the app** completely. Then ask your question.

To reconnect later, or after installing a new app, run `npx -y github:aliab/bargheman-mcp connect`.

## Supported apps

| App | How it's connected | Notes |
| --- | --- | --- |
| Claude Desktop | `.mcpb` extension, or `connect` | The most reliable option |
| ChatGPT desktop / Codex | `connect` writes `~/.codex/config.toml` | Desktop app only, not chatgpt.com. Look under *Settings → MCP servers*. Local server support in ChatGPT is new. |
| Claude Code | `connect` runs `claude mcp add` | |
| Cursor, Windsurf | `connect` | |
| VS Code (Copilot agent mode) | `connect` writes the user `mcp.json` | |
| Gemini CLI, LM Studio | `connect` | |

The web and mobile versions of Claude and ChatGPT can't reach a server running on your computer directly. To use
it there, run it in remote mode behind a free tunnel: [docs/remote.md](docs/remote.md).

Manual config for every app: [docs/clients.md](docs/clients.md). The short version, for any app with an
`mcpServers` config:

```json
{
  "mcpServers": {
    "bargheman": { "command": "npx", "args": ["-y", "github:aliab/bargheman-mcp"] }
  }
}
```

## What it can do

| Tool | What you get |
| --- | --- |
| `list_bills` | Bills saved in your account (start here) |
| `get_planned_outages` | Planned outages for a bill's address, today + 5 days by default |
| `get_outage_reports` | Outages recorded on a given day |
| `get_payment_history` | Payments for a bill |
| `get_consumption_history` | Usage per billing period (normal, peak and off-peak) |
| `get_last_meter_reading` | Latest meter reading |
| `get_load_profile`, `get_monthly_load_profile` | Smart-meter usage curves |
| `get_energy_package` | Active prepaid energy package |
| `get_profile`, `get_notifications` | Your profile and inbox |
| `get_my_requests`, `trace_request`, `get_tickets` | Service requests and support tickets |
| `list_regions` | Provinces and regions (public) |
| `api_get` | Read-only GET for any other `/api/...` path |
| `login`, `auth_status`, `switch_session` | Session management |

Every data tool is **read-only**. Paying bills, filing requests and adding or removing bills are deliberately
left out. Full reference: [docs/tools.md](docs/tools.md).

## When the session expires

A login lasts about a month. When it runs out, the assistant tells you. Say "log me in again" and the login
window opens, or run `npx -y github:aliab/bargheman-mcp login`.

## Commands

```text
npx -y github:aliab/bargheman-mcp <command>

  setup                      Guided setup: log in, then connect your AI apps
  login [--manual]           Log in again (--manual: copy the session yourself)
  connect [app…] [--all]     Connect the AI apps found on this computer (or the ones named)
  status                     Show saved sessions and check the active one
  use <name>                 Switch between several accounts
  logout [name] [--revoke]   Remove a session (--revoke also ends it on bargheman.com)
  install                    Print the config to paste into any app by hand
```

## Privacy and security

- Your session is stored only on your computer, in `~/.config/bargheman-mcp/config.json`
  (`%APPDATA%\bargheman-mcp\config.json` on Windows). Only your user account can read it.
- You log in yourself. The login window uses a temporary, empty browser profile, deleted as soon as the
  session is captured. The tool never sees your SMS code and never solves the site's reCAPTCHA.
- The server talks only to `api.bargheman.com`. There is no telemetry.

Details: [docs/login.md](docs/login.md) · Report a vulnerability: [SECURITY.md](SECURITY.md)

## Documentation

- [Logging in and sessions](docs/login.md)
- [Connecting AI apps](docs/clients.md)
- [Remote mode for web and mobile apps](docs/remote.md)
- [Tool reference](docs/tools.md)
- [Troubleshooting](docs/troubleshooting.md)
- [Contributing](CONTRIBUTING.md)

## Development

```bash
git clone https://github.com/aliab/bargheman-mcp.git && cd bargheman-mcp
npm install && npm test
node bin/bargheman-mcp.js setup   # a clone registers itself with an absolute path
npm run build:mcpb                # build dist/bargheman.mcpb
npm run inspect                   # open the MCP Inspector
```

## Disclaimer

This is an unofficial project. It isn't affiliated with or endorsed by bargheman.com or its operators. It uses the
same API as the website, so it may break when the site changes.

## License

[MIT](LICENSE)

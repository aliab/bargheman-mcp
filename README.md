# bargheman-mcp

[![CI](https://github.com/aliab/bargheman-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/aliab/bargheman-mcp/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Node >= 22](https://img.shields.io/badge/node-%3E%3D22-green.svg)

**[فارسی](README.fa.md)** · English

An [MCP](https://modelcontextprotocol.io) server that lets AI assistants (Claude, Cursor, VS Code, …) read your
[bargheman.com](https://bargheman.com) (برق من) electricity account: bills, **planned power outages
(خاموشی)**, payments, consumption, meter readings, notifications and service requests.

> "When is the next planned outage at home?" · "How much did I use last summer compared to this one?" ·
> "Have I paid my last bill?"

## Quick start

You need [Node.js 22+](https://nodejs.org) and Chrome, Edge or Brave. Then run:

```bash
npx -y github:aliab/bargheman-mcp setup
```

That's it. Setup does two things:

1. **Logs you in.** A browser window opens on bargheman.com. Log in as usual with your mobile number and the
   SMS code. The window closes by itself and your session is saved.
2. **Connects your AI app.** Pick Claude Code, Claude Desktop or Cursor, then restart the app.

The session lasts about a month. When it expires, ask your assistant to "log me in to bargheman": it opens
the same login window. You can also run `npx -y github:aliab/bargheman-mcp login`.

### Add it by hand

If you'd rather edit your client's config yourself, add this server entry, then log in from the assistant
(it has a `login` tool) or with `npx -y github:aliab/bargheman-mcp login`:

```json
{
  "mcpServers": {
    "bargheman": {
      "command": "npx",
      "args": ["-y", "github:aliab/bargheman-mcp"]
    }
  }
}
```

For Claude Code:

```bash
claude mcp add bargheman --scope user -- npx -y github:aliab/bargheman-mcp
```

Per-client steps, including Windows, are in [docs/clients.md](docs/clients.md).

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

## Commands

```text
npx -y github:aliab/bargheman-mcp <command>

  setup                      Guided setup: log in, then add the server to your AI app
  login [--manual]           Log in (browser window; --manual: copy the session yourself)
  status                     Show saved sessions and check the active one
  use <name>                 Switch between several accounts
  logout [name] [--revoke]   Remove a session (--revoke also ends it on bargheman.com)
  install --client <app>     Add the server to claude-code | claude-desktop | cursor
```

## Privacy and security

- Your session is stored only on your computer, in `~/.config/bargheman-mcp/config.json`
  (`%APPDATA%\bargheman-mcp\config.json` on Windows). Only your user account can read it.
- The login window uses a temporary, empty browser profile. It is deleted as soon as the session is captured.
  The tool never sees your SMS code and never solves the site's reCAPTCHA: you log in yourself.
- The server talks only to `api.bargheman.com`. There is no telemetry.

How login works, step by step: [docs/login.md](docs/login.md). To report a vulnerability, see
[SECURITY.md](SECURITY.md).

## Documentation

- [Logging in and sessions](docs/login.md)
- [Connecting AI clients](docs/clients.md)
- [Tool reference](docs/tools.md)
- [Troubleshooting](docs/troubleshooting.md)
- [Contributing](CONTRIBUTING.md)

## Development

```bash
git clone https://github.com/aliab/bargheman-mcp.git
cd bargheman-mcp
npm install
npm test
node bin/bargheman-mcp.js setup   # a clone registers itself with an absolute path
npm run inspect                   # open the MCP Inspector
```

## Disclaimer

This is an unofficial project. It isn't affiliated with or endorsed by bargheman.com or its operators. It uses the
same API as the website, so it may break when the site changes.

## License

[MIT](LICENSE)

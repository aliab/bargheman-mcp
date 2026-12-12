# Contributing

Thanks for helping! Issues and pull requests are welcome.

## Setup

```bash
git clone https://github.com/aliab/bargheman-mcp.git
cd bargheman-mcp
npm install
npm test
```

This is plain Node.js ESM (Node 22+) with no build step:

| Path | Purpose |
| --- | --- |
| `bin/bargheman-mcp.js` | Entry point. With no arguments it runs the MCP server; otherwise it's the CLI. |
| `src/server.js` | MCP tools |
| `src/api.js` | HTTP client for `api.bargheman.com` |
| `src/auth.js` | Verifying and saving sessions |
| `src/browser-login.js` | Browser login over the Chrome DevTools Protocol |
| `src/clients.js` | Registering with Claude Code, Claude Desktop and Cursor |
| `src/config.js` | Config file, credential parsing |
| `src/jalali.js` | Solar Hijri dates |

Try your changes with the MCP Inspector (`npm run inspect`), or register your clone with
`node bin/bargheman-mcp.js install --client claude-code`.

## Guidelines

- **Keep tools read-only.** Pull requests that add payments, request filing or account changes won't be merged.
- **Never work around reCAPTCHA.** The user always logs in themselves.
- **No personal data in the repo.** Don't commit real tokens, mobile numbers, bill ids or API responses
  containing them. Use made-up values (`0912xxxxxxx`) in tests and docs.
- Add a test for new logic (`node --test`, no extra frameworks), and update `docs/tools.md` when you add a tool.
- Update `CHANGELOG.md` under *Unreleased*.

# Troubleshooting

Start with:

```bash
npx -y github:aliab/bargheman-mcp status
```

It shows where the config file is, the saved sessions with their expiry, and a live check against the API.

| Problem | Fix |
| --- | --- |
| `Not logged in` or `Session rejected … invalid or expired` | Run `login` again, or ask the assistant to log you in. |
| The login window doesn't open | You need Chrome, Edge, Brave or Chromium. Set `BARGHEMAN_BROWSER`, or use `login --manual`. |
| The window opens, but nothing happens after logging in | Wait until you see your dashboard. Login is only detected once the site has saved it. If it still hangs, close the window and use `login --manual`. |
| `spawn npx ENOENT` in Claude Desktop | Install the `.mcpb` extension instead, use the absolute path to `npx` (see [clients.md](clients.md)), or run `connect claude-desktop`. |
| The server doesn't show up in the app | Quit the app **completely** and reopen it, then run `connect` again. In Claude Code, run `claude mcp list`. |
| ChatGPT doesn't show the tools | Only the desktop app supports local servers. Check *Settings → MCP servers*. If chats still don't see the tools, use Claude Desktop. |
| The `.mcpb` file doesn't open | Open Claude Desktop, go to *Settings → Extensions* and drag the file into the window. |
| `npx` is slow the first time | It downloads the package once and then uses its cache. |
| `Network error calling /api/...` | bargheman.com may block some networks or VPNs. Try another connection. |
| A tool returns a strange error for a bill | Some tools work only for smart meters (`get_load_profile`, `get_energy_package`). |

## Debugging the server

```bash
npx @modelcontextprotocol/inspector npx -y github:aliab/bargheman-mcp
```

The server logs to stderr only, because stdout carries the MCP protocol.

## Upgrading from the old `.config` file

Earlier versions kept the session in a `.config` file in the project folder. On first run, the file is moved
to the new location automatically.

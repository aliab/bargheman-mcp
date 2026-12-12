# Connecting AI apps

The easiest way is to let the CLI do it. It finds the supported apps on your computer and connects all of them:

```bash
npx -y github:aliab/bargheman-mcp connect                     # every app found on this computer
npx -y github:aliab/bargheman-mcp connect cursor vscode       # only these
npx -y github:aliab/bargheman-mcp install                     # just print the config
```

App ids: `claude-desktop`, `claude-code`, `chatgpt`, `cursor`, `vscode`, `windsurf`, `gemini-cli`, `lm-studio`.
Before changing an existing config file, it saves a copy next to it as `<file>.bak`. Other servers in the
file are kept.

**After connecting, quit the app completely and open it again.** Apps only read their MCP config at startup.

The web and mobile versions of Claude and ChatGPT can't use this server, because it runs on your computer. Use
the desktop app.

## Claude Desktop

**One click:** download
[`bargheman.mcpb`](https://github.com/aliab/bargheman-mcp/releases/latest/download/bargheman.mcpb) and
double-click it, or drag it into *Settings → Extensions*. Claude Desktop runs it with its own built-in
Node.js, so nothing else needs installing. Then ask Claude to log you in to Bargheman.

**Manual:** open *Settings → Developer → Edit Config*, or edit the file directly:

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`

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

On Windows, use `"command": "cmd"` and `"args": ["/c", "npx", "-y", "github:aliab/bargheman-mcp"]`.
Claude Desktop starts servers with a minimal `PATH`. If it reports `spawn npx ENOENT`, use the absolute path
of `npx` (`which npx`). `connect` writes that for you.

## ChatGPT desktop and Codex

Only the **ChatGPT desktop app** can use local MCP servers; chatgpt.com and the mobile apps can't. The
desktop app shares its MCP settings with Codex in `~/.codex/config.toml`:

```toml
[mcp_servers.bargheman]
command = "npx"
args = ["-y", "github:aliab/bargheman-mcp"]
```

Restart the app and check *Settings → MCP servers*. You can also add it there yourself: type **STDIO**,
command `npx`, arguments `-y github:aliab/bargheman-mcp`. ChatGPT's support for local servers is recent, and
it may not reach every chat yet. For Codex CLI you can also run
`codex mcp add bargheman -- npx -y github:aliab/bargheman-mcp`.

## Claude Code

```bash
claude mcp add bargheman --scope user -- npx -y github:aliab/bargheman-mcp
```

Check it with `claude mcp list`. Inside Claude Code, `/mcp` shows the server and its tools.

## Cursor

Use `~/.cursor/mcp.json` (global) or `.cursor/mcp.json` in a project, with the same JSON as Claude Desktop.
Then make sure the server is enabled in *Settings → MCP*.

## VS Code (GitHub Copilot agent mode)

Add this to the user `mcp.json` (run *MCP: Open User Configuration*) or to `.vscode/mcp.json`:

```json
{
  "servers": {
    "bargheman": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "github:aliab/bargheman-mcp"]
    }
  }
}
```

## Windsurf, Gemini CLI, LM Studio

These use the same `mcpServers` JSON as Claude Desktop, in:

| App | File |
| --- | --- |
| Windsurf | `~/.codeium/windsurf/mcp_config.json` |
| Gemini CLI | `~/.gemini/settings.json` |
| LM Studio | `~/.lmstudio/mcp.json` (pick a model that supports tool use) |

## Other apps

Any MCP client that can start a stdio server works. The command is `npx -y github:aliab/bargheman-mcp`, with
no arguments.

## Running from a clone

```bash
git clone https://github.com/aliab/bargheman-mcp.git && cd bargheman-mcp && npm install
node bin/bargheman-mcp.js connect
```

From a clone, the server is registered as `node /absolute/path/bin/bargheman-mcp.js`, so apps use your
checkout directly.

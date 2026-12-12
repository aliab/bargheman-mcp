# Connecting AI clients

The easiest way is to let the CLI do it:

```bash
npx -y github:aliab/bargheman-mcp install --client claude-code      # or claude-desktop, cursor
npx -y github:aliab/bargheman-mcp install                           # just print the config
```

After any change, restart the app so it picks up the server.

## Claude Code

```bash
claude mcp add bargheman --scope user -- npx -y github:aliab/bargheman-mcp
```

Check it with `claude mcp list`. Inside Claude Code, `/mcp` shows the server and its tools.

## Claude Desktop

Open *Settings → Developer → Edit Config*, or edit the file directly:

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

Claude Desktop starts servers with a minimal `PATH`. If it reports `spawn npx ENOENT`, put the absolute path
to `npx` in `command` (find it with `which npx`). The `install --client claude-desktop` command writes that
for you.

## Cursor

Use `~/.cursor/mcp.json` (global) or `.cursor/mcp.json` in a project. The JSON is the same as for
Claude Desktop.

## VS Code (GitHub Copilot agent mode)

Add this to `.vscode/mcp.json`, or run *MCP: Add Server*:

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

## Other clients

Any MCP client that can start a stdio server works. The command is `npx -y github:aliab/bargheman-mcp`, with
no arguments.

## Running from a clone

```bash
git clone https://github.com/aliab/bargheman-mcp.git && cd bargheman-mcp && npm install
node bin/bargheman-mcp.js install --client claude-code
```

From a clone, the server is registered as `node /absolute/path/bin/bargheman-mcp.js`. Clients then use your
checkout directly, without npx.

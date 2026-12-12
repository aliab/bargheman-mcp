// Registering the MCP server with AI clients (Claude Code, Claude Desktop, Cursor).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { PROJECT_ROOT, PACKAGE_SPEC } from "./config.js";

export const SERVER_NAME = "bargheman";
export const CLIENTS = ["claude-code", "claude-desktop", "cursor"];

/** True when this copy runs from the throwaway npx cache rather than a clone or a global install. */
export function runningFromNpx() {
  return PROJECT_ROOT.split(path.sep).includes("_npx");
}

/**
 * The { command, args, env? } entry clients use to start the server. From an npx run it points at npx
 * (absolute path, so GUI apps with a minimal PATH still find it); otherwise at this checkout.
 */
export function serverEntry() {
  if (!runningFromNpx()) {
    return { command: process.execPath, args: [path.join(PROJECT_ROOT, "bin", "bargheman-mcp.js")] };
  }
  const nodeDir = path.dirname(process.execPath);
  if (process.platform === "win32") {
    return { command: "cmd", args: ["/c", "npx", "-y", PACKAGE_SPEC] };
  }
  const npx = path.join(nodeDir, "npx");
  return {
    command: fs.existsSync(npx) ? npx : "npx",
    args: ["-y", PACKAGE_SPEC],
    env: { PATH: [...new Set([nodeDir, ...(process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin").split(":")])].join(":") },
  };
}

export function clientConfigFile(client) {
  const home = os.homedir();
  if (client === "cursor") return path.join(home, ".cursor", "mcp.json");
  if (client === "claude-desktop") {
    if (process.platform === "darwin") return path.join(home, "Library", "Application Support", "Claude", "claude_desktop_config.json");
    if (process.platform === "win32") return path.join(process.env.APPDATA ?? path.join(home, "AppData", "Roaming"), "Claude", "claude_desktop_config.json");
    return path.join(home, ".config", "Claude", "claude_desktop_config.json");
  }
  return null;
}

function mergeJsonMcp(file) {
  let cfg = {};
  if (fs.existsSync(file)) {
    const raw = fs.readFileSync(file, "utf8");
    try { cfg = raw.trim() ? JSON.parse(raw) : {}; } catch (e) {
      throw new Error(`${file} is not valid JSON (${e.message}); not touching it.`);
    }
    fs.copyFileSync(file, `${file}.bak`);
  }
  cfg.mcpServers = { ...(cfg.mcpServers ?? {}), [SERVER_NAME]: serverEntry() };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + "\n");
}

/** Registers the server with a client. Returns a human description of where it went. */
export function installClient(client) {
  if (client === "claude-code") {
    const e = serverEntry();
    const envArgs = Object.entries(e.env ?? {}).flatMap(([k, v]) => ["--env", `${k}=${v}`]);
    spawnSync("claude", ["mcp", "remove", SERVER_NAME, "--scope", "user"], { stdio: "ignore", shell: process.platform === "win32" });
    const r = spawnSync("claude", ["mcp", "add", SERVER_NAME, "--scope", "user", ...envArgs, "--", e.command, ...e.args],
      { stdio: "inherit", shell: process.platform === "win32" });
    if (r.error) throw new Error("The `claude` command was not found. Install Claude Code, or add the server by hand (see below).");
    if (r.status !== 0) throw new Error("`claude mcp add` failed.");
    return "Claude Code (user scope)";
  }
  const file = clientConfigFile(client);
  if (!file) throw new Error(`Unknown client "${client}". Use one of: ${CLIENTS.join(", ")}.`);
  mergeJsonMcp(file);
  return `${client} (${file})`;
}

/** Copy-paste instructions for any client. */
export function clientSnippets() {
  const e = serverEntry();
  const quote = (s) => (/[\s"]/.test(s) ? JSON.stringify(s) : s);
  return [
    "Claude Code:",
    `  claude mcp add ${SERVER_NAME} --scope user -- ${[e.command, ...e.args].map(quote).join(" ")}`,
    "",
    "Claude Desktop, Cursor, VS Code or any client with an mcpServers JSON config:",
    JSON.stringify({ mcpServers: { [SERVER_NAME]: e } }, null, 2).replace(/^/gm, "  "),
  ].join("\n");
}

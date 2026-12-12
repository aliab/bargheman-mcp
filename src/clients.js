// Finding AI apps on this computer and registering the MCP server with them.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { PROJECT_ROOT, PACKAGE_SPEC } from "./config.js";

export const SERVER_NAME = "bargheman";
const home = os.homedir();
const isWin = process.platform === "win32";
const isMac = process.platform === "darwin";
const appData = process.env.APPDATA ?? path.join(home, "AppData", "Roaming");
const localAppData = process.env.LOCALAPPDATA ?? path.join(home, "AppData", "Local");

/** Directory where a desktop app keeps its per-user settings (Application Support / %APPDATA% / ~/.config). */
function appSupport(name) {
  if (isMac) return path.join(home, "Library", "Application Support", name);
  if (isWin) return path.join(appData, name);
  return path.join(process.env.XDG_CONFIG_HOME || path.join(home, ".config"), name);
}

function onPath(cmd) {
  const r = spawnSync(isWin ? "where" : "which", [cmd], { stdio: "ignore" });
  return !r.error && r.status === 0;
}

const exists = (...paths) => paths.some((p) => p && fs.existsSync(p));
const macApp = (name) => isMac && exists(path.join("/Applications", `${name}.app`), path.join(home, "Applications", `${name}.app`));

/**
 * Supported apps. `format` says how the config file is written:
 *   json-mcpServers → { "mcpServers": { name: entry } }   json-servers → VS Code's { "servers": { name: entry } }
 *   toml-codex      → [mcp_servers.name] in ~/.codex/config.toml   cli → `claude mcp add`
 */
export const CLIENTS = {
  "claude-desktop": {
    label: "Claude Desktop",
    format: "json-mcpServers",
    file: () => path.join(appSupport("Claude"), "claude_desktop_config.json"),
    detect: () => macApp("Claude") || exists(appSupport("Claude"), path.join(localAppData, "AnthropicClaude")),
    restart: "Quit Claude completely (Cmd+Q on Mac, or right-click the tray icon → Quit on Windows) and open it again.",
  },
  "claude-code": {
    label: "Claude Code",
    format: "cli",
    detect: () => onPath("claude"),
    restart: "Start a new Claude Code session (type /mcp to see the server).",
  },
  chatgpt: {
    label: "ChatGPT desktop / Codex",
    format: "toml-codex",
    file: () => path.join(process.env.CODEX_HOME || path.join(home, ".codex"), "config.toml"),
    detect: () => macApp("ChatGPT") || macApp("Codex") || onPath("codex") ||
      exists(process.env.CODEX_HOME, path.join(home, ".codex"), path.join(localAppData, "Programs", "ChatGPT")),
    restart: "Quit the ChatGPT (or Codex) app and open it again. You'll find bargheman under Settings → MCP servers.",
  },
  cursor: {
    label: "Cursor",
    format: "json-mcpServers",
    file: () => path.join(home, ".cursor", "mcp.json"),
    detect: () => macApp("Cursor") || exists(path.join(home, ".cursor")),
    restart: "Restart Cursor, then check Settings → MCP that bargheman is enabled.",
  },
  vscode: {
    label: "VS Code (Copilot)",
    format: "json-servers",
    file: () => path.join(appSupport("Code"), "User", "mcp.json"),
    detect: () => exists(path.join(appSupport("Code"), "User")),
    restart: "Reload VS Code and use Copilot Chat in Agent mode.",
  },
  windsurf: {
    label: "Windsurf",
    format: "json-mcpServers",
    file: () => path.join(home, ".codeium", "windsurf", "mcp_config.json"),
    detect: () => exists(path.join(home, ".codeium", "windsurf")),
    restart: "Restart Windsurf.",
  },
  "gemini-cli": {
    label: "Gemini CLI",
    format: "json-mcpServers",
    file: () => path.join(home, ".gemini", "settings.json"),
    detect: () => onPath("gemini") || exists(path.join(home, ".gemini")),
    restart: "Start a new Gemini CLI session (type /mcp to see the server).",
  },
  "lm-studio": {
    label: "LM Studio",
    format: "json-mcpServers",
    file: () => path.join(home, ".lmstudio", "mcp.json"),
    detect: () => exists(path.join(home, ".lmstudio")),
    restart: "Restart LM Studio and pick a model that supports tool use.",
  },
};
export const CLIENT_IDS = Object.keys(CLIENTS);

/** IDs of the supported apps that look installed on this computer. */
export function detectClients() {
  return CLIENT_IDS.filter((id) => { try { return CLIENTS[id].detect(); } catch { return false; } });
}

/** True when this copy runs from the throwaway npx cache rather than a clone or a global install. */
export function runningFromNpx() {
  return PROJECT_ROOT.split(path.sep).includes("_npx");
}

/**
 * The { command, args, env? } entry apps use to start the server. From an npx run it points at npx (absolute
 * path plus PATH, because GUI apps start with a minimal PATH); otherwise at this checkout.
 */
export function serverEntry() {
  if (!runningFromNpx()) {
    return { command: process.execPath, args: [path.join(PROJECT_ROOT, "bin", "bargheman-mcp.js")] };
  }
  if (isWin) return { command: "cmd", args: ["/c", "npx", "-y", PACKAGE_SPEC] };
  const nodeDir = path.dirname(process.execPath);
  const npx = path.join(nodeDir, "npx");
  const PATH = [...new Set([nodeDir, ...(process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin").split(":")])].join(":");
  return { command: fs.existsSync(npx) ? npx : "npx", args: ["-y", PACKAGE_SPEC], env: { PATH } };
}

function readJson(file) {
  if (!fs.existsSync(file)) return {};
  const raw = fs.readFileSync(file, "utf8");
  try { return raw.trim() ? JSON.parse(raw) : {}; } catch (e) {
    throw new Error(`${file} is not valid JSON (${e.message}); not touching it.`);
  }
}

function writeWithBackup(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.bak`);
  fs.writeFileSync(file, text);
}

/** Replace (or add) the [mcp_servers.bargheman] table, and its sub-tables, in a Codex config.toml. */
export function upsertCodexToml(text, entry) {
  const header = `[mcp_servers.${SERVER_NAME}`;
  const out = [];
  let skipping = false;
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith("[")) skipping = t === `${header}]` || t.startsWith(`${header}.`);
    if (!skipping) out.push(line);
  }
  while (out.length && out[out.length - 1].trim() === "") out.pop();
  const q = (s) => JSON.stringify(s);
  const block = [`${header}]`, `command = ${q(entry.command)}`, `args = [${entry.args.map(q).join(", ")}]`];
  if (entry.env) block.push("", `${header}.env]`, ...Object.entries(entry.env).map(([k, v]) => `${k} = ${q(v)}`));
  return [...out, ...(out.length ? [""] : []), ...block, ""].join("\n");
}

/** Registers the server with one app. Returns where it was written. */
export function installClient(id) {
  const client = CLIENTS[id];
  if (!client) throw new Error(`Unknown app "${id}". Use one of: ${CLIENT_IDS.join(", ")}.`);
  const entry = serverEntry();

  if (client.format === "cli") {
    const envArgs = Object.entries(entry.env ?? {}).flatMap(([k, v]) => ["--env", `${k}=${v}`]);
    spawnSync("claude", ["mcp", "remove", SERVER_NAME, "--scope", "user"], { stdio: "ignore", shell: isWin });
    const r = spawnSync("claude", ["mcp", "add", SERVER_NAME, "--scope", "user", ...envArgs, "--", entry.command, ...entry.args],
      { stdio: "ignore", shell: isWin });
    if (r.error) throw new Error("The `claude` command was not found.");
    if (r.status !== 0) throw new Error("`claude mcp add` failed.");
    return "user settings";
  }

  const file = client.file();
  if (client.format === "toml-codex") {
    writeWithBackup(file, upsertCodexToml(fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "", entry));
  } else if (client.format === "json-servers") {
    const cfg = readJson(file);
    cfg.servers = { ...(cfg.servers ?? {}), [SERVER_NAME]: { type: "stdio", ...entry } };
    writeWithBackup(file, JSON.stringify(cfg, null, 2) + "\n");
  } else {
    const cfg = readJson(file);
    cfg.mcpServers = { ...(cfg.mcpServers ?? {}), [SERVER_NAME]: entry };
    writeWithBackup(file, JSON.stringify(cfg, null, 2) + "\n");
  }
  return file;
}

/** Copy-paste instructions for any app. */
export function clientSnippets() {
  const e = serverEntry();
  const quote = (s) => (/[\s"]/.test(s) ? JSON.stringify(s) : s);
  return [
    "Claude Code:",
    `  claude mcp add ${SERVER_NAME} --scope user -- ${[e.command, ...e.args].map(quote).join(" ")}`,
    "",
    "ChatGPT desktop / Codex (~/.codex/config.toml):",
    upsertCodexToml("", e).trimEnd().replace(/^/gm, "  "),
    "",
    "Claude Desktop, Cursor, Windsurf, Gemini CLI, LM Studio or any app with an mcpServers JSON config:",
    JSON.stringify({ mcpServers: { [SERVER_NAME]: e } }, null, 2).replace(/^/gm, "  "),
  ].join("\n");
}

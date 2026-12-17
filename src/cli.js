// Terminal commands: setup wizard, login/logout, session management, client install.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { AuthError, BarghemanClient } from "./api.js";
import { saveCredential, verifyToken } from "./auth.js";
import { loginWithBrowser, BrowserNotFoundError } from "./browser-login.js";
import { serveHttp, resolveSecret, DEFAULT_HTTP_PORT, DEFAULT_HTTP_HOST } from "./http.js";
import { CLIENTS, CLIENT_IDS, detectClients, installClient, clientSnippets, runningFromNpx } from "./clients.js";
import {
  loadConfig, saveConfig, configPath, describeSession, resolveSession, maskToken, isExpired,
  WEB_LOGIN_URL, PACKAGE, PACKAGE_SPEC,
} from "./config.js";

const tty = stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const c = { bold: paint(1), dim: paint(2), red: paint(31), green: paint(32), cyan: paint(36) };

/** How to invoke this CLI, for messages: "npx -y <spec>" from npx, otherwise "bargheman-mcp". */
const SELF = runningFromNpx() ? `npx -y ${PACKAGE_SPEC}` : "bargheman-mcp";
const COPY_SNIPPET = `copy(localStorage.getItem('user'))`;

// ---------- helpers ----------

function parseArgs(argv) {
  const flags = {}; const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split(/=(.*)/s, 2);
      if (v !== undefined) flags[k] = v;
      else if (argv[i + 1] && !argv[i + 1].startsWith("-")) flags[k] = argv[++i];
      else flags[k] = true;
    } else if (a === "-h") flags.help = true;
    else positional.push(a);
  }
  return { flags, positional };
}

function readClipboard() {
  const tries = process.platform === "darwin" ? [["pbpaste", []]]
    : process.platform === "win32" ? [["powershell", ["-NoProfile", "-Command", "Get-Clipboard -Raw"]]]
    : [["wl-paste", ["--no-newline"]], ["xclip", ["-o", "-selection", "clipboard"]], ["xsel", ["--clipboard", "--output"]]];
  for (const [cmd, args] of tries) {
    const r = spawnSync(cmd, args, { encoding: "utf8" });
    if (!r.error && r.status === 0) return r.stdout;
  }
  throw new Error("Could not read the clipboard (no pbpaste / wl-paste / xclip / xsel). Paste the value instead.");
}

function openUrl(url) {
  const [cmd, args] = process.platform === "darwin" ? ["open", [url]]
    : process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]];
  const r = spawnSync(cmd, args, { stdio: "ignore" });
  return !r.error && r.status === 0;
}

function reportSaved(res) {
  if (res.billCount !== undefined) console.log(c.green(`✓ Logged in — the account has ${res.billCount} saved bill(s).`));
  console.log(c.green(`✓ Session "${res.name}" saved to ${res.file}`));
  if (res.expiresAt) console.log(c.dim(`  valid until ${res.expiresAt}`));
}

async function withPrompt(fn) {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  const ask = async (q, def = "") => ((await rl.question(q)).trim() || def);
  try { return await fn(ask); } finally { rl.close(); }
}

/** Default login: a temporary browser window; the session is captured automatically after the user logs in. */
async function browserLogin({ name } = {}) {
  console.log(c.bold("Opening a browser window to log in to bargheman.com…"));
  const ac = new AbortController();
  const onSigint = () => ac.abort();
  process.once("SIGINT", onSigint);
  try {
    const raw = await loginWithBrowser({
      signal: ac.signal,
      onStatus: (m) => console.log(m + c.dim("\nThe window closes by itself once you are logged in. (Ctrl+C to cancel)")),
    });
    console.log(c.dim("Login detected, checking the session…"));
    return await saveCredential(raw, { name });
  } finally {
    process.off("SIGINT", onSigint);
  }
}

/** Fallback: the user copies localStorage "user" from their own browser's console. */
async function manualLogin({ name } = {}) {
  if (!stdin.isTTY) throw new Error(`Manual login is interactive. Non-interactive: ${SELF} login --token '<value>' or --stdin.`);
  console.log(c.bold("\nManual login"));
  console.log(`1. Open ${c.cyan(WEB_LOGIN_URL)} in your browser and log in (mobile number + SMS code).`);
  if (openUrl(WEB_LOGIN_URL)) console.log(c.dim("   (opened it for you)"));
  console.log("2. On that tab open the developer console:");
  console.log(c.dim("   Chrome/Edge: Cmd+Option+J (macOS) or Ctrl+Shift+J · Firefox: Cmd+Option+K / Ctrl+Shift+K"));
  console.log(`3. Type this line and press Enter — it copies your session to the clipboard:\n\n     ${c.cyan(COPY_SNIPPET)}\n`);
  console.log(c.dim("   Safari has no copy(): run localStorage.getItem('user') and copy the printed text."));
  return withPrompt(async (ask) => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const answer = await ask("\nPress Enter when it is copied (or paste it here and press Enter): ");
      try {
        return await saveCredential(answer || readClipboard(), { name });
      } catch (e) {
        console.log(c.red(`✗ ${e.message}`));
      }
    }
    throw new Error("No session saved.");
  });
}

async function login({ flags }) {
  const name = typeof flags.name === "string" ? flags.name : undefined;
  const verify = !flags["no-verify"];
  if (typeof flags.token === "string") return saveCredential(flags.token, { name, verify });
  if (flags.stdin) return saveCredential(fs.readFileSync(0, "utf8"), { name, verify });
  if (flags["from-clipboard"]) return saveCredential(readClipboard(), { name, verify });
  if (flags.manual) return manualLogin({ name });
  try {
    return await browserLogin({ name });
  } catch (e) {
    if (!(e instanceof BrowserNotFoundError) || !stdin.isTTY) throw e;
    console.log(c.dim(e.message));
    return manualLogin({ name });
  }
}

function fail(e) {
  console.error(c.red(`✗ ${e.message}`));
  if (e instanceof AuthError) console.error(`  bargheman.com rejected the session. Run: ${SELF} login`);
  process.exitCode = 1;
}

// ---------- commands ----------

async function cmdLogin(args) {
  try { reportSaved(await login(args)); } catch (e) { fail(e); }
}

async function cmdStatus({ flags }) {
  const cfg = loadConfig();
  const names = Object.keys(cfg.sessions);
  console.log(`config: ${configPath()}${fs.existsSync(configPath()) ? "" : c.dim(" (not created yet)")}`);
  if (!names.length) {
    console.log(c.red(`Not logged in. Run: ${SELF} login`));
    process.exitCode = 1;
    return;
  }
  const active = resolveSession(cfg);
  for (const n of names) console.log(describeSession(n, cfg.sessions[n], active?.name === n));
  if (!active) { console.log(c.red(`No active session. Run: ${SELF} use <name>`)); process.exitCode = 1; return; }
  if (flags.offline) return;
  if (isExpired(active)) { console.log(c.red(`The session expired. Run: ${SELF} login`)); process.exitCode = 1; return; }
  try {
    const { billCount } = await verifyToken(active.token, cfg.apiBase);
    console.log(c.green(`live check: OK — ${billCount} saved bill(s)`));
  } catch (e) {
    console.log(c.red(`live check: FAILED — ${e.message}`));
    if (e instanceof AuthError) console.log(`Run: ${SELF} login`);
    process.exitCode = 1;
  }
}

function cmdUse({ positional }) {
  const [name] = positional;
  const cfg = loadConfig();
  if (!name || !cfg.sessions[name]) {
    console.error(c.red(`Usage: use <name>. Saved sessions: ${Object.keys(cfg.sessions).join(", ") || "none"}`));
    process.exitCode = 1; return;
  }
  cfg.activeSession = name;
  saveConfig(cfg);
  console.log(c.green(`Active session: ${name}`));
}

async function cmdLogout({ positional, flags }) {
  const cfg = loadConfig();
  const target = positional[0] ?? resolveSession(cfg)?.name;
  if (!target || !cfg.sessions[target]) { console.error(c.red("No such session.")); process.exitCode = 1; return; }
  if (flags.revoke) {
    try {
      await new BarghemanClient({ token: cfg.sessions[target].token, apiBase: cfg.apiBase }).post("/api/users/logout", {});
      console.log("Logged the session out on bargheman.com.");
    } catch (e) { console.log(c.dim(`Server logout failed (${e.message}); removing locally anyway.`)); }
  }
  console.log(c.dim(`Removing ${maskToken(cfg.sessions[target].token)}`));
  delete cfg.sessions[target];
  if (cfg.activeSession === target) cfg.activeSession = Object.keys(cfg.sessions)[0] ?? null;
  saveConfig(cfg);
  console.log(c.green(`Removed session "${target}".`));
}

/** Connects the given apps and prints what to do next in each. Returns the ids that worked. */
function connectApps(ids) {
  const done = [];
  for (const id of ids) {
    try {
      const where = installClient(id);
      console.log(c.green(`  ✓ ${CLIENTS[id].label}`) + c.dim(`  (${where})`));
      done.push(id);
    } catch (e) {
      console.log(c.red(`  ✗ ${CLIENTS[id].label}: ${e.message}`));
    }
  }
  if (done.length) {
    console.log(c.bold("\nLast step: restart the app"));
    for (const id of done) console.log(`  • ${c.bold(CLIENTS[id].label)}: ${CLIENTS[id].restart}`);
    console.log(`\nThen ask, for example: ${c.cyan("\"When is the next planned power outage at my home?\"")}`);
  }
  return done;
}

function printNoAppsHelp() {
  console.log(c.red("No supported AI app was found on this computer."));
  console.log(`Supported: ${CLIENT_IDS.map((id) => CLIENTS[id].label).join(", ")}.`);
  console.log(`The easiest is Claude Desktop (free): ${c.cyan("https://claude.ai/download")}`);
  console.log(`Install one, then run ${c.cyan(`${SELF} connect`)}. Or add it by hand:\n`);
  console.log(clientSnippets());
}

/** `connect [app…|--all]`: with no app named, connects every supported app found on this computer. */
function cmdConnect({ positional, flags }) {
  let ids = positional.length ? positional : (typeof flags.client === "string" ? flags.client.split(",") : null);
  if (flags.all) ids = CLIENT_IDS;
  if (ids) {
    const unknown = ids.filter((id) => !CLIENTS[id]);
    if (unknown.length) {
      console.error(c.red(`Unknown app: ${unknown.join(", ")}. Use one of: ${CLIENT_IDS.join(", ")}`));
      process.exitCode = 1; return;
    }
  } else {
    ids = detectClients();
    if (!ids.length) { printNoAppsHelp(); process.exitCode = 1; return; }
    console.log(`Found: ${ids.map((id) => CLIENTS[id].label).join(", ")}`);
  }
  console.log(c.bold("Connecting bargheman…"));
  if (!connectApps(ids).length) process.exitCode = 1;
}

/** `install`: without --client, prints config to paste; with it, same as connect. */
function cmdInstall(args) {
  if (typeof args.flags.client !== "string" && !args.positional.length) { console.log(clientSnippets()); return; }
  cmdConnect(args);
}

async function cmdSetup({ flags }) {
  if (!stdin.isTTY) {
    console.error(`setup is interactive; run it in a terminal. Non-interactive: ${SELF} login, then ${SELF} connect`);
    process.exitCode = 1; return;
  }
  console.log(c.bold(`\n⚡ Bargheman MCP setup ${c.dim(`v${PACKAGE.version}`)}\n`));

  // Step 1: log in (skipped when a working session already exists).
  console.log(c.bold("Step 1 of 2 — log in to bargheman.com"));
  const cfg = loadConfig();
  const active = resolveSession(cfg);
  let needLogin = !active || isExpired(active);
  if (!needLogin) {
    try {
      await verifyToken(active.token, cfg.apiBase);
      console.log(c.green(`✓ Already logged in as "${active.name}".`));
    } catch { needLogin = true; }
  }
  if (needLogin) {
    try { reportSaved(await login({ flags: { manual: flags.manual } })); } catch (e) { fail(e); return; }
  }

  // Step 2: connect the AI apps found on this computer.
  console.log(c.bold("\nStep 2 of 2 — connect your AI app"));
  const found = detectClients();
  if (!found.length) { printNoAppsHelp(); return; }
  console.log("Found these AI apps on your computer:");
  found.forEach((id, i) => console.log(`  ${i + 1}) ${CLIENTS[id].label}`));
  let ids = found;
  if (found.length > 1) {
    const answer = await withPrompt((ask) => ask(`Connect all of them? Press Enter for all, or type numbers (e.g. 1,3): `, ""));
    if (answer) {
      ids = answer.split(/[\s,]+/).map((n) => found[Number(n) - 1]).filter(Boolean);
      if (!ids.length) ids = found;
    }
  }
  console.log();
  connectApps(ids);
  console.log(c.dim(`\nThe login lasts about a month. When it expires, just ask the assistant to log you in again.\n`));
}

// ---------- remote (HTTP) mode ----------

function connectorPath(secret) { return `/mcp/${secret}`; }

function cmdHttpUrl({ flags }) {
  const { secret, source } = resolveSecret({ rotate: Boolean(flags.rotate) });
  if (source === "rotated") console.log(c.green("✓ New secret saved. The old connector URL no longer works; update it in your apps."));
  const base = typeof flags.base === "string" ? flags.base.replace(/\/+$/, "") : "https://<your-tunnel-host>";
  console.log(`${base}${connectorPath(secret)}`);
  console.log(c.dim("Keep this URL private: anyone who has it can read your Bargheman account."));
}

async function cmdServeHttp({ flags }) {
  const port = flags.port ? Number(flags.port) : Number(process.env.PORT) || DEFAULT_HTTP_PORT;
  const host = typeof flags.host === "string" ? flags.host : process.env.BARGHEMAN_HTTP_HOST || DEFAULT_HTTP_HOST;
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`Invalid port: ${flags.port}`);
  const { secret, source } = resolveSecret();
  await serveHttp({ port, host, secret });
  console.error(`[bargheman-mcp] HTTP MCP server listening on http://${host}:${port}`);
  console.error(`[bargheman-mcp] secret: ${source === "env" ? "from BARGHEMAN_HTTP_SECRET" : source === "new" ? "new, saved to the config" : "from the config"}`);
  console.error(`[bargheman-mcp] connector URL: https://<your-tunnel-host>/mcp/<secret>  (print it with: ${SELF} http-url)`);
  if (host !== DEFAULT_HTTP_HOST && host !== "localhost" && host !== "::1") {
    console.error(c.red("[bargheman-mcp] warning: listening on a non-local address. Put it behind HTTPS (a tunnel) before exposing it."));
  }
  const cfg = loadConfig();
  const session = resolveSession(cfg);
  if (!session) console.error(c.red(`[bargheman-mcp] not logged in yet: run \`${SELF} login\` on this computer.`));
  else if (isExpired(session)) console.error(c.red(`[bargheman-mcp] session "${session.name}" expired: run \`${SELF} login\`.`));
}

function help() {
  console.log(`bargheman-mcp v${PACKAGE.version} — MCP server for bargheman.com (برق من)

Usage: ${SELF} [command] [options]

  (no command) | serve       Run the MCP server over stdio (this is what AI apps launch)
  setup                      Guided setup: log in, then add the server to your AI app
  login                      Log in in a browser window; the session is saved automatically
        --manual             Copy the session from your own browser's console instead
        --token <value>      Import a JWT or the localStorage "user" JSON (also --stdin, --from-clipboard)
        --name <name>        Session name (default: the account's mobile number)
  status [--offline]         Show saved sessions and check the active one
  use <name>                 Switch the active session (several accounts are supported)
  logout [name] [--revoke]   Remove a session (--revoke also ends it on bargheman.com)
  connect [app…] [--all]     Connect the AI apps found on this computer (or the ones named)
  install                    Print the config to paste into any app by hand
  serve-http                 Run the MCP server over HTTP for web/mobile apps, behind a tunnel
        --port <n>           Port (default ${DEFAULT_HTTP_PORT}, or $PORT)
        --host <addr>        Address to listen on (default ${DEFAULT_HTTP_HOST})
  http-url [--base <url>]    Print the private connector URL for serve-http
        --rotate             Make a new secret (the old URL stops working)

Apps: ${CLIENT_IDS.join(", ")}

Environment:
  BARGHEMAN_CONFIG    config file (default: ${configPath()})
  BARGHEMAN_SESSION   session name to use for this process
  BARGHEMAN_BROWSER   browser executable for login (Chrome, Edge, Brave or Chromium)
  BARGHEMAN_HTTP_SECRET  secret for serve-http (default: generated once and kept in the config file)
`);
}

export async function runCli(argv) {
  const [cmd, ...rest] = argv;
  const args = parseArgs(rest);
  if (args.flags.help) return help();
  switch (cmd) {
    case "setup": return cmdSetup(args);
    case "login": return cmdLogin(args);
    case "status": case "sessions": return cmdStatus(args);
    case "use": return cmdUse(args);
    case "logout": return cmdLogout(args);
    case "connect": return cmdConnect(args);
    case "install": return cmdInstall(args);
    case "serve-http": case "http": return cmdServeHttp(args);
    case "http-url": return cmdHttpUrl(args);
    case "help": case "--help": case "-h": return help();
    case "version": case "--version": case "-v": return console.log(PACKAGE.version);
    default:
      console.error(`Unknown command "${cmd}".\n`); help(); process.exitCode = 1;
  }
}

// Terminal commands: setup wizard, login/logout, session management, client install.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { AuthError, BarghemanClient } from "./api.js";
import { saveCredential, verifyToken } from "./auth.js";
import { loginWithBrowser, BrowserNotFoundError } from "./browser-login.js";
import { CLIENTS, installClient, clientSnippets, runningFromNpx } from "./clients.js";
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

function cmdInstall({ flags }) {
  const client = flags.client;
  if (!client || client === true || client === "print") { console.log(clientSnippets()); return; }
  try {
    console.log(c.green(`✓ Added the bargheman MCP server to ${installClient(client)}. Restart the app to load it.`));
  } catch (e) {
    console.error(c.red(`✗ ${e.message}\n`));
    console.log(clientSnippets());
    process.exitCode = 1;
  }
}

async function cmdSetup({ flags }) {
  if (!stdin.isTTY) {
    console.error(`setup is interactive; run it in a terminal. Non-interactive: ${SELF} login, then ${SELF} install --client <name>`);
    process.exitCode = 1; return;
  }
  console.log(c.bold(`\n⚡ Bargheman MCP setup ${c.dim(`v${PACKAGE.version}`)}\n`));

  // Step 1: login (skipped when a working session already exists).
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

  // Step 2: connect an AI client.
  console.log(c.bold("\nWhich app should use it?"));
  CLIENTS.forEach((cl, i) => console.log(`  ${i + 1}) ${cl}`));
  console.log(`  ${CLIENTS.length + 1}) show the config to paste myself`);
  const pick = typeof flags.client === "string" ? flags.client
    : await withPrompt((ask) => ask(`Choose [1]: `, "1"));
  const client = CLIENTS.includes(pick) ? pick : CLIENTS[Number(pick) - 1];
  if (client) {
    try { console.log(c.green(`✓ Added to ${installClient(client)}. Restart the app to load it.`)); }
    catch (e) { console.log(c.red(`✗ ${e.message}\n`)); console.log(clientSnippets()); }
  } else {
    console.log("\n" + clientSnippets());
  }

  console.log(c.bold("\nAll set."));
  console.log(`Ask your assistant things like "When is the next planned power outage for my home?"`);
  console.log(c.dim(`When the session expires (about a month), run ${SELF} login again — or ask the assistant to log you in.\n`));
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
  install [--client <app>]   Add the server to ${CLIENTS.join(" | ")}, or print the config

Environment:
  BARGHEMAN_CONFIG    config file (default: ${configPath()})
  BARGHEMAN_SESSION   session name to use for this process
  BARGHEMAN_BROWSER   browser executable for login (Chrome, Edge, Brave or Chromium)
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
    case "install": return cmdInstall(args);
    case "help": case "--help": case "-h": return help();
    case "version": case "--version": case "-v": return console.log(PACKAGE.version);
    default:
      console.error(`Unknown command "${cmd}".\n`); help(); process.exitCode = 1;
  }
}

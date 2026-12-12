// "Log in with your browser": opens bargheman.com in a fresh, temporary Chrome/Edge/Brave window, lets the
// user log in there by hand (mobile number + SMS code, reCAPTCHA handled by the site as usual), then reads
// the session the site stores in localStorage over the Chrome DevTools Protocol and closes the window.
// Nothing about the login itself is automated; only the copy step is.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { WEB_LOGIN_URL, WEB_ORIGIN, parseCredential } from "./config.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class BrowserNotFoundError extends Error {
  constructor() {
    super("No Chromium-based browser (Chrome, Edge, Brave, Chromium) was found. " +
      "Set BARGHEMAN_BROWSER=/path/to/browser, or use the manual login (login --manual).");
    this.name = "BrowserNotFoundError";
  }
}

function onPath(names) {
  for (const n of names) {
    const r = spawnSync(process.platform === "win32" ? "where" : "which", [n], { encoding: "utf8" });
    const hit = r.status === 0 && r.stdout.split(/\r?\n/).find(Boolean);
    if (hit) return hit.trim();
  }
  return null;
}

/** Absolute path of a Chromium-based browser, or null. BARGHEMAN_BROWSER wins. */
export function findBrowser() {
  if (process.env.BARGHEMAN_BROWSER) return process.env.BARGHEMAN_BROWSER;
  let candidates = [];
  if (process.platform === "darwin") {
    const apps = [
      "Google Chrome.app/Contents/MacOS/Google Chrome",
      "Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "Brave Browser.app/Contents/MacOS/Brave Browser",
      "Chromium.app/Contents/MacOS/Chromium",
    ];
    candidates = apps.flatMap((a) => [path.join("/Applications", a), path.join(os.homedir(), "Applications", a)]);
  } else if (process.platform === "win32") {
    const roots = [process.env.LOCALAPPDATA, process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"]].filter(Boolean);
    const rel = [
      "Google\\Chrome\\Application\\chrome.exe",
      "Microsoft\\Edge\\Application\\msedge.exe",
      "BraveSoftware\\Brave-Browser\\Application\\brave.exe",
    ];
    candidates = rel.flatMap((r) => roots.map((root) => path.join(root, r)));
  } else {
    return onPath(["google-chrome", "google-chrome-stable", "chromium", "chromium-browser",
      "microsoft-edge", "microsoft-edge-stable", "brave-browser"]);
  }
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

/** Send one CDP command over a fresh WebSocket and return its result. */
function cdp(wsUrl, method, params = {}, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const timer = setTimeout(() => { ws.close(); reject(new Error(`CDP ${method} timed out`)); }, timeoutMs);
    const done = (fn, v) => { clearTimeout(timer); try { ws.close(); } catch { /* ignore */ } fn(v); };
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method, params }));
    ws.onerror = () => done(reject, new Error(`CDP connection failed (${method})`));
    ws.onmessage = (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id !== 1) return;
      if (msg.error) done(reject, new Error(msg.error.message));
      else done(resolve, msg.result);
    };
  });
}

/** Reads localStorage "user" from every open bargheman.com tab; returns the first that parses to a live token. */
async function readSession(port) {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  for (const t of targets) {
    if (t.type !== "page" || !t.url?.startsWith(WEB_ORIGIN) || !t.webSocketDebuggerUrl) continue;
    try {
      const r = await cdp(t.webSocketDebuggerUrl, "Runtime.evaluate", {
        expression: "localStorage.getItem('user')", returnByValue: true,
      });
      const raw = r?.result?.value;
      if (typeof raw !== "string" || !raw) continue;
      const cred = parseCredential(raw);
      if (!cred.expiresAt || new Date(cred.expiresAt) > new Date()) return raw;
    } catch { /* page not ready yet, or not logged in */ }
  }
  return null;
}

/**
 * Opens a temporary browser window on bargheman.com/auth and resolves with the localStorage "user" value
 * once the user has logged in. Rejects if the window is closed first or after `timeoutMs`.
 * Pass an AbortSignal to cancel. `onStatus(msg)` receives progress messages.
 */
export async function loginWithBrowser({ timeoutMs = 10 * 60_000, signal, onStatus = () => {} } = {}) {
  if (typeof WebSocket !== "function") {
    throw new Error(`Browser login needs Node.js 22 or newer (this is ${process.version}). Use the manual login (login --manual).`);
  }
  const exe = findBrowser();
  if (!exe) throw new BrowserNotFoundError();

  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "bargheman-login-"));
  const child = spawn(exe, [
    `--user-data-dir=${profile}`,
    "--remote-debugging-port=0",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-sync",
    "--new-window",
    WEB_LOGIN_URL,
  ], { stdio: "ignore" });

  let exited = false;
  let spawnError = null;
  child.once("exit", () => { exited = true; });
  child.once("error", (e) => { spawnError = e; exited = true; });

  let port, browserWs;
  const cleanup = async () => {
    if (!exited) {
      if (browserWs) await cdp(browserWs, "Browser.close").catch(() => {});
      for (let i = 0; i < 30 && !exited; i++) await sleep(100);
      if (!exited) child.kill();
    }
    for (let i = 0; i < 20; i++) await sleep(50);
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  };

  try {
    const portFile = path.join(profile, "DevToolsActivePort");
    for (let i = 0; i < 300 && !fs.existsSync(portFile) && !exited; i++) await sleep(100);
    if (spawnError) throw new Error(`Could not start ${exe}: ${spawnError.message}`);
    if (!fs.existsSync(portFile)) throw new Error(`${path.basename(exe)} did not start (is it already running with this profile?).`);
    const [portLine, wsPath] = fs.readFileSync(portFile, "utf8").split(/\r?\n/);
    port = Number(portLine);
    browserWs = `ws://127.0.0.1:${port}${wsPath}`;

    onStatus(`Opened ${WEB_LOGIN_URL} in ${path.basename(exe)}. Log in there with your mobile number and SMS code.`);
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (signal?.aborted) throw new Error("Login cancelled.");
      if (exited) throw new Error("The login window was closed before the login finished.");
      const raw = await readSession(port).catch(() => null);
      if (raw) return raw;
      await sleep(1000);
    }
    throw new Error(`Timed out after ${Math.round(timeoutMs / 60000)} minutes waiting for the login.`);
  } finally {
    await cleanup();
  }
}

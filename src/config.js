// Reads and writes the config file that holds Bargheman sessions (auth tokens).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const PACKAGE = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, "package.json"), "utf8"));
/** What users pass to npx to run this package. */
export const PACKAGE_SPEC = PACKAGE.config?.npxSpec ?? PACKAGE.name;
export const DEFAULT_API_BASE = "https://api.bargheman.com";
export const WEB_LOGIN_URL = "https://bargheman.com/auth";
export const WEB_ORIGIN = "https://bargheman.com";

/** Per-user config directory: %APPDATA%\bargheman-mcp on Windows, $XDG_CONFIG_HOME or ~/.config elsewhere. */
export function configDir() {
  if (process.platform === "win32") {
    return path.join(process.env.APPDATA ?? path.join(os.homedir(), "AppData", "Roaming"), "bargheman-mcp");
  }
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "bargheman-mcp");
}

export function configPath() {
  return process.env.BARGHEMAN_CONFIG
    ? path.resolve(process.env.BARGHEMAN_CONFIG)
    : path.join(configDir(), "config.json");
}

/** Versions before 1.0 kept the file in the project folder as ".config"; move it to the per-user location once. */
function migrateLegacyConfig(target) {
  if (process.env.BARGHEMAN_CONFIG || fs.existsSync(target)) return;
  const legacy = path.join(PROJECT_ROOT, ".config");
  if (!fs.existsSync(legacy)) return;
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
    fs.copyFileSync(legacy, target);
    fs.chmodSync(target, 0o600);
    fs.unlinkSync(legacy);
  } catch {
    /* leave the legacy file alone; the user can log in again */
  }
}

function emptyConfig() {
  return { version: 1, apiBase: DEFAULT_API_BASE, activeSession: null, sessions: {} };
}

export function loadConfig() {
  const file = configPath();
  migrateLegacyConfig(file);
  if (!fs.existsSync(file)) return emptyConfig();
  const raw = fs.readFileSync(file, "utf8").trim();
  if (!raw) return emptyConfig();
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    throw new Error(`${file} is not valid JSON (${e.message}). Fix or delete it, then log in again.`);
  }
  return { ...emptyConfig(), ...parsed, sessions: parsed.sessions ?? {} };
}

export function saveConfig(cfg) {
  const file = configPath();
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2) + "\n", { mode: 0o600 });
  fs.renameSync(tmp, file);
  fs.chmodSync(file, 0o600);
  return file;
}

/** Decode a JWT payload without verifying it. Returns null when the token is not a JWT. */
export function decodeJwt(token) {
  const parts = String(token).split(".");
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

/**
 * Accepts what a user can copy out of the browser and returns { token, mobile, expiresAt }.
 * Supported inputs:
 *   - the JSON value of localStorage "user" on bargheman.com ({ userInfo, _token, _tokenExpirationDate })
 *   - a bare JWT, optionally prefixed with "Bearer "
 */
export function parseCredential(input) {
  let text = String(input ?? "").trim();
  if (!text) throw new Error("Nothing to import: the input is empty.");

  // A JSON string that was itself JSON-encoded ("\"{...}\"").
  if (text.startsWith('"') && text.endsWith('"')) {
    try { text = JSON.parse(text); } catch { /* keep as is */ }
  }

  let token, mobile, expiresAt;
  if (text.startsWith("{")) {
    let obj;
    try { obj = JSON.parse(text); } catch (e) {
      throw new Error(`That looks like JSON but could not be parsed: ${e.message}`);
    }
    token = obj._token ?? obj.token ?? obj.Token ?? obj.access_token;
    mobile = obj.userInfo?.mobile ?? obj.mobile;
    expiresAt = obj._tokenExpirationDate ?? obj.expiresAt;
  } else {
    token = text.replace(/^Bearer\s+/i, "").trim();
  }

  if (!token || typeof token !== "string") {
    throw new Error('No token found. Copy the value of localStorage "user" after logging in on bargheman.com.');
  }
  if (/\s/.test(token)) throw new Error("The token contains whitespace; it was probably copied incompletely.");

  const payload = decodeJwt(token);
  if (payload?.exp) expiresAt = new Date(payload.exp * 1000).toISOString();
  if (!mobile && payload) mobile = payload.mobile ?? payload.phone ?? payload.username ?? payload.sub;
  if (expiresAt) {
    const d = new Date(expiresAt);
    expiresAt = Number.isNaN(d.getTime()) ? undefined : d.toISOString();
  }

  return { token, mobile: mobile ? String(mobile) : undefined, expiresAt };
}

export function isExpired(session) {
  return Boolean(session?.expiresAt) && new Date(session.expiresAt).getTime() <= Date.now();
}

export function maskToken(token) {
  if (!token) return "";
  return token.length <= 16 ? "****" : `${token.slice(0, 6)}…${token.slice(-4)}`;
}

/** The session to use: BARGHEMAN_SESSION env, then activeSession, then the only one. */
export function resolveSession(cfg, name = process.env.BARGHEMAN_SESSION) {
  const names = Object.keys(cfg.sessions);
  const pick = name || cfg.activeSession || (names.length === 1 ? names[0] : null);
  if (!pick) return null;
  const s = cfg.sessions[pick];
  return s ? { name: pick, ...s } : null;
}

export function describeSession(name, s, active) {
  const exp = s.expiresAt ? new Date(s.expiresAt) : null;
  let state = "no expiry info";
  if (exp) {
    const ms = exp.getTime() - Date.now();
    state = ms <= 0 ? `EXPIRED ${exp.toISOString()}` : `valid until ${exp.toISOString()} (${humanDuration(ms)} left)`;
  }
  return `${active ? "*" : " "} ${name}${s.mobile && s.mobile !== name ? ` (${s.mobile})` : ""} — ${state}`;
}

function humanDuration(ms) {
  const h = Math.floor(ms / 3.6e6);
  if (h >= 48) return `${Math.floor(h / 24)} days`;
  if (h >= 1) return `${h} h`;
  return `${Math.max(1, Math.floor(ms / 6e4))} min`;
}

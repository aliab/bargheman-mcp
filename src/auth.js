// Verifying and saving sessions. Shared by the CLI and the MCP server.
import { BarghemanClient } from "./api.js";
import { loadConfig, saveConfig, parseCredential } from "./config.js";

/** Calls a cheap authenticated endpoint. Throws AuthError when the token is rejected. */
export async function verifyToken(token, apiBase) {
  const res = await new BarghemanClient({ token, apiBase }).get("/api/ebills/GetBills");
  const bills = Array.isArray(res.data?.bill_data) ? res.data.bill_data : [];
  return { billCount: bills.length };
}

/**
 * Parse, verify and store a credential (the localStorage "user" JSON or a bare JWT) as the active session.
 * Returns { name, expiresAt, billCount, file }.
 */
export async function saveCredential(raw, { name, verify = true } = {}) {
  const cred = parseCredential(raw);
  if (cred.expiresAt && new Date(cred.expiresAt) <= new Date()) {
    throw new Error(`That session already expired at ${cred.expiresAt}. Log in again.`);
  }
  const cfg = loadConfig();
  const billCount = verify ? (await verifyToken(cred.token, cfg.apiBase)).billCount : undefined;
  const sessionName = name || cred.mobile || `session-${Object.keys(cfg.sessions).length + 1}`;
  cfg.sessions[sessionName] = {
    mobile: cred.mobile,
    token: cred.token,
    expiresAt: cred.expiresAt ?? null,
    savedAt: new Date().toISOString(),
  };
  cfg.activeSession = sessionName;
  const file = saveConfig(cfg);
  return { name: sessionName, expiresAt: cred.expiresAt, billCount, file };
}

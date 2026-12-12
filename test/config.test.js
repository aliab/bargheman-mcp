import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bargheman-test-"));
process.env.BARGHEMAN_CONFIG = path.join(dir, "config.json");
const { parseCredential, decodeJwt, isExpired, maskToken, resolveSession, loadConfig, saveConfig } =
  await import("../src/config.js");

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (payload) => `${b64({ alg: "HS256" })}.${b64(payload)}.signature`;
const future = Math.floor(Date.now() / 1000) + 3600;

test("decodeJwt reads the payload and rejects non-JWTs", () => {
  assert.deepEqual(decodeJwt(jwt({ a: 1 })), { a: 1 });
  assert.equal(decodeJwt("not-a-jwt"), null);
});

test("parseCredential accepts the localStorage 'user' JSON", () => {
  const token = jwt({ exp: future });
  const raw = JSON.stringify({ userInfo: { mobile: "09000000000" }, _token: token, _tokenExpirationDate: "2000-01-01" });
  const cred = parseCredential(raw);
  assert.equal(cred.token, token);
  assert.equal(cred.mobile, "09000000000");
  assert.equal(cred.expiresAt, new Date(future * 1000).toISOString(), "JWT exp wins over the stored date");
});

test("parseCredential accepts a double-encoded JSON string and a Bearer token", () => {
  const token = jwt({ exp: future, mobile: "09000000001" });
  assert.equal(parseCredential(JSON.stringify(JSON.stringify({ _token: token }))).token, token);
  const bare = parseCredential(`Bearer ${token}`);
  assert.equal(bare.token, token);
  assert.equal(bare.mobile, "09000000001");
});

test("parseCredential rejects empty and broken input", () => {
  assert.throws(() => parseCredential(""), /empty/);
  assert.throws(() => parseCredential("{nope"), /could not be parsed/);
  assert.throws(() => parseCredential("{}"), /No token/);
  assert.throws(() => parseCredential("abc def"), /whitespace/);
});

test("isExpired and maskToken", () => {
  assert.equal(isExpired({ expiresAt: "2000-01-01T00:00:00Z" }), true);
  assert.equal(isExpired({ expiresAt: new Date(Date.now() + 1e6).toISOString() }), false);
  assert.equal(isExpired({}), false);
  assert.equal(maskToken("abcdefghijklmnopqrstuvwxyz"), "abcdef…wxyz");
});

test("config round-trips with private file permissions", () => {
  const cfg = loadConfig();
  assert.deepEqual(cfg.sessions, {});
  cfg.sessions.a = { token: "t1" };
  cfg.sessions.b = { token: "t2" };
  cfg.activeSession = "b";
  saveConfig(cfg);
  if (process.platform !== "win32") {
    assert.equal(fs.statSync(process.env.BARGHEMAN_CONFIG).mode & 0o777, 0o600);
  }
  const again = loadConfig();
  assert.equal(resolveSession(again).name, "b");
  assert.equal(resolveSession(again, "a").token, "t1");
  assert.equal(resolveSession(again, "missing"), null);
});

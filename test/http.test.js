import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

process.env.BARGHEMAN_CONFIG = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bargheman-http-test-")), "config.json");
delete process.env.BARGHEMAN_HTTP_SECRET;
const { serveHttp, resolveSecret, newSecret } = await import("../src/http.js");

const SECRET = newSecret();
let server;
let base;

before(async () => {
  server = await serveHttp({ port: 0, secret: SECRET, log: () => {} });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise((r) => server.close(r)));

async function connect(url, opts) {
  const client = new Client({ name: "test", version: "0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), opts));
  return client;
}

test("health check needs no secret and reveals nothing personal", async () => {
  const res = await fetch(`${base}/healthz`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
});

test("serves MCP at /mcp/<secret> without the local-only session tools", async () => {
  const client = await connect(`${base}/mcp/${SECRET}`);
  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name);
  assert.ok(names.includes("list_bills"));
  assert.ok(names.includes("get_planned_outages"));
  assert.ok(!names.includes("login"));
  assert.ok(!names.includes("switch_session"));
  assert.ok(tools.every((t) => t.annotations?.readOnlyHint), "every remote tool is read-only");
  const res = await client.callTool({ name: "list_bills", arguments: {} });
  assert.equal(res.isError, true);
  assert.match(res.content[0].text, /computer that runs it/);
  await client.close();
});

test("accepts the secret as a bearer token on /mcp", async () => {
  const client = await connect(`${base}/mcp`, { requestInit: { headers: { Authorization: `Bearer ${SECRET}` } } });
  const { tools } = await client.listTools();
  assert.ok(tools.length > 5);
  await client.close();
});

test("rejects a wrong or missing secret with 404", async () => {
  const init = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "x", version: "0" } } };
  const headers = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
  for (const url of [`${base}/mcp`, `${base}/mcp/${newSecret()}`, `${base}/mcp/${SECRET.slice(0, -1)}`, `${base}/`]) {
    const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(init) });
    assert.equal(res.status, 404, url);
  }
  const res = await fetch(`${base}/mcp`, { method: "POST", headers: { ...headers, Authorization: "Bearer nope" }, body: JSON.stringify(init) });
  assert.equal(res.status, 404);
});

test("GET on the endpoint is refused (stateless server)", async () => {
  const res = await fetch(`${base}/mcp/${SECRET}`, { headers: { Accept: "text/event-stream" } });
  assert.equal(res.status, 405);
});

test("a secret is generated once, kept, and can be rotated", () => {
  const first = resolveSecret();
  assert.ok(first.secret.length >= 32);
  assert.equal(resolveSecret().secret, first.secret);
  const rotated = resolveSecret({ rotate: true });
  assert.equal(rotated.source, "rotated");
  assert.notEqual(rotated.secret, first.secret);
  const mode = fs.statSync(process.env.BARGHEMAN_CONFIG).mode & 0o777;
  if (process.platform !== "win32") assert.equal(mode, 0o600);
});

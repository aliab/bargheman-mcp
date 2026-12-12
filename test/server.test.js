import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

process.env.BARGHEMAN_CONFIG = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bargheman-test-")), "config.json");
const { buildServer } = await import("../src/server.js");

async function connect() {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0" });
  await Promise.all([buildServer().connect(a), client.connect(b)]);
  return client;
}

test("registers the expected tools, all read-only except session ones", async () => {
  const client = await connect();
  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name);
  for (const n of ["login", "auth_status", "list_bills", "get_planned_outages", "api_get"]) assert.ok(names.includes(n), n);
  const writable = tools.filter((t) => !t.annotations?.readOnlyHint).map((t) => t.name).sort();
  assert.deepEqual(writable, ["login", "switch_session"]);
});

test("tools explain how to log in when there is no session", async () => {
  const client = await connect();
  const res = await client.callTool({ name: "list_bills", arguments: {} });
  assert.equal(res.isError, true);
  assert.match(res.content[0].text, /login/);
  const status = await client.callTool({ name: "auth_status", arguments: {} });
  assert.match(status.content[0].text, /Not logged in/);
});

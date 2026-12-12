import { test } from "node:test";
import assert from "node:assert/strict";
import { upsertCodexToml, CLIENTS, CLIENT_IDS, detectClients } from "../src/clients.js";

const entry = { command: "/usr/bin/npx", args: ["-y", "pkg"], env: { PATH: "/usr/bin" } };

test("upsertCodexToml adds the server to an empty file", () => {
  assert.equal(upsertCodexToml("", entry),
    '[mcp_servers.bargheman]\ncommand = "/usr/bin/npx"\nargs = ["-y", "pkg"]\n\n[mcp_servers.bargheman.env]\nPATH = "/usr/bin"\n');
});

test("upsertCodexToml replaces an old entry and keeps everything else", () => {
  const before = 'model = "x"\n\n[mcp_servers.bargheman]\ncommand = "old"\n\n[mcp_servers.bargheman.env]\nA = "1"\n\n[mcp_servers.other]\ncommand = "keep"\n';
  const after = upsertCodexToml(before, { command: "node", args: ["a.js"] });
  assert.match(after, /^model = "x"/);
  assert.match(after, /\[mcp_servers\.other\]\ncommand = "keep"/);
  assert.equal(after.match(/\[mcp_servers\.bargheman\]/g).length, 1);
  assert.doesNotMatch(after, /old|A = "1"/);
});

test("every client has a label, restart hint and detector", () => {
  for (const id of CLIENT_IDS) {
    const c = CLIENTS[id];
    assert.ok(c.label && c.restart && typeof c.detect === "function", id);
    if (c.format !== "cli") assert.equal(typeof c.file(), "string", id);
  }
  assert.ok(Array.isArray(detectClients()));
});

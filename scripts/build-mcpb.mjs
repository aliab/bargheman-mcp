// Builds dist/bargheman.mcpb, the one-click Claude Desktop extension (an MCP Bundle: a zip with manifest.json,
// the server and its node_modules). The manifest's version and tool list come from package.json and the server.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { buildServer } from "../src/server.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const dist = path.join(root, "dist");
const stage = path.join(dist, "mcpb");
const out = path.join(dist, "bargheman.mcpb");

// Tool names and descriptions, straight from the server.
const [a, b] = InMemoryTransport.createLinkedPair();
const client = new Client({ name: "build", version: "0" });
await Promise.all([buildServer().connect(a), client.connect(b)]);
const { tools } = await client.listTools();
await client.close();

const repo = pkg.repository.url.replace(/^git\+/, "").replace(/\.git$/, "");
const manifest = {
  manifest_version: "0.3",
  name: "bargheman",
  display_name: "Bargheman — برق من",
  version: pkg.version,
  description: "Your bargheman.com electricity account: bills, planned power outages (خاموشی), payments and consumption.",
  long_description:
    "Read-only access to your [bargheman.com](https://bargheman.com) (برق من) account: saved bills, planned power " +
    "outages, payments, consumption history, meter readings, notifications and service requests.\n\n" +
    "**After installing, ask Claude to log you in to Bargheman.** A browser window opens; log in with your mobile " +
    "number and SMS code, and the window closes by itself. The session stays on your computer.\n\n" +
    "Unofficial; not affiliated with bargheman.com.",
  author: { name: "bargheman-mcp contributors", url: repo },
  repository: { type: "git", url: repo },
  homepage: repo,
  documentation: `${repo}#readme`,
  support: `${repo}/issues`,
  icon: "icon.png",
  server: {
    type: "node",
    entry_point: "bin/bargheman-mcp.js",
    mcp_config: { command: "node", args: ["${__dirname}/bin/bargheman-mcp.js"], env: {} },
  },
  tools: tools.map((t) => ({ name: t.name, description: t.description })),
  keywords: pkg.keywords,
  license: pkg.license,
  compatibility: { platforms: ["darwin", "win32", "linux"], runtimes: { node: ">=20.0.0" } },
};

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });
for (const f of ["bin", "src", "package.json", "package-lock.json", "LICENSE"]) {
  fs.cpSync(path.join(root, f), path.join(stage, f), { recursive: true });
}
fs.copyFileSync(path.join(root, "assets", "icon.png"), path.join(stage, "icon.png"));
fs.writeFileSync(path.join(stage, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
execFileSync("npm", ["ci", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund", "--silent"],
  { cwd: stage, stdio: "inherit", shell: process.platform === "win32" });
execFileSync("zip", ["-qrX", out, "."], { cwd: stage });
console.log(`built ${path.relative(root, out)} (${(fs.statSync(out).size / 1024).toFixed(0)} KB, ${tools.length} tools)`);

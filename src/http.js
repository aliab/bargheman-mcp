// Remote mode: serves the MCP server over Streamable HTTP so web and mobile apps (Claude connectors, etc.)
// can reach it through a tunnel. The endpoint is protected by a long random secret.
import http from "node:http";
import crypto from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { buildServer } from "./server.js";
import { loadConfig, saveConfig, PACKAGE } from "./config.js";

export const DEFAULT_HTTP_PORT = 8787;
export const DEFAULT_HTTP_HOST = "127.0.0.1";
const MAX_BODY_BYTES = 1024 * 1024;
const MIN_SECRET_LENGTH = 32;

/** A new URL-safe secret (256 bits). */
export function newSecret() {
  return crypto.randomBytes(32).toString("base64url");
}

/**
 * The secret to use: BARGHEMAN_HTTP_SECRET, then the one saved in the config, else a new one that is saved.
 * Returns { secret, source }.
 */
export function resolveSecret({ rotate = false } = {}) {
  const fromEnv = process.env.BARGHEMAN_HTTP_SECRET?.trim();
  if (fromEnv) {
    if (fromEnv.length < MIN_SECRET_LENGTH) {
      throw new Error(`BARGHEMAN_HTTP_SECRET must be at least ${MIN_SECRET_LENGTH} characters.`);
    }
    return { secret: fromEnv, source: "env" };
  }
  const cfg = loadConfig();
  if (cfg.httpSecret && !rotate) return { secret: cfg.httpSecret, source: "config" };
  cfg.httpSecret = newSecret();
  saveConfig(cfg);
  return { secret: cfg.httpSecret, source: rotate ? "rotated" : "new" };
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/**
 * Checks a request against the secret. Accepted forms:
 *   /mcp/<secret>                         (for apps that only take a URL, like Claude custom connectors)
 *   /mcp  with  Authorization: Bearer <secret>
 * Returns true when the request may go on.
 */
export function isAuthorized(req, secret) {
  const pathname = new URL(req.url, "http://localhost").pathname.replace(/\/+$/, "");
  if (pathname.startsWith("/mcp/")) return safeEqual(pathname.slice("/mcp/".length), secret);
  if (pathname === "/mcp") {
    const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization ?? "");
    return Boolean(m) && safeEqual(m[1].trim(), secret);
  }
  return false;
}

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error("Request body too large"), { status: 413 });
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return undefined;
  try { return JSON.parse(text); } catch {
    throw Object.assign(new Error("Body is not valid JSON"), { status: 400 });
  }
}

/** Builds the HTTP request handler. Stateless: every request gets a fresh server and transport. */
export function createHandler({ secret, log = () => {} }) {
  if (!secret || secret.length < MIN_SECRET_LENGTH) throw new Error("A secret of at least 32 characters is required.");
  return async (req, res) => {
    const pathname = new URL(req.url, "http://localhost").pathname;
    if (pathname === "/healthz") return sendJson(res, 200, { ok: true, name: "bargheman-mcp", version: PACKAGE.version });
    if (!isAuthorized(req, secret)) {
      log(`rejected ${req.method} (bad or missing secret)`);
      return sendJson(res, 404, { error: "Not found" });
    }
    if (req.method !== "POST") {
      // Stateless server: no server-initiated SSE stream and no sessions to delete.
      res.setHeader("Allow", "POST");
      return sendJson(res, 405, { jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed." }, id: null });
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (e) {
      return sendJson(res, e.status ?? 400, { jsonrpc: "2.0", error: { code: -32700, message: e.message }, id: null });
    }

    const server = buildServer({ remote: true });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch (e) {
      log(`error: ${e.message}`);
      if (!res.headersSent) sendJson(res, 500, { jsonrpc: "2.0", error: { code: -32603, message: "Internal server error" }, id: null });
    }
  };
}

/** Starts the HTTP server. Resolves with the node http.Server once it is listening. */
export async function serveHttp({ port = DEFAULT_HTTP_PORT, host = DEFAULT_HTTP_HOST, secret, log = (m) => console.error(`[bargheman-mcp] ${m}`) } = {}) {
  const server = http.createServer(createHandler({ secret, log }));
  server.requestTimeout = 120_000;
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, resolve);
  });
  return server;
}

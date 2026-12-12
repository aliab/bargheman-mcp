// Thin HTTP client for https://api.bargheman.com.
import { DEFAULT_API_BASE, PACKAGE } from "./config.js";

const USER_AGENT = `bargheman-mcp/${PACKAGE.version} (+${PACKAGE.homepage ?? "local MCP client"})`;

export class ApiError extends Error {
  constructor(message, { status, code, details } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class AuthError extends ApiError {
  constructor(message, opts) {
    super(message, opts);
    this.name = "AuthError";
  }
}

export class BarghemanClient {
  constructor({ token, apiBase = DEFAULT_API_BASE, timeoutMs = 30000 } = {}) {
    this.token = token;
    this.apiBase = apiBase.replace(/\/+$/, "");
    this.timeoutMs = timeoutMs;
  }

  /**
   * Call an endpoint. Returns the `data` field of the API envelope
   * ({ status, message, data, error }) or throws ApiError / AuthError.
   */
  async request(method, path, { body, query, auth = true } = {}) {
    if (!path.startsWith("/api/")) throw new ApiError(`Path must start with /api/ (got ${path})`);
    const url = new URL(this.apiBase + path);
    for (const [k, v] of Object.entries(query ?? {})) if (v != null) url.searchParams.set(k, String(v));
    if (method.toUpperCase() === "GET") url.searchParams.set("_timeStamp", String(Date.now()));

    const headers = {
      Accept: "application/json, text/plain, */*",
      "Content-Type": "application/json; charset=utf-8",
      "User-Agent": USER_AGENT,
      Origin: "https://bargheman.com",
      Referer: "https://bargheman.com/",
    };
    if (auth) {
      if (!this.token) throw new AuthError("Not logged in: no saved Bargheman session.");
      headers.Authorization = `Bearer ${this.token}`;
    }

    let res;
    try {
      res = await fetch(url, {
        method: method.toUpperCase(),
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (e) {
      throw new ApiError(`Network error calling ${path}: ${e.cause?.message ?? e.message}`);
    }

    const text = await res.text();
    let json;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }

    const errors = Array.isArray(json?.error) ? json.error : [];
    const errMsg = errors.map((e) => e.ErrorMsg).filter(Boolean).join("; ") || json?.message;
    const code = errors[0]?.ErrorCode ?? json?.status;

    if (res.status === 401 || code === 561 || code === 401) {
      throw new AuthError(`Session rejected by Bargheman (${errMsg || res.status}). The token is invalid or expired.`, { status: res.status, code });
    }
    if (!res.ok || (json && typeof json.status === "number" && json.status >= 400) || errors.length) {
      throw new ApiError(`${path} failed (HTTP ${res.status}${code && code !== res.status ? `, code ${code}` : ""}): ${errMsg || text.slice(0, 300) || "no message"}`,
        { status: res.status, code, details: json });
    }
    if (json === null) return text;
    return json && "data" in json ? { data: json.data, message: json.message } : { data: json };
  }

  get(path, opts) { return this.request("GET", path, opts); }
  post(path, body, opts) { return this.request("POST", path, { ...opts, body }); }
}

/** Tables come back as { parameters: { cols: [{attribute}], tableData: [[...]] } }; turn them into objects. */
export function flattenTable(data) {
  const p = data?.parameters;
  if (!p || !Array.isArray(p.cols) || !Array.isArray(p.tableData)) return data;
  const keys = p.cols.map((c, i) => c.attribute ?? c.name ?? `col${i}`);
  const rows = p.tableData.map((row) =>
    Array.isArray(row) ? Object.fromEntries(keys.map((k, i) => [k, row[i]])) : row);
  return { ...data, parameters: undefined, rows, columns: p.cols };
}

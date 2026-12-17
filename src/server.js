// MCP server (stdio) exposing Bargheman (برق من) account data as tools.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { BarghemanClient, AuthError, flattenTable } from "./api.js";
import { saveCredential } from "./auth.js";
import { loginWithBrowser } from "./browser-login.js";
import {
  loadConfig, saveConfig, resolveSession, isExpired, describeSession, configPath, PACKAGE, PACKAGE_SPEC,
} from "./config.js";
import { jalaliTodayPlus, normalizeJalali, gregorianToday, toJalali } from "./jalali.js";

const MAX_CHARS = 60000;
const SETUP_HINT =
  "To fix this, call the `login` tool: it opens a bargheman.com window on the user's computer where they log in " +
  `with their mobile number and SMS code. Alternatively the user can run \`npx -y ${PACKAGE_SPEC} login\` in a terminal. ` +
  "No restart is needed afterwards.";
const REMOTE_SETUP_HINT =
  "This server runs remotely, so it cannot open a login window. Ask the user to log in again on the computer " +
  `that runs it, with \`npx -y ${PACKAGE_SPEC} login\` in a terminal. No restart is needed afterwards.`;

/** State of a login started by the `login` tool (it runs in the background while the user logs in). */
const loginState = { running: false, startedAt: null, result: null, error: null };

function startLogin() {
  Object.assign(loginState, { running: true, startedAt: new Date(), result: null, error: null });
  loginWithBrowser()
    .then((raw) => saveCredential(raw))
    .then((res) => { loginState.result = res; })
    .catch((e) => { loginState.error = e.message; })
    .finally(() => { loginState.running = false; });
}

function loginStatusLine() {
  if (loginState.running) return `login: a login window is open since ${loginState.startedAt.toISOString()}, waiting for the user.`;
  if (loginState.error) return `last login attempt failed: ${loginState.error}`;
  if (loginState.result) return `last login succeeded: session "${loginState.result.name}".`;
  return null;
}

const billId = z.string().regex(/^\d{6,20}$/, "bill id must be digits")
  .describe("Bill identifier (شناسه قبض), usually 13 digits. Get it from list_bills.");
const jalaliDate = z.string().describe('Solar Hijri (Jalali) date "YYYY/MM/DD", e.g. "1405/09/21". Persian digits are accepted.');
const jalaliYear = z.string().regex(/^\d{4}$/).describe('Solar Hijri year, e.g. "1403".');

function getClient() {
  const cfg = loadConfig();
  const session = resolveSession(cfg);
  if (!session) {
    throw new AuthError(loginState.running
      ? "Not logged in yet: the login window is still open. Ask the user to finish logging in there, then retry."
      : "Not logged in to bargheman.com yet.");
  }
  if (isExpired(session)) throw new AuthError(`Session "${session.name}" expired at ${session.expiresAt}.`);
  return new BarghemanClient({ token: session.token, apiBase: cfg.apiBase });
}

function ok(value) {
  let text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  if (text.length > MAX_CHARS) text = text.slice(0, MAX_CHARS) + `\n… [truncated ${text.length - MAX_CHARS} chars]`;
  return { content: [{ type: "text", text }] };
}

function fail(e, hint = SETUP_HINT) {
  const msg = e instanceof AuthError ? `${e.message}\n${hint}` : (e?.message ?? String(e));
  return { content: [{ type: "text", text: msg }], isError: true };
}

/** Wraps a tool body: handles auth/API errors and unwraps the API envelope. */
function tool(fn, hint) {
  return async (args) => {
    try {
      const result = await fn(args ?? {});
      return ok(result && typeof result === "object" && "data" in result ? result.data ?? result.message ?? null : result);
    } catch (e) {
      return fail(e, hint);
    }
  };
}

/**
 * Builds the MCP server. With `remote: true` (HTTP mode) the session tools that only make sense on the user's own
 * screen (`login`, `switch_session`) are left out, and no local paths are reported.
 */
export function buildServer({ remote = false } = {}) {
  const hint = remote ? REMOTE_SETUP_HINT : SETUP_HINT;
  const wrap = (fn) => tool(fn, hint);
  const server = new McpServer(
    { name: "bargheman", version: PACKAGE.version },
    {
      instructions:
        "Tools for the user's Bargheman (برق من, bargheman.com) electricity account in Iran: saved bills, " +
        "planned power outages (خاموشی), payments, consumption, meter readings, notifications and requests. " +
        "Dates sent to the API are Solar Hijri \"YYYY/MM/DD\". Start with list_bills to get bill ids. " +
        (remote
          ? "If a tool says the user is not logged in or the session expired, tell the user to log in again on the " +
            "computer that runs this server."
          : "If a tool says the user is not logged in or the session expired, call the `login` tool: it opens a " +
            "bargheman.com window where the user logs in themselves; then call auth_status to see when it is done."),
    },
  );
  const LOCAL_ONLY = new Set(["login", "switch_session"]);
  const reg = (name, title, description, inputSchema, handler, readOnly = true) =>
    (remote && LOCAL_ONLY.has(name)) ? null : server.registerTool(name, {
      title, description, inputSchema,
      annotations: { readOnlyHint: readOnly, openWorldHint: true },
    }, handler);

  reg("auth_status", "Session status",
    "Show which Bargheman sessions are saved, which one is active, and whether it still works (makes one live check).",
    {},
    async () => {
      const cfg = loadConfig();
      const names = Object.keys(cfg.sessions);
      const active = resolveSession(cfg);
      const lines = [...(remote ? [] : [`config: ${configPath()}`]), `today (Jalali): ${toJalali()}`];
      const loginLine = loginStatusLine();
      if (loginLine) lines.push(loginLine);
      if (!names.length) return ok([...lines, "Not logged in.", loginState.running ? "" : hint].join("\n").trim());
      lines.push("sessions:", ...names.map((n) => describeSession(n, cfg.sessions[n], active?.name === n)));
      if (!active) return ok([...lines, remote
        ? `No active session selected. Run \`npx -y ${PACKAGE_SPEC} use <name>\` on the computer that runs this server.`
        : "No active session selected. Use switch_session."].join("\n"));
      try {
        const res = await getClient().get("/api/ebills/GetBills");
        const bills = res.data?.bill_data;
        lines.push(`live check: OK${Array.isArray(bills) ? ` — ${bills.length} saved bill(s)` : ""}`);
      } catch (e) {
        lines.push(`live check: FAILED — ${e.message}`);
        if (e instanceof AuthError) lines.push(hint);
      }
      return ok(lines.join("\n"));
    });

  reg("login", "Log in to bargheman.com",
    "Opens a bargheman.com login window on the user's computer (a temporary Chrome/Edge/Brave window). The user " +
    "logs in there with their mobile number and SMS code; the session is then saved automatically and the window " +
    "closes. Returns immediately: tell the user to log in in the window, then call auth_status to confirm.",
    {},
    async () => {
      if (loginState.running) return ok("A login window is already open. Ask the user to finish logging in there.");
      startLogin();
      await new Promise((r) => setTimeout(r, 1500));
      if (loginState.error) return fail(new Error(`${loginState.error} The user can instead run \`npx -y ${PACKAGE_SPEC} login --manual\` in a terminal.`));
      return ok("Opened a bargheman.com login window on the user's screen. Ask them to log in there with their " +
        "mobile number and the SMS code; the window closes by itself when done (it waits up to 10 minutes). " +
        "Then call auth_status or retry the request.");
    }, false);

  reg("switch_session", "Switch session",
    "Make another saved session (account) the active one. Names come from auth_status.",
    { name: z.string().describe("Session name as shown by auth_status") },
    async ({ name }) => {
      const cfg = loadConfig();
      if (!cfg.sessions[name]) return fail(new Error(`No session named "${name}". Saved: ${Object.keys(cfg.sessions).join(", ") || "none"}`));
      cfg.activeSession = name;
      saveConfig(cfg);
      return ok(`Active session is now "${name}".`);
    }, false);

  reg("list_bills", "List my bills",
    "List the electricity bills saved in the user's Bargheman account (bill ids, titles, amounts and due info as returned by the site).",
    {},
    wrap(() => getClient().get("/api/ebills/GetBills")));

  reg("get_planned_outages", "Planned outages",
    "Scheduled power outages (برنامه خاموشی) for a bill's address within a Jalali date range. Defaults to today through the next 5 days.",
    {
      bill_id: billId,
      from_date: jalaliDate.optional(),
      to_date: jalaliDate.optional(),
    },
    wrap(({ bill_id, from_date, to_date }) => getClient().post("/api/ebills/PlannedBlackoutsReport", {
      bill_id,
      from_date: normalizeJalali(from_date) ?? jalaliTodayPlus(0),
      to_date: normalizeJalali(to_date) ?? jalaliTodayPlus(5),
    })));

  reg("get_outage_reports", "Outages on a day",
    "Power outages (planned and unplanned) recorded for a bill's address on one Jalali date. Defaults to today.",
    { bill_id: billId, date: jalaliDate.optional() },
    wrap(({ bill_id, date }) => getClient().post("/api/ebills/BlackoutsReport", {
      bill_id, date: normalizeJalali(date) ?? jalaliTodayPlus(0),
    })));

  reg("get_payment_history", "Payment history",
    "Payments made for a bill since a given Jalali year (default 1397, which is what the site uses).",
    { bill_id: billId, from_year: jalaliYear.optional() },
    wrap(({ bill_id, from_year }) => getClient().post("/api/payment/PaymentHistory", {
      bill_identifier: bill_id, FromYear: from_year ?? "1397",
    })));

  reg("get_consumption_history", "Consumption history",
    "Billing-period electricity usage history for a bill (normal / peak / low tariff kWh, amounts) since a Jalali year (default 1397).",
    { bill_id: billId, from_year: jalaliYear.optional() },
    wrap(({ bill_id, from_year }) => getClient().post("/api/sale/SaleEnergyHistory", {
      bill_identifier: bill_id, FromYear: from_year ?? "1397",
    })));

  reg("get_last_meter_reading", "Last meter reading",
    "The most recent meter reading recorded for a bill.",
    { bill_id: billId },
    wrap(({ bill_id }) => getClient().post("/api/sale/v2/GetLastReadData", { bill_identifier: bill_id })));

  reg("get_load_profile", "Smart-meter load profile",
    "Intraday consumption curve from a smart meter for one Gregorian day (YYYY-MM-DD, default today). Only works for bills with smart meters.",
    { bill_id: billId, date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Gregorian date YYYY-MM-DD") },
    wrap(({ bill_id, date }) => getClient().post("/api/consumptionDiagram", {
      bill_identifier: bill_id, date: date ?? gregorianToday(),
    })));

  reg("get_monthly_load_profile", "Smart-meter daily totals",
    "Daily consumption totals from a smart meter between two dates. Only works for bills with smart meters.",
    {
      bill_id: billId,
      start_date: z.string().describe("Start date, as the site's date picker sends it (try Gregorian YYYY-MM-DD first)"),
      end_date: z.string().describe("End date, same format as start_date"),
    },
    wrap(({ bill_id, start_date, end_date }) => getClient().post("/api/consumptionDiagram/monthly", {
      bill_identifier: bill_id, start_date, end_date,
    })));

  reg("get_energy_package", "Active energy package",
    "The active prepaid energy package (بسته انرژی) for a bill, if it has a smart meter that supports packages.",
    { bill_id: billId },
    wrap(({ bill_id }) => getClient().post("/api/package/active", { bill_identifier: bill_id })));

  reg("get_profile", "My profile",
    "The logged-in user's verified identity info (name, national id status, mobile) as Bargheman holds it.",
    {},
    wrap(() => getClient().get("/api/users/verified-info")));

  reg("get_notifications", "Notifications",
    "The user's Bargheman inbox notifications, newest first.",
    {
      page: z.number().int().min(1).optional().describe("Page number, default 1"),
      page_size: z.number().int().min(1).max(100).optional().describe("Items per page, default 20"),
      include_read: z.boolean().optional().describe("Include already-read notifications, default true"),
    },
    wrap(async ({ page = 1, page_size = 20, include_read = true }) => {
      const res = await getClient().post("/api/notifications", {
        all: false, current_page: page, filter: { includeRead: include_read },
        order: { column: "created_at", dir: "desc" }, order_by: "", page_size, search: "",
      });
      return flattenTable(res.data);
    }));

  reg("get_my_requests", "My service requests",
    "Service requests the user filed with the distribution company (new branch, meter change, complaints…) and their status.",
    {},
    wrap(() => getClient().get("/api/users/requests")));

  reg("trace_request", "Trace a request",
    "Status and details of one service request by its tracking/reference code (کد رهگیری).",
    { ref_code: z.union([z.string(), z.number()]).describe("Tracking code of the request") },
    wrap(({ ref_code }) => getClient().post("/api/ebills/TraceRequest", {
      request_data: { ref_code: Number(ref_code), comment: "" },
    })));

  reg("get_tickets", "Support tickets",
    "The user's support tickets on Bargheman.",
    {},
    wrap(() => getClient().get("/api/user/ticket/list", { query: { perpage: 100 } })));

  reg("list_regions", "Provinces and regions",
    "Public lookup of provinces (type 1, default) or the regions/cities inside one (pass type and the parent code). No login needed.",
    {
      type: z.number().int().optional().describe("1 = provinces (default); other values list children of `code`"),
      code: z.union([z.string(), z.number()]).optional().describe("Parent region code"),
    },
    wrap(({ type = 1, code }) => new BarghemanClient({ apiBase: loadConfig().apiBase })
      .get("/api/providers/regions", { auth: false, query: { type, code } })));

  reg("api_get", "Raw GET request",
    "Escape hatch: GET any Bargheman API path under /api/ with the active session, for data no other tool covers " +
    "(e.g. /api/users/is-verified, /api/bill/beneficiary/bills, /api/user/ticket/details/{id}). Read-only.",
    {
      path: z.string().regex(/^\/api\/[A-Za-z0-9_\-/.]+$/).describe("Path starting with /api/"),
      query: z.record(z.string(), z.string()).optional().describe("Query-string parameters"),
    },
    wrap(({ path, query }) => getClient().get(path, { query })));

  return server;
}

export async function serve() {
  const server = buildServer();
  await server.connect(new StdioServerTransport());
  console.error(`[bargheman-mcp] ready (config: ${configPath()})`);
}

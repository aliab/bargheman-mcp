import { test } from "node:test";
import assert from "node:assert/strict";
import { BarghemanClient, AuthError, ApiError, flattenTable } from "../src/api.js";

function mockFetch(status, body) {
  globalThis.fetch = async () => new Response(JSON.stringify(body), { status });
}

test("unwraps the API envelope", async () => {
  mockFetch(200, { status: 200, message: "ok", data: { x: 1 }, error: [] });
  const res = await new BarghemanClient({ token: "t" }).get("/api/thing");
  assert.deepEqual(res, { data: { x: 1 }, message: "ok" });
});

test("maps 401 and ErrorCode 561 to AuthError", async () => {
  mockFetch(401, {});
  await assert.rejects(new BarghemanClient({ token: "t" }).get("/api/x"), AuthError);
  mockFetch(200, { status: 200, error: [{ ErrorCode: 561, ErrorMsg: "expired" }] });
  await assert.rejects(new BarghemanClient({ token: "t" }).get("/api/x"), AuthError);
});

test("other errors are ApiError; paths must start with /api/", async () => {
  mockFetch(500, { message: "boom" });
  await assert.rejects(new BarghemanClient({ token: "t" }).get("/api/x"), (e) => e instanceof ApiError && !(e instanceof AuthError));
  await assert.rejects(new BarghemanClient({ token: "t" }).get("/other"), /must start with \/api\//);
  await assert.rejects(new BarghemanClient({}).get("/api/x"), AuthError);
});

test("flattenTable turns column tables into objects", () => {
  const out = flattenTable({ parameters: { cols: [{ attribute: "a" }, { attribute: "b" }], tableData: [[1, 2]] } });
  assert.deepEqual(out.rows, [{ a: 1, b: 2 }]);
});

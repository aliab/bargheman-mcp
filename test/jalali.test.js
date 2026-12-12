import { test } from "node:test";
import assert from "node:assert/strict";
import { toJalali, normalizeJalali } from "../src/jalali.js";

test("toJalali converts Gregorian dates in Tehran time", () => {
  assert.equal(toJalali(new Date("2025-03-21T12:00:00Z")), "1404/01/01");
  assert.equal(toJalali(new Date("2026-12-12T12:00:00Z")), "1405/09/21");
});

test("normalizeJalali handles Persian digits and separators", () => {
  assert.equal(normalizeJalali("۱۴۰۵-۹-۲۱"), "1405/09/21");
  assert.equal(normalizeJalali("1405.9.1"), "1405/09/01");
  assert.equal(normalizeJalali(undefined), undefined);
  assert.equal(normalizeJalali("tomorrow"), "tomorrow");
});

import test from "node:test";
import assert from "node:assert/strict";
import { addDays, addMonths, monthGrid, clampDay, isDay } from "../lib/calendar.ts";

test("adding days and months crosses month ends and keeps a valid day", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(addMonths("2028-01-31", 1), "2028-02-29");
  assert.equal(addMonths("2026-12-15", 1), "2027-01-15");
  assert.equal(addMonths("2026-01-15", -2), "2025-11-15");
});

test("a month grid has six Monday-first weeks and marks days outside the month", () => {
  const g = monthGrid(2026, 12);
  assert.equal(g.length, 42);
  // 1 December 2026 is a Tuesday, so the grid starts on Monday 30 November.
  assert.equal(g[0].day, "2026-11-30");
  assert.equal(g[0].inMonth, false);
  assert.equal(g[1].day, "2026-12-01");
  assert.equal(g[1].inMonth, true);
  assert.equal(g.filter((c) => c.inMonth).length, 31);
  // A month starting on Monday has no leading days.
  assert.equal(monthGrid(2026, 6)[0].day, "2026-06-01");
});

test("clamping and validation", () => {
  assert.equal(clampDay("2026-12-10", undefined, "2026-12-02"), "2026-12-02");
  assert.equal(clampDay("2026-11-10", "2026-12-01", undefined), "2026-12-01");
  assert.equal(clampDay("2026-12-01", "2026-11-01", "2026-12-02"), "2026-12-01");
  assert.equal(isDay("2026-02-30"), false);
  assert.equal(isDay("2026-02-28"), true);
  assert.equal(isDay(""), false);
});

#!/usr/bin/env node
// Unit tests for the landed cost math (index.js). Plain Node, no dependencies.
// Run: npm test
// The fee limits are read from customs-fees.example.json, so the MPF and HMF tests
// follow each year's update of that file.
"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const M = require(path.join(__dirname, "..", "index.js"));
const C = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "customs-fees.example.json"), "utf8"));

let n = 0;
function test(name, fn) { fn(); n++; console.log("ok - " + name); }

test("the module exports the landed cost functions", () => {
  assert.deepEqual(Object.keys(M).sort(), ["duty", "frequency", "hmf", "landed", "mpf", "round2"]);
});

test("customs-fees.example.json has the fields the math reads", () => {
  assert.ok(C.mpf.rate_pct > 0 && C.mpf.min_usd > 0 && C.mpf.max_usd > C.mpf.min_usd);
  assert.ok(C.hmf.rate_pct > 0 && C.hmf.rate_pct < 1);
  assert.match(C.effective_from, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(Number.isInteger(C.fiscal_year));
  assert.ok(C.source.name.length > 0);
  assert.ok(C.source.url.startsWith("https://"));
});

test("MPF: the rate between the minimum and the maximum", () => {
  const mid = 50000;
  assert.equal(M.mpf(mid, C.mpf), M.round2(mid * C.mpf.rate_pct / 100));
  assert.equal(M.mpf(100, C.mpf), C.mpf.min_usd);                 // below the floor
  assert.equal(M.mpf(10000000, C.mpf), C.mpf.max_usd);            // above the cap
  assert.equal(M.mpf(0, C.mpf), 0);                               // no entry, no fee
  assert.equal(M.mpf(NaN, C.mpf), 0);
  // The cap binds at value = max / rate.
  const edge = C.mpf.max_usd / (C.mpf.rate_pct / 100);
  assert.equal(M.mpf(edge - 1, C.mpf) <= C.mpf.max_usd, true);
  assert.equal(M.mpf(edge + 1, C.mpf), C.mpf.max_usd);
});

test("HMF: the rate on the value, no limits", () => {
  assert.equal(M.hmf(80000, C.hmf), M.round2(80000 * C.hmf.rate_pct / 100));
  assert.equal(M.hmf(0, C.hmf), 0);
  assert.equal(M.hmf(1e9, C.hmf), M.round2(1e9 * C.hmf.rate_pct / 100));
});

test("duty: one combined percentage", () => {
  assert.equal(M.duty(80000, 25), 20000);
  assert.equal(M.duty(80000, 0), 0);
  assert.equal(M.duty(80000, 7.5), 6000);
  assert.equal(M.duty(1234.56, 3.3), 40.74);
});

test("frequency: the bands for shipments a year", () => {
  assert.equal(M.frequency(0), "");
  assert.equal(M.frequency(1), "one-off");
  assert.equal(M.frequency(2), "few-a-year");
  assert.equal(M.frequency(11), "few-a-year");
  assert.equal(M.frequency(12), "1-4-month");
  assert.equal(M.frequency(48), "1-4-month");
  assert.equal(M.frequency(49), "5-20-month");
  assert.equal(M.frequency(240), "5-20-month");
  assert.equal(M.frequency(241), "20-plus-month");
});

// Round test values, not the law: they make the expected amounts easy to check by hand.
const RATES = { mpf: { rate_pct: 0.5, min_usd: 30, max_usd: 600 }, hmf: { rate_pct: 0.1 } };
// Made-up example inputs, not measured figures. The caller supplies the benchmark object.
const BENCH = { exp: 150, chassis: 90, dem: 400, pd: 300 };

test("landed cost: every line, one container, with a reserve and a year", () => {
  const r = M.landed({ boxes: 1, value: 60000, dutyPct: 10, ocean: 4000, dray: 800, broker: 150, other: 50, trucked: true, reserve: true, perYear: 12 }, BENCH, RATES);
  const by = Object.fromEntries(r.lines.map((l) => [l.key, l]));
  assert.deepEqual(Object.keys(by), ["goods", "ocean", "dray", "chassis", "broker", "other", "duty", "mpf", "hmf", "extras", "reserve"]);
  assert.equal(by.duty.amount, 6000);
  assert.equal(by.mpf.amount, 300);        // 0.5% of 60,000, inside the limits
  assert.equal(by.mpf.capped, "");
  assert.equal(by.hmf.amount, 60);
  assert.equal(by.chassis.src, "data");
  assert.equal(by.reserve.amount, 700);
  assert.equal(r.total, 60000 + 4000 + 800 + 90 + 150 + 50 + 6000 + 300 + 60 + 150 + 700);
  assert.equal(r.beyondGoods, r.total - 60000);
  assert.equal(r.container, r.total);
  assert.equal(r.year, r.total * 12);
  assert.equal(r.hasCustoms, true);
});

test("landed cost: several containers scale the per-container lines only", () => {
  const r = M.landed({ boxes: 3, value: 90000, dutyPct: 0, ocean: 1000, dray: 500, broker: 120, trucked: true, reserve: false, perYear: 0 }, BENCH, RATES);
  const by = Object.fromEntries(r.lines.map((l) => [l.key, l]));
  assert.equal(by.ocean.amount, 3000);
  assert.equal(by.dray.amount, 1500);
  assert.equal(by.chassis.amount, 270);
  assert.equal(by.extras.amount, 450);
  assert.equal(by.broker.amount, 120);
  assert.equal(by.mpf.amount, 450);
  assert.equal(by.hmf.amount, 90);
  assert.equal(by.duty, undefined);        // a zero rate adds no duty line
  assert.equal(by.reserve, undefined);
  assert.equal(r.total, 90000 + 3000 + 1500 + 270 + 450 + 120 + 450 + 90);
  assert.equal(r.container, M.round2(r.total / 3));
  assert.equal(r.year, 0);
});

test("landed cost: no goods value means no customs lines", () => {
  const r = M.landed({ boxes: 1, value: 0, dutyPct: 25, ocean: 3000, trucked: false, reserve: false, perYear: 0 }, BENCH, RATES);
  const keys = r.lines.map((l) => l.key);
  assert.deepEqual(keys, ["ocean", "extras"]);
  assert.equal(r.hasCustoms, false);
  assert.equal(r.beyondGoods, r.total);
});

test("landed cost: the MPF floor and cap are flagged", () => {
  const lo = M.landed({ boxes: 1, value: 1000, trucked: false }, null, RATES);
  assert.equal(lo.lines.find((l) => l.key === "mpf").capped, "min");
  const hi = M.landed({ boxes: 1, value: 1e7, trucked: false }, null, RATES);
  assert.equal(hi.lines.find((l) => l.key === "mpf").capped, "max");
});

test("landed cost: without benchmark figures, only the caller's lines and the law", () => {
  const r = M.landed({ boxes: 2, value: 20000, dutyPct: 5, ocean: 2500, trucked: true, reserve: true, perYear: 4 }, null, RATES);
  assert.deepEqual(r.lines.map((l) => l.key), ["goods", "ocean", "duty", "mpf", "hmf"]);
  assert.equal(r.hasReserve, false);
  assert.equal(r.year, r.total * 4);
});

test("landed cost: bad inputs fall back to safe values", () => {
  const r = M.landed({ boxes: NaN, value: -5, dutyPct: "x", ocean: null, trucked: true, perYear: -3 }, BENCH, RATES);
  assert.equal(r.boxes, 1);
  assert.deepEqual(r.lines.map((l) => l.key), ["chassis", "extras"]);
  assert.equal(r.perYear, 0);
});

console.log(`# ${n} tests passed`);

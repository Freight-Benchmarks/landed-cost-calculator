// Landed cost calculator: the math.
//
// Copyright (C) 2026 Freight Benchmarks
// SPDX-License-Identifier: GPL-3.0-only
//
// This program is free software: you can redistribute it and/or modify it under the
// terms of the GNU General Public License as published by the Free Software Foundation,
// version 3.
//
// This program is distributed in the hope that it will be useful, but WITHOUT ANY
// WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A
// PARTICULAR PURPOSE. See the GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License along with this
// program. If not, see <https://www.gnu.org/licenses/>.
//
// The landed cost of one US ocean import container shipment, line by line: the goods,
// the freight, delivery and brokerage lines the caller supplies, duty at the caller's
// rate, the merchandise processing fee (MPF), the harbor maintenance fee (HMF) and,
// where the caller has them, benchmark figures for the charges billed after arrival.
// Pure functions on dollars and counts: no DOM, no network, no dependencies. Nothing
// is built in: the statutory fee rates and the benchmark figures are passed in.
//
// Loads as a browser script (window.FBLanded) or as a CommonJS module under Node.
// The live calculator: https://freightbenchmarks.com/landed-cost-calculator/
(function (api) {
  if (typeof module === "object" && module.exports) module.exports = api;
  else window.FBLanded = api;
})((function () {
  "use strict";

  function round2(x) { return Math.round(x * 100) / 100; }
  function num(x) { return typeof x === "number" && isFinite(x) && x > 0 ? x : 0; }

  // Merchandise processing fee on one formal entry: the ad valorem rate on the entered
  // value, no less than the minimum and no more than the maximum (19 CFR 24.23(b)(1)).
  // c: {rate_pct, min_usd, max_usd}. Zero value: no entry, no fee.
  function mpf(value, c) {
    var v = num(value);
    if (!v) return 0;
    return round2(Math.min(c.max_usd, Math.max(c.min_usd, v * c.rate_pct / 100)));
  }

  // Harbor maintenance fee: the rate on the value of cargo unloaded from a vessel, no
  // minimum, no maximum (19 CFR 24.24). c: {rate_pct}.
  function hmf(value, c) { return round2(num(value) * c.rate_pct / 100); }

  // Duty at one combined percentage of the entered value (the general rate plus every
  // additional layer, added up by the caller).
  function duty(value, pct) { return round2(num(value) * num(pct) / 100); }

  // A band label for a count of shipments a year ("" for none), as the live
  // calculator's form uses it.
  function frequency(perYear) {
    var n = num(perYear);
    if (!n) return "";
    if (n < 2) return "one-off";
    if (n < 12) return "few-a-year";
    if (n <= 48) return "1-4-month";
    if (n <= 240) return "5-20-month";
    return "20-plus-month";
  }

  // One shipment's landed cost, line by line.
  //   inp: boxes (containers, >= 1), value (goods, per shipment), dutyPct, ocean (per
  //        container), dray (per container), broker (per shipment), other (per shipment),
  //        trucked (bool), reserve (bool), perYear (shipments a year, or 0)
  //   b:   benchmark figures for the chosen area, or null where there are none:
  //        exp (average extra charges per shipment), chassis (median chassis rental bill
  //        per container), dem and pd (median demurrage and per diem bills per container
  //        when charged)
  //   c:   {mpf: {...}, hmf: {...}}
  // Each line: key, amount (per shipment), and how it was built (qty, each, src: "you",
  // "law" or "data"). null lines are left out. Totals: shipment, beyondGoods, container,
  // year (0 when perYear is 0), and which benchmark lines were used.
  function landed(inp, b, c) {
    var boxes = Math.max(1, Math.floor(num(inp.boxes)) || 1), value = num(inp.value);
    var lines = [];
    function add(key, each, qty, src, extra) {
      if (each === null || each === undefined) return;
      var e = num(each);
      if (!e && key !== "goods") return;
      var l = { key: key, each: round2(e), qty: qty, amount: round2(e * qty), src: src };
      if (extra) for (var k in extra) l[k] = extra[k];
      lines.push(l);
    }
    if (value) add("goods", value, 1, "you");
    add("ocean", inp.ocean, boxes, "you");
    add("dray", inp.dray, boxes, "you");
    if (inp.trucked && b && b.chassis) add("chassis", b.chassis, boxes, "data");
    add("broker", inp.broker, 1, "you");
    add("other", inp.other, 1, "you");
    if (value) {
      var dp = num(inp.dutyPct);
      if (dp) add("duty", duty(value, dp), 1, "law", { pct: dp });
      var m = mpf(value, c.mpf);
      add("mpf", m, 1, "law", { capped: m === c.mpf.min_usd ? "min" : m === c.mpf.max_usd ? "max" : "" });
      add("hmf", hmf(value, c.hmf), 1, "law");
    }
    if (b && b.exp) add("extras", b.exp, boxes, "data");
    if (inp.reserve && b && (b.dem || b.pd)) add("reserve", num(b.dem) + num(b.pd), boxes, "data", { dem: num(b.dem), pd: num(b.pd) });
    var total = 0, goods = 0;
    lines.forEach(function (l) { total += l.amount; if (l.key === "goods") goods = l.amount; });
    total = round2(total);
    var perYear = Math.floor(num(inp.perYear));
    return {
      boxes: boxes, lines: lines, total: total, beyondGoods: round2(total - goods), goods: goods,
      container: round2(total / boxes), perYear: perYear, year: perYear ? round2(total * perYear) : 0,
      hasCustoms: value > 0, hasReserve: lines.some(function (l) { return l.key === "reserve"; })
    };
  }

  return { round2: round2, mpf: mpf, hmf: hmf, duty: duty, frequency: frequency, landed: landed };
})());

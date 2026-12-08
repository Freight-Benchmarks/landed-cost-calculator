# Landed cost calculator

This is the math behind the Freight Benchmarks landed cost calculator. It adds up the landed cost of one US ocean import container shipment, line by line: the goods, the freight, delivery trucking, brokerage and other charges you supply, duty at the rate you supply, the merchandise processing fee (MPF) and harbor maintenance fee (HMF) at the statutory rates you pass in, and, if you have them, benchmark figures for chassis rental and the charges billed after arrival. It returns every line with how it was built, and totals per shipment, per container and per year.

**Live calculator: https://freightbenchmarks.com/landed-cost-calculator/**

Published by [Freight Benchmarks](https://freightbenchmarks.com/).

One file, no dependencies, no network calls, no DOM. It runs in a browser `<script>` tag and under Node.

## Install

The package is not on the npm registry. Install it from GitHub:

```bash
npm install github:Freight-Benchmarks/landed-cost-calculator
```

Or copy `index.js` into your project. It has no imports.

## Use

### Node

```js
const fb = require("@freightbenchmarks/landed-cost-calculator");
const fees = require("@freightbenchmarks/landed-cost-calculator/customs-fees.example.json");

fb.mpf(60000, fees.mpf);   // 207.84
```

From an ES module, use the default import: `import fb from "@freightbenchmarks/landed-cost-calculator";`

### Browser

```html
<script src="index.js"></script>
<script>
  var fees = { mpf: { rate_pct: 0.3464, min_usd: 34.58, max_usd: 670.86 }, hmf: { rate_pct: 0.125 } };
  var result = FBLanded.landed({ boxes: 1, value: 8000, ocean: 2400 }, null, fees);
  console.log(result.total);   // 10444.58
</script>
```

The script sets one global, `window.FBLanded`, with the same functions.

## Inputs you supply

Nothing is built in. Every call takes its rates and figures as arguments.

**Statutory fees (`c`).** `customs-fees.example.json` holds the US customs user fees for fiscal year 2027, in force from October 1, 2026: MPF at 0.3464% of the entered value, no less than $34.58 and no more than $670.86 per entry, and HMF at 0.125%. They come from the Federal Register notice named in the file. These are statutory figures, not measurements. CBP adjusts the MPF minimum and maximum for inflation every October 1, so the file goes out of date; the current values are kept at https://freightbenchmarks.com/landed-cost-calculator/ .

**Benchmark figures (`b`).** An object with what importers at a port were billed after arrival, or `null` if you have none. The live calculator fills it from the measured fee benchmarks published at https://freightbenchmarks.com/data/ . This repository contains none of those figures. The `b` objects in this README and in the tests are made-up example inputs.

**Everything else (`inp`).** Your own shipment: goods value, duty rate, and the freight, trucking and brokerage amounts from the quote you were given.

All amounts are US dollars and must be JavaScript numbers. Anything that is not a positive, finite number (a string, `NaN`, a negative, `null`) counts as zero.

## API

### `landed(inp, b, c)`

One shipment's landed cost.

`inp`:

| Field | Meaning |
|---|---|
| `boxes` | Containers on the shipment. Rounded down; at least 1. |
| `value` | Entered value of the goods for the whole shipment. Zero or missing: no goods, duty, MPF or HMF lines. |
| `dutyPct` | Duty as one combined percentage of the entered value. Zero or missing: no duty line. |
| `ocean` | Ocean freight per container. |
| `dray` | Delivery trucking (drayage) per container. |
| `broker` | Customs brokerage per shipment. |
| `other` | Other charges per shipment. |
| `trucked` | `true` adds the chassis line from `b.chassis`. |
| `reserve` | `true` adds a reserve for one delay from `b.dem` and `b.pd`. |
| `perYear` | Shipments like this one a year. Rounded down. Zero or missing: no yearly total. |

`b` (or `null`):

| Field | Meaning |
|---|---|
| `exp` | Average extra charges billed after arrival. Added once per container. |
| `chassis` | Median chassis rental bill per container. Used only when `inp.trucked` is true. |
| `dem` | Median demurrage bill per container, when demurrage was charged. Used only when `inp.reserve` is true. |
| `pd` | Median per diem bill per container, when per diem was charged. Used only when `inp.reserve` is true. |

`c`: `{ mpf: { rate_pct, min_usd, max_usd }, hmf: { rate_pct } }`. Required whenever `inp.value` is above zero.

Returns:

| Field | Meaning |
|---|---|
| `boxes` | The container count used. |
| `lines` | The lines, in the order below. A line whose amount is zero is left out. |
| `total` | The sum of all lines for the shipment. |
| `goods` | The goods line, or 0. |
| `beyondGoods` | `total` minus `goods`. |
| `container` | `total` divided by `boxes`. |
| `perYear` | The shipments a year used. |
| `year` | `total` times `perYear`, or 0. |
| `hasCustoms` | `true` when the value was above zero, so duty and the fees were worked out. |
| `hasReserve` | `true` when a reserve line was added. |

Each line is `{ key, each, qty, amount, src }`, where `amount` is `each` times `qty`, rounded to cents. `src` says where the figure came from: `"you"` (the caller's inputs), `"law"` (duty and the statutory fees) or `"data"` (the benchmark object).

| `key` | `each` | `qty` | `src` | Extra fields |
|---|---|---|---|---|
| `goods` | `inp.value` | 1 | you | |
| `ocean` | `inp.ocean` | `boxes` | you | |
| `dray` | `inp.dray` | `boxes` | you | |
| `chassis` | `b.chassis` | `boxes` | data | |
| `broker` | `inp.broker` | 1 | you | |
| `other` | `inp.other` | 1 | you | |
| `duty` | `duty(value, dutyPct)` | 1 | law | `pct` |
| `mpf` | `mpf(value, c.mpf)` | 1 | law | `capped`: `"min"`, `"max"` or `""` |
| `hmf` | `hmf(value, c.hmf)` | 1 | law | |
| `extras` | `b.exp` | `boxes` | data | |
| `reserve` | `b.dem + b.pd` | `boxes` | data | `dem`, `pd` |

### `mpf(value, c)`

The merchandise processing fee on one formal entry. `value` is the entered value; `c` is `{ rate_pct, min_usd, max_usd }`. Returns a number of dollars rounded to cents, or 0 when the value is zero.

### `hmf(value, c)`

The harbor maintenance fee. `value` is the value of the cargo; `c` is `{ rate_pct }`. Returns dollars rounded to cents.

### `duty(value, pct)`

Duty at one combined percentage of the entered value. Returns dollars rounded to cents.

### `frequency(perYear)`

A band label for a count of shipments a year, as the live calculator's form uses it: `""` for zero, `"one-off"` below 2, `"few-a-year"` from 2 to 11, `"1-4-month"` from 12 to 48, `"5-20-month"` from 49 to 240, `"20-plus-month"` above that.

### `round2(x)`

`x` rounded to two decimal places with `Math.round(x * 100) / 100`.

## Worked examples

The output below was produced by running this code against `customs-fees.example.json`.

### The fees on their own

```js
const fb = require("@freightbenchmarks/landed-cost-calculator");
const fees = require("@freightbenchmarks/landed-cost-calculator/customs-fees.example.json");

console.log(fb.mpf(60000, fees.mpf));    // 207.84   0.3464% of 60,000
console.log(fb.mpf(2000, fees.mpf));     // 34.58    the minimum
console.log(fb.mpf(500000, fees.mpf));   // 670.86   the maximum
console.log(fb.hmf(60000, fees.hmf));    // 75
console.log(fb.duty(60000, 7.5));        // 4500
console.log(fb.frequency(12));           // 1-4-month
```

### Two containers, every line

```js
// Example inputs, not measured figures. Supply your own.
const bench = { exp: 150, chassis: 90, dem: 400, pd: 300 };

const r = fb.landed({
  boxes: 2, value: 60000, dutyPct: 7.5,
  ocean: 3200, dray: 850, broker: 175, other: 60,
  trucked: true, reserve: true, perYear: 12
}, bench, fees);

for (const l of r.lines) console.log(l.key.padEnd(8), String(l.qty).padStart(2), String(l.each).padStart(9), String(l.amount).padStart(9), l.src);
console.log(r.total, r.beyondGoods, r.container, r.year);
```

```text
goods     1     60000     60000 you
ocean     2      3200      6400 you
dray      2       850      1700 you
chassis   2        90       180 data
broker    1       175       175 you
other     1        60        60 you
duty      1      4500      4500 law
mpf       1    207.84    207.84 law
hmf       1        75        75 law
extras    2       150       300 data
reserve   2       700      1400 data
74997.84 14997.84 37498.92 899974.08
```

The shipment lands at $74,997.84, of which $14,997.84 is on top of the goods: $37,498.92 per container and $899,974.08 over 12 shipments a year.

### No benchmark figures, MPF at the minimum

```js
const r = fb.landed({ boxes: 1, value: 8000, dutyPct: 0, ocean: 2400 }, null, fees);
console.log(JSON.stringify(r));
```

```json
{"boxes":1,"lines":[{"key":"goods","each":8000,"qty":1,"amount":8000,"src":"you"},{"key":"ocean","each":2400,"qty":1,"amount":2400,"src":"you"},{"key":"mpf","each":34.58,"qty":1,"amount":34.58,"src":"law","capped":"min"},{"key":"hmf","each":10,"qty":1,"amount":10,"src":"law"}],"total":10444.58,"beyondGoods":2444.58,"goods":8000,"container":10444.58,"perYear":0,"year":0,"hasCustoms":true,"hasReserve":false}
```

0.3464% of $8,000 is $27.71, below the minimum, so the MPF line is $34.58 and is flagged `"capped": "min"`. A zero duty rate adds no duty line.

## How MPF and HMF are applied

**MPF** (19 CFR 24.23(b)(1)) is `value * rate_pct / 100`, raised to `min_usd` if it is lower and cut to `max_usd` if it is higher, then rounded to cents. At the fiscal year 2027 values the minimum applies to entered values below about $9,983 and the maximum to values above about $193,666. A zero value means no entry and no fee, not the minimum. `landed` assumes one formal entry per shipment, so it charges MPF once on the whole value, however many containers there are, and sets `capped` on the line when the minimum or the maximum set the amount.

**HMF** (19 CFR 24.24) is `value * rate_pct / 100`, rounded to cents, with no minimum and no maximum. By law it is charged on cargo unloaded from a vessel at a US port, so on imports by sea only: air, truck and rail imports do not pay it. `landed` models an ocean shipment and adds the HMF line whenever the value is above zero. For a shipment that does not arrive by sea, pass `hmf: { rate_pct: 0 }` in `c` and the line is left out.

**Duty** is `value * dutyPct / 100`, rounded to cents. The rate is one combined percentage: the general rate for the tariff classification plus every additional layer that applies, added up by you.

## What it does not do

- No HTS lookup and no duty rates. You supply the rate. Look the classification up in the [Harmonized Tariff Schedule](https://hts.usitc.gov/); a licensed customs broker determines it.
- No ocean freight, trucking or brokerage rates. Those come from your own quote.
- No benchmark figures. You pass them in as `b`, or pass `null`.
- No informal entries, foreign-trade zone entries or excise taxes.
- No more than one entry per shipment. Several entries pay MPF once each.
- No customs bond. See the import duty calculator under Related.
- No less-than-container (LCL) shipments.
- No currency conversion. Everything is in US dollars.

## Tests

```bash
npm test
```

Plain Node (18 or later) with `node:assert`. No dependencies to install.

## Related

- [Import duty calculator](https://freightbenchmarks.com/import-duty-calculator/): duty in layers, the fees and the customs bond.
- [import-duty-calculator](https://github.com/Freight-Benchmarks/import-duty-calculator): the source for that calculator.
- [What a container costs after it lands](https://freightbenchmarks.com/answers/container-cost-after-arrival/).
- [Freight Benchmarks data](https://freightbenchmarks.com/data/): the measured fee benchmarks.

## License

Copyright (C) 2026 Freight Benchmarks.

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, version 3 (GPL-3.0-only). It comes with no warranty. See [LICENSE](LICENSE).

The statutory figures in `customs-fees.example.json` are public law and are not covered by the copyright.

## Disclaimer

The results are estimates, not legal, tax or customs advice.

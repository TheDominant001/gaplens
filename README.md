# GapLens

**What happened after a stock opened at least 3% above its previous close and traded at least 1.5× its usual volume?**

GapLens turns daily CSV data into an event study. Inspect the path of each event, compare it with the median path, and export the underlying observations. The browser and command line share the same calculation code. No account, server, API key or external package is required.

## Try the dashboard

1. Open `index.html` in a browser. Keep the `src` folder next to it.
2. In the fictional dataset, change the holding period from five sessions to one. Watch which observations become eligible.
3. Hover over an event or focus its row with the keyboard to highlight its path. Choose **Export CSV** to inspect the prices and dates.
4. Choose **Import CSV** to study your own data. The dashboard processes the file locally and resets when reloaded.

The default demo contains **1,044 synthetic daily bars across four imaginary symbols**. With default filters, expect 58 complete events and 14 overlapping windows excluded. These numbers are reproducibility checks. They say nothing about real market performance.

## Use real data

Provide one row per symbol per session, using UTF-8, comma separators and decimal points.

```csv
symbol,date,open,close,volume
ABC,2025-01-06,98,100,100000
ABC,2025-01-07,103,104,150000
ABC,2025-01-08,105,107,120000
```

Column order and case are flexible. Omit `symbol` for a single series. Symbols start with a letter or digit and can contain periods, underscores and hyphens. Dates must use YYYY-MM-DD. Prices must be positive, and volume must be nonnegative. Do not use thousands separators, exponential notation or multiline fields. Extra columns are ignored. Rows are sorted by date within each symbol. Duplicate symbol/date pairs stop the import.

The default study needs at least 16 rows per symbol to produce a complete five-session observation. The three rows above illustrate the format. For a larger example, see [demo.csv](examples/demo.csv). The browser accepts files up to 10 MiB. Keep proprietary datasets outside the repository.

## Reproduce an analysis

Use Node.js 20 or later. No installation step is required.

```sh
node --test
node cli.js examples/demo.csv --gap 3 --volume 1.5 --lookback 10 --horizon 5
node cli.js examples/demo.csv --horizon 3 --overlap --csv > events.csv
node scripts/build.js
```

The CLI returns JSON with settings, exclusion counts, the median path and every event. Use `--csv` for just the event log. The optional `--overlap` flag allows intersecting windows. Lookback and horizon accept integers from 1 to 250. The build command creates a portable `GapLens.html` with the styles, scripts and demo embedded.

## How the study works

| Step | Calculation |
| --- | --- |
| Opening gap | 100 × (event open − previous close) / previous close |
| Relative volume | Event volume / median volume of the preceding 10 sessions by default |
| Event | Both values meet or exceed their thresholds. The current day is excluded from the volume baseline. A zero baseline is skipped. |
| Measurement | Start at the next session's open. Day 1 ends at that session's close. Day N ends at the Nth session's close. |
| Return | 100 × (day N close − entry open) / entry open |
| Summary | Pointwise median of complete paths and fraction of final returns strictly above zero |

Full-day volume is only known after the event session. Starting at the next open avoids measuring a move that was already over when the event became identifiable. For example, with a one-session lookback the miniature CSV above has a 3% gap and 1.5× volume on January 7. For a one-session horizon, the return is (107 − 105) / 105 × 100 ≈ **1.90%**.

By default, each symbol keeps its earliest complete window and drops subsequent entries through its exit, inclusive. A new signal on the exit date can enter the following morning. Windows in different symbols may coincide. The chart samples individual lines above 150 events, while the statistics and CSV include every accepted event.

## Interpretation and limits

- Each row counts as a session. Verify missing dates, corporate actions and consistent adjustments before interpreting results.
- The study uses price changes alone. It does not separately model dividends, transaction costs, slippage, capital allocation or a benchmark.
- Symbols can share the same market shock. A positive median alone cannot establish an effect. Selection bias, delisted symbols and repeated parameter searches can change the result.
- Longer horizons can change which events survive filtering. Compare event dates before comparing medians.

## Development

- [Study engine](src/study.js) handles validation, event selection and export.
- [Dashboard](src/app.js) handles file input, chart rendering and the event log.
- [Demo generator](src/sample.js) uses a fixed seed and weekdays without an exchange calendar.
- [Tests](tests/study.test.js) include hand-calculated examples, boundary conditions and CLI checks.

A useful next experiment is to compare each event with a benchmark over exactly the same dates. Add a small fixture with known returns and a missing benchmark date before extending the engine.

// Pure calculations shared by the browser, tests and command line.
const GapLens = (() => {
  'use strict';
  const defaults = {gap: 3, volume: 1.5, horizon: 5, lookback: 10, skipOverlap: true};

  function median(values) {
    if (!values.length) return null;
    const v = [...values].sort((a, b) => a - b);
    const i = Math.floor(v.length / 2);
    return v.length % 2 ? v[i] : (v[i - 1] + v[i]) / 2;
  }

  // Accept simple quoted fields but deliberately reject multiline records.
  function splitRow(line, n) {
    const fields = [];
    const token = /\s*(?:"((?:[^"]|"")*)"|([^",]*?))\s*(,|$)/y;
    for (;;) {
      const match = token.exec(line);
      if (!match) throw Error('Line ' + n + ': invalid CSV quoting.');
      fields.push((match[1] ?? match[2]).replace(/""/g, '"').trim());
      if (!match[3]) return fields;
    }
  }

  function parseCSV(csv) {
    const lines = csv.trim().split(/\r?\n/);
    const header = splitRow(lines[0].toLowerCase(), 1);
    if (new Set(header).size !== header.length) throw Error('Duplicate column name.');
    for (const key of ['date', 'open', 'close', 'volume']) {
      if (!header.includes(key)) throw Error('Missing column: ' + key);
    }
    const groups = new Map();
    const seen = new Set();
    for (let i = 1; i < lines.length; i++) {
      if (!lines[i].trim()) continue;
      const fields = splitRow(lines[i], i + 1);
      const fail = msg => { throw Error('Line ' + (i + 1) + ': ' + msg); };
      if (fields.length !== header.length) fail('wrong number of columns.');
      const raw = Object.fromEntries(header.map((key, j) => [key, fields[j]]));
      const symbol = (raw.symbol ?? 'SERIES').toUpperCase();
      if (!/^[A-Z0-9][A-Z0-9._-]{0,23}$/.test(symbol)) fail('invalid symbol.');
      const date = raw.date;
      if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) ||
          new Date(date).toISOString().slice(0, 10) !== date) fail('expected a valid YYYY-MM-DD date.');
      const id = symbol + '/' + date;
      if (seen.has(id)) fail('duplicate ' + id + '.');
      seen.add(id);
      const row = {symbol, date};
      for (const key of ['open', 'close', 'volume']) {
        const x = Number(raw[key]);
        if (!/^(?:\d+\.?\d*|\.\d+)$/.test(raw[key]) || !Number.isFinite(x) ||
            x < 0 || (key !== 'volume' && x === 0)) fail('invalid ' + key + '.');
        row[key] = x;
      }
      if (!groups.has(symbol)) groups.set(symbol, []);
      groups.get(symbol).push(row);
    }
    if (!groups.size) throw Error('Add at least one row of prices.');
    for (const rows of groups.values()) rows.sort((a, b) => a.date.localeCompare(b.date));
    return groups;
  }

  function study(groups, options = {}) {
    const config = {...defaults, ...options};
    const {gap, volume, horizon, lookback, skipOverlap} = config;
    if (![gap, volume].every(x => Number.isFinite(x) && x >= 0) ||
        ![horizon, lookback].every(x => Number.isInteger(x) && x > 0 && x <= 250) ||
        typeof skipOverlap !== 'boolean') throw Error('Check thresholds and window sizes.');
    const events = [];
    const counts = {bars: 0, symbols: groups.size, incomplete: 0, overlaps: 0, zeroBaseline: 0};
    for (const [symbol, rows] of groups) {
      counts.bars += rows.length;
      let lastExit = -1;
      for (let i = lookback; i < rows.length; i++) {
        const bar = rows[i];
        const gapPct = (bar.open - rows[i - 1].close) / rows[i - 1].close * 100;
        if (gapPct + 1e-10 < gap) continue;
        const base = median(rows.slice(i - lookback, i).map(x => x.volume));
        if (!base) { counts.zeroBaseline++; continue; }
        const rvol = bar.volume / base;
        if (rvol < volume) continue;
        if (i + horizon >= rows.length) { counts.incomplete++; continue; }
        // Signal is known at the close. Its measurement starts next session.
        if (skipOverlap && i + 1 <= lastExit) { counts.overlaps++; continue; }
        lastExit = i + horizon;
        const entry = rows[i + 1];
        const path = [0];
        for (let j = i + 1; j <= lastExit; j++) {
          path.push((rows[j].close - entry.open) / entry.open * 100);
        }
        events.push({symbol, date: bar.date, gapPct, rvol, entryDate: entry.date,
          entryOpen: entry.open, exitDate: rows[lastExit].date, exitClose: rows[lastExit].close,
          returnPct: path[horizon], path});
      }
    }
    events.sort((a, b) => b.date.localeCompare(a.date) || a.symbol.localeCompare(b.symbol));
    const medianPath = Array.from({length: horizon + 1}, (_, d) => median(events.map(e => e.path[d])));
    const positivePct = events.length ? 100 * events.filter(e => e.returnPct > 0).length / events.length : null;
    return {config, counts, events, medianPath, medianPct: medianPath[horizon], positivePct};
  }

  function exportCSV({events}) {
    const keys = ['symbol', 'date', 'gapPct', 'rvol', 'entryDate', 'entryOpen', 'exitDate', 'exitClose', 'returnPct'];
    return [keys.join(','), ...events.map(e => keys.map(k => e[k]).join(','))].join('\n') + '\n';
  }
  return {defaults, parseCSV, study, median, exportCSV};
})();
if (typeof module !== 'undefined') module.exports = GapLens;

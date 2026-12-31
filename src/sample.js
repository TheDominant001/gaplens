// Deterministic, fictional bars. Weekdays only, with no exchange holiday calendar.
function sampleCSV() {
  let state = 48;
  function rand() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  const rows = ['symbol,date,open,close,volume'];
  for (const symbol of ['DEMO.A', 'DEMO.B', 'DEMO.C', 'DEMO.D']) {
    let close = 30 + 80 * rand();
    for (let d = 0; d < 365; d++) {
      const date = new Date(Date.UTC(2025, 0, d + 1));
      if ([0, 6].includes(date.getUTCDay())) continue;
      const shock = rand() < 0.085;
      const open = close * (1 + (shock ? 0.02 + 0.068 * rand() : 0.04 * rand() - 0.02));
      close = open * (0.969 + 0.062 * rand());
      const volume = Math.round(100000 * (0.62 + rand() * 0.76) * (shock ? 1.4 + 2.4 * rand() : 1));
      rows.push([symbol, date.toISOString().slice(0, 10), open.toFixed(2), close.toFixed(2), volume].join(','));
    }
  }
  return rows.join('\n') + '\n';
}
if (typeof module !== 'undefined') module.exports = sampleCSV;

(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const pct = x => x == null ? '—' : (x > 0 ? '+' : '') + x.toFixed(2) + '%';
  const format = x => x.toLocaleString('en-US', {maximumFractionDigits: 6, minimumFractionDigits: 2});
  const pageSize = 10;
  let groups, result, page, fileVersion = 0;

  function download(name, csv) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  function chart() {
    const {events, medianPath, config} = result;
    const box = $('chart');
    $('highlight').textContent = '';
    if (!events.length) {
      box.textContent = 'No complete matches. Lower the thresholds or add more sessions.';
      return;
    }
    const w = box.clientWidth, h = 250, n = config.horizon;
    const x = i => 48 + i * (w - 70) / n;
    let limit = 0;
    for (const e of events) for (const v of e.path) limit = Math.max(limit, Math.abs(v));
    limit = Math.max(1, Math.ceil(limit));
    const y = value => 112 - 98 * value / limit;
    const points = path => path.map((v, i) => x(i) + ',' + y(v)).join(' ');
    let svg = '<svg role="img" aria-label="Returns from entry open to each close" width="' + w +
      '" height="' + h + '" font-size="12" fill="#c3d5ce">';
    for (const k of [-1, -0.5, 0, 0.5, 1]) {
      const v = k * limit, py = y(v);
      svg += '<text x="38" y="' + (py + 4) + '" text-anchor="end">' + v + '%</text>' +
        '<path d="M48 ' + py + 'H' + (w - 22) + '" stroke="' + (v ? '#2c4a44' : '#749189') + '"/>';
    }
    const step = Math.max(1, Math.ceil(n * 42 / (w - 70)));
    for (let i = 0; i <= n; i++) {
      if (i && i !== n && (i % step || (n - i) < step / 2)) continue;
      svg += '<text x="' + x(i) + '" y="239" text-anchor="middle">' + (i ? 'D' + i : 'Open') + '</text>';
    }
    // Bound DOM size for large imports. All observations still enter the median.
    const stride = Math.max(1, Math.ceil(events.length / 150));
    svg += '<g fill="none" stroke="#8dd6c5" stroke-opacity=".21" stroke-width="1.1">';
    for (let i = 0; i < events.length; i += stride) {
      svg += '<polyline points="' + points(events[i].path) + '"/>';
    }
    svg += '</g><polyline fill="none" stroke="#caf78b" stroke-width="3.5" stroke-linejoin="round" points="' +
      points(medianPath) + '"/>';
    medianPath.forEach((v, i) => {
      svg += '<circle cx="' + x(i) + '" cy="' + y(v) + '" r="4" fill="#caf78b" stroke="#102f2b"><title>' +
        (i ? 'Day ' + i : 'Open') + ' · ' + pct(v) + '</title></circle>';
    });
    box.innerHTML = svg + '<polyline id="selected" stroke="#ffbc85" stroke-width="2.5" fill="none"/></svg>';
    box.show = e => {
      $('selected').setAttribute('points', e ? points(e.path) : '');
      $('highlight').textContent = e ? e.symbol + ' · ' + e.date + ' · ' + pct(e.returnPct) : '';
    };
  }

  function table() {
    const {events} = result;
    const start = page * pageSize;
    $('body').replaceChildren();
    if (events.length) $('chart').show(null);
    for (const e of events.slice(start, start + pageSize)) {
      const row = $('body').insertRow();
      row.tabIndex = 0;
      for (const value of [e.symbol, e.date, pct(e.gapPct), e.rvol.toFixed(2) + '×',
        format(e.entryOpen), format(e.exitClose), pct(e.returnPct)]) row.insertCell().textContent = value;
      row.lastChild.className = e.returnPct < 0 ? 'down' : e.returnPct > 0 ? 'up' : '';
      row.onmouseenter = row.onfocus = () => $('chart').show(e);
      row.onmouseleave = row.onblur = () => $('chart').show(null);
    }
    $('prev').disabled = !page;
    $('next').disabled = start + pageSize >= events.length;
    $('range').textContent = events.length ? (start + 1) + '–' + Math.min(start + pageSize, events.length) +
      ' of ' + events.length : 'No events';
  }

  function refresh() {
    if (!$('filters').checkValidity()) {
      $('error').hidden = false;
      $('error').textContent = 'Enter non-negative thresholds. Showing the last valid study.';
      $('export').disabled = true;
      return;
    }
    $('error').hidden = true;
    result = GapLens.study(groups, {
      gap: $('gap').valueAsNumber, volume: $('volume').valueAsNumber,
      horizon: Number($('horizon').value), skipOverlap: $('skip').checked
    });
    const {events, counts, medianPct, positivePct} = result;
    $('count').textContent = events.length;
    $('median').textContent = pct(medianPct);
    $('positive').textContent = positivePct == null ? '—' : positivePct.toFixed(1) + '%';
    $('meta').textContent = counts.symbols + ' symbols · ' + counts.bars.toLocaleString('en-US') + ' daily bars';
    $('caption').textContent = 'Excluded · ' + counts.overlaps + ' overlapping / ' + counts.incomplete +
      ' incomplete / ' + counts.zeroBaseline + ' zero baseline' +
      (events.length > 150 ? ' · Individual lines sampled' : '');
    $('export').disabled = !events.length;
    page = 0;
    chart();
    table();
  }

  function load(csv, name) {
    groups = GapLens.parseCSV(csv);
    if (!$('filters').checkValidity()) $('filters').reset();
    $('source').textContent = name;
    refresh();
  }

  $('filters').oninput = refresh;
  $('filters').onsubmit = e => e.preventDefault();
  $('prev').onclick = () => { page--; table(); };
  $('next').onclick = () => { page++; table(); };
  $('export').onclick = () => download('gaplens-events.csv', GapLens.exportCSV(result));
  $('example').onclick = () => download('demo.csv', sampleCSV());
  $('import').onclick = () => $('file').click();
  $('file').onchange = async () => {
    const file = $('file').files[0];
    if (!file) return;
    const version = ++fileVersion;
    $('file').value = '';
    try {
      if (file.size > 10 * 1024 * 1024) throw Error('Use a file under 10 MiB or run the CLI.');
      const csv = await file.text();
      if (version === fileVersion) load(csv, file.name);
    } catch (err) {
      if (version !== fileVersion) return;
      $('error').hidden = false;
      $('error').textContent = 'Import failed. ' + err.message + ' Keeping previous data.';
    }
  };
  $('demo').onclick = () => {
    fileVersion++;
    $('filters').reset();
    load(sampleCSV(), 'SYNTHETIC DEMO');
  };
  $('demo').click();
  window.addEventListener('resize', chart);
})();

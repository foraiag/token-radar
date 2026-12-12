// Token Radar v3 — dashboard. Renders window.RADAR offline, no fetch.
// Board rows carry their farm_steps from the program (lib/model.ts
// category playbooks, priced per protocol); this page renders those exact
// strings, so screenshot, board.json and code always agree.
// Model radar-3: implied = TVL^0.85 x medianTVL^0.15 x peerRatio x
// quality, quality = 0.55 + 1.05 x signal score. Signal score weights:
// growth 30%, maturity 20%, size quality 20%, chain breadth 15%,
// peer evidence 15% — each factor normalized 0..1 across the board.
(function () {
  var D = window.RADAR;
  var root = document.getElementById('board');
  if (!D || !D.rows) { root.textContent = 'No radar data.'; return; }
  var state = { q: '', cat: '', chain: '', status: 'all', sort: 'rank', view: 'board', sel: null, detailOnly: false };
  var fromHash = false;
  function parseHash() {
    location.hash.slice(1).split('&').forEach(function (p) {
      var kv = p.split('='); if (kv.length < 2) return;
      var v = decodeURIComponent(kv[1].replace(/\+/g, ' '));
      if (kv[0] === 'detail') { state.sel = v; state.detailOnly = true; fromHash = true; }
      if (kv[0] === 'filter') state.cat = v;
      if (kv[0] === 'view') state.view = v;
      if (kv[0] === 'q') state.q = v;
    });
  }
  parseHash();
  function fmt$(n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + n;
  }
  function fmtPct(v) {
    if (v === null || v === undefined) return '—';
    return (v > 0 ? '+' : '') + v.toFixed(1) + '%';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function isWatch(r) { return r.watchlist === true; }
  function filtered() {
    var rows = D.rows.filter(function (r) {
      if (state.q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(state.q.toLowerCase()) < 0) return false;
      if (state.cat && r.category !== state.cat) return false;
      if (state.chain && (!r.chains || r.chains.indexOf(state.chain) < 0)) return false;
      if (state.status === 'watchlist' && !isWatch(r)) return false;
      if (state.status === 'early' && isWatch(r)) return false;
      return true;
    });
    var s = state.sort;
    rows.sort(function (a, b) {
      if (s === 'implied') return b.implied_value_usd - a.implied_value_usd;
      if (s === 'score') return b.score - a.score;
      if (s === 'tvl') return b.tvl_usd - a.tvl_usd;
      if (s === 'growth') return (b.change_7d || 0) - (a.change_7d || 0);
      if (s === 'age') return (b.age_days || 0) - (a.age_days || 0);
      return a.rank - b.rank;
    });
    return rows;
  }
  function cats() { var m = {}; D.rows.forEach(function (r) { if (r.category) m[r.category] = 1; }); return Object.keys(m).sort(); }
  function chains() { var m = {}; D.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { m[c] = 1; }); }); return Object.keys(m).sort(); }
  function opt(list, cur, all) {
    return '<option value="">' + all + '</option>' + list.map(function (v) { return '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join('');
  }
  function scoreCell(r) {
    return '<span class="score"><span class="bar"><i style="width:' + Math.round(r.score * 100) + '%"></i></span>' + r.score.toFixed(2) + '</span>';
  }
  var PARTS = [
    ['growth', 'Growth · 30%', 'percentile of 7-day TVL change'],
    ['maturity', 'Maturity · 20%', 'percentile of age with no token'],
    ['size', 'Size quality · 20%', 'percentile of log TVL'],
    ['chains', 'Chain breadth · 15%', 'chains deployed, capped at 8'],
    ['peers', 'Peer evidence · 15%', 'live peers pricing the category, capped at 12']
  ];
  function render() {
    var rows = filtered();
    var sel = state.sel ? D.rows.find(function (r) { return r.slug === state.sel; }) : (rows[0] || D.rows[0]);
    if (!sel) sel = D.rows[0];
    var top = D.rows[0];
    var html = '<div class="shell' + (state.detailOnly ? ' detail-only' : '') + '">'
      + '<div class="top"><div class="brand"><span class="mark"></span><div><h1>Token Radar v3</h1><div class="brand-name">PRE-TOKEN PROTOCOLS, RANKED BY IMPLIED VALUE — NOT BY TVL ALONE</div></div></div>'
      + '<div class="top-meta"><span>Snapshot <b>' + esc(D.as_of) + '</b></span><span>Floor <b>' + fmt$(D.floor_usd) + '</b></span><span>Model <b>' + esc(D.model_version) + '</b></span></div></div>'
      + '<div class="lede"><p>Every row <b>records no token</b> in the sealed snapshot — the snapshot\'s record, not proof it has none. '
      + D.board_size + ' rows cover all ' + D.watchlist_size + ' watchlist protocols plus ' + D.early_size + ' early ones outside it; '
      + 'live-token protocols are kept apart at the market\'s own value. Top: <b>' + esc(top.name) + '</b> at ' + fmt$(top.implied_value_usd)
      + ' implied on ' + fmt$(top.tvl_usd) + ' TVL, signal ' + top.score.toFixed(2) + '.</p>'
      + '<div class="facts"><span><b>' + D.total_protocols + '</b> protocols</span><span><b>' + D.watchlist_size + '</b> watchlist</span><span><b>' + D.board_size + '</b> board rows</span><span><b>' + D.live_size + '</b> live peers</span><span>peer ratio <b>' + D.global_peer_ratio.toFixed(3) + 'x</b></span><span>median TVL <b>' + fmt$(D.median_tvl_usd) + '</b></span></div></div>'
      + '<div class="modelbox"><b>radar-3 — two brakes on TVL.</b> <code>implied = TVL^0.85 × medianTVL^0.15 × peerRatio × quality</code>, '
      + '<code>quality = 0.55 + 1.05 × signal</code>. Signal is a normalized score, every factor 0–1 across this board: '
      + '<b>growth 30%</b> (7-day TVL percentile), <b>maturity 20%</b> (age percentile), <b>size quality 20%</b> (log-TVL percentile), '
      + '<b>chain breadth 15%</b> (capped at 8 chains), <b>peer evidence 15%</b> (live peers pricing the category, capped at 12). '
      + 'peerRatio is the median mcap/TVL of live-token peers in the category (global ' + D.global_peer_ratio.toFixed(3) + 'x under 3 peers, clamped 0.05–1.50). '
      + 'Farm plans are category playbooks — curator, lending, DEX, perp, RWA and 28 more — priced from each protocol\'s own TVL, chains, age and trend. No name is special-cased.</div>'
      + '<div class="controls"><div class="field"><label for="q">Search</label><input id="q" type="search" value="' + esc(state.q) + '" placeholder="Name, slug or category"></div>'
      + '<div class="field"><label for="cat">Category</label><select id="cat">' + opt(cats(), state.cat, 'All categories') + '</select></div>'
      + '<div class="field"><label for="chain">Chain</label><select id="chain">' + opt(chains(), state.chain, 'All chains') + '</select></div>'
      + '<div class="field"><label for="status">Board</label><select id="status"><option value="all"' + (state.status === 'all' ? ' selected' : '') + '>All rows</option><option value="watchlist"' + (state.status === 'watchlist' ? ' selected' : '') + '>Watchlist only</option><option value="early"' + (state.status === 'early' ? ' selected' : '') + '>Early (outside watchlist)</option></select></div>'
      + '<div class="field"><label for="sort">Sort by</label><select id="sort"><option value="rank"' + (state.sort === 'rank' ? ' selected' : '') + '>Rank</option><option value="implied"' + (state.sort === 'implied' ? ' selected' : '') + '>Implied value</option><option value="score"' + (state.sort === 'score' ? ' selected' : '') + '>Signal score</option><option value="tvl"' + (state.sort === 'tvl' ? ' selected' : '') + '>TVL</option><option value="growth"' + (state.sort === 'growth' ? ' selected' : '') + '>7-day growth</option><option value="age"' + (state.sort === 'age' ? ' selected' : '') + '>Age</option></select></div>'
      + '<div class="tabs" role="group" aria-label="View"><button type="button" data-view="board" aria-pressed="' + (state.view === 'board') + '">Board</button><button type="button" data-view="live" aria-pressed="' + (state.view === 'live') + '">Live token</button></div>'
      + '<span class="count">' + rows.length + ' of ' + D.board_size + ' rows</span></div>';
    if (state.view === 'live') {
      html += '<div class="panel"><div class="table-wrap"><table><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Mcap / TVL</th><th class="num">7-day</th></tr></thead><tbody>'
        + D.live.map(function (r) { return '<tr><td class="name"><b>' + esc(r.name) + '</b><span>' + esc(r.slug) + '</span></td><td>' + esc(r.category || '—') + '</td><td class="num">' + fmt$(r.tvl_usd) + '</td><td class="num">' + (r.mcap_usd === null ? '—' : fmt$(r.mcap_usd)) + '</td><td class="num">' + (r.ratio === null ? '—' : r.ratio.toFixed(3) + 'x') + '</td><td class="num ' + (r.change_7d === null ? 'flat' : r.change_7d >= 0 ? 'up' : 'down') + '">' + fmtPct(r.change_7d) + '</td></tr>'; }).join('')
        + '</tbody></table></div></div>'
        + '<p class="note">Live-token protocols are <b>not</b> ranked here: their value is the market\'s own, shown so implied values can be checked against it. Each category\'s peer ratio is the median of this column.</p>';
    } else {
      html += '<div class="panel board-panel"><div class="table-wrap"><table><thead><tr><th class="num">#</th><th>Protocol</th><th>Category</th><th>Chains</th><th class="num">TVL</th><th class="num">7-day</th><th class="num">Age</th><th class="num">Signal</th><th class="num">Implied value</th></tr></thead><tbody>'
        + rows.map(function (r) {
          var g = r.change_7d === null ? 'flat' : r.change_7d >= 0 ? 'up' : 'down';
          return '<tr data-slug="' + esc(r.slug) + '" class="' + (sel && r.slug === sel.slug ? 'sel' : '') + '"><td class="num rank">' + r.rank + '</td><td class="name"><b>' + esc(r.name) + '</b><span>' + esc(r.slug) + ' ' + (isWatch(r) ? '<span class="tag wl">watchlist</span>' : '<span class="tag">early</span>') + '</span></td><td>' + esc(r.category || '—') + '</td><td>' + esc((r.chains || []).slice(0, 2).join(', ')) + ((r.chains || []).length > 2 ? ' +' + (r.chains.length - 2) : '') + '</td><td class="num">' + fmt$(r.tvl_usd) + '</td><td class="num ' + g + '">' + fmtPct(r.change_7d) + '</td><td class="num">' + (r.age_days === null ? '—' : r.age_days + 'd') + '</td><td class="num">' + scoreCell(r) + '</td><td class="num"><b>' + fmt$(r.implied_value_usd) + '</b></td></tr>';
        }).join('')
        + '</tbody></table></div></div>';
      if (sel) {
        var peers = D.live.filter(function (l) { return l.category === sel.category; }).slice(0, 3);
        html += '<div class="panel" id="detail-panel"><div class="detail"><div><h2>#' + sel.rank + ' ' + esc(sel.name) + '</h2><div class="sub">' + esc(sel.slug) + ' · ' + esc(sel.category || 'No category') + ' · ' + esc((sel.chains || []).join(', ')) + ' · records no token</div>'
          + '<div class="kv"><div><span>Implied value</span><b>' + fmt$(sel.implied_value_usd) + '</b></div><div><span>TVL</span><b>' + fmt$(sel.tvl_usd) + '</b></div>'
          + '<div><span>Signal score</span><b>' + sel.score.toFixed(2) + '</b></div><div><span>Quality multiplier</span><b>' + sel.quality_multiplier.toFixed(2) + 'x</b></div>'
          + '<div><span>Peer ratio (' + esc(sel.category || 'global') + ', ' + sel.peer_count + ' peers)</span><b>' + sel.peer_ratio.toFixed(3) + 'x</b></div><div><span>7-day / age</span><b>' + fmtPct(sel.change_7d) + ' · ' + (sel.age_days === null ? 'unknown' : sel.age_days + 'd') + '</b></div></div>'
          + '<h3>Why this rank — signal breakdown</h3><div class="parts">'
          + PARTS.map(function (p) {
            var v = sel.parts[p[0]];
            return '<div class="part"><span>' + p[1] + '<small>' + p[2] + '</small></span><span class="bar big"><i style="width:' + Math.round(v * 100) + '%"></i></span><b>' + v.toFixed(2) + '</b></div>';
          }).join('')
          + '</div><p class="note">Implied = TVL^0.85 × medianTVL^0.15 × peer ratio × quality, from the snapshot alone. '
          + 'It is this radar\'s claim, not a prediction that a token will launch, or when.'
          + (peers.length ? ' Live peers here: ' + peers.map(function (p) { return esc(p.name) + ' (' + (p.ratio === null ? '—' : p.ratio.toFixed(2) + 'x') + ')'; }).join(', ') + '.' : '')
          + '</p></div>'
          + '<div><h3>How to farm it — ' + esc(sel.category || 'general') + ' playbook, ' + sel.farm_steps.length + ' steps</h3><ol class="steps">'
          + sel.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('')
          + '</ol></div></div></div>';
      }
    }
    html += '</div>';
    root.innerHTML = html;
    root.setAttribute('aria-busy', 'false');
    var q = document.getElementById('q'); if (q) q.addEventListener('input', function () { state.q = q.value; render(); var nq = document.getElementById('q'); if (nq) { nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); } });
    var bind = function (id, key) { var el = document.getElementById(id); if (el) el.addEventListener('change', function () { state[key] = el.value; render(); }); };
    bind('cat', 'cat'); bind('chain', 'chain'); bind('status', 'status'); bind('sort', 'sort');
    root.querySelectorAll('[data-view]').forEach(function (b) { b.addEventListener('click', function () { state.view = b.getAttribute('data-view'); render(); }); });
    root.querySelectorAll('tr[data-slug]').forEach(function (tr) { tr.addEventListener('click', function () { state.sel = tr.getAttribute('data-slug'); render(); var d = root.querySelector('.detail'); if (d) d.scrollIntoView(); }); });
    if (fromHash) { fromHash = false; var dd = document.getElementById('detail-panel'); if (dd) window.scrollTo(0, dd.getBoundingClientRect().top + window.pageYOffset - 12); }
  }
  render();
})();

// Token Radar v2 — dashboard. Renders window.RADAR offline, no fetch, no network.
// Board: pre-token protocols ranked by implied value (radar-2). Live view:
// protocols whose token already trades, at the market's own value.
// Farm plans are generated here, in the page, from the same rules as the
// program: category action, chain gas, capital by TVL, hold by age.
(function () {
  var D = window.RADAR;
  var root = document.getElementById('board');
  if (!D || !D.rows) { root.textContent = 'No radar data.'; return; }
  var state = { q: '', cat: '', chain: '', status: 'all', sort: 'rank', view: 'board', sel: null };
  var fromHash = false;
  function parseHash() {
    var h = location.hash.slice(1);
    h.split('&').forEach(function (p) {
      var kv = p.split('='); if (kv.length < 2) return;
      var v = decodeURIComponent(kv[1].replace(/\+/g, ' '));
      if (kv[0] === 'detail') { state.sel = v; fromHash = true; }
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
  function capitalFor(tvl) { return tvl >= 5e9 ? 250 : tvl >= 1e9 ? 150 : tvl >= 1e8 ? 100 : 50; }
  function holdFor(age) { if (age === null) return 30; if (age < 180) return 60; if (age < 365) return 45; return 30; }
  function gasFor(chain) {
    var c = (chain || '').toLowerCase();
    if (c.indexOf('solana') >= 0) return 'about $0.05 of gas per transaction';
    if (/base|arbitrum|optimism|polygon|bnb|avalanche/.test(c)) return 'about $0.20 of gas per transaction';
    if (c.indexOf('bitcoin') >= 0) return 'about $2 of network fees per transaction';
    return 'about $5 of gas per transaction on Ethereum';
  }
  function actionFor(r, capital, chain) {
    var c = (r.category || '').toLowerCase(); var n = r.name;
    if (/lend|cdp|collateral/.test(c)) return 'Supply $' + capital + ' of USDC to ' + n + ' on ' + chain + ' and keep the position open.';
    if (/dex|leveraged farm/.test(c)) return 'Provide $' + capital + ' of liquidity to ' + n + '\'s main pool on ' + chain + ' and keep the position open.';
    if (/yield|curator|allocator/.test(c)) return 'Deposit $' + capital + ' into a ' + n + ' vault on ' + chain + ' and keep the shares.';
    if (/bridge/.test(c)) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + n + ' and use the bridged funds in its app.';
    if (/staking|restak/.test(c)) return 'Stake $' + capital + ' of the chain\'s staking asset through ' + n + ' and keep the receipt.';
    if (/perpetual|derivative/.test(c)) return 'Deposit $' + capital + ' of USDC as margin on ' + n + ' and open one small hedge.';
    if (/prediction/.test(c)) return 'Fund $' + capital + ' and place one market position on ' + n + '.';
    if (/stable/.test(c)) return 'Mint or deposit $' + capital + ' of the stable asset through ' + n + ' on ' + chain + '.';
    if (/rwa/.test(c)) return 'Mint $' + capital + ' of the protocol\'s yield asset on ' + chain + ' and hold it.';
    if (/insurance/.test(c)) return 'Buy $' + capital + ' of cover from ' + n + ' on ' + chain + ' and keep the policy.';
    if (/chain/.test(c)) return 'Use $' + capital + ' of USDC in ' + n + '\'s apps on ' + chain + ' and keep the activity on-chain.';
    return 'Deposit $' + capital + ' of USDC into ' + n + ' on ' + chain + ' and keep the position open.';
  }
  function farmSteps(r) {
    var chain = r.chains && r.chains[0] ? r.chains[0] : 'its main chain';
    var capital = capitalFor(r.tvl_usd); var hold = holdFor(r.age_days); var gas = gasFor(chain);
    return [
      ['Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', 'under $3 to set up', '5 minutes'],
      [actionFor(r, capital, chain), '$' + capital + ' of capital and ' + gas, '15 minutes to set up'],
      ['Make one qualifying action each week on ' + chain + ', such as a deposit, a borrow, a swap or a vote in ' + r.name + '.', gas + ' a week', '10 minutes a week'],
      ['Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', 'the $' + capital + ' stays in the position', hold + ' days'],
      ['Check the protocol\'s own points or rewards page every week and note any task it lists for ' + r.name + '.', 'no fee to check', '10 minutes a week'],
      ['Before you withdraw, claim only from the link the protocol itself publishes, and never pay a fee to claim.', 'no fee to claim, and never pay to claim', '10 minutes'],
      ['Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it safely.', 'nothing but the log', '5 minutes']
    ];
  }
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
  function render() {
    var rows = filtered();
    var sel = state.sel ? D.rows.find(function (r) { return r.slug === state.sel; }) : (rows[0] || D.rows[0]);
    if (!sel) sel = D.rows[0];
    var top = D.rows[0];
    var html = '<div class="shell">'
      + '<div class="top"><div class="brand"><span class="mark"></span><div><h1>Token Radar v2</h1><div class="brand-name">PRE-TOKEN PROTOCOLS, RANKED BY IMPLIED VALUE</div></div></div>'
      + '<div class="top-meta"><span>Snapshot <b>' + esc(D.as_of) + '</b></span><span>Floor <b>' + fmt$(D.floor_usd) + '</b></span><span>Model <b>' + esc(D.model_version) + '</b></span></div></div>'
      + '<div class="lede"><div><h2>Which protocol is worth farming next?</h2><p>Every row below <b>records no token</b> in the sealed snapshot — that is the snapshot\'s record, not proof it has none. Implied value is this radar\'s own claim, from each protocol\'s TVL, its 7-day growth and how long it has run with no token, priced against live-token peers in its own category. The watchlist is the floor, never the ceiling: ' + D.board_size + ' rows cover all ' + D.watchlist_size + ' watchlist protocols, plus ' + D.early_size + ' early ones outside the watchlist.</p>'
      + '<p>Top of the board: <b>' + esc(top.name) + '</b> at ' + fmt$(top.implied_value_usd) + ' implied, on ' + fmt$(top.tvl_usd) + ' TVL.</p></div>'
      + '<div class="facts"><div class="fact"><span>Protocols in snapshot</span><b>' + D.total_protocols + '</b></div><div class="fact"><span>Watchlist (floor $50M)</span><b>' + D.watchlist_size + '</b></div><div class="fact"><span>Board rows</span><b>' + D.board_size + '</b></div><div class="fact"><span>Live-token peers shown</span><b>' + D.live_size + '</b></div><div class="fact"><span>Global peer ratio</span><b>' + D.global_peer_ratio.toFixed(3) + 'x</b></div></div></div>'
      + '<div class="modelbox"><b>How implied value is priced — radar-2.</b> <code>implied = TVL x peerRatio x growth x maturity x chains</code> — peerRatio is the median market-cap/TVL of live-token protocols in the same category with a recorded market cap above zero (global median ' + D.global_peer_ratio.toFixed(3) + 'x when a category has fewer than 3 live peers, clamped 0.05–1.50); growth is 1 + clamped 7-day change x 0.70; maturity is 0.70–1.20 by age up to 4 years; chains add 0.02 per chain, up to 5. No name is ever special-cased.</div>'
      + '<div class="controls"><div class="field"><label for="q">Search</label><input id="q" type="search" value="' + esc(state.q) + '" placeholder="Name, slug or category"></div>'
      + '<div class="field"><label for="cat">Category</label><select id="cat">' + opt(cats(), state.cat, 'All categories') + '</select></div>'
      + '<div class="field"><label for="chain">Chain</label><select id="chain">' + opt(chains(), state.chain, 'All chains') + '</select></div>'
      + '<div class="field"><label for="status">Board</label><select id="status"><option value="all"' + (state.status === 'all' ? ' selected' : '') + '>All rows</option><option value="watchlist"' + (state.status === 'watchlist' ? ' selected' : '') + '>Watchlist only</option><option value="early"' + (state.status === 'early' ? ' selected' : '') + '>Early (outside watchlist)</option></select></div>'
      + '<div class="field"><label for="sort">Sort by</label><select id="sort"><option value="rank"' + (state.sort === 'rank' ? ' selected' : '') + '>Rank</option><option value="implied"' + (state.sort === 'implied' ? ' selected' : '') + '>Implied value</option><option value="tvl"' + (state.sort === 'tvl' ? ' selected' : '') + '>TVL</option><option value="growth"' + (state.sort === 'growth' ? ' selected' : '') + '>7-day growth</option><option value="age"' + (state.sort === 'age' ? ' selected' : '') + '>Age</option></select></div>'
      + '<div class="tabs" role="group" aria-label="View"><button type="button" data-view="board" aria-pressed="' + (state.view === 'board') + '">Board</button><button type="button" data-view="live" aria-pressed="' + (state.view === 'live') + '">Live token</button></div>'
      + '<span class="count">' + rows.length + ' of ' + D.board_size + ' rows</span></div>';
    if (state.view === 'live') {
      html += '<div class="panel"><div class="table-wrap"><table><thead><tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Mcap / TVL</th><th class="num">7-day</th></tr></thead><tbody>'
        + D.live.map(function (r) { return '<tr><td class="name"><b>' + esc(r.name) + '</b><span>' + esc(r.slug) + '</span></td><td>' + esc(r.category || '—') + '</td><td class="num">' + fmt$(r.tvl_usd) + '</td><td class="num">' + (r.mcap_usd === null ? '—' : fmt$(r.mcap_usd)) + '</td><td class="num">' + (r.ratio === null ? '—' : r.ratio.toFixed(3) + 'x') + '</td><td class="num ' + (r.change_7d === null ? 'flat' : r.change_7d >= 0 ? 'up' : 'down') + '">' + fmtPct(r.change_7d) + '</td></tr>'; }).join('')
        + '</tbody></table></div></div>'
        + '<p class="note">Live-token protocols are <b>not</b> ranked here: their value is the market\'s own, shown so the board\'s implied values can be checked against it. The peer ratio for each category is the median of this column.</p>';
    } else {
      html += '<div class="panel"><div class="table-wrap"><table><thead><tr><th class="num">#</th><th>Protocol</th><th>Category</th><th>Chains</th><th class="num">TVL</th><th class="num">7-day</th><th class="num">Age</th><th class="num">Implied value</th></tr></thead><tbody>'
        + rows.map(function (r) {
          var g = r.change_7d === null ? 'flat' : r.change_7d >= 0 ? 'up' : 'down';
          return '<tr data-slug="' + esc(r.slug) + '" class="' + (sel && r.slug === sel.slug ? 'sel' : '') + '"><td class="num rank">' + r.rank + '</td><td class="name"><b>' + esc(r.name) + '</b><span>' + esc(r.slug) + ' ' + (isWatch(r) ? '<span class="tag wl">watchlist</span>' : '<span class="tag">early</span>') + '</span></td><td>' + esc(r.category || '—') + '</td><td>' + esc((r.chains || []).slice(0, 2).join(', ')) + '</td><td class="num">' + fmt$(r.tvl_usd) + '</td><td class="num ' + g + '">' + fmtPct(r.change_7d) + '</td><td class="num">' + (r.age_days === null ? '—' : r.age_days + 'd') + '</td><td class="num"><b>' + fmt$(r.implied_value_usd) + '</b></td></tr>';
        }).join('')
        + '</tbody></table></div></div>';
      if (sel) {
        var steps = farmSteps(sel);
        var peers = D.live.filter(function (l) { return l.category === sel.category; }).slice(0, 3);
        html += '<div class="panel"><div class="detail"><div><h2>#' + sel.rank + ' ' + esc(sel.name) + '</h2><div class="sub">' + esc(sel.slug) + ' · ' + esc(sel.category || 'No category') + ' · ' + esc((sel.chains || []).join(', ')) + ' · records no token</div>'
          + '<div class="kv"><div><span>Implied value</span><b>' + fmt$(sel.implied_value_usd) + '</b></div><div><span>TVL</span><b>' + fmt$(sel.tvl_usd) + '</b></div><div><span>Peer ratio (' + esc(sel.category || 'global') + ')</span><b>' + sel.peer_ratio.toFixed(3) + 'x</b></div><div><span>Growth multiplier</span><b>' + sel.growth_multiplier.toFixed(2) + 'x</b></div><div><span>Maturity multiplier</span><b>' + sel.maturity_multiplier.toFixed(2) + 'x</b></div><div><span>Chain multiplier</span><b>' + sel.chain_multiplier.toFixed(2) + 'x</b></div><div><span>7-day change</span><b>' + fmtPct(sel.change_7d) + '</b></div><div><span>Age (listed)</span><b>' + (sel.age_days === null ? 'unknown' : sel.age_days + ' days') + '</b></div></div>'
          + '<p class="note">Implied value = TVL x peer ratio x growth x maturity x chains, from the snapshot alone. It is this radar\'s claim, not a prediction that a token will launch, or when.</p>'
          + (peers.length ? '<p class="note" style="margin-top:10px">Live peers in ' + esc(sel.category || 'this category') + ': ' + peers.map(function (p) { return esc(p.name) + ' (' + (p.ratio === null ? '—' : p.ratio.toFixed(2) + 'x') + ')'; }).join(', ') + ' — the peer ratio above is their median.</p>' : '')
          + '</div><div><h3>How to farm it — 7 steps</h3><ol class="steps">' + steps.map(function (s) { return '<li>' + esc(s[0]) + ' <span>Cost: ' + esc(s[1]) + '. Time: ' + esc(s[2]) + '.</span></li>'; }).join('') + '</ol></div></div></div>';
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
    if (fromHash) { fromHash = false; var dd = root.querySelector('.detail'); if (dd) dd.scrollIntoView(); }
  }
  render();
})();

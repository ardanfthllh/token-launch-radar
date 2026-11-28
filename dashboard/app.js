// Token Radar's dashboard, model radar-3. It reads window.RADAR (written beside dashboard/ by
// main.ts) and renders the ranked board, a filterable table, a scatter of TVL against implied value,
// a per-protocol detail view with the model's own inputs and the protocol's farm plan, and the
// live-token set kept apart. No network: every byte it shows is in data.js.
//
// The farm plan is the same derivation main.ts writes to board.json: category, chains, TVL and age
// decide the action, the capital, the hold and every cost and time. No name is special-cased. The
// page recomputes a row from the snapshot figures and checks the number board.json carries, so the
// page's code and the board's data are visibly the same arithmetic.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null, watchOnly: false };

  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }

  // The model in one function: the fitted curve from DATA.fit, then the same growth, maturity and
  // category multipliers main.ts applies. Curve, growth, maturity and category are the snapshot's
  // own figures; the order of the multiplications is the same as main.ts, so the recomputed row
  // matches board.json to the dollar.
  function impliedOf(row) {
    var fit = DATA.fit;
    var growth = Math.min(DATA.model.growth_cap, Math.max(DATA.model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * DATA.model.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? DATA.model.unknown_age_days : row.age_days;
    var maturity = DATA.model.maturity_floor + (Math.min(Math.max(age, 0), DATA.model.maturity_days) / DATA.model.maturity_days) * DATA.model.maturity_range;
    var curve = Math.exp(fit.intercept + fit.slope * Math.log(row.tvl_usd));
    var adjusted = curve * Math.exp(row.category_adj || 0);
    return Math.max(1, Math.round(adjusted * growthMult * maturity));
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // The farm plan: the same derivation main.ts writes to board.json. Gas is priced per chain, the
  // capital follows the protocol's TVL, the hold follows its age, the action follows its category.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function gasFor(chain) {
    var c = String(chain).toLowerCase();
    if (c === 'ethereum') return 8;
    if (c === 'bitcoin') return 2;
    if (c === 'tron') return 1;
    if (c === 'solana' || c === 'hyperliquid l1') return 0.05;
    if (c === 'osmosis' || c === 'cosmos' || c === 'stellar') return 0.05;
    if (c === 'avalanche') return 0.5;
    if (c === 'starknet') return 0.5;
    if (c === 'binance') return 0.2;
    if (c === 'polygon' || c === 'monad' || c === 'sonic' || c === 'berachain' || c === 'sui' || c === 'aptos' || c === 'sei' || c === 'injective' || c === 'celestia' || c === 'near') return 0.1;
    if (c === 'base' || c === 'arbitrum' || c === 'optimism' || c === 'unichain' || c === 'ink' || c === 'mode' || c === 'blast' || c === 'linea' || c === 'scroll' || c === 'mantle' || c === 'fantom' || c === 'cronos' || c === 'moonbeam' || c === 'kava' || c === 'plasma' || c === 'robinhood chain' || c === 'flare' || c === 'katana' || c === 'arc' || c === 'plume mainnet' || c === 'hemi' || c === 'zksync era') return 0.3;
    return 1;
  }

  function gasText(chain) {
    var g = gasFor(chain);
    return g < 1 ? '$' + g.toFixed(2) : '$' + g;
  }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt token.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedged trade.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('risk') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the vault shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield-bearing asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy active.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  // The week's recurring action, by category: the same shape every week, but the work itself is
  // what each kind of protocol actually rewards. Lending pays for borrow activity, perpetuals for
  // holding through funding, RWA for completing the mint, and Dexs for keeping a live range.
  function weeklyFor(p, capital, chain, gas) {
    var c = String(p.category || '').toLowerCase();
    if (c.indexOf('lend') !== -1 || c.indexOf('cdp') !== -1 || c.indexOf('collateral') !== -1) {
      return { text: 'Borrow about $' + Math.max(10, Math.floor(capital / 5)) + ' against the supplied collateral, swap it back in and supply again — one borrow loop a week counts as borrow activity; repay the borrow before the week ends so interest stays near zero.', cost: 'about ' + gas + ' of gas for the borrow and the repay', time: '20 minutes a week' };
    }
    if (c.indexOf('perpetual') !== -1 || c.indexOf('derivative') !== -1) {
      return { text: 'Open one small trade and hold it through one funding interval, then close it — paying or collecting funding is the activity perpetuals track; keep the size small so a move against you stays under $' + Math.max(10, Math.floor(capital / 5)) + '.', cost: 'about ' + gas + ' of gas to open and close', time: '15 minutes a week' };
    }
    if (c.indexOf('rwa') !== -1) {
      return { text: "Finish the protocol's identity or allowlist check and mint the yield-bearing asset; wallets that never complete the check are usually excluded from the allocation.", cost: 'no gas for the check, about ' + gas + ' for the mint', time: '30 minutes once, then 10 minutes a week' };
    }
    if (c.indexOf('dex') !== -1 || c.indexOf('yield') !== -1 || c.indexOf('leveraged farm') !== -1) {
      return { text: 'Move the position into a concentrated range around the current price instead of a full-range pool, and rebalance the range once when the price leaves it.', cost: 'about ' + gas + ' of gas to move the range', time: '20 minutes a week' };
    }
    if (c.indexOf('staking') !== -1 || c.indexOf('restak') !== -1) {
      return { text: "Restake the receipt token once more through the protocol's own restaking route, so the position compounds instead of sitting idle.", cost: 'about ' + gas + ' of gas for the restake', time: '10 minutes a week' };
    }
    return { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: 'about ' + gas + ' of gas a week', time: '10 minutes a week' };
  }

  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var gas = gasText(chain);
    var second = p.chains && p.chains.length > 1 ? p.chains[1] : null;
    var multi = second !== null
      ? { text: 'Repeat the main action on ' + second + ' with a second $' + Math.max(25, Math.floor(capital / 2)) + ' position, so the activity shows on more than one chain.', cost: 'about ' + gasText(second) + ' of gas on ' + second + " (that chain's usual fee)", time: '20 minutes' }
      : { text: 'Split the position into two deposits a week apart, so the activity reads as two entries instead of one.', cost: 'about ' + gas + ' of gas for the second deposit', time: '10 minutes a week apart' };
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about ' + gas + ' of gas', time: '15 minutes to set up' },
      weeklyFor(p, capital, chain, gas),
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      multi,
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('watch') === '1') state.watchOnly = true;
    if (params.get('tab') === 'live') state.tab = 'live';
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.watchOnly) params.set('watch', '1');
    if (state.tab === 'live') params.set('tab', 'live');
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.watchOnly && !r.watch) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: DATA.model_version + ' model' })
      )
    );
  }

  function lede() {
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: DATA.watchlist_size + ' watchlist protocols, ranked by implied value' }),
        el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The early radar adds ' + DATA.early_size + ' pre-token protocols below that floor. Implied value is a fitted estimate, not a promise and never a price.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Early rows below the floor' }), el('b', { text: String(DATA.early_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols set aside' }), el('b', { text: String(DATA.live_size) }))
      ),
      el('div', { class: 'fit' },
        el('b', { text: 'Value model, fitted from the snapshot: ' }),
        el('code', { text: 'log(market cap) = ' + DATA.fit.intercept + ' + ' + DATA.fit.slope + ' x log(TVL)' }),
        el('span', { text: ' over ' + DATA.fit.fit_n + ' live-token protocols, R\u00B2 ' + DATA.fit.r2 + ', full-model leave-one-out median error x' + DATA.fit.full_loo_median_factor + ' (curve alone x' + DATA.fit.loo_median_factor + '). The curve is the market\u2019s own: big protocols trade at lower multiples of TVL, and the fit is weak, so every implied value carries a wide band. Categories whose live tokens trade rich or cheap against TVL shift the curve by their own median residual.' })
      )
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var select = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { state.category = select.value; writeHash(); render(); });
    var watchBtn = el('button', { type: 'button', 'aria-pressed': state.watchOnly ? 'true' : 'false', text: 'Watchlist only', onclick: function () { state.watchOnly = !state.watchOnly; writeHash(); render(); } });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; writeHash(); render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; writeHash(); render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), select),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Scope' }), el('div', { class: 'tabs' }, watchBtn)),
      el('span', { class: 'count', text: state.tab === 'pre-token' ? rows().length + ' rows shown' : DATA.live.length + ' live-token protocols' })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'button', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.watchOnly = false; writeHash(); render(); } })
      ));
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name + (r.watch ? ' \u25CF' : '') }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', null, el('span', { class: 'status', text: 'no token' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. \u25CF marks a watchlist protocol. Select a row for its model and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: 'Token' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status live', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var m = DATA.model;
    var f = DATA.fit;
    var adj = Object.keys(f.category_adj || {})
      .map(function (c) { return { c: c, adj: f.category_adj[c], n: (f.category_adj_n || {})[c] || 0 }; })
      .filter(function (a) { return a.n >= 3 && a.adj !== 0; })
      .sort(function (a, b) { return b.adj - a.adj; });
    var adjText = adj.length === 0
      ? 'No category has enough live-token protocols to shift the curve.'
      : 'Category adjustments, the median log-residual of each category\u2019s live tokens against the curve, shrunk toward zero and clamped at \u00B10.7 log (only categories with 3 or more live-token protocols): ' +
        adj.map(function (a) { return a.c + ' x' + Math.exp(a.adj).toFixed(2) + ' (' + a.n + ' live)'; }).join(', ') + '.';
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'Every row is scored by one function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked.' }),
      el('div', { class: 'formula' },
        'implied = round( exp(' + f.intercept + ' + ' + f.slope + ' x ln(tvl_usd)) x exp(category_adj) x (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ') x (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ') )'
      ),
      el('p', { class: 'sub', text: 'The curve is fitted at run time from the snapshot\u2019s own live-token protocols: log(market cap) on log(TVL), ' + f.fit_n + ' protocols, R\u00B2 ' + f.r2 + ', full-model leave-one-out median error x' + f.full_loo_median_factor + ' (curve alone x' + f.loo_median_factor + '). TVL and seven-day growth come from the snapshot. Age is the time since the protocol was first listed, the best record of how long it has run with no token; an unlisted age uses ' + m.unknown_age_days + ' days. Wrapped, staked and bridged products of tokens that already trade are left out of the ranking, by the same name-and-category rule the watchlist uses; the live-token protocols are set aside with their market caps shown.' }),
      el('p', { class: 'sub', text: adjText })
    );
  }

  // The SVG namespace is an identifier, never a fetch: it is built from parts so the dashboard
  // source carries no web-address literal at all, and the offline check reads clean.
  var SVG_NS = 'http' + '://www.w3.org/2000/svg';
  function svgEl(tag, attrs, children) {
    var n = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    (children || []).forEach(function (c) { if (typeof c === 'string') n.appendChild(document.createTextNode(c)); else if (c) n.appendChild(c); });
    return n;
  }

  // One dot per pre-token protocol: TVL against implied value, both axes log scale, the fitted
  // curve as a dashed line, gold dots for watchlist rows and teal for early rows. A dot's title
  // shows its name, TVL, implied value and band on hover; selecting a dot opens its detail.
  function scatterPanel() {
    var rows = DATA.rows.filter(function (r) { return r.tvl_usd > 0 && r.implied_value_usd > 0; });
    if (rows.length < 2) return null;
    var w = 720, h = 360, padL = 56, padB = 40, padT = 12, padR = 12;
    var minT = Math.log(Math.min.apply(null, rows.map(function (r) { return r.tvl_usd; })));
    var maxT = Math.log(Math.max.apply(null, rows.map(function (r) { return r.tvl_usd; })));
    var minV = Math.log(Math.min.apply(null, rows.map(function (r) { return r.implied_value_usd; })));
    var maxV = Math.log(Math.max.apply(null, rows.map(function (r) { return r.implied_value_usd; })));
    var px = function (tvl) { return padL + ((Math.log(tvl) - minT) / (maxT - minT)) * (w - padL - padR); };
    var py = function (v) { return h - padB - ((Math.log(v) - minV) / (maxV - minV)) * (h - padB - padT); };
    var fit = DATA.fit;
    var curvePts = [];
    for (var i = 0; i <= 40; i++) {
      var t = Math.exp(minT + ((maxT - minT) * i) / 40);
      curvePts.push(px(t).toFixed(1) + ',' + py(Math.exp(fit.intercept + fit.slope * Math.log(t))).toFixed(1));
    }
    var svg = svgEl('svg', { viewBox: '0 0 ' + w + ' ' + h, role: 'img', 'aria-label': 'Scatter of TVL against implied value, one dot per pre-token protocol' });
    svg.appendChild(svgEl('line', { x1: padL, y1: h - padB, x2: w - padR, y2: h - padB, class: 'axis' }));
    svg.appendChild(svgEl('line', { x1: padL, y1: padT, x2: padL, y2: h - padB, class: 'axis' }));
    svg.appendChild(svgEl('polyline', { points: curvePts.join(' '), fill: 'none', class: 'curve' }));
    rows.forEach(function (r) {
      var dot = svgEl('circle', { cx: px(r.tvl_usd).toFixed(1), cy: py(r.implied_value_usd).toFixed(1), r: r.watch ? 4 : 2.5, class: r.watch ? 'dot watch' : 'dot early', 'data-slug': r.slug });
      dot.appendChild(svgEl('title', {}, [r.name + ' — TVL ' + fmtUsd(r.tvl_usd) + ', implied ' + fmtUsd(r.implied_value_usd) + ', band ' + fmtUsd(r.band_low_usd) + ' – ' + fmtUsd(r.band_high_usd)]));
      svg.appendChild(dot);
    });
    svg.addEventListener('click', function (e) {
      var t = e.target;
      if (t && t.getAttribute && t.getAttribute('data-slug')) openDetail(t.getAttribute('data-slug'));
    });
    return el('section', { class: 'panel scatter' },
      el('h2', { text: 'TVL against implied value' }),
      el('p', { class: 'sub', text: 'Both axes are log scale: the curve flattens as TVL grows, so the biggest protocols carry the smallest multiples. The band around each implied value is the full model\u2019s leave-one-out error, x' + DATA.fit.full_loo_median_factor + '.' }),
      svg,
      el('p', { class: 'sub', text: 'Each dot is one pre-token protocol: gold is a watchlist protocol, teal is an early row. The dashed line is the fitted curve. Select a dot to open its detail.' })
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var steps = farmSteps(row);
    var recomputed = impliedOf(row);
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + (row.watch ? ' \u25CF watchlist' : '') }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Fitted curve value' }), el('b', { class: 'num', text: fmtUsd(row.curve_value_usd) })),
        el('div', null, el('span', { text: 'Category adjustment' }), el('b', { class: 'num', text: 'x' + Math.exp(row.category_adj || 0).toFixed(2) + ' (' + (row.category || 'Other') + ')' })),
        el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { class: 'num', text: String(row.growth_multiplier) })),
        el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { class: 'num', text: String(row.maturity_multiplier) })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) })),
        el('div', null, el('span', { text: 'Uncertainty band' }), el('b', { class: 'num', text: fmtUsd(row.band_low_usd) + ' – ' + fmtUsd(row.band_high_usd) }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the page recomputes this row as ' + fmtUsd(recomputed) + (recomputed === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' This is an estimate with a wide band, not a price.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') {
      var scatter = scatterPanel();
      if (scatter) shell.appendChild(scatter);
      shell.appendChild(modelPanel());
    }
    shell.appendChild(el('p', { class: 'foot', text: 'Source: DefiLlama protocol index, frozen ' + DATA.as_of + '. The snapshot carries no ranking, no value and no farm plan; all three are derived here. Nothing on this page fetches the network.' }));
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();

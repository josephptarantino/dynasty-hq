/* Team pages (Dec 6, 2026): one page per team, on both front ends. Address #team/<Sleeper name>, e.g. #team/kegan232,
   so a leaguemate can share their own page. Market value only (core.js: DHQ.player / DHQ.pick / DHQ.team / DHQ.lineup),
   never the owner's personal dials. Strengths / weaknesses and the window label are Home's own functions (home.js), so they
   match the power rankings; the outlook uses Team Outlook's own totals and labels (HQ2ol.outlook, DHQ.rankText, DHQ.incomplete).
   Loaded after home.js; registers HQ2V.tm. Tapping any [data-team] link (Home, standings, matchups, League & Targets,
   Weekly scoreboard) opens the page. */
(function () {
  const T = window.TEAMPG = { rid: null, slug: null };
  const POS4 = ['QB', 'RB', 'WR', 'TE'];
  const f0 = x => (x == null || isNaN(x)) ? '–' : Math.round(x).toString();
  const f1 = x => (x == null || isNaN(x)) ? '–' : (+x).toFixed(1);
  const pr = id => DATA.players[id] || null;
  const nm = id => (pr(id) || [String(id)])[0];
  const pp = id => (pr(id) || [])[1] || (/^[A-Z]{2,3}$/.test(id) ? 'DEF' : '');
  const age = id => { const b = (pr(id) || [])[3]; return b ? (Date.now() - new Date(b)) / 31557600000 : null; };
  const pl = id => pr(id) ? `<a href="#" class="pl" data-pid="${esc(id)}">${esc(nm(id))}</a>` : esc(nm(id));
  const ptag = p => `<span class="pos" style="background:var(--${p},#999)">${esc(p)}</span>`;
  const mv = (C, id) => DHQ.player(C, id, 'market');
  const ORD = ['', '1st', '2nd', '3rd', '4th', '5th'];
  const slug = t => window.HOME ? HOME.teamSlug(t) : String(t.rid);
  const SITE = 'https://dynasty-hq-joe.vercel.app/';

  function ridFromHash(C) {
    const m = /^#team\/([^/?]+)/.exec(location.hash || ''); if (!m || !C) return null;
    const s = decodeURIComponent(m[1]).toLowerCase();
    const t = C.teams.find(x => slug(x) === s) || C.teams.find(x => String(x.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') === s) || C.teams.find(x => String(x.rid) === s);
    return t ? t.rid : null;
  }

  /* ---------- sections ---------- */
  function header(C, t) {
    const n = C.teams.length, m = DHQ.team(C, t.rid, 'market'), me = t.rid == S.meRid;
    const others = [...C.teams].sort((a, b) => DHQ.team(C, a.rid, 'market').rank - DHQ.team(C, b.rid, 'market').rank);
    return `<section class="hm-snap tp-head" aria-label="${esc(t.name)}">
      <div class="tp-bar"><button class="g" data-go="home">Home</button>
        <label class="tp-pick"><span class="note">Team</span><select id="tp-sel" aria-label="Choose a team">${others.map(x => `<option value="${x.rid}" ${x.rid == t.rid ? 'selected' : ''}>#${DHQ.team(C, x.rid, 'market').rank} ${esc(x.name)}</option>`).join('')}</select></label>
        <button class="g" id="tp-share" data-url="${esc(SITE + '#team/' + slug(t))}">Copy link</button><span class="note" id="tp-msg" role="status"></span></div>
      <div class="hm-who"><span class="hm-you tp-name">${esc(t.name)}</span><span class="note">${t.user && t.user !== t.name ? esc(t.user) + ' · ' : ''}${me ? 'your team · ' : ''}${t.rank}${['th', 'st', 'nd', 'rd'][t.rank % 10 > 3 || [11, 12, 13].includes(t.rank % 100) ? 0 : t.rank % 10]} of ${n} in the standings</span></div>
      <div class="hm-ks">
        <div class="hm-k"><div class="hm-l">Record</div><div class="hm-n">${t.w}–${t.l}${t.t ? '–' + t.t : ''}</div><div class="hm-s">${f0(t.pf)} points for</div></div>
        <div class="hm-k race"><div class="hm-l">Power #</div><div class="hm-n">#${m.rank}</div><div class="hm-s">team value ${f0(m.tv)} at market prices (players ${f0(m.pl)} + picks ${f0(m.pk)})</div></div>
        <div class="hm-k fut tp-win"><div class="hm-l">Window</div><div class="tp-wv">${HOME.windowTag(C, t.rid) || '–'}</div><div class="hm-s">from projected 2027 vs 2028–29 lineup ranks ${DHQ.heurPill(HOME.RULE)}</div></div>
      </div></section>`;
  }

  function lineupAndDepth(C, t) {
    const ids = t.players.filter(id => POS4.includes(pp(id)));
    const L = DHQ.lineup(ids.map(id => ({ k: id, pos: pp(id), pts: mv(C, id) })));
    const start = new Set(L.out.filter(x => x.p).map(x => x.p.k));
    const tag = id => (t.taxi || []).includes(id) ? ' <span class="pill">taxi</span>' : (t.reserve || []).includes(id) ? ' <span class="pill">IR</span>' : '';
    const row = (lab, id) => `<tr><td class="note">${esc(lab)}</td><td>${ptag(pp(id))} ${pl(id)}${tag(id)}</td><td class="n">${f1(age(id))}</td><td class="n"><b>${f1(mv(C, id))}</b></td></tr>`;
    const lineup = `<table class="tp-t"><thead><tr><th>Spot</th><th>Player</th><th class="n">Age</th><th class="n">Market</th></tr></thead><tbody>
      ${L.out.map(x => x.p ? row(x.s, x.p.k) : `<tr><td class="note">${esc(x.s)}</td><td colspan="3" class="note">nobody eligible</td></tr>`).join('')}
      <tr class="tp-tot"><td colspan="3"><b>Lineup total</b></td><td class="n"><b>${f1(L.total)}</b></td></tr></tbody></table>`;
    const depth = POS4.map(p => { const xs = ids.filter(id => pp(id) === p).sort((a, b) => mv(C, b) - mv(C, a));
      return `<div class="tp-pos"><h4>${ptag(p)} <span class="note">${xs.length} rostered</span></h4>${xs.length ? `<ol>${xs.map(id => `<li class="${start.has(id) ? 'st' : ''}"><span>${pl(id)}${tag(id)}${start.has(id) ? ' <span class="tp-s" title="in the best lineup above">starter</span>' : ''}</span><span class="note">${f1(age(id))}</span><b>${f1(mv(C, id))}</b></li>`).join('')}</ol>` : '<p class="note">None.</p>'}</div>`; }).join('');
    return `<section class="hm-card"><h2>Best lineup</h2><p class="note">The league's starting spots filled with the highest market values (core.js legal lineup). Ages today; market value = FantasyPros 45% + KTC 35% + FantasyCalc 20%.</p>${lineup}</section>
      <section class="hm-card"><h2>Depth chart</h2><div class="tp-depth">${depth}</div></section>`;
  }

  function picks(C, t) {
    const own = C.picks.filter(p => p.own === t.rid).sort((a, b) => a.y - b.y || a.rd - b.rd || (a.slot || 0) - (b.slot || 0));
    const lab = p => `${p.y} ${p.code && p.y === C.years[0] ? p.code : ORD[p.rd]}` + (p.orig !== p.own ? ` <span class="note">via ${esc((C.byRid[p.orig] || {}).name || '?')}</span>` : ' <span class="note">own</span>');
    const by = C.years.map(y => own.filter(p => p.y === y));
    const far = C.years.filter(y => !Object.keys(DATA.picks).some(k => k.startsWith(y + ' ')));
    return `<section class="hm-card"><h2>Picks</h2>${own.length ? `<div class="tp-picks">${by.map((L, i) => `<div><h4>${C.years[i]} <span class="note">${L.length} pick${L.length === 1 ? '' : 's'}</span></h4>${L.length ? `<ul>${L.map(p => `<li><span>${lab(p)}</span><b>${f1(DHQ.pick(p, 'market'))}</b>${DHQ.farAltHTML(p, 'market')}</li>`).join('')}</ul>` : '<p class="note">None.</p>'}</div>`).join('')}</div>` : '<p class="note">No picks in 2027–2029.</p>'}
      <p class="note">Total <b>${f1(DHQ.team(C, t.rid, 'market').pk)}</b> at market prices. ${C.years[0]} picks are priced by projected slot (worst record picks first). ${far.length ? `${far.join(', ')} picks: the market lists no price yet, so they are the latest listed year's price × 0.85 ${DHQ.heurPill('A pick in a year the market does not list = the latest listed year x 0.85 per extra year. Tested Dec 6, 2026 on real trades: kept by the rules; recent trades point to 0-5% (docs/PICK_DISCOUNT_TEST.md).')}. ${DHQ.FAR_NOTE}` : ''}</p></section>`;
  }

  function outlook(C, t) {
    if (!window.HQ2ol) return '';
    const ol = HQ2ol.outlook(C), o = ol[t.rid];
    return `<section class="hm-card"><h2>Outlook 2027–2029</h2><p class="note">Projected starting lineup, points per week (Team Outlook's own numbers). Compare teams within a season, not one season with the next.</p>
      <div class="tp-ol">${HQ2ol.YRS.map((y, i) => `<div class="tp-oy"><div class="hm-l">${y}</div><div class="tp-on">${DHQ.rankText(o[i])}${DHQ.incomplete(o[i].missing)}${DHQ.baseTag(o[i])}</div><div class="hm-s"><b>${o[i].total.toFixed(1)}</b> pts/wk · league median ${ol.med[i].toFixed(1)}</div>${DHQ.missNote(o[i])}${DHQ.baseNote(o[i])}</div>`).join('')}</div>
      <p class="note">Ranks place every team among all 12 totals. A total that leaves out a rookie with no forecast is marked incomplete; a rookie can only add points, so it reads "#N or better".</p></section>`;
  }

  function trades(C, t) {
    const W = window.WEEK; const all = W ? Object.values(W.tx || {}).flat().filter(x => x.t === 'trade' && x.r.includes(t.rid)).sort((a, b) => b.ts - a.ts) : [];
    const pickNow = p => { const k = C.picks.find(q => q.y === +p[0] && q.rd === p[1] && q.orig === p[2]); return k ? DHQ.pick(k, 'market') : null; };
    const pickLab = p => `${p[0]} ${ORD[p[1]] || 'round ' + p[1]}${p[2] !== p[3] ? ` (${esc((C.byRid[p[2]] || {}).name || '?')}'s)` : ''}`;
    const card = x => {
      const other = x.r.find(r => r !== t.rid);
      const got = Object.keys(x.a).filter(id => x.a[id] === t.rid), gave = Object.keys(x.a).filter(id => x.a[id] !== t.rid);
      const pg = (x.p || []).filter(p => p[4] === t.rid), pv = (x.p || []).filter(p => p[3] === t.rid);
      const side = (ids, ps) => [...ids.map(id => `${pl(id)} <span class="note">${f1(mv(C, id))}</span>`), ...ps.map(p => `${pickLab(p)} <span class="note">${f1(pickNow(p))}</span>`)].join(', ') || '<span class="note">nothing</span>';
      const sum = (ids, ps) => ids.reduce((s, id) => s + mv(C, id), 0) + ps.reduce((s, p) => s + (pickNow(p) || 0), 0);
      const a = sum(got, pg), b = sum(gave, pv);
      return `<li><div class="tp-th"><b>With ${HOME.tlink(C, other)}</b><span class="note">${new Date(x.ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span></div>
        <div><span class="tp-g">Got</span> ${side(got, pg)}</div><div><span class="tp-v">Gave</span> ${side(gave, pv)}</div>
        <div class="note">Market value today: got ${f1(a)}, gave ${f1(b)} (${a >= b ? '+' : '−'}${f1(Math.abs(a - b))}). Players and picks no longer on either roster count at today's price; 2026 picks already used count as 0.</div></li>`;
    };
    return `<section class="hm-card"><h2>Trades this season</h2>${all.length ? `<ul class="tp-tr">${all.map(card).join('')}</ul>` : '<p class="note">No completed trades this season.</p>'}<p class="note">From Sleeper (read-only), through the morning sync.</p></section>`;
  }

  function movers(C, t) {
    const xs = t.players.filter(id => POS4.includes(pp(id)) && pr(id) && pr(id)[8] != null && mv(C, id) >= 1).map(id => ({ id, tr: pr(id)[8] }));
    const up = xs.filter(x => x.tr > 0).sort((a, b) => b.tr - a.tr).slice(0, 5), dn = xs.filter(x => x.tr < 0).sort((a, b) => a.tr - b.tr).slice(0, 5);
    const li = x => `<li><span>${ptag(pp(x.id))} ${pl(x.id)}</span><span class="note">${f1(mv(C, x.id))}</span><b class="${x.tr > 0 ? 'up' : 'dn'}">${x.tr > 0 ? '▲' : '▼'}${Math.abs(x.tr)}%</b></li>`;
    return `<section class="hm-card"><h2>Value risers and fallers</h2><div class="tp-mv"><div><h4 class="up">Rising</h4>${up.length ? `<ul>${up.map(li).join('')}</ul>` : '<p class="note">None.</p>'}</div><div><h4 class="dn">Falling</h4>${dn.length ? `<ul>${dn.map(li).join('')}</ul>` : '<p class="note">None.</p>'}</div></div>
      <p class="note">Change in FantasyPros dynasty value over 4 weeks (updates weekly). Players worth at least 1 at market value.</p></section>`;
  }

  function vTeam(C) {
    if (!C) return '';
    const hashed = /^#team\//.test(location.hash || '');   /* an address that names no team must say so, not show another team */
    const rid = hashed ? ridFromHash(C) : (T.rid ?? S.meRid), t = rid == null ? null : C.byRid[rid];
    if (!t) return `<section class="hm-card"><h2>Team not found</h2><p class="note">No team in this league matches “${esc((location.hash || '').replace('#team/', ''))}”. Pick one from Home's power rankings.</p><button class="g" data-go="home">Home</button></section>`;
    T.rid = rid;
    return `<div class="tp">${header(C, t)}
      <section class="hm-card"><h2>Strengths and weaknesses</h2><p class="note">The same measures as Home's power rankings, all at market value ${DHQ.heurPill(HOME.RULE)}</p>${HOME.paneHTML(C, rid, false)}</section>
      <div class="tp-grid">${lineupAndDepth(C, t)}${picks(C, t)}${outlook(C, t)}${trades(C, t)}${movers(C, t)}</div></div>`;
  }

  /* ---------- routing: #team/<name> opens the page; leaving the page clears the address ---------- */
  function route() {
    const C = (typeof compute === 'function') ? compute() : null;
    if (/^#team\//.test(location.hash || '')) { T.rid = ridFromHash(C); if (tab !== 'tm') tab = 'tm'; render(); scrollTo(0, 0); }
    else if (tab === 'tm') { tab = 'home'; render(); }
  }
  window.addEventListener('hashchange', route);
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-team]'); if (!a) return;
    e.preventDefault(); const C = compute(), t = C && C.byRid[+a.dataset.team]; if (!t) return;
    const m = document.getElementById('modal'); if (m) m.classList.remove('on');
    T.rid = t.rid; const h = '#team/' + slug(t);
    if (location.hash !== h) location.hash = h; else { tab = 'tm'; render(); scrollTo(0, 0); }
  });
  document.addEventListener('change', e => { if (e.target && e.target.id === 'tp-sel') { const C = compute(), t = C.byRid[+e.target.value]; if (t) location.hash = '#team/' + slug(t); } });
  document.addEventListener('click', e => {
    const b = e.target.closest('#tp-share'); if (!b) return;
    const msg = document.getElementById('tp-msg'), url = b.dataset.url;
    const done = ok => { if (msg) msg.textContent = ok ? 'Link copied' : url; };
    try { navigator.clipboard.writeText(url).then(() => done(true), () => done(false)); } catch (err) { done(false); }
  });
  /* leaving a team page (any tab button) drops the #team address so a later reload opens the tab you are on */
  const prevAfter = window.HQ2after;
  window.HQ2after = function (C) { if (prevAfter) prevAfter(C);
    try { if (tab !== 'tm' && /^#team\//.test(location.hash || '')) history.replaceState(null, '', location.pathname + location.search); } catch (e) { } };

  const st = document.createElement('style'); st.textContent = `
.tp-head .hm-ks{grid-template-columns:repeat(3,minmax(0,1fr))}
.tp-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:14px}.tp-pick{display:flex;gap:6px;align-items:center}.tp-pick select{max-width:240px}
.tp-name{font-size:34px!important}
.tp-wv{font:800 30px/1.1 var(--disp);margin:8px 0 6px}.tp-wv .hm-win{font-weight:800}
.tp>.hm-card{margin-bottom:16px}
.tp-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:start}
.tp-t td,.tp-t th{padding:6px 6px}.tp-t td:nth-child(2){white-space:normal}.tp-tot td{border-top:1px solid var(--line)}
.tp-depth{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.tp-picks .far-alt{grid-column:1/-1;font-size:11.5px;margin-top:-2px}
.miss-note{font-size:11.5px;margin-top:3px;overflow-wrap:anywhere}.tp-on .orb{font-size:.42em;font-weight:700;letter-spacing:0;white-space:nowrap}.tp-on .pill{display:inline-block;white-space:nowrap;font:600 10.5px Inter,system-ui;text-shadow:none;vertical-align:middle;margin-left:4px}
.tp-pos h4,.tp-picks h4,.tp-mv h4{margin:0 0 6px;font:700 16px var(--disp)}
.tp-pos ol,.tp-picks ul,.tp-mv ul,.tp-tr{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}
.tp-pos li,.tp-picks li,.tp-mv li{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:8px;align-items:center;padding:6px 8px;border-radius:8px;background:rgba(22,33,58,.5);font-size:13px}
.tp-picks li{grid-template-columns:minmax(0,1fr) auto}
.tp-pos li.st{box-shadow:inset 3px 0 0 var(--acc)}.tp-pos li b,.tp-picks li b,.tp-mv li b{font:700 16px var(--disp);font-variant-numeric:tabular-nums;text-align:right;min-width:38px}
.tp-s{font-size:10.5px;color:var(--acc);font-weight:600;margin-left:2px}
.tp-picks{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.tp-ol{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.tp-oy{border-left:2px solid rgba(168,139,255,.55);padding-left:12px}
.tp-on{font:800 40px/1 var(--disp);color:#D9CCFF;text-shadow:0 0 22px rgba(168,139,255,.45);margin:4px 0}.tp-on .note{font:600 14px Inter,system-ui;text-shadow:none}
.tp-tr li{padding:10px 12px;border-radius:10px;background:rgba(22,33,58,.5);display:flex;flex-direction:column;gap:4px;font-size:13px}.tp-th{display:flex;justify-content:space-between;gap:8px}
.tp-g,.tp-v{display:inline-block;min-width:40px;font-weight:700}.tp-g{color:var(--acc)}.tp-v{color:var(--warn)}
.tp-mv{display:grid;grid-template-columns:1fr 1fr;gap:12px}.tp-mv .up{color:var(--acc)}.tp-mv .dn{color:var(--bad)}
@media(max-width:980px){.tp-grid{grid-template-columns:1fr}}
@media(max-width:760px){.tp-head .hm-ks{grid-template-columns:1fr 1fr}.tp-win{grid-column:1/-1}.tp-name{font-size:28px!important}.tp-depth,.tp-mv{grid-template-columns:1fr}.tp-picks{grid-template-columns:1fr}.tp-ol{grid-template-columns:repeat(3,minmax(0,1fr))}.tp-on{font-size:30px}.tp-pick select{max-width:170px}}
`; document.head.appendChild(st);

  window.HQ2V = window.HQ2V || {};
  window.HQ2V.tm = C => { try { return vTeam(C); } catch (e) { console.log('team page', e); return `<div class="card">This team page could not be drawn: ${esc(e.message)}</div>`; } };
  window.TEAMPG.view = vTeam; window.TEAMPG.ridFromHash = ridFromHash;
  /* a shared link (#team/...) opened directly: show that page now */
  try { if (/^#team\//.test(location.hash || '')) { tab = 'tm'; render(); } } catch (e) { console.log('team page first render', e); }
})();

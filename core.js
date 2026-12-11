/* Dynasty HQ core: the ONE place values, lineups, deadline status and labels are calculated.
   Every tab calls these, so the same asset under the same settings and data timestamp shows the same number everywhere.
   Loaded before the main script. Pure functions of (C = compute() result, settings M, saved state S). */
(function () {
  const D = window.DHQ = {};
  /* ---- value measures ---------------------------------------------------------------------------------------
     MARKET  : neutral price, identical for every team. Player = FantasyPros/KTC blend (mvB). Pick = market price for its
               projected slot (current year) or round (later years). No age tilt, pick boost, position weights or adjustments.
     PERSONAL: Joe's dials applied to the market price: × age tilt × position weight × (1 + your adjustment %);
               picks × pick boost, and 1st-round current-year picks blended with the prospect expected at that slot.  */
  D.MEASURES = {
    market: { label: 'Market value', short: 'Market', note: 'neutral price, same formula for every team' },
    personal: { label: 'Your value', short: 'Yours', note: 'market × your settings (age tilt, position weights, pick boost, adjustments)' }
  };
  D.player = (C, id, measure) => measure === 'personal' ? (C.vals[id] || 0) : (C.mkt[id] != null ? C.mkt[id] : (window.DATA && DATA.players[id] && typeof mvB === 'function' ? mvB(DATA.players[id]) : 0));
  D.pick = (pk, measure) => measure === 'personal' ? (pk.v || 0) : (pk.mkt || 0);
  /* ---------- faces and logos (Joe, Dec 7, 2026): loaded straight from Sleeper's / ESPN's image servers (nothing copied here);
     a picture that does not load is removed and the initials badge underneath shows. ---------- */
  D.IMG = { nfl: id => `https://sleepercdn.com/content/nfl/players/thumb/${id}.jpg`, nflTeam: t => `https://sleepercdn.com/images/team_logos/nfl/${String(t).toLowerCase()}.png`,
    cfb: id => `https://a.espncdn.com/i/headshots/college-football/players/full/${id}.png`, cfbTeam: id => `https://a.espncdn.com/i/teamlogos/ncaa/500/${id}.png` };
  const ini = n => String(n || '?').replace(/\b(Jr|Sr|II|III|IV)\.?$/i, '').split(/\s+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  D.face = (url, name, size, badge) => `<span class="av av-${size || 's'}" aria-hidden="true"><b data-i="${q(ini(name))}"></b>${url ? `<img class="avi" src="${q(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}${badge ? `<img class="avb" src="${q(badge)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}</span>`;
  D.logo = (url, size) => url ? `<img class="lg lg-${size || 's'}" src="${q(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '';
  D.nflFace = (id, size) => { const r = window.DATA && DATA.players[id]; const t = r && r[2] && r[2] !== 'FA' ? r[2] : null;
    return /^[A-Z]{2,3}$/.test(id) ? D.logo(D.IMG.nflTeam(id), size) : D.face(D.IMG.nfl(id), r ? r[0] : id, size, t ? D.IMG.nflTeam(t) : null); };
  D.cfbId = school => ((window.FACES || {}).cfb || {})[school];
  D.proFace = (name, size) => { const f = ((window.FACES || {}).pros || {})[name] || {}; return D.face(f.e ? D.IMG.cfb(f.e) : null, name, size, f.s ? D.IMG.cfbTeam(f.s) : null); };
  if (typeof document !== 'undefined') {
    document.addEventListener('error', ev => { const t = ev.target; if (t && t.tagName === 'IMG' && t.matches('.avi,.avb,.lg')) t.remove(); }, true);
    try { const st = document.createElement('style'); st.textContent = `.av{position:relative;display:inline-flex;align-items:center;justify-content:center;flex:none;border-radius:50%;background:var(--panel2,#1c2430);border:1px solid var(--line,#283241);vertical-align:middle;overflow:visible}
.av b{font:800 9px Inter,system-ui;color:var(--mute,#8b98a9)}.av b::before{content:attr(data-i)}.av .avi{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:50%;background:var(--panel2,#1c2430)}
.av .avb{position:absolute;right:-3px;bottom:-3px;width:42%;height:42%;object-fit:contain;background:var(--panel,#151b24);border-radius:50%;padding:1px}
.av-s{width:24px;height:24px;margin-right:6px}.av-m{width:34px;height:34px;margin-right:8px}.av-m b{font-size:11px}.av-l{width:64px;height:64px}.av-l b{font-size:20px}
.lg{vertical-align:middle;object-fit:contain}.lg-s{width:18px;height:18px;margin-right:4px}.lg-m{width:24px;height:24px;margin-right:6px}`; document.head.appendChild(st); } catch (e) { }
  }
  /* One simulated draft-day rank for a prospect (both draft simulators). Log-normal with the same average and spread as the consensus:
     a rank can never fall below zero, so a prospect only a few lists rank (average #53, spread 37) is no longer drawn at #1.
     Before Dec 7, 2026 this was mu + sd × z, which put such long shots at the 1.01 in about 7% of drafts each. z = a standard normal draw. */
  D.rankDraw = (mu, sd, z) => { if (!(mu > 0) || !(sd > 0)) return mu; const s2 = Math.log(1 + (sd * sd) / (mu * mu)); return Math.exp(Math.log(mu) - s2 / 2 + Math.sqrt(s2) * z); };
  D.team = (C, rid, measure) => { const t = C.byRid[rid]; if (!t) return null;
    return measure === 'personal' ? { pl: t.pv, pk: t.kv, tv: t.tv, rank: t.vrank } : { pl: t.mpv, pk: t.mkv, tv: t.mtv, rank: t.mrank }; };
  D.rankBy = (C, measure, part) => { const k = part || 'tv'; return [...C.teams].sort((a, b) => D.team(C, b.rid, measure)[k] - D.team(C, a.rid, measure)[k]); };

  /* ---- lineup: best legal lineup from the league's real starting slots ---- */
  D.slots = () => { const rp = (window.LEAGUE && LEAGUE.roster_positions) || ['QB', 'RB', 'RB', 'WR', 'WR', 'TE', 'FLEX', 'FLEX'];
    return rp.filter(s => ['QB', 'RB', 'WR', 'TE', 'FLEX', 'SUPER_FLEX', 'REC_FLEX', 'WRRB_FLEX'].includes(s)); };
  const ELIG = { FLEX: ['RB', 'WR', 'TE'], SUPER_FLEX: ['QB', 'RB', 'WR', 'TE'], REC_FLEX: ['WR', 'TE'], WRRB_FLEX: ['RB', 'WR'] };
  D.slotOk = (s, p) => ELIG[s] ? ELIG[s].includes(p) : s === p;
  /* pool = [{k, pos, pts, ...}]. Fixed slots are filled before flex slots, highest points first, so the result is legal and optimal. */
  D.lineup = (pool, manual) => { const SL = D.slots(); const order = SL.map((s, i) => [s, i]).sort((a, b) => (ELIG[a[0]] ? 1 : 0) - (ELIG[b[0]] ? 1 : 0));
    const pl = [...pool].sort((a, b) => b.pts - a.pts || String(a.k).localeCompare(String(b.k))); const used = new Set(); const out = new Array(SL.length);
    for (const [s, i] of order) { let x = null;
      if (manual && manual[i]) x = pl.find(p => p.k === manual[i] && !used.has(p.k) && D.slotOk(s, p.pos));
      if (!x && !(manual && manual[i] === '-')) x = pl.find(p => !used.has(p.k) && D.slotOk(s, p.pos));
      if (x) used.add(x.k); out[i] = { s, slot: s, p: x || null }; }
    return { out, lineup: out, total: out.reduce((t, x) => t + (x.p ? x.p.pts : 0), 0), legal: out.every(x => !x.p || D.slotOk(x.s, x.p.pos)) }; };

  /* ---- trade deadline from league settings + current NFL week (read-only Sleeper data in league.js) ---- */
  D.deadline = () => { const L = window.LEAGUE || {}; const st = L.settings || {}; const ns = L.state || {};
    const asof = L.ts ? new Date(L.ts) : null; const when = asof ? ` (Sleeper data as of ${asof.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })})` : '';
    if (st.disable_trades) return { open: false, known: true, text: 'Trading is turned off in this league\'s settings' + when + '.' };
    const dl = st.trade_deadline, wk = ns.leg != null ? ns.leg : st.leg;
    if (L.status && L.status !== 'in_season') return { open: true, known: true, text: `League status is "${L.status}": trades are open (no in-season deadline applies)${when}.` };
    if (dl == null || wk == null) return { open: null, known: false, text: 'Trade-deadline status unknown: league settings or the current week weren\'t in the last sync. Check Sleeper before acting.' };
    if (dl >= 18 || dl === 99) return { open: true, known: true, text: `No trade deadline set (week ${dl})${when}.` };
    if (wk <= dl) return { open: true, known: true, week: wk, dl, text: `Trades are OPEN. Deadline is week ${dl}; Sleeper is in week ${wk}, so trades close when week ${dl} processes (Sleeper moves to week ${dl + 1})${when}.` };
    return { open: false, known: true, week: wk, dl, text: `The trade deadline (week ${dl}) has passed: Sleeper is in week ${wk}. Trades reopen after the season${when}.` }; };

  /* ---- what is tested vs heuristic: shown wherever these drive a number ---- */
  D.HEURISTICS = [
    ['Players to investigate', 'Young (24.5 or under), dynasty top-130 players on other teams, ordered by your value with bumps for a contending owner, a 10%+ value dip and low rest-of-season rank. Not backtested; uses no breakout, opportunity or value-driver output.'],
    ['Roster calls (Cornerstone / Core / Sell high / Sell / Hold / Depth)', 'Rules of thumb on age, dynasty rank and this-season vs dynasty rank. Not backtested. A month\'s value change no longer triggers Sell high / Sell (it failed the Dec 3, 2026 mispricing test).'],
    ['Sell window ("Sell by")', 'First season the projection drops 10%+ off its peak or comps\' starter share falls under 50%. Uses tested projections, but the rule itself is not backtested.'],
    ['Pick boost (× pickBoost)', 'Your rebuilding preference: every pick × your setting. Personal value only; never in market value or team rankings.'],
    ['Prospect anchor on 2027 1sts', '1.01 = 80% player / 20% slot, 1.02–1.06 50/50, 1.07–1.12 30% player. Judgment, not fit to data. Personal value only.'],
    ['Age tilt', 'Each year under the position\'s peak age adds tilt × 5%. Your setting. Personal value only.'],
    ['Trade fairness bands', 'Trade Lab calls a deal "fair" within 7%; the offseason planner looks for packages within 10%. Judgment, not tested against accepted trades.'],
    ['Future-value retention', '×1.04 per year before peak, ×0.90 to the cliff age, ×0.70 after. Rule of thumb used for the 2027 lineup values in the old projection screen.'],
    ['Draft simulator behavior', 'Best of the top 6 left, need bump 2.5 × need, taste noise 0.5. Set by judgment: rookie drafts in this league have no history to calibrate against.'],
    ['Rookie-season nudge for top prospects', 'The 2027 rookie-season "projected average" for a top-12 dynasty-consensus prospect is set above the median of past players drafted near his pick (up to the 75th percentile). It uses market rank and is not tested.'],
    ['Board rank as draft slot', 'Prospect numbers that depend on draft capital (rookie-season PPG, weekly profile, slot-matched twins, prospect value) use his NFL big-board rank as if it were his draft pick. A board ranks players; it is not a draft forecast, and this stand-in has not been tested against actual drafts.'],
    ['Team mode (Contender / Middle / Rebuilder)', 'Standings rank and market-value rank both in the top half = Contender, both in the bottom half = Rebuilder, otherwise Middle. Describes the roster; says nothing tested about how a manager responds to offers.'],
    ['Offseason planner ranking (quick screen)', 'Your lineup change 2027 × 0.3 + 2028 × 0.45 + 2029 × 0.25 (full availability, no roster limits), +1.5 when their 2027 lineup drops by 1 point or less. Judgment weights, not tested. The shared hold-vs-trade check is shown beside it and does not re-rank.'],
    ['Future-pick scenarios', 'A 2028-29 pick is stood in for by past rookies at comparable rookie-draft slots (2021-2025 classes, FantasyPros rookie-ranking order as the slot stand-in), early = 1-4, middle = 5-8, late = 9-12 of the round. Helps / hurts needs both assumptions beyond ±0.5 and at least 60% of matched scenarios. Base rates, not a tested forecast.'],
    ['Far-pick discount best guess (0-5%)', 'A 2029 pick (a year the market does not list) is officially the latest listed year x 0.85. Next to it the page shows the price at 0-5% a year off, because newer trades (2024+) fit that better; older trades did not confirm it after the Holm correction, so it is a best guess, never used in totals or verdicts.'],
    ['College-twin ceiling nudge', 'The "realistic prime ceiling" percentile rises from 75th to as high as 90th for top-12 dynasty-consensus prospects. Uses market rank; not tested.']
  ];
  /* ---- evidence tier of one projection (position, season index 0 = 2027): what the rolling test can actually vouch for ----
     selected  = a method was CHOSEN on development seasons (Holm-corrected) and scored once on the final seasons
     baseline  = too few development rows to choose: the market baseline was KEPT and only its final-period error is known
     untested  = beyond the tested horizons (carried forward on the aging curve)
     'Tested' never means accurate: the scorecard (docs/FORECAST_SCORECARD.md) shows each tier's actual error. */
  D.evTier = (id, i) => { const m = (window.MODEL && MODEL.players[id]) || {}; if (!m.tt || m.tt[i] !== 1) return 'untested';
    const pos = ((window.DATA && DATA.players[id]) || [])[1], ER = ((MODEL.meta || {}).eval || {}).report || {}, row = (ER[pos] || {})[String(i)];
    return row && row.n_dev > 0 && !row.note ? 'selected' : 'baseline'; };
  D.EVTIER = { selected: 'method selected on development seasons, then tested', baseline: 'market baseline kept (too little development data to select; final-period error known)', untested: 'not tested (carried forward on the aging curve)' };
  D.heurPill = (t) => `<span class="pill heur" title="${t ? String(t).replace(/"/g, '&quot;') : 'Rule of thumb: not backtested'}">heuristic</span>`;

  /* ---- labels: what kind of number this is (Phase 0) ----
     market     = what others say or pay (rankings, mocks, ADP, prices, NFL big board). Never called a forecast.
     forecast   = model output that beat a simple baseline in a rolling, chronological test
     base rate  = what actually happened historically in a defined group, without fitting
     assumption = simulator or rule-of-thumb output, not validated
     missing    = data we don't have; shown instead of a guess */
  const q = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  D.LABELS = { market: 'what others say or pay; not a forecast', forecast: 'tested on seasons it never saw', 'base rate': 'what happened historically; not fitted',
    assumption: 'simulator or rule of thumb; not validated', missing: 'data we do not have',
    exploratory: 'looked at after the main test failed; not independently validated' };
  D.tag = (kind, tip) => `<span class="pill lbl lbl-${kind.replace(' ', '')}" title="${q(tip || D.LABELS[kind] || '')}">${q(kind)}</span>`;
  D.missing = (what, why) => `<span class="pill lbl lbl-missing" title="${q(why || 'Not available in our data')}">missing: ${q(what)}</span>`;
  /* projected lineups: a rookie with no forecast is LEFT OUT of the total (never counted as 0 points); the total and rank are then incomplete */
  D.incomplete = (miss) => !miss || !miss.length ? '' : `<span class="pill lbl lbl-missing" title="${q('Total leaves out ' + miss.map(m => m.n + (m.code ? ' (' + m.code + ')' : '')).join(', ') + ': ' + (miss.some(m => m.nf) ? 'no forecast (the model covers only players FantasyPros values)' : 'no rookie forecast (no NFL big-board rank)') + '. The rank compares an incomplete total.')}">incomplete</span>`;
  /* rank ONLY complete totals: an incomplete total (a rookie left out for lack of a forecast) is not comparable, so it gets no rank */
  D.rankComplete = (entries, get, set) => { const done = entries.filter(e => !(get(e).missing || []).length).sort((a, b) => get(b).total - get(a).total);
    done.forEach((e, k) => set(e, k + 1)); entries.filter(e => (get(e).missing || []).length).forEach(e => set(e, null)); return done.length; };
  /* one rank for EVERY team (Joe's decision, Dec 6, 2026): position among all 12 totals. An incomplete total only leaves a rookie OUT, and a rookie
     can only add points, so its rank is a floor: "#N or better". o.rank (complete totals only) is kept for the median and the back-test card. */
  D.rankAll = (entries, get) => { entries.forEach(e => { const o = get(e); o.rk = 1 + entries.filter(x => get(x).total > o.total).length; o.floor = !!(o.missing || []).length; }); };
  /* a projected rookie with no forecast of his own (no NFL big-board rank): base rate = median year-1 PPG of past rookies taken in the same
     rookie-draft round at the same position (rookie_hist.js, 2021-25 classes, players who played; whole round if fewer than 8). Labelled base rate. */
  D.rookieBase = (code, pos) => { const H = window.RHIST; if (!H || !code) return null; const rd = parseInt(code, 10); if (!rd) return null;
    const inRd = H.rows.filter(x => Math.ceil(x[1] / 12) === rd && x[4] && x[4][0] > 0); let use = inRd.filter(x => x[2] === pos), by = pos;
    if (use.length < 8) { use = inRd; by = 'all positions'; } if (!use.length) return null;
    const v = use.map(x => x[4][1]).sort((a, b) => a - b), n = v.length, med = n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
    return { ppg: Math.round(med * 10) / 10, n, rd, by, classes: H.meta.classes }; };
  D.baseText = (b) => b.map(r => `${r.n} (${r.code}) at ${r.br.ppg.toFixed(1)} PPG`).join(', ');
  D.baseTag = (o) => o && o.based && o.based.length ? ' ' + D.tag('base rate', 'No forecast of his own (no NFL big-board rank), so the total counts ' + o.based.map(r => `${r.n} (${r.code}) at ${r.br.ppg.toFixed(1)} PPG, the median year-1 average of ${r.br.n} past round-${r.br.rd} rookie ${r.br.by === 'all positions' ? 'picks' : r.br.by + 's'} who played (${r.br.classes[0]}-${String(r.br.classes[r.br.classes.length - 1]).slice(2)} classes)`).join('; ') + '. What happened historically, not a forecast of him.') : '';
  D.baseNote = (o) => o && o.based && o.based.length ? `<div class="note miss-note">Counts ${q(D.baseText(o.based))}: typical year 1 for that round and position (base rate, no forecast of his own)</div>` : '';
  D.missText = (miss) => (miss || []).map(m => m.n + (m.code ? ' (' + m.code + ')' : '') + (m.nf ? ' (no forecast)' : '')).join(', ');
  D.rankText = (o) => o.rk == null ? (o.rank != null ? `#${o.rank}` : '–') : o.floor
    ? `<span title="${q('Counts every player with a forecast; leaves out ' + D.missText(o.missing) + ' (no forecast yet). A player left out can only add points, so the real rank is this or higher. Other incomplete teams can also move up.')}">#${o.rk}<small class="orb"> or better</small></span>`
    : `#${o.rk}`;
  D.missNote = (o) => o && o.floor ? `<div class="note miss-note">Leaves out ${q(D.missText(o.missing))}: no forecast yet</div>` : '';
  /* 2029 picks (a year the market does not list): official price = latest listed year x 0.85 (kept by the Dec 6, 2026 test's rules). Newer trades (2024+)
     fit 0-5% better (docs/PICK_DISCOUNT_TEST.md, descriptive, not confirmed): shown next to the pick as a labelled best guess, never in totals or verdicts. */
  D.isFarPick = (pk) => !!(pk && window.DATA && DATA.picks && !Object.keys(DATA.picks).some(k => k.startsWith(pk.y + ' ')));
  D.farAlt = (pk, measure) => { if (!D.isFarPick(pk)) return null; const v = D.pick(pk, measure || 'market'); if (!v) return null; return { lo: v / 0.85 * 0.95, hi: v / 0.85 }; };
  D.FAR_TIP = 'Best guess, not proven. Official values and verdicts use 15% a year off for picks in a year the market does not list. In newer trades (2024 and later) managers discounted these picks less, 0-5%; older trades could not confirm it (docs/PICK_DISCOUNT_TEST.md).';
  D.farAltHTML = (pk, measure) => { const a = D.farAlt(pk, measure); return a ? `<span class="far-alt note">at 0–5%: ${a.lo.toFixed(1)}–${a.hi.toFixed(1)}, best guess, not proven ${D.heurPill(D.FAR_TIP)}</span>` : ''; };
  D.FAR_NOTE = 'Newer trades suggest managers discount these picks less (0–5% a year instead of 15%): the small "at 0–5%" figure shows that price. Best guess, not proven; every total and verdict still uses 15%.';
  D.coverage = (lists) => { let w = 0, wo = 0, wb = 0; lists.forEach(l => { w += l.with || 0; wo += (l.missing || []).length; wb += (l.based || []).length; }); const all = w + wo + wb;
    return { with: w, without: wo, based: wb, text: `Rookie forecast coverage: ${w} of ${all} projected rookies have a forecast${wb ? `; ${wb} without one count at the base rate of their rookie round and position` : ''}${wo ? `; ${wo} without either are left out of their team's total (marked incomplete), not counted as 0` : ''}.` }; };
  /* where a prospect's projected NFL pick comes from (model.js pros[n].psrc). Never inferred from dynasty rank. */
  D.pickInfo = (n) => { const m = (window.MODEL && MODEL.pros && MODEL.pros[n]) || {}; const s = m.psrc;
    if (!s) return { pick: m.pick || null, known: !!m.pick, text: m.pick ? `projected NFL pick ≈ #${m.pick}` : 'no projected NFL pick', legacy: true };
    if (s.src === 'board_rank_proxy' || s.src === 'board') { const br = s.board_rank != null ? s.board_rank : s.rank;
      return { pick: br, rank: br, known: true, text: `NFL big-board rank #${br} (pull of ${s.date}). There is no projected NFL pick: that rank is used as a stand-in for draft position, an unvalidated assumption` }; }
    const last = s.last_ranked ? `; last captured at #${s.last_ranked[1]} on ${s.last_ranked[0]}` : '';
    return { pick: null, rank: null, known: false, text: `no NFL big-board rank: ${s.reason} (that pull was copied to #${s.captured_to})${last}. Slot-based numbers are left out rather than guessed from his dynasty rank.` }; };
  /* two separate facts: the board RANK (market) and the stand-in DRAFT SLOT (assumption) */
  D.pickLine = (n) => { const i = D.pickInfo(n); const s = ((window.MODEL && MODEL.pros && MODEL.pros[n]) || {}).psrc || {};
    if (!i.known) return `${D.missing('NFL big-board rank')} <span class="note">${q(i.text)}</span>`;
    return `<span class="note">NFL big-board rank <b>#${i.rank}</b> (pull of ${q(s.date || '')})</span>${D.tag('market', 'A big board ranks prospects for the NFL draft; it is not a draft forecast')} · <span class="note">Projected NFL selection: <b>not forecast</b>. The board rank stands in for his draft slot</span>${D.tag('assumption', 'Board rank used as draft position: not tested against actual draft results')}`; };

  /* ---- backup: export / import everything you saved (works on any device, phone included) ---- */
  D.exportState = () => { const keep = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('dynhq')) keep[k] = localStorage.getItem(k); } } catch (e) { }
    return JSON.stringify({ kind: 'dynasty-hq-backup', v: 1, at: new Date().toISOString(), S: { meRid: S.meRid, mePicked: S.mePicked, adj: S.adj, mock: S.mock, plan: S.plan, watch: S.watch, lineup: S.lineup }, M, local: keep }, null, 1); };
  D.importState = (txt) => { const o = JSON.parse(txt); if (!o || o.kind !== 'dynasty-hq-backup') throw new Error('Not a Dynasty HQ backup file');
    const s = o.S || {}; ['meRid', 'mePicked', 'adj', 'mock', 'plan', 'watch', 'lineup'].forEach(k => { if (s[k] !== undefined) S[k] = s[k]; });
    if (o.M) Object.assign(M, o.M); try { Object.entries(o.local || {}).forEach(([k, v]) => { if (k !== 'dynhq_v2') localStorage.setItem(k, v); }); } catch (e) { }
    return true; };
})();
/* small styles for the new labels */
(function(){try{const st=document.createElement('style');st.textContent='.pill.heur{background:transparent;border:1px dashed var(--warn,#ffb547);color:var(--warn,#ffb547);font-size:10px;padding:0 5px;margin-left:4px;cursor:help}.chip a{color:var(--mute,#999);text-decoration:none;margin-left:4px}.chip a:hover{color:var(--bad,#f66)}.pill.lbl{font-size:10px;padding:0 5px;margin-left:4px;cursor:help;font-weight:700}.lbl-market{background:#202a38;color:var(--acc2,#5aa9ff)}.lbl-forecast{background:#173326;color:var(--acc,#3ddc97)}.lbl-baserate{background:#2a2433;color:#c9a7ff}.lbl-assumption{background:#2c2a1c;color:var(--warn,#ffb547)}.lbl-exploratory{background:transparent;border:1px dashed #c9a7ff;color:#c9a7ff}.lbl-missing{background:transparent;border:1px dashed var(--bad,#f66);color:var(--bad,#f66)}';document.head.appendChild(st);}catch(e){}})();

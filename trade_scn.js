/* Trade Lab: hold vs trade (Phase 7). Three things kept SEPARATE, never blended into one score:
     1. Market price   : what each side gives and gets (market and Your value). Each pick counted ONCE, at its pick price.
     2. Lineup impact  : change in each team's weekly starting-lineup points under BOTH assumptions (same rule for both):
                         full availability (deterministic) and availability-adjusted (paired simulations, SCN.compare).
                         Current-year picks enter the lineup only as their projected rookie. A future pick (2028, 2029) whose rookie
                         would play inside 2027-29 makes those seasons PARTIAL: no lineup verdict is given for them (no
                         pick-contribution scenario is modelled).
     3. Uncertainty    : Monte Carlo calculation error (simulation noise only) kept apart from scenario spread (conditional on the
                         model's assumptions) and from real forecast error (not quantified for this comparison; scale from testing).
   Roster rules: Sleeper league settings (league.js if it carries them, else league_rules.js: the authoritative settings pull, dated).
   taxi_years is read as "first NFL season only" by default (Sleeper doesn't state the meaning); switchable, and trades whose cuts
   depend on that reading are flagged. Cuts are SUGGESTED (lowest projected), shown for review, and can be changed.
   The ±0.5 pts/wk threshold is a practical heuristic, not statistical significance. A lineup gain alone is not a reason to accept. */
(function () {
  if (!window.SCN || !window.OAV) return;
  const TS = window.TSCN = { _cache: {}, _job: null, taxiMode: 'first', cutChoice: {} }, TH = 0.5, NS = 600, CH = 100;
  const L = () => window.LEAGUE || {};
  const proj = (id, i) => ((MODEL.players[id] || {}).tr || [])[i] ? MODEL.players[id].tr[i][0] : 0;
  /* ---------- league rules: authoritative source + interpretation ---------- */
  TS.rules = () => { const st = L().settings || {}, R = window.LRULES;
    if (st.taxi_years != null) return { ...st, src: 'league settings (daily league sync)', verified: true };
    if (R && R.settings && R.settings.taxi_years != null) return { ...st, ...R.settings, src: `${R.source}, pulled ${R.fetched}`, verified: true };
    return { ...st, taxi_years: 1, taxi_allow_vets: 0, src: 'not in league data: assumed', verified: false }; };
  TS.rookieSeason = id => ((window.LRULES || {}).rookie_season || {})[id];
  TS.taxiOK = (id, mode) => { const r = TS.rules(), ty = r.taxi_years ?? 1, maxExp = (mode || TS.taxiMode) === 'first' ? ty - 1 : ty, rs = TS.rookieSeason(id);
    if (rs == null) return null;                                                     // unknown experience
    return (2027 - rs) <= maxExp || (r.taxi_allow_vets ? true : false); };
  /* ---------- ownership + obligations ---------- */
  TS.assetsOf = (C, rid, sel) => { const out = { players: [], picks: [] };
    [...sel].forEach(k => { const pk = C.picks.find(p => p.key === k); if (pk) { if (pk.own == rid) out.picks.push(pk); return; } if (C.owner[k] == rid) out.players.push(k); }); return out; };
  TS.validate = (C, a, b, sel) => { const errs = [];
    [...sel].forEach(k => { const pk = C.picks.find(p => p.key === k), owner = pk ? pk.own : C.owner[k];
      if (owner != a && owner != b) errs.push(`${pk ? pk.code || k : (P(k) || {}).n || k} is owned by neither team`);
      if (pk && pk.obl && pk.obl.status === 'pending') errs.push(`${pk.y} round ${pk.rd} pick carries a pending condition (${pk.obl.condition || 'see Picks'}): shown at market price, left out of lineup impact`); });
    return errs; };
  TS.futurePicks = (C, sel) => [...sel].map(k => C.picks.find(p => p.key === k)).filter(p => p && p.y > C.years[0]);
  TS.partialFrom = (C, sel) => { const f = TS.futurePicks(C, sel).filter(p => p.y <= C.years[0] + 2); return f.length ? Math.min(...f.map(p => p.y)) : null; };
  /* ---------- roster capacity after a trade (taxi by eligibility, IR never for healthy players) ---------- */
  TS.capacity = rid => { const ros = (L().rosters || []).find(r => r.roster_id == rid) || {}, r = TS.rules();
    return { activeMax: (L().roster_positions || []).length, taxiMax: r.taxi_slots || 0, irMax: r.reserve_slots || 0, taxi: (ros.taxi || []).slice(), ir: (ros.reserve || []).slice() }; };
  TS.after = (C, rid, other, sel, mode) => { const mine = TS.assetsOf(C, rid, sel), theirs = TS.assetsOf(C, other, sel), cap = TS.capacity(rid), cur = C.years[0];
    const keep = C.byRid[rid].players.filter(id => !mine.players.includes(id)), inc = theirs.players.slice();
    const rookPicks = C.picks.filter(p => p.y === cur && p.rookie && ((p.own == rid && !mine.picks.includes(p)) || theirs.picks.includes(p)));
    const irKeep = cap.ir.filter(id => keep.includes(id)), healthy = keep.filter(id => !irKeep.includes(id)).concat(inc);
    const elig = healthy.filter(id => TS.taxiOK(id, mode) === true).sort((x, y) => proj(x, 0) - proj(y, 0));   // keep the better players active
    const unknown = healthy.filter(id => TS.taxiOK(id, mode) === null && ['QB', 'RB', 'WR', 'TE'].includes((DATA.players[id] || [])[1]));
    const taxiFromRoster = Math.min(elig.length, cap.taxiMax), taxiForRookies = Math.min(rookPicks.length, cap.taxiMax - taxiFromRoster);
    const activeNeed = healthy.length - taxiFromRoster + (rookPicks.length - taxiForRookies);
    return { keep, inc, out: mine.players, rookPicks, cap, irKeep, activeNeed, over: Math.max(0, activeNeed - cap.activeMax), unknown }; };
  TS.candidates = (C, ids, irIds) => ids.filter(id => !irIds.includes(id) && ['QB', 'RB', 'WR', 'TE'].includes((DATA.players[id] || [])[1]))
    .map(id => ({ id, p: Math.max(proj(id, 0), proj(id, 1), proj(id, 2)), mv: C.mkt[id] || 0 })).sort((x, y) => x.p - y.p || x.mv - y.mv);
  /* cuts for one side: hold cuts are the suggested ones (same on both sides); trade-only cuts are suggested, but the user may pick others */
  TS.cutsFor = (C, rid, other, sel, mode) => { const hA = TS.after(C, rid, other, new Set(), mode), tA = TS.after(C, rid, other, sel, mode);
    const holdPool = TS.candidates(C, hA.keep, hA.irKeep), pool = TS.candidates(C, tA.keep, tA.irKeep), n = Math.max(0, tA.over);
    const suggested = pool.slice(0, n), chosen = [...new Set((TS.cutChoice[rid] || []).filter(id => pool.some(c => c.id === id)))].slice(0, n);
    const userChose = n > 0 && chosen.length === n, final = userChose ? chosen.map(id => pool.find(c => c.id === id)) : suggested;
    /* hold and trade enforce their limits INDEPENDENTLY: hold cuts its own required number (its own suggestions). A selection carries
       over to hold only when it replaces a cut that BOTH options independently required (in both default lists) and the new player is
       on the hold roster too. Cuts required only by the trade never touch hold. */
    const hn = Math.max(0, hA.over), holdDefault = holdPool.slice(0, hn);
    const shared = suggested.filter(c => holdDefault.some(h => h.id === c.id)).map(c => c.id);
    const removedShared = shared.filter(id => !final.some(c => c.id === id)), added = final.map(c => c.id).filter(id => !suggested.some(c => c.id === id) && holdPool.some(h => h.id === id));
    let holdIds = holdDefault.map(h => h.id); const swaps = [];
    removedShared.forEach((sid, k) => { const nid = added[k]; if (nid) { holdIds = holdIds.map(x => x === sid ? nid : x); swaps.push([sid, nid]); } });
    const holdCuts = holdIds.map(id => holdPool.find(h => h.id === id));
    return { holdCuts, tradeCuts: final, suggested, pool, n, hn, shared, swaps, userChose, after: tA, holdAfter: hA }; };
  /* ---------- lineup pools for hold / trade ---------- */
  const keyMap = (C, rid) => { const m = {}; HQ2ol.pools(C, rid, 0).forEach(p => { if (p.rk) { const pk = C.picks.find(x => 'r' + x.code === p.k); if (pk) m[pk.key] = p.k; } else m[p.id] = p.k; }); return m; };
  TS.rosters = (C, a, b, sel, i, avail) => {
    const blocked = new Set([...sel].filter(k => { const pk = C.picks.find(p => p.key === k); return pk && pk.obl && pk.obl.status === 'pending'; }));
    const s2 = new Set([...sel].filter(k => !blocked.has(k)));
    const pa = OAV.pool(C, a, i, { avail: true }), pb = OAV.pool(C, b, i, { avail: true }), ka = keyMap(C, a), kb = keyMap(C, b);
    const outA = new Set([...s2].map(k => ka[k]).filter(Boolean)), outB = new Set([...s2].map(k => kb[k]).filter(Boolean));
    const side = (rid, other, pool, poolO, outMine, outTheirs) => { const cs = TS.cutsFor(C, rid, other, s2), fix = p => avail ? p : { ...p, exit: 0, share: 1 };
      const ch = new Set(cs.holdCuts.map(c => c.id)), ct = new Set(cs.tradeCuts.map(c => c.id));
      return { hold: pool.filter(p => !ch.has(p.id)).map(fix), trade: pool.filter(p => !outMine.has(p.k) && !ct.has(p.id)).concat(poolO.filter(p => outTheirs.has(p.k))).map(fix), cs }; };
    const A = side(a, b, pa, pb, outA, outB), B = side(b, a, pb, pa, outB, outA);
    return { aHold: A.hold, aTrade: A.trade, bHold: B.hold, bTrade: B.trade, A, B, blocked: [...blocked] }; };
  TS.price = (C, a, b, sel) => { const val = (k, m) => { const pk = C.picks.find(p => p.key === k); return pk ? DHQ.pick(pk, m) : DHQ.player(C, k, m); };
    const side = rid => [...sel].filter(k => { const pk = C.picks.find(p => p.key === k); return (pk ? pk.own : C.owner[k]) == rid; });
    const sa = side(a), sb = side(b), sum = (ks, m) => ks.reduce((t, k) => t + (val(k, m) || 0), 0);
    return { aGives: sum(sa, 'market'), bGives: sum(sb, 'market'), aGivesYours: sum(sa, 'personal'), bGivesYours: sum(sb, 'personal') }; };
  const cls = d => d > TH ? 'gain' : d < -TH ? 'loss' : 'negligible';
  TS.change = (f, s) => { const x = cls(f), y = cls(s); if (x === y) return null;
    if ((x === 'gain' && y === 'loss') || (x === 'loss' && y === 'gain')) return { kind: 'reverses', text: `trade vs hold reverses (${x} → ${y})` };
    if (y === 'negligible') return { kind: 'fades', text: `small ${x} becomes negligible` };
    return { kind: 'appears', text: `negligible becomes a ${y}` }; };
  /* change one cut: start from the full current set, swap that slot (if the player is already in another slot, swap them) */
  TS.setCut = (rid, idx, id, cur) => { const a = (cur || []).slice(), j = a.indexOf(id); if (j >= 0 && j !== idx) a[j] = a[idx]; a[idx] = id; TS.cutChoice[rid] = a; const y = scrollY; render(); scrollTo(0, y); };
  TS.setTaxi = m => { TS.taxiMode = m; const y = scrollY; render(); scrollTo(0, y); };
  document.addEventListener('change', e => { const t = e.target; if (!t || !t.dataset) return;
    if (t.dataset.tscut) { const [rid, idx] = t.dataset.tscut.split('|'); TS.setCut(rid, +idx, t.value, (t.dataset.cur || '').split(',').filter(Boolean)); }
    if (t.id === 'tsTaxi') TS.setTaxi(t.value); });
  TS.sig = (C, a, b, sel) => JSON.stringify([a, b, [...sel].sort(), OAV.sig(C), TS.taxiMode, TS.cutChoice, !!(window.FPS && FPS.on), (L().rosters || []).map(r => [r.roster_id, (r.taxi || []).length, (r.reserve || []).length])]);
  /* Trade Lab's own asset keys: players 'p<id>', picks 'k<year>-<round>-<orig>' (index.html assets()); raw ids are accepted too */
  TS.norm = (C, sel) => new Set([...(sel || [])].map(k => { k = String(k);
    if (k[0] === 'p' && (C.owner[k.slice(1)] != null || (DATA.players || {})[k.slice(1)])) return k.slice(1);
    if (k[0] === 'k' && C.picks.some(p => p.key === k.slice(1))) return k.slice(1);
    return k; }));
  /* ---------- one engine, one result cache: Trade Lab's card and the Offseason planner both go through TS.request ----------
     A result is keyed by TS.sig (teams, assets, data version, taxi reading, cut choices, taxi/IR counts), so the same inputs give
     the same numbers wherever they are shown. Jobs run one at a time in ~30 ms slices (the page stays responsive); Trade Lab's
     card jumps the queue; planner jobs are dropped when you leave the planner. */
  TS.hid = s => { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
  TS._res = {}; TS._q = []; TS._wait = {}; TS._sum = {}; TS.stats = { jobs: 0, sims: 0 };
  TS._mkJob = (C, a, b, sel, sig, group) => {
    const R = {}, tasks = [];
    [0, 1, 2].forEach(i => { const full = TS.rosters(C, a, b, sel, i, false), adj = TS.rosters(C, a, b, sel, i, true);
      R[i] = { full: { a: DHQ.lineup(full.aTrade).total - DHQ.lineup(full.aHold).total, b: DHQ.lineup(full.bTrade).total - DHQ.lineup(full.bHold).total }, a: [], b: [], ros: full, adjRos: adj };
      for (let c = 0; c < NS / CH; c++) tasks.push(() => { const s0 = c * CH;
        const ra = SCN.compare({ hold: adj.aHold, trade: adj.aTrade, n: CH, s0, seed: 2027 + i }), rb = SCN.compare({ hold: adj.bHold, trade: adj.bTrade, n: CH, s0, seed: 2027 + i });
        ra.trade.forEach((t, j) => R[i].a.push(t - ra.hold[j])); rb.trade.forEach((t, j) => R[i].b.push(t - rb.hold[j])); }); });
    /* future picks (2028-29) in the trade: matched early / middle / late scenarios from historical rookie classes (futpicks.js) */
    if (window.FPS && FPS.on && TS.partialFrom(C, sel) != null) { R.fut = {}; tasks.push(...FPS.tasks(C, a, b, sel, { 1: { full: R[1].ros, adj: R[1].adjRos }, 2: { full: R[2].ros, adj: R[2].adjRos } }, R.fut)); }
    return { sig, C, a, b, sel, R, tasks, done: 0, group }; };
  TS.request = (C, a, b, sel, o = {}) => {
    sel = TS.norm(C, sel); const sig = TS.sig(C, a, b, sel);
    if (TS._res[sig]) { if (o.done) o.done(TS._res[sig], sig); return sig; }
    if (o.done) (TS._wait[sig] = TS._wait[sig] || []).push(o.done);
    let j = TS._q.find(x => x.sig === sig);
    if (!j) { j = TS._mkJob(C, a, b, sel, sig, o.group || 'lab'); if (o.prio) TS._q.unshift(j); else TS._q.push(j); }
    else if (o.prio) { j.group = 'lab'; TS._q.splice(TS._q.indexOf(j), 1); TS._q.unshift(j); }
    TS._kick(); return sig; };
  TS.dropGroup = g => { TS._q = TS._q.filter(j => { if (j.group !== g) return true; delete TS._wait[j.sig]; return false; }); };
  TS.pending = sig => TS._q.some(j => j.sig === sig);
  TS._kick = () => { if (TS._running) return; TS._running = true; setTimeout(TS._step, 0); };
  TS._step = () => { const j = TS._q[0]; if (!j) { TS._running = false; return; } const t0 = performance.now();
    try { while (j.done < j.tasks.length && performance.now() - t0 < 30) j.tasks[j.done++](); }
    catch (e) { console.log('tscn', e); TS._q.shift(); TS._finish(j, { err: e.message }); setTimeout(TS._step, 0); return; }
    if (j.done >= j.tasks.length) { TS._q.shift(); TS.stats.jobs++; TS.stats.sims += 2 * 3 * NS; TS._finish(j, { R: j.R, a: j.a, b: j.b, sel: j.sel }); }
    setTimeout(TS._step, 0); };
  TS._finish = (j, res) => { TS._res[j.sig] = res; const w = TS._wait[j.sig] || []; delete TS._wait[j.sig]; w.forEach(f => { try { f(res, j.sig); } catch (e) { console.log('tscn cb', e); } }); };
  TS.card = (C, a, b, sel) => {
    if (!sel || !sel.size) return '';
    sel = TS.norm(C, sel);
    const sig = TS.sig(C, a, b, sel); if (TS._cache[sig]) return TS._cache[sig];
    const r = TS._res[sig];
    if (r) return TS._cache[sig] = r.err ? `<div class="card" id="tscard"><h3>🧮 Hold vs trade</h3><p class="note">Lineup scenario failed: ${esc(r.err)}</p></div>` : TS._compose(C, a, b, sel, r.R);
    TS.request(C, a, b, sel, { prio: true, group: 'lab', done: (res, s) => { const el = document.getElementById('tscard'); if (el && el.dataset.pending && el.dataset.sig === TS.hid(s)) el.outerHTML = TS.card(C, a, b, sel); } });
    return `<div class="card" id="tscard" data-pending="1" data-sig="${TS.hid(sig)}"><h3>🧮 Hold vs trade <span class="pill">scenario</span></h3><p class="note">Running paired simulations for both teams in the background…</p></div>`; };
  TS.summ = arr => { const s = [...arr].sort((x, y) => x - y), n = s.length, m = s.reduce((x, y) => x + y, 0) / n, sd = Math.sqrt(s.reduce((t, x) => t + (x - m) ** 2, 0) / Math.max(n - 1, 1));
    return { mean: m, se: sd / Math.sqrt(n), p10: s[Math.floor(.1 * (n - 1))], p90: s[Math.floor(.9 * (n - 1))], pBetter: s.filter(x => x > 0).length / n }; };
  const f1 = x => { const r = Math.round(x * 10) / 10 || 0; return (r > 0 ? '+' : '') + r.toFixed(1); }, v1 = x => (+x).toFixed(1);   // sign from the rounded value: never "-0.0"
  /* ---------- one reading of a result, shared by Trade Lab and the planner ----------
     verdict: what the lineup comparison says for one team, in plain categories (never an acceptance estimate):
       depends  = the gain / negligible / loss band differs between full availability and availability-adjusted in a checked season
       gain     = a gain beyond the ±0.5 practical threshold under BOTH assumptions in at least one checked season, no loss anywhere
       mixed    = both assumptions agree, but it's a gain in one season and a loss in another
       small    = within ±0.5 under both assumptions in every checked season, positive on average (a small benefit, below the threshold)
       smallcost/loss likewise. complete = every season 2027-29 checked (no future pick's rookie left out, no pending pick blocked). */
  TS.verdict = (rows, side, blocked) => { const yrs = HQ2ol.YRS, ch = rows.filter(r => !r.p), part = rows.filter(r => r.p).map(r => yrs[r.i]);
    const f = r => r['full' + side], s = r => r['adj' + side].mean, Y = rs => rs.map(r => yrs[r.i]).join(', ');
    const dep = ch.filter(r => r['ch' + side]), gb = ch.filter(r => f(r) > TH && s(r) > TH), loss = ch.filter(r => f(r) < -TH || s(r) < -TH), ga = ch.filter(r => f(r) > TH || s(r) > TH);
    const complete = !part.length && !(blocked && blocked.length); let kind, text;
    if (!ch.length) { kind = 'none'; text = 'No complete season to judge'; }
    else if (dep.length) { kind = 'depends'; text = `Depends on the assumption in ${Y(dep)}`; }
    else if (gb.length && !loss.length) { kind = 'gain'; text = `Lineup gain under both assumptions in ${Y(gb)}`; }
    else if (loss.length && !ga.length) { kind = 'loss'; text = `Lineup loss under both assumptions in ${Y(loss)}`; }
    else if (loss.length && ga.length) { kind = 'mixed'; text = `Mixed: gain in ${Y(ga)}, loss in ${Y(loss)} (both assumptions agree)`; }
    else { const m = ch.reduce((t, r) => t + f(r) + s(r), 0); kind = m > 0 ? 'small' : 'smallcost';
      text = m > 0 ? 'Small benefit: positive but within ±0.5 in every season checked, under both assumptions' : 'Negligible or a small cost: within ±0.5 in every season checked'; }
    return { kind, text, complete, partial: part, checked: ch.map(r => yrs[r.i]),
      scope: complete ? `Complete comparison: ${yrs[0]}–${yrs[2]}` : part.length ? `Partial: ${part.join(', ')} leave out a traded pick's rookie; judged on ${ch.map(r => yrs[r.i]).join(', ') || 'no season'}` : 'Incomplete: a pending conditional pick is left out' }; };
  TS.VLAB = { gain: 'Gain under both', depends: 'Depends on assumption', small: 'Small benefit', smallcost: 'Negligible', mixed: 'Mixed by season', loss: 'Loss under both', none: 'No full season' };
  TS.vpill = v => `<span class="pill vk vk-${v.kind}" title="${esc(v.text)}">${TS.VLAB[v.kind]}</span>`;
  if (!document.getElementById('vkcss')) { const st = document.createElement('style'); st.id = 'vkcss';
    st.textContent = '.vk{font-weight:700}.vk-gain{background:#173326;color:var(--acc)}.vk-depends,.vk-mixed{background:#3a3016;color:var(--warn)}.vk-small,.vk-smallcost{background:var(--panel2);color:var(--mute)}.vk-loss,.vk-none{background:#3a1f22;color:var(--bad)}'
      + '.pscn-ok{background:#173326;color:var(--acc);font-weight:700}.pscn{margin-top:8px;padding-top:8px;border-top:1px dashed var(--line);font-size:12.5px;line-height:1.55}.pscn .pl-row{display:flex;flex-wrap:wrap;gap:4px 10px}.pscn b.k{color:var(--mute);font-weight:600}';
    document.head.appendChild(st); }
  /* competitive window: each team's complete-lineup rank today and if the trade's full-availability change is added (other teams unchanged) */
  TS.windows = (C, a, b, rows) => { const ol = HQ2ol.outlook(C), yrs = HQ2ol.YRS;
    const one = rid => yrs.map((y, i) => { const me = ol[rid][i], r = rows[i], before = me.rank;
      if (before == null) return { y, before: null, after: null, note: 'incomplete' };
      if (r.p) return { y, before, after: null, note: 'partial' };
      const d = { [a]: r.fullA, [b]: r.fullB }, tot = t => ol[t.rid][i].total + (d[t.rid] || 0);
      const cmp = C.teams.filter(t => ol[t.rid][i].rank != null), mine = tot(C.byRid[rid]);
      return { y, before, after: 1 + cmp.filter(t => t.rid != rid && tot(t) > mine).length }; });
    const w = rid => { const s = one(rid), top = s.filter(x => x.before != null && x.before <= 4).map(x => x.y);
      const inc = s.filter(x => x.before == null).map(x => x.y);
      return { rid, seasons: s, mode: (C.byRid[rid] || {}).mode, window: top.length ? `top-4 lineup projected in ${top.join(', ')}${inc.length ? ` (${inc.join(', ')} not ranked: lineup incomplete)` : ''}`
        : inc.length === s.length ? 'not ranked: lineup incomplete (a rookie has no forecast)' : inc.length ? `no top-4 lineup projected in the ranked seasons (${inc.join(', ')} not ranked: lineup incomplete)` : 'no top-4 lineup projected in 2027–29' }; };
    return { a: w(a), b: w(b) }; };
  TS.winText = W => W.seasons.map(x => `${x.y} ${x.before == null ? 'unranked' : '#' + x.before}${x.after != null ? ' → #' + x.after : x.note === 'partial' ? ' (partial)' : ''}`).join(' · ');
  TS.summary = (C, a, b, sel, R) => { const sig = TS.sig(C, a, b, sel); if (TS._sum[sig]) return TS._sum[sig];
    const yrs = HQ2ol.YRS, pf = TS.partialFrom(C, sel), ros = R[0].ros;
    const rows = [0, 1, 2].map(i => { const A = TS.summ(R[i].a), B = TS.summ(R[i].b), p = pf != null && yrs[i] >= pf;
      return { i, p, fullA: R[i].full.a, fullB: R[i].full.b, adjA: A, adjB: B, chA: p ? null : TS.change(R[i].full.a, A.mean), chB: p ? null : TS.change(R[i].full.b, B.mean) }; });
    const cuts = cs => ({ n: cs.n, hn: cs.hn, trade: cs.tradeCuts.map(c => c.id), hold: cs.holdCuts.map(c => c.id), userChose: cs.userChose });
    const pr = TS.price(C, a, b, sel), r2 = x => Math.round(x * 100) / 100;   // Your value moves with the clock (ages); shown to 0.1
    return TS._sum[sig] = { sig, a, b, sel: [...sel].sort(), price: Object.fromEntries(Object.entries(pr).map(([k, v]) => [k, r2(v)])), errs: TS.validate(C, a, b, sel), pf, fut: TS.futurePicks(C, sel).map(p => p.key), rows,
      cutsA: cuts(ros.A.cs), cutsB: cuts(ros.B.cs), blocked: ros.blocked, fut: R.fut && window.FPS ? FPS.summarize(R.fut, TH) : null, futOwn: R.fut && R.fut.own ? { moved: R.fut.own.moved.map(p => p.key), pend: R.fut.own.pend.filter(p => [...sel].includes(p.key)).map(p => p.key), later: R.fut.own.later.map(p => p.key) } : null, verdictA: TS.verdict(rows, 'A', ros.blocked), verdictB: TS.verdict(rows, 'B', ros.blocked), win: TS.windows(C, a, b, rows) }; };
  /* ---------- 2b · future-pick scenarios (only when the trade moves a 2028/2029 pick) ---------- */
  TS.futHTML = (C, a, b, SM) => { if (!window.FPS || SM.pf == null) return ''; if (!FPS.on) return `<p class="note" style="margin-top:10px"><b>Optional scenario:</b> the 2028–29 rows above stay partial (the traded pick's rookie is left out). A retrospective future-pick scenario can stand him in with past rookies from comparable slots.</p>${FPS.toggle('trade')}`; const F = SM.fut; if (!F) return ''; const T = (k, t) => DHQ.tag(k, t), yrs = HQ2ol.YRS, nm = rid => esc(C.byRid[rid].name), HM = RHIST.meta;
    const P = k => C.picks.find(x => x.key === k), pkName = p => `${p.y} round ${p.rd} pick${p.orig != null && C.byRid[p.orig] ? ` (originally ${nm(p.orig)}'s)` : ''}`;
    const moved = SM.futOwn.moved.map(P).filter(Boolean), B3 = FPS.BUCKETS, BL = { early: 'Early', mid: 'Middle', late: 'Late' };
    const VP = v => `<span class="pill vk vk-${v === 'helps' ? 'gain' : v === 'hurts' ? 'loss' : 'small'}">${FPS.VLAB[v]}</span>`;
    const fa = (x, y) => `${f1(x.mean)} / ${f1(y.mean)}`;
    const impact = side => `<tr><td>${side === 'A' ? nm(a) : nm(b)}</td>${F.seasons.map(i => `<td class="n">${f1(SM.rows[i]['full' + side])} / ${f1(SM.rows[i]['adj' + side].mean)}</td>${B3.map(bk => { const o = F.by[bk][i]; return `<td class="n">${fa(o['f' + side], o['a' + side])}</td>`; }).join('')}`).join('')}</tr>`;
    const head = `<tr><th>Team</th>${F.seasons.map(i => `<th class="n">${yrs[i]}: pick's rookie left out</th>${B3.map(bk => `<th class="n">${yrs[i]}: ${BL[bk].toLowerCase()} pick</th>`).join('')}`).join('')}</tr>`;
    const scen = F.seasons.map(i => B3.map(bk => { const o = F.by[bk][i]; return `<tr><td>${yrs[i]}</td><td>${BL[bk]} <span class="note">${FPS.BLAB[bk].replace(/^\w+ /, '')}</span></td><td class="n">${fa(o.fA, o.aA)}</td><td class="n note">${f1(o.aA.p10)} to ${f1(o.aA.p90)} · ahead in ${Math.round(o.aA.pBetter * 100)}%</td><td class="n note">± ${v1(1.96 * o.aA.se)}</td><td>${VP(o.vA)}</td><td class="note">${nm(b)}: ${VP(o.vB)}</td></tr>`; }).join('')).join('');
    const giver = F.giver, sac = F.seasons.map(i => `<tr><td>${yrs[i]}</td>${B3.map(bk => { const o = F.by[bk][i]; return `<td class="n" style="white-space:normal;min-width:200px">${f1(o.sac.mean)} <span class="note">${f1(o.sac.p10)} to ${f1(o.sac.p90)} · nothing in ${Math.round(o.sacZero * 100)}% of sampled scenarios<br>= cut it forces ${f1(o.sacCut.mean)} + the rookie ${f1(o.sacRook.mean)} (fell short of the player he displaced in ${Math.round(o.sacDisap * 100)}%) · calc. error ±${v1(1.96 * o.sac.se)}</span></td>`; }).join('')}</tr>`).join('');
    const out = F.seasons.map(i => `<tr><td>${yrs[i]}</td>${['none', 'below', 'starter'].map(c => `<td class="n">${B3.map(bk => { const x = F.by[bk][i].byCls[c]; return x.share ? `${BL[bk][0]}: ${f1(x.aA.mean)} <span class="note">(${Math.round(x.share * 100)}%)</span>` : `${BL[bk][0]}: <span class="note">–</span>`; }).join('<br>')}</td>`).join('')}</tr>`).join('');
    const read = F.seasons.map(i => { const vs = B3.map(bk => F.by[bk][i].vA), ch = F.changes[i];
      const same = new Set(vs).size === 1 ? `${FPS.VLAB[vs[0]]} whether the pick lands early, middle or late` : B3.map((bk, k) => `${FPS.VLAB[vs[k]]} if it lands ${BL[bk].toLowerCase()}`).join('; ');
      return `<li><b>${yrs[i]}</b>, for ${nm(a)}: ${same}.${ch.position ? ' <b>The preferred option changes with where the pick lands.</b>' : ''}${ch.outcome ? ' <b>It also changes with how the rookie turns out</b> (see the outcome table).' : ''}</li>`; }).join('');
    const hzRows = moved.map(p => { const two = FPS.horizon(p) > 1, cl = FPS.classes(two ? 2 : 1), n = b => FPS.rows(p.rd, b, two).length;
      return FPS.seasons(p).map(x => `<tr><td>${pkName(p)}</td><td>year ${x.yr + 1} (${yrs[x.i]})</td><td>${cl[0]}–${cl[cl.length - 1]} (${cl.length} classes)</td><td class="n">${n('early')} / ${n('mid')} / ${n('late')}</td></tr>`).join(''); }).join('');
    const mvMoved = moved.reduce((t, p) => t + DHQ.pick(p, 'market'), 0);
    return `<h4 style="margin:12px 0 4px;font-size:13px">2b · Future-pick scenarios: fixed-roster contribution under a preseason lineup policy <span class="pill">optional scenario</span> ${T('assumption', 'Historical base rates by rookie-draft slot, matched between hold and trade; not a forecast of any future class')}</h4>
     ${FPS.toggle('trade')}<p class="note" style="margin-top:0">${FPS.WHAT()} Market value of ${moved.map(pkName).join(' and ')}: ${v1(mvMoved)} ${T('market')} (section 1, unchanged).</p>
     <p class="note">The rows above leave out the rookie of ${moved.map(pkName).join(' and ')}. Here that rookie is stood in for by <b>past rookies taken at comparable rookie-draft slots</b> (${HM.classes.join(', ')} classes), with what they actually did: position, PPR points per game and games played in NFL seasons 1–2, including those who didn't play or didn't reach a starter line. <b>When it can contribute:</b> ${moved.map(p => `${pkName(p)}: from ${p.y}${p.y < yrs[2] ? ` (${yrs.filter(y => y >= p.y).join(' and ')})` : ''}`).join('; ')}. In each scenario a future draft year stands in for <b>one past class</b>, and every pick of that year takes a different slot of it (no past rookie is used twice); every other 2028–29 pick both teams own is filled the same way on both sides, and the same past rookie stands in for a pick in hold and in trade (matched scenarios), so the difference is the trade. ${FPS.RETRO()} In-season promotion (starting a rookie after a hot first month) can't be modelled from season-level history, so a mid-season breakout's value is understated. Each scenario rookie takes an active spot; a full roster cuts its lowest-projected player (your cut choices above are kept), on both sides. The baseline rows above are unchanged; this section is an optional scenario. Market price (section 1) is unchanged and separate: this is future lineup scoring only. The future classes are unknown; no prospect is named.</p>
     <div class="note"><b>1 · Trade impact by year</b> (change in weekly lineup points if the trade happens; full availability / availability-adjusted; averages over ${FPS.NF} matched scenarios)</div>
     <div class="scroll"><table class="stt">${head}${impact('A')}${impact('B')}</table></div>
     <div class="note" style="margin-top:8px"><b>2 · Early / middle / late pick scenarios</b> for ${nm(a)}</div>
     <div class="scroll"><table class="stt"><tr><th>Season</th><th>Pick lands</th><th class="n">Full / adjusted</th><th class="n">Spread · trade ahead ${T('assumption', 'Share of matched scenarios: a sample frequency from past classes, not a calibrated probability that the trade wins')}</th><th class="n" title="Monte Carlo error of the adjusted mean (95%)">Calc. error</th><th>Reading (±${TH} both assumptions) ${DHQ.heurPill('helps / hurts only when both assumptions put the average beyond the ±0.5 practical threshold AND at least 60% of matched scenarios point the same way; otherwise too close to distinguish')}</th><th></th></tr>${scen}</table></div>
     <div class="note" style="margin-top:8px"><b>3 · What ${nm(giver)} gives up by trading the pick</b>: ${nm(giver)}'s own lineup with vs without that pick's rookie (full availability), average and 10th–90th range</div>
     <div class="scroll"><table class="stt"><tr><th>Season</th>${B3.map(bk => `<th class="n">${BL[bk]} pick</th>`).join('')}</tr>${sac}</table></div>
     <div class="note" style="margin-top:8px"><b>4 · When the deal helps, hurts or is too close to call</b></div>
     <ul class="note" style="margin:4px 0">${read}</ul>
     <div class="note">By how the traded pick's rookie turned out (availability-adjusted change for ${nm(a)}; E / M / L = early / middle / late pick). Brackets: how often past rookies at those slots turned out that way, <b>a sample frequency, not a calibrated probability for a future class</b>:</div>
     <div class="scroll"><table class="stt"><tr><th>Season</th>${['none', 'below', 'starter'].map(c => `<th class="n">Rookie ${FPS.CLAB[c]}</th>`).join('')}</tr>${out}</table></div>
     <p class="note">${FPS.AVAILNOTE()}</p>
     <p class="note">${FPS.CLASSNOTE()}</p>
     <div class="note" style="margin-top:8px"><b>Sample by horizon</b> (completed seasons only: 2021–2025; the 2026 season is in progress and not used; the 2025 class has no completed year 2, so it never stands in for a year-2 season):</div>
     <div class="scroll"><table class="stt"><tr><th>Pick</th><th>Horizon</th><th>Past classes</th><th class="n">Rookies per scenario (early / middle / late)</th></tr>${hzRows}</table></div>
     <p class="note">${HM.order[0].toUpperCase() + HM.order.slice(1)}. Starter line = the page's weekly-starter PPG by position. ${SM.futOwn.pend.length ? `Left out as unknown (pending condition): ${SM.futOwn.pend.map(k => pkName(P(k))).join(', ')}. ` : ''}${SM.futOwn.later.length ? `Outside 2027–29: ${SM.futOwn.later.map(k => pkName(P(k))).join(', ')}. ` : ''}<b>Scenario assumptions, not validated forecasts</b>: past classes may not resemble future ones, the slot order is a ranking stand-in, and development beyond year 2 isn't modelled.</p>`; };
  TS._compose = (C, a, b, sel, R) => {
    const yrs = HQ2ol.YRS, nm = rid => esc(C.byRid[rid].name), T = (k, t) => DHQ.tag(k, t), pe = ((AVAIL.meta.evidence || {}).pipeline) || {};
    const SM = TS.summary(C, a, b, sel, R);
    const pr = SM.price, errs = SM.errs, ros = R[0].ros, rules = TS.rules(), fut = TS.futurePicks(C, sel), pf = SM.pf;
    const H = DHQ.heurPill('Practical threshold of ±0.5 lineup points per week: a rule of thumb for "big enough to matter", not a statistical significance test.');
    const rows = SM.rows;
    const label = (d, p) => p ? 'partial: no verdict' : cls(d) === 'gain' ? 'lineup gain' : cls(d) === 'loss' ? 'lineup loss' : 'negligible';
    const flips = side => rows.map(r => r['ch' + side] ? `${yrs[r.i]}: ${r['ch' + side].text}` : null).filter(Boolean);
    const fa = flips('A'), fb = flips('B'), rev = rows.some(r => (r.chA && r.chA.kind === 'reverses') || (r.chB && r.chB.kind === 'reverses'));
    // taxi-interpretation sensitivity: do the required cuts change under the other reading?
    const alt = TS.taxiMode === 'first' ? 'through2' : 'first';
    const sens = [a, b].map(rid => { const o = rid == a ? b : a, x = TS.after(C, rid, o, sel, TS.taxiMode), y = TS.after(C, rid, o, sel, alt), hx = TS.after(C, rid, o, new Set(), TS.taxiMode), hy = TS.after(C, rid, o, new Set(), alt);
      return { rid, now: x.over - hx.over, alt: y.over - hy.over, unknown: x.unknown.filter(id => x.inc.includes(id)) }; });
    const cell = (full, adj, ch, p) => `<td class="n">${f1(full)} <span class="note">${label(full, p)}</span></td><td class="n">${f1(adj.mean)} <span class="note">${label(adj.mean, p)}</span>${ch ? ` <span class="pill lbl ${ch.kind === 'reverses' ? 'lbl-missing' : 'lbl-assumption'}" title="Change between the two assumptions">${ch.kind === 'reverses' ? 'reverses' : ch.kind === 'fades' ? 'becomes negligible' : 'becomes material'}</span>` : ''}</td>
      <td class="n note">± ${v1(1.96 * adj.se)}</td><td class="n note">${f1(adj.p10)} to ${f1(adj.p90)} · ahead in ${Math.round(adj.pBetter * 100)}%</td>`;
    const cutUI = (S_, rid) => { const cs = S_.cs, extra = cs.tradeCuts.filter(x => !cs.holdCuts.some(y => y.id === x.id));
      const curIds = cs.tradeCuts.map(c => c.id).join(',');
      const sel_ = (idx, cur) => `<select data-tscut="${rid}|${idx}" data-cur="${esc(curIds)}" style="max-width:220px">${cs.pool.map(c => `<option value="${esc(c.id)}"${c.id === cur ? ' selected' : ''}>${esc((P(c.id) || {}).n || c.id)}, proj ${v1(c.p)} PPG best year, market ${v1(c.mv)}</option>`).join('')}</select>`;
      return `<div class="note" style="margin:4px 0 8px"><b>${nm(rid)} roster after the trade:</b> ${cs.after.inc.length} in, ${cs.after.out.length} out · active ${cs.after.cap.activeMax} · taxi ${cs.after.cap.taxiMax} · IR ${cs.after.cap.irMax}. ${cs.n ? `<b>The trade requires ${cs.n} cut${cs.n > 1 ? 's' : ''} in total</b> (${(d => d > 0 ? d + ' more than holding' : d < 0 ? -d + ' fewer than holding' : 'same as holding')(cs.n - cs.hn)}) (${cs.userChose ? 'your choice' : 'suggested: lowest projected, never IR or K/DEF; change below to recalculate'}): ${cs.tradeCuts.map((c, k) => sel_(k, c.id)).join(' ')}` : 'No cuts required by the trade.'}${cs.hn ? ` Holding, enforced separately, requires ${cs.hn} draft-time cut${cs.hn > 1 ? 's' : ''}: ${cs.holdCuts.map(c => esc((P(c.id) || {}).n || c.id)).join(', ')}${cs.swaps.length ? ` (your swap of a cut both options need is applied to both)` : ''}. Cuts needed only because of the trade are never removed from the hold side.` : ' Holding requires no cuts.'}</div>`; };
    const table = (side, rid) => `<div class="scroll"><table class="stt"><tr><th>${nm(rid)}</th><th class="n">Full availability</th><th class="n">Availability-adjusted (paired)</th><th class="n" title="Monte Carlo noise of the paired mean only (95%)">Calc. error</th><th class="n">Scenario spread · seasons ahead ${T('assumption', 'Conditional on the model assumptions; not a probability the trade wins')}</th><th>Evidence for the adjustment</th></tr>
      ${rows.map(r => { const e = pe[String(r.i + 1)] || {}, f = e.final || {}; return `<tr><td>${yrs[r.i]}${r.p ? ' <span class="pill lbl lbl-missing" title="A future pick in this trade would add a rookie this season; not modelled">partial</span>' : ''}</td>${cell(r['full' + side], r['adj' + side], r['ch' + side], r.p)}<td class="note" style="white-space:normal;min-width:150px">${r.i === 0 ? 'not demonstrated for next season' : 'better in an exploratory follow-up (not confirmed)'}${f.drop != null ? ` · MAE drop ${(+f.drop).toFixed(1)}` : ''}</td></tr>`; }).join('')}</table></div>`;
    const ev1 = (pe['1'] || {}).final || {}, ev2 = (pe['2'] || {}).final || {};
    return `<div class="card" id="tscard"><h3>🧮 Hold vs trade <span class="pill">scenario</span></h3>
     <p class="note" style="margin-top:0">Three separate views of this trade: <b>price</b>, <b>lineup impact</b> under two assumptions, and <b>uncertainty</b>. <b>A lineup gain alone is not a recommendation to accept</b>; read it next to the price, the roster cost and the evidence.</p>
     ${errs.length ? `<p class="note" style="border-left:3px solid var(--bad);padding-left:8px">${errs.map(esc).join('<br>')}</p>` : ''}
     <h4 style="margin:10px 0 4px;font-size:13px">1 · Market price <span class="note">(each pick counted once, at its pick price)</span></h4>
     <p class="note">${nm(a)} gives <b>${v1(pr.aGives)}</b>, gets <b>${v1(pr.bGives)}</b> at market value ${T('market')} (Your value: gives ${v1(pr.aGivesYours)}, gets ${v1(pr.bGivesYours)}). ${yrs[0]} picks count here as picks and in the lineup only as their projected rookie; never both in one number.</p>
     <h4 style="margin:10px 0 4px;font-size:13px">2 · Lineup impact <span class="note">(change in weekly starting-lineup points if the trade happens; ±${TH} = practical threshold ${H})</span></h4>
     ${pf != null ? `<p class="note" style="border-left:3px solid var(--bad);padding-left:8px"><b>Partial lineup comparison for ${yrs.filter(y => y >= pf).join(', ')}.</b> Excluded pick${fut.filter(p => p.y <= yrs[2]).length > 1 ? 's' : ''}: ${fut.filter(p => p.y <= yrs[2]).map(p => `<b>${p.y} round ${p.rd} pick</b>${p.orig != null && C.byRid[p.orig] ? ` (originally ${nm(p.orig)}'s)` : ''}, ${nm(p.own)} → ${nm(p.own == a ? b : a)}`).join('; ')}. Whoever is drafted with ${fut.length > 1 ? 'these picks' : 'it'} would play from ${Math.min(...fut.map(p => p.y))}; that contribution isn't modelled, so no lineup verdict is given for those seasons.</p>` : ''}
     ${fut.some(p => p.y > yrs[2]) ? `<p class="note">${fut.filter(p => p.y > yrs[2]).map(p => esc(p.code || p.y + ' rd ' + p.rd)).join(', ')}: rookie arrives after ${yrs[2]}, outside this comparison.</p>` : ''}
     ${fa.length || fb.length ? `<p class="note" style="border-left:3px solid var(--warn);padding-left:8px"><b>${rev ? 'Trade vs hold reverses between the assumptions' : 'The size of the effect depends on the assumption'}</b>: ${fa.length ? `${nm(a)}: ${fa.join('; ')}` : ''}${fa.length && fb.length ? ' · ' : ''}${fb.length ? `${nm(b)}: ${fb.join('; ')}` : ''}. Don't pick the assumption that favours the deal.</p>` : (pf == null ? `<p class="note">Both assumptions put each team's lineup change in the same band (gain / negligible / loss) in every season shown.</p>` : '')}
     <p class="note">Roster rules: ${esc(rules.src)}: taxi ${rules.taxi_slots} slots, taxi_years ${rules.taxi_years}, veterans ${rules.taxi_allow_vets ? 'allowed' : 'not allowed'}; IR ${rules.reserve_slots}, IR-designated only. taxi_years is read as <select id="tsTaxi"><option value="first"${TS.taxiMode === 'first' ? ' selected' : ''}>first NFL season only</option><option value="through2"${TS.taxiMode === 'through2' ? ' selected' : ''}>through the second NFL season</option></select> ${T('assumption', 'Sleeper gives the number, not its meaning')}.${sens.some(s => s.now !== s.alt) ? ` <b style="color:var(--warn)">The required cuts depend on this reading:</b> ${sens.filter(s => s.now !== s.alt).map(s => `${nm(s.rid)} ${s.now} cut${s.now === 1 ? '' : 's'} now vs ${s.alt} under the other reading`).join('; ')}.` : ' The required cuts are the same under either reading.'}${sens.some(s => s.unknown.length) ? ` Unknown NFL experience (treated as not taxi-eligible): ${sens.flatMap(s => s.unknown).map(id => esc((P(id) || {}).n || id)).join(', ')}.` : ''}</p>
     <p class="note"><b>Reading</b> (the same categories the Offseason planner shows): ${nm(a)} ${TS.vpill(SM.verdictA)} ${esc(SM.verdictA.text)}. ${nm(b)} ${TS.vpill(SM.verdictB)} ${esc(SM.verdictB.text)}. ${esc(SM.verdictA.scope)}.</p>
     <p class="note"><b>Competitive windows</b> (complete-lineup rank today → with this trade's full-availability change, other teams unchanged): ${nm(a)}: ${esc(SM.win.a.window)}; ${TS.winText(SM.win.a)}. ${nm(b)}: ${esc(SM.win.b.window)}; ${TS.winText(SM.win.b)}. These describe each roster; nothing here estimates whether either manager would accept.</p>
     ${table('A', a)}${cutUI(ros.A, a)}
     ${table('B', b)}${cutUI(ros.B, b)}
     ${TS.futHTML(C, a, b, SM)}
     <h4 style="margin:10px 0 4px;font-size:13px">3 · Uncertainty: three different things</h4>
     <p class="note"><b>Calculation error</b> (± column): Monte Carlo noise from simulating ${NS} seasons. It shrinks with more simulations and says nothing about forecast accuracy.<br>
      <b>Scenario spread and "seasons ahead"</b>: how the paired difference varies across simulated seasons, <b>conditional on the model's own assumptions</b> (projections, base-rate availability, independent weekly absences, fixed rosters, no waivers). It is <b>not a validated probability that the trade wins</b> ${T('assumption')}.<br>
      <b>Real forecast uncertainty</b> is not quantified for this comparison. For scale: in testing, team-total forecasts built from this page's projections missed by about ${ev1.mae_full != null ? v1(ev1.mae_full) : '10'} pts/wk one season ahead and ${ev2.mae_full != null ? v1(ev2.mae_full) : '13'} two seasons ahead (average absolute error, full availability), larger than most lineup differences shown here. <b>These are context, not error bounds for this trade difference</b>: in a paired comparison many forecast errors are shared by the hold and trade rosters and may cancel, so the difference's real error is unknown (it hasn't been tested).<br>
      Paired draws: each player's injury, season-exit and bye draws depend only on the player (and his NFL team), so a player keeps identical draws whichever roster he is on. Neither lineup number is a validated forecast.</p></div>`; };
})();

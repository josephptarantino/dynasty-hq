/* Future-pick contribution scenarios (window.FPS), shared by Trade Lab, Team Outlook and the whole-draft planner.
   A 2028 or 2029 pick has no named player: the class is unknown. Its possible contribution is represented by HISTORICAL rookies who were
   taken at comparable rookie-draft slots (rookie_hist.js: 2021-2025 classes, ordered by FantasyPros dynasty rookie rankings right after the
   NFL draft, 12 teams x 3 rounds), using what they actually did: their position, PPR points per game and games played in NFL seasons 1 and 2.
   Did-not-play rookies (0 games) and below-starter seasons stay in the pool, so non-participation and busts carry their historical weight.
   Draft position scenarios: early = slots 1-4 of the round, middle = 5-8, late = 9-12; 'any' = the whole round.
   Timing: a 2028 pick's rookie can play in 2028 (his year 1) and 2029 (year 2); a 2029 pick only in 2029; later picks are outside 2027-29.
   MATCHED draws: which historical rookie stands in for a pick in simulated scenario s depends only on (seed, s, pick key, position
   scenario), never on the roster holding the pick, so hold and trade see the identical rookie and the difference is the trade itself.
   Roster room: a scenario rookie takes an ACTIVE spot (so he can start); if the active roster is full, the lowest-projected non-IR
   player that season is cut, on hold and trade alike. Pending conditional picks are left out of both sides (unknown owner) and listed.
   These are scenario assumptions built from base rates, not validated forecasts. */
(function () {
  if (!window.RHIST) return;
  const F = window.FPS = { NF: 200 }, H = window.RHIST;
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  F.BUCKETS = ['early', 'mid', 'late']; F.BLAB = { early: 'early (picks 1–4 of the round)', mid: 'middle (5–8)', late: 'late (9–12)', any: 'anywhere in the round' };
  const range = b => ({ early: [1, 4], mid: [5, 8], late: [9, 12], any: [1, 12] })[b];
  F.START = () => (window.MODEL && MODEL.meta && MODEL.meta.start) || { QB: 16.1, RB: 10.7, WR: 11.5, TE: 9.5 };
  const Y0 = () => (HQ2ol && HQ2ol.YRS ? HQ2ol.YRS[0] : 2027);
  /* seasons in the window a pick's rookie can play: [{i: season index 0..2, yr: years since drafted (0 = rookie year)}] */
  F.seasons = p => [0, 1, 2].map(i => ({ i, yr: Y0() + i - p.y })).filter(x => x.yr >= 0 && x.yr <= 1);
  /* OUTCOME MATURITY: only COMPLETED regular seasons are used (2021-2025; the 2026 season is in progress and never used). A rookie-season
     outcome exists only if that season is complete: the 2025 class has a year 1 but no year 2 (null = not yet known, never 0). A pick whose
     rookie plays two seasons in the window (a 2028 pick) therefore draws only from classes with a completed year 2 (2021-2024); a 2029 pick
     (year 1 only) draws from 2021-2025. A matched player with no stats row in a COMPLETED season really did not play (0 games). */
  F.horizon = p => F.seasons(p).length > 1 ? 2 : 1;   // seasons of outcome a pick needs inside 2027-29
  F.classes = need => [...new Set(H.rows.filter(r => r[3] && r[4] && (need < 2 || r[5])).map(r => r[0]))].sort();
  /* historical rows for a round + position scenario at a horizon (sample sizes shown on screen) */
  const memo = {};
  F.rows = (rd, b, needY2) => { const k = rd + '|' + b + '|' + (needY2 ? 1 : 0); if (memo[k]) return memo[k]; const [lo, hi] = range(b);
    return memo[k] = H.rows.filter(r => r[3] && r[4] && (!needY2 || r[5]) && r[1] >= (rd - 1) * 12 + lo && r[1] <= (rd - 1) * 12 + hi)
      .map(r => ({ cls: r[0], slot: r[1], pos: r[2], y: [r[4], r[5]] })); };
  F.inWindow = p => p.y > Y0() && p.y <= Y0() + 2;
  F.pending = p => !!(p.obl && p.obl.status === 'pending');
  /* COHERENT CLASSES: in scenario s each future draft year stands in for ONE past class, and every pick of that year (all 12 per round,
     league-wide, so the assignment is the same in every view) takes a DIFFERENT slot of that class: no past rookie is used twice.
     Picks held to a position scenario (cons: {pickKey: 'early'|'mid'|'late'}) get a slot inside it; every other pick gets one of the
     remaining slots of its round at random. Depends only on (seed, s, the constraints): identical for hold and trade (matched). */
  const amemo = new Map();
  F.assign = (C, s, cons, seed) => { cons = cons || {}; seed = seed || 2028; const ck = `${seed}|${s}|${Object.entries(cons).sort().join(',')}`; if (amemo.has(ck)) return amemo.get(ck);
    const out = {}, yrs = [...new Set(C.picks.filter(F.inWindow).map(p => p.y))].sort();
    const usedCls = new Set();   // each draft year stands in for a DIFFERENT past class, so no past rookie appears twice across years either
    yrs.forEach(y => { const need = y < Y0() + 2 ? 2 : 1, cl = F.classes(need).filter(c => !usedCls.has(c)), cls = cl[Math.floor(rng(hash(`${seed}|${s}|class|${y}`))() * cl.length)]; usedCls.add(cls);
      [1, 2, 3].forEach(rd => { const picks = C.picks.filter(p => p.y === y && p.rd === rd).sort((a, b) => String(a.key).localeCompare(String(b.key))); const r = rng(hash(`${ck}|${y}|${rd}`));
        let free = [...Array(12).keys()].map(x => x + 1); const take = sl => { free = free.filter(x => x !== sl); return sl; };
        const put = (p, sl) => { const row = sl && H.rows.find(h => h[0] === cls && h[1] === (rd - 1) * 12 + sl && h[3]); out[p.key] = row ? { cls, slot: row[1], pos: row[2], y: [row[4], row[5]], key: `${cls}-${row[1]}` } : null; };
        picks.filter(p => cons[p.key]).forEach(p => { const [lo, hi] = range(cons[p.key]), opts = free.filter(x => x >= lo && x <= hi), pool = opts.length ? opts : free;
          put(p, pool.length ? take(pool[Math.floor(r() * pool.length)]) : null); });
        picks.filter(p => !cons[p.key]).forEach(p => put(p, free.length ? take(free[Math.floor(r() * free.length)]) : null)); }); });
    if (amemo.size > 20000) amemo.clear(); amemo.set(ck, out); return out; };
  /* NO HINDSIGHT: a scenario rookie's realized PPG decides what he SCORES, never whether he STARTS. Starters are chosen by a forecast
     available before the season: the average PPG (when playing) of the OTHER past rookies at the same round, position and horizon
     (leave-one-out; whole round if fewer than 3). Cuts use the veterans' projections only (rookies are never cut). */
  const fcMemo = {};
  F.fc = (rd, pos, yr, selfKey) => { const k = `${rd}|${pos}|${yr}`; let st = fcMemo[k];
    if (!st) { const rows = H.rows.filter(r => r[3] && r[4 + yr] && Math.ceil(r[1] / 12) === rd && r[4 + yr][0] > 0);
      const byPos = rows.filter(r => r[2] === pos); st = fcMemo[k] = { rows: byPos.length >= 3 ? byPos : rows }; }
    const rs = st.rows.filter(r => `${r[0]}-${r[1]}` !== selfKey); return rs.length ? rs.reduce((t, r) => t + r[4 + yr][1], 0) / rs.length : 0; };
  /* pool entry for that rookie in season i: fc = forecast used to pick starters; pts = his realized PPG when he plays (the score).
     null if he can't play yet, or if that season's outcome isn't complete (unknown, never 0). A rookie who did not play is unavailable. */
  F.entry = (p, row, i) => { const yr = Y0() + i - p.y; if (!row || yr < 0 || yr > 1) return null; const st = row.y[yr]; if (!st) return null;
    const [g, ppg] = st, fc = F.fc(p.rd, row.pos, yr, row.key);
    return { k: 'f' + p.key, n: `${p.y} round ${p.rd} pick's rookie (scenario)`, pos: row.pos, pts: g ? ppg : 0, fc, exit: g ? 0 : 1, share: Math.min(1, g / 17), team: 'f' + p.key, fut: 1, games: g, ppg }; };
  /* outcome class of one rookie-season: did not play / below a weekly-starter line / starter-level */
  F.cls = e => !e || !e.games ? 'none' : e.ppg >= (F.START()[e.pos] || 99) ? 'starter' : 'below';
  F.CLAB = { none: 'did not play', below: 'played, below a starter line', starter: 'starter-level' };
  /* best legal lineup chosen by FORECAST (fc for scenario rookies, the projection for everyone else), scored with realized points.
     Full availability: a rookie who did not play that season is not available (he can't be started into a zero). */
  F.score = pool => { const av = pool.filter(p => !p.fut || p.games > 0); const lu = DHQ.lineup(av.map(p => p.fut ? { ...p, pts: p.fc, real: p.pts } : p));
    return lu.out.reduce((t, x) => t + (x.p ? (x.p.real != null ? x.p.real : x.p.pts) : 0), 0); };
  /* add rookies to a season pool, cutting the lowest-PROJECTED non-IR veterans if the active roster is full (room = open active spots).
     Applied after the trade's own cuts (including any you chose in the cut menus), so editable choices are kept. */
  F.addRookies = (pool, rookies, room, irIds) => { const rk = rookies.filter(Boolean); if (!rk.length) return pool;
    const extra = Math.max(0, rk.length - Math.max(0, room)); let out = pool;
    if (extra) { const cut = new Set(pool.filter(x => !x.fut && !x.rk && !(irIds || []).includes(x.id)).sort((x, y) => x.pts - y.pts).slice(0, extra).map(x => x.k)); out = pool.filter(x => !cut.has(x.k)); }
    return out.concat(rk); };
  /* open active spots on a team's roster in its hold or trade state (league rules from TSCN) */
  F.room = (C, rid, other, sel) => { if (!window.TSCN) return 0; const A = TSCN.after(C, rid, other, sel); return A.cap.activeMax - Math.min(A.activeNeed ?? A.cap.activeMax, A.cap.activeMax); };
  /* future picks (inside 2027-29) each team owns, hold vs trade; pending conditional picks are left out and listed */
  F.ownership = (C, a, b, sel) => { const s = new Set(sel || []), fut = C.picks.filter(F.inWindow);
    const pend = fut.filter(F.pending), ok = fut.filter(p => !F.pending(p));
    const moved = ok.filter(p => s.has(p.key)), own = (p, side) => side === 'trade' && moved.includes(p) ? (p.own == a ? b : p.own == b ? a : p.own) : p.own;
    const of = (rid, side) => ok.filter(p => own(p, side) == rid);
    return { moved, pend, later: C.picks.filter(p => p.y > Y0() + 2 && s.has(p.key)), hold: { a: of(a, 'hold'), b: of(b, 'hold') }, trade: { a: of(a, 'trade'), b: of(b, 'trade') } }; };
  const sum = arr => { const s = [...arr].sort((x, y) => x - y), n = s.length; if (!n) return null; const m = s.reduce((x, y) => x + y, 0) / n, sd = Math.sqrt(s.reduce((t, x) => t + (x - m) ** 2, 0) / Math.max(n - 1, 1));
    return { mean: m, se: sd / Math.sqrt(n), p10: s[Math.floor(.1 * (n - 1))], p90: s[Math.floor(.9 * (n - 1))], pBetter: s.filter(x => x > 0).length / n, pWorse: s.filter(x => x < 0).length / n, n }; };
  F.sum = sum;

  /* ---------- Trade Lab: matched hold-vs-trade scenarios for trades that move a 2028/2029 pick ----------
     tasks(C, a, b, sel, base, out): appends background tasks; base = per-season { full: TSCN.rosters(..., false), adj: TSCN.rosters(..., true) }.
     For each position scenario of the traded pick(s) and each simulated scenario s, every future pick of both teams in the window gets its
     matched historical rookie (traded picks within the scenario's slot range; all other future picks anywhere in their round), on both sides. */
  F.tasks = (C, a, b, sel, base, out) => {
    const own = F.ownership(C, a, b, sel); out.own = own; if (!own.moved.length) return [];
    const seasons = [1, 2].filter(i => own.moved.some(p => F.seasons(p).some(x => x.i === i)));   // only seasons a traded pick's rookie can play
    const roomOf = { aH: F.room(C, a, b, new Set()), aT: F.room(C, a, b, sel), bH: F.room(C, b, a, new Set()), bT: F.room(C, b, a, sel) };
    const ir = rid => (TSCN.capacity(rid).ir || []);
    out.res = {}; const T = [], CH = 5, NF = F.NF, giver = own.moved[0].own;   // small chunks: each task stays well under the 30 ms slice
    F.BUCKETS.forEach(bk => { const R = out.res[bk] = {}; seasons.forEach(i => R[i] = { fA: [], fB: [], aA: [], aB: [], sac: [], sacCut: [], sacRook: [], gain: [], cls: [] });
      for (let c = 0; c < NF / CH; c++) T.push(() => { for (let s = c * CH; s < (c + 1) * CH; s++) {
        const asg = F.assign(C, s, Object.fromEntries(own.moved.map(p => [p.key, bk]))), rowOf = p => asg[p.key];
        seasons.forEach(i => { const E = p => F.entry(p, rowOf(p), i), r = R[i];
          const pools = (side, rid, other, fullBase, adjBase, key) => { const picks = own[side][rid == a ? 'a' : 'b']; const rk = picks.map(E);
            return { full: F.addRookies(fullBase, rk, roomOf[key], ir(rid)), adj: F.addRookies(adjBase, rk, roomOf[key], ir(rid)) }; };
          const f = base[i].full, d = base[i].adj;
          const aH = pools('hold', a, b, f.aHold, d.aHold, 'aH'), aT = pools('trade', a, b, f.aTrade, d.aTrade, 'aT'), bH = pools('hold', b, a, f.bHold, d.bHold, 'bH'), bT = pools('trade', b, a, f.bTrade, d.bTrade, 'bT');
          const L = F.score;
          r.fA.push(L(aT.full) - L(aH.full)); r.fB.push(L(bT.full) - L(bH.full));
          const ca = SCN.compare({ hold: aH.adj, trade: aT.adj, n: 1, s0: s, seed: 2027 + i }), cb = SCN.compare({ hold: bH.adj, trade: bT.adj, n: 1, s0: s, seed: 2027 + i });
          r.aA.push(ca.trade[0] - ca.hold[0]); r.aB.push(cb.trade[0] - cb.hold[0]);
          /* what the giving team sacrifices: its HOLD lineup with vs without the traded pick(s)' rookies (full availability) */
          const gk = giver == a ? 'a' : 'b', gRid = giver, gBase = giver == a ? f.aHold : f.bHold, gRoom = giver == a ? roomOf.aH : roomOf.bH;
          const keep = own.hold[gk].map(E), without = own.hold[gk].filter(p => !own.moved.includes(p)).map(E);
          const kp = F.addRookies(gBase, keep, gRoom, ir(gRid)), wo = F.addRookies(gBase, without, gRoom, ir(gRid)), movedK = new Set(own.moved.map(p => 'f' + p.key));
          const kpNo = kp.filter(p => !movedK.has(p.k));   // keeping the pick's roster (incl. the extra cut it forces) minus the pick's rookie
          r.sac.push(L(kp) - L(wo)); r.sacCut.push(L(kpNo) - L(wo)); r.sacRook.push(L(kp) - L(kpNo));
          r.cls.push(F.cls(E(own.moved[0]))); }); } }); });
    out.seasons = seasons; out.giver = giver; return T; };
  /* readings by position scenario and by the traded rookie's outcome (same ±0.5 practical threshold as the rest of Trade Lab) */
  /* helps / hurts only when BOTH assumptions put the average beyond the practical threshold AND most matched scenarios (>= 60%, adjusted)
     point the same way; scenario outcomes are often two-sided (the rookie hits or he doesn't), so an average alone isn't enough */
  F.MAJ = 0.6;
  F.verdict = (full, adj, TH) => { if (!full || !adj) return 'unknown'; const g = x => x > TH ? 1 : x < -TH ? -1 : 0, x = g(full.mean), y = g(adj.mean);
    return x === 1 && y === 1 && adj.pBetter >= F.MAJ ? 'helps' : x === -1 && y === -1 && adj.pWorse >= F.MAJ ? 'hurts' : 'close'; };
  F.VLAB = { helps: 'trade helps', hurts: 'trade hurts', close: 'too close to distinguish', unknown: 'unknown' };
  F.summarize = (out, TH) => { if (!out.res) return null; const S = { seasons: out.seasons, giver: out.giver, by: {}, outcome: {}, changes: {} };
    F.BUCKETS.forEach(bk => { S.by[bk] = {}; out.seasons.forEach(i => { const r = out.res[bk][i];
      const o = { fA: sum(r.fA), aA: sum(r.aA), fB: sum(r.fB), aB: sum(r.aB), sac: sum(r.sac), sacZero: r.sac.filter(x => Math.abs(x) < 1e-9).length / r.sac.length, sacCut: sum(r.sacCut), sacRook: sum(r.sacRook), sacDisap: r.sacRook.filter(x => x < -0.05).length / r.sacRook.length };
      o.vA = F.verdict(o.fA, o.aA, TH); o.vB = F.verdict(o.fB, o.aB, TH);
      o.byCls = {}; ['none', 'below', 'starter'].forEach(c => { const ix = r.cls.map((x, k) => x === c ? k : -1).filter(k => k >= 0);
        o.byCls[c] = ix.length ? { share: ix.length / r.cls.length, fA: sum(ix.map(k => r.fA[k])), aA: sum(ix.map(k => r.aA[k])) } : { share: 0 }; });
      S.by[bk][i] = o; }); });
    out.seasons.forEach(i => { const vs = F.BUCKETS.map(bk => S.by[bk][i].vA); S.changes[i] = { position: new Set(vs).size > 1,
      outcome: F.BUCKETS.some(bk => { const c = S.by[bk][i].byCls, v = k => c[k].fA ? F.verdict(c[k].fA, c[k].aA, TH) : null; const xs = ['none', 'below', 'starter'].map(v).filter(Boolean); return new Set(xs).size > 1; }) }; });
    return S; };

  /* ---------- Team Outlook: your 2028-29 lineup with your own future picks' scenario rookies (full availability) ---------- */
  /* ---------- shared wording: what these numbers are, and are not ---------- */
  F.on = false;   // OPTIONAL: off until switched on (Trade Lab, Team Outlook, draft planner). Off = baselines exactly as before; future-pick trades stay partial.
  F.WHAT = () => `<b>What this measures: fixed-roster contribution under a preseason lineup policy.</b> Rosters stay as they are today; each 2028–29 pick's rookie is a past rookie from a comparable slot; starters are picked from preseason information only. It <b>excludes</b> in-season learning, waiver moves, trading the rookie later, and anything after 2029. A near-zero lineup contribution here is <b>not</b> near-zero dynasty value: a pick's market value (shown separately) also prices trade value and seasons after 2029, which this doesn't measure.`;
  F.RETRO = () => `<b>Starter forecast:</b> a scenario rookie starts only if the average PPG of the <i>other</i> past rookies at his round, position and season (leave-one-out: never his own result) beats your other options; his own past result decides only what he scores. That average uses other completed classes, including classes drafted after the one being replayed, so this is a <b>retrospective scenario, not a chronological validation</b>.`;
  F.AVAILNOTE = () => `<b>Non-participation is counted once:</b> a rookie who didn't play that season is simply unavailable (never a 0-point starter); one who played <i>g</i> games plays each simulated week with chance <i>g</i>/17 in the availability-adjusted view and scores his per-game average when he plays. No base-rate injury adjustment is added on top of his real record.`;
  F.CLASSNOTE = () => { const c2 = F.classes(2), c1 = F.classes(1);
    return `<b>Classes sampled:</b> 2028 picks (years 1–2) use ${c2.length} past classes (${c2[0]}–${c2[c2.length - 1]}), ${F.rows(1, 'early', true).length} rookies per round and position scenario; 2029 picks (year 1) use ${c1.length} classes (${c1[0]}–${c1[c1.length - 1]}), ${F.rows(1, 'early', false).length}. Completed seasons only (the 2026 season is in progress and not used). <b>Assumption:</b> in each scenario 2028 and 2029 stand in for two <i>different</i> past classes (sampled without repetition), a modelling choice, not a known relationship between draft classes. With only ${c2.length}–${c1.length} classes, class-to-class variation is poorly sampled. Percentages are <b>sample frequencies</b> from past classes, not calibrated probabilities for future classes.`; };
  F.toggle = (where) => `<div class="row" style="margin:6px 0;gap:8px"><button class="g" data-fpson="${F.on ? 0 : 1}" data-fpswhere="${where || ''}">${F.on ? 'Hide' : 'Show'} the optional future-pick scenario</button>${F.on ? '' : '<span class="note">Off: 2028–29 picks are left out of lineups (partial), exactly as before.</span>'}</div>`;
  document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('[data-fpson]'); if (!t) return; e.preventDefault(); F.on = t.dataset.fpson === '1';
    if (window.PLN && PLN.state && PLN.state.res && PLN.state.A && PLN.state.B && typeof tab !== 'undefined' && tab === 'rookie') { try { PLN.state.res = PLN.compare(PLN.state.A, PLN.state.B, PLN.state.ns || 1000); } catch (err) { console.log('fps planner', err); } }
    const y = scrollY; render(); scrollTo(0, y); });
  /* why can adding picks LOWER a lineup? decompose each scenario: cuts (veterans removed to make room) vs the rookies themselves (a rookie
     started on his preseason forecast who scored below the player he displaced) vs simulation noise (calc error of the mean) */
  F.decomp = (pool, rookies, room, ir) => { const base = F.score(pool), withR = F.addRookies(pool, rookies, room, ir), cutOnly = withR.filter(p => !p.fut);
    const sc = F.score(cutOnly), sw = F.score(withR); return { total: sw - base, cut: sc - base, rook: sw - sc }; };
  F._ol = {};
  F.outlook = (C, rid, NF) => { NF = NF || F.NF; const mk = (window.OAV && OAV.sig ? OAV.sig(C) : '') + '|' + rid + '|' + NF; if (F._ol[mk]) return F._ol[mk]; return F._ol[mk] = F._outlook(C, rid, NF); };
  F._outlook = (C, rid, NF) => { const picks = C.picks.filter(p => F.inWindow(p) && p.own == rid && !F.pending(p)), pend = C.picks.filter(p => F.inWindow(p) && p.own == rid && F.pending(p));
    const room = F.room(C, rid, C.teams.find(t => t.rid != rid).rid, new Set()), ir = window.TSCN ? TSCN.capacity(rid).ir : [];
    const base = [1, 2].map(i => DHQ.lineup(HQ2ol.pools(C, rid, i)).total), res = {};
    ['early', 'mid', 'late', 'any'].forEach(bk => { res[bk] = [1, 2].map(i => { const d = [], cut = [], rook = []; const pool = HQ2ol.pools(C, rid, i);
      for (let s = 0; s < NF; s++) { const asg = F.assign(C, s, bk === 'any' ? {} : Object.fromEntries(picks.map(p => [p.key, bk]))); const x = F.decomp(pool, picks.map(p => F.entry(p, asg[p.key], i)), room, ir); d.push(x.total); cut.push(x.cut); rook.push(x.rook); }
      const sm = sum(d); sm.zero = d.filter(x => Math.abs(x) < 0.05).length / d.length;
      sm.cut = sum(cut); sm.rook = sum(rook); sm.disap = rook.filter(x => x < -0.05).length / NF; sm.gainR = rook.filter(x => x > 0.05).length / NF;
      sm.disapMean = rook.filter(x => x < -0.05).reduce((t, x) => t + x, 0) / NF; sm.gainMean = rook.filter(x => x > 0.05).reduce((t, x) => t + x, 0) / NF; return sm; }); });
    return { picks, pend, base, res }; };
  F.outlookCard = C => { const me = S.meRid, yrs = HQ2ol.YRS, f1 = x => { const r = Math.round(x * 10) / 10 || 0; return (r > 0 ? '+' : '') + r.toFixed(1); };
    const pk = p => `${p.y} ${['', '1st', '2nd', '3rd'][p.rd]}${p.orig != p.own && C.byRid[p.orig] ? ` (via ${esc(C.byRid[p.orig].name)})` : ''}`;
    const mine = C.picks.filter(p => F.inWindow(p) && p.own == me), mv = mine.reduce((t, p) => t + DHQ.pick(p, 'market'), 0);
    const head = `<h3>🎟️ Your 2028–29 picks: fixed-roster contribution <span class="pill">optional scenario</span> ${DHQ.tag('assumption', 'Retrospective base rates by rookie-draft slot; not a forecast of the 2028 or 2029 class')}</h3>`;
    if (!F.on) return `<div class="card" id="fpocard">${head}<p class="note" style="margin-top:0">The lineups above leave out rookies from your ${mine.length} picks in 2028–29 (${mine.map(pk).join(', ') || 'none'}; market value ${DHQ.tag('market')} ${mv.toFixed(1)} in total). An optional retrospective scenario can stand them in with past rookies from comparable slots.</p>${F.toggle('outlook')}</div>`;
    const O = F.outlook(C, me);
    const cell = sm => `${f1(sm.mean)} <span class="note">${f1(sm.p10)} to ${f1(sm.p90)} · adds nothing in ${Math.round(sm.zero * 100)}% of sampled scenarios</span>`;
    const why = sm => `${f1(sm.mean)} = cuts ${f1(sm.cut.mean)} + rookies ${f1(sm.rook.mean)} <span class="note">(a started rookie beat the player he displaced in ${Math.round(sm.gainR * 100)}%, adding ${f1(sm.gainMean)} on average over all scenarios; fell short in ${Math.round(sm.disap * 100)}%, costing ${f1(sm.disapMean)}) · calc. error ±${(1.96 * sm.se).toFixed(1)}</span>`;
    return `<div class="card" id="fpocard">${head}${F.toggle('outlook')}
      <p class="note" style="margin-top:0">${F.WHAT()} Your ${O.picks.length} picks in this window: ${O.picks.map(pk).join(', ') || 'none'}; their market value ${DHQ.tag('market')} is ${mv.toFixed(1)} in total, unchanged by this card. Weekly change to your best lineup (full availability) vs the baseline above, average and 10th–90th range over ${F.NF} scenarios; each year stands in for one past class, every pick on a different slot. The baseline above is unchanged.</p>
      <div class="scroll"><table class="stt"><tr><th>All your future picks land…</th>${[1, 2].map(i => `<th class="n">${yrs[i]} (baseline ${O.base[i - 1].toFixed(1)})</th>`).join('')}</tr>
      ${['early', 'mid', 'late', 'any'].map(bk => `<tr><td>${F.BLAB[bk]}</td>${O.res[bk].map(sm => `<td class="n">${cell(sm)}</td>`).join('')}</tr>`).join('')}</table></div>
      <div class="note" style="margin-top:8px"><b>Why the change can be negative</b> (adding picks can lower this number; each scenario split into its parts):</div>
      <div class="scroll"><table class="stt"><tr><th>Picks land…</th>${[1, 2].map(i => `<th class="n">${yrs[i]}: total = cuts + rookies</th>`).join('')}</tr>
      ${['early', 'mid', 'late', 'any'].map(bk => `<tr><td>${F.BLAB[bk]}</td>${O.res[bk].map(sm => `<td class="n" style="white-space:normal;min-width:220px">${why(sm)}</td>`).join('')}</tr>`).join('')}</table></div>
      <p class="note"><b>Cuts</b>: rookies take active spots, so your lowest-projected players are cut (projections only; a cut starter would show here). <b>Rookies</b>: a rookie started on his preseason forecast can score below the veteran he displaced, a real cost of deciding without hindsight. <b>Calc. error</b>: simulation noise of the average; a total inside it isn't distinguishable from zero.</p>
      <p class="note">${F.RETRO()} ${F.AVAILNOTE()}</p>
      <p class="note">${F.CLASSNOTE()} ${O.pend.length ? `Left out (owner unknown: pending condition): ${O.pend.map(pk).join(', ')}. ` : ''}${H.meta.order[0].toUpperCase() + H.meta.order.slice(1)}. In-season promotion after a hot start can't be modelled from season-level history. Scenario assumptions, not validated forecasts.</p></div>`; };

  /* ---------- whole-draft planner: 2028-29 lineups incl. future-pick scenarios (own picks + picks received in an offer) ---------- */
  F.plannerExtra = (C, rid, futReceived, ns) => { const own = C.picks.filter(p => F.inWindow(p) && p.own == rid && !F.pending(p)), rec = (futReceived || []).filter(p => F.inWindow(p) && !F.pending(p));
    return { picks: own.concat(rec), rec, ns: Math.min(ns || 400, 400) }; };
})();

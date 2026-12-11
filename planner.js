/* Whole-draft planner (Phase 3, Dec 2026): compares strategies over ALL of Joe's owned picks with SHARED random scenarios.
   Engine: same opponent model as the draft simulator (hq2.js): each simulated draft gives every prospect a draft-day market rank
   (consensus ± disagreement × random normal); every other team takes the best of the 6 highest left after a need bump and taste noise.
   Every random number is drawn up front per simulated draft (one per prospect + 6 per pick), so two strategies face identical drafts.
   Joe's picks follow a STRATEGY on the 1QB MARKET CONSENSUS order (Dec 2, 2026; it was his personal board before):
     bpa      best available by market consensus
     need     best available at a position if within `window` board spots of the best available, else best available
     target   take a named prospect at a chosen pick if he's there (and pass on him before it)
     tradedown  give one pick for a user-entered package of picks, then best available
     player   give one pick for a user-entered established player, then best available
   Outcomes are kept apart: production scenario (lineup PPG by year: veterans' tested projections + rookies' draft-capital base rate with the
   NFL-board rank standing in for draft slot = SCENARIO), market price, roster space, future-pick flexibility. A rookie with no forecast
   makes that draft's lineup UNKNOWN (never 0); comparisons with many unknown drafts are flagged. Nothing here is a proven optimum. */
(function () {
  const PL = window.PLN = {};
  const DEF = { ns: 2000, seed: 2027, needW: 2.5, taste: 0.5 };
  const YRS = [2027, 2028, 2029];
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const gaussF = r => () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const pcode = j => `${Math.floor(j / 12) + 1}.${String(j % 12 + 1).padStart(2, '0')}`;
  const PS = () => window.PROSP || { players: {} };

  /* prospect market ranks under a ranking VARIANT (sensitivity). Joe's board never changes. */
  function prospects(variant) {
    const D = window.HQ2draft, cs = D.cs;
    const P = ROOKIES.map((r, i) => ({ n: r[0], pos: r[1], board: i + 1, cmu: (cs[r[0]] || {}).mu ?? 99, mu: (cs[r[0]] || {}).mu ?? 99, sd: (cs[r[0]] || {}).sd ?? 10, avgRank: r[3] }));
    if (variant === 'consensus') return P;
    const key = { rankings: p => { const k = ((PS().players[p.n] || {}).ranks || {}).dynasty_rank || {}; const v = Object.values(k).map(xs => xs[xs.length - 1][2]); return v.length ? v.reduce((a, b) => a + b) / v.length : null; },
      ktc: p => { const k = (((PS().players[p.n] || {}).ranks || {}).market_value || {}).kt; return k ? k[k.length - 1][2] : null; },
      nfl: p => { const b = ((PS().players[p.n] || {}).board || {}).rank; return b != null ? b : null; } }[variant];
    if (!key) return P;
    // re-order by the variant's signal (players it doesn't list go after those it does, in consensus order); ranks become 1..n
    const v = P.map(p => ({ p, k: key(p) })); const listed = v.filter(x => x.k != null).sort((a, b) => a.k - b.k), rest = v.filter(x => x.k == null).sort((a, b) => a.p.mu - b.p.mu);
    const ord = variant === 'nfl' ? v.slice().sort((a, b) => (0.5 * a.p.mu + 0.5 * (a.k != null ? listed.indexOf(a) + 1 : a.p.mu + 10)) - (0.5 * b.p.mu + 0.5 * (b.k != null ? listed.indexOf(b) + 1 : b.p.mu + 10))) : listed.concat(rest);
    return ord.map((x, i) => Object.assign({}, x.p, { mu: i + 1 }));
  }

  /* apply a user-entered offer to the 2027 order; validates ownership. Returns {cur, gave, got, player, error} */
  function applyOffer(st, C) {
    const D = window.HQ2draft, me = S.meRid; const cur = D.cur.map(p => Object.assign({}, p)); const out = { cur, gave: [], got: [], future: [], player: null, error: null };
    if (st.type !== 'tradedown' && st.type !== 'player') return out;
    const give = cur.find(p => p.key === st.give);
    if (!give || give.own !== me) { out.error = `You don't own ${st.give || 'that pick'}`; return out; }
    if (!st.partner || st.partner == me || !C.byRid[st.partner]) { out.error = 'Pick a trade partner'; return out; }
    if (st.type === 'tradedown') {
      if (!st.get || !st.get.length) { out.error = 'Choose the picks you receive'; return out; }
      for (const k of st.get) { const pk = C.picks.find(p => `${p.y}-${p.rd}-${p.orig}` === k || p.key === k);
        if (!pk || pk.own != st.partner) { out.error = `${(C.byRid[st.partner] || {}).name} doesn't own ${k}`; return out; }
        const c = cur.find(p => p.key === k); if (c) { c.own = me; out.got.push(c.code); } else out.future.push(pk); }
    } else {
      if (!st.playerId || !(C.byRid[st.partner].players || []).includes(st.playerId)) { out.error = 'Choose a player on the partner\'s roster'; return out; }
      out.player = st.playerId;
    }
    give.own = +st.partner; out.gave.push(give.code); return out;
  }

  /* the core: ns shared-scenario drafts for one strategy */
  function simulate(st, o) {
    o = Object.assign({}, DEF, o || {}); const C = compute(); const D = window.HQ2draft, me = S.meRid, needOf = D.needOf;
    const off = applyOffer(st, C); if (off.error) return { error: off.error };
    const cur = off.cur, P = prospects(o.variant || 'consensus'), nP = P.length, nK = cur.length, idx = {}; P.forEach((p, i) => idx[p.n] = i);
    const byBoard = P.map((p, i) => i).sort((a, b) => P[a].cmu - P[b].cmu || P[a].board - P[b].board);   /* Joe's order = 1QB market consensus (Dec 2, 2026), not his personal board */
    const mine = []; cur.forEach((pk, j) => { if (pk.own === me) mine.push(j); });
    const R = { st, o, off, ns: o.ns, mine: mine.map(j => cur[j]), avail: {}, sel: {}, combos: {}, sims: [], dup: 0, wrongOwner: 0 };
    mine.forEach(j => { R.avail[cur[j].key] = new Float64Array(nP); R.sel[cur[j].key] = new Float64Array(nP); });
    const tgt = st.type === 'target' ? idx[st.target] : -1;
    for (let s = 0; s < o.ns; s++) {
      const r = rng(o.seed * 100003 + s), g = gaussF(r);
      const z = new Float64Array(nP); for (let i = 0; i < nP; i++) z[i] = g();          // draft-day market noise, one per prospect
      const tn = new Float64Array(nK * 6); for (let k = 0; k < nK * 6; k++) tn[k] = g();  // taste noise, 6 per pick
      const d = P.map((p, i) => DHQ.rankDraw(p.mu, p.sd, z[i]));   /* log-normal draw, never below zero (core.js) */ const order = [...Array(nP).keys()].sort((a, b) => d[a] - d[b]);
      const taken = new Uint8Array(nP), tk = {}, got = [], seq = [];
      for (let j = 0; j < nK; j++) {
        const pk = cur[j], t = tk[pk.own] = tk[pk.own] || {}; let pick = -1;
        if (pk.own === me) {
          for (let i = 0; i < nP; i++) if (!taken[i]) R.avail[pk.key][i]++;
          const bpa = (skip) => { for (const i of byBoard) if (!taken[i] && i !== skip) return i; return -1; };
          if (st.type === 'need') { const b = bpa(-1); let best = -1; for (const i of byBoard) if (!taken[i] && P[i].pos === st.pos) { best = i; break; }
            pick = best >= 0 && P[best].cmu <= P[b].cmu + (st.window ?? 8) ? best : b; }
          else if (st.type === 'target') { if (pk.key === st.at) pick = (tgt != null && tgt >= 0 && !taken[tgt]) ? tgt : bpa(-1); else if (!got.includes(tgt) && cur.findIndex(x => x.key === st.at) > j) pick = bpa(tgt); else pick = bpa(-1); }
          else pick = bpa(-1);
          if (pick >= 0) { R.sel[pk.key][pick]++; got.push(pick); }
        } else {
          let best = 1e9, c = 0;
          for (const i of order) { if (taken[i]) continue; const nd = Math.max(0, needOf(pk.own, P[i].pos) - .5 * (t[P[i].pos] || 0));
            const e = d[i] - o.needW * nd + o.taste * tn[j * 6 + c]; if (e < best) { best = e; pick = i; } if (++c >= 6) break; }
        }
        if (pick < 0) continue;
        seq.push(pick); if (taken[pick]) R.dup++; taken[pick] = 1; t[P[pick].pos] = (t[P[pick].pos] || 0) + 1;
        if (pk.own === me && !mine.includes(j)) R.wrongOwner++;
      }
      const names = got.map(i => P[i].n).sort(); const key = names.join(' + ');
      R.combos[key] = (R.combos[key] || 0) + 1; R.sims.push(names);
      if (o.trace && s < o.trace) (R.trace = R.trace || []).push({ seq: seq.map(i => P[i].n), z: Array.from(z.slice(0, 5)), tn: Array.from(tn.slice(0, 12)) });
    }
    R.P = P; R.cur = cur; return R;
  }

  /* ---------- outcomes ----------
     Roster rules (Sleeper settings in league.js): IR holds only injured players, so it never absorbs draftees; taxi holds rookies only
     (an established player in a trade needs an active spot). Additions beyond open active + taxi spots force cuts. Cuts are chosen as
     your LOWEST-PROJECTED players (2027-29 projection), not lowest market value: near-zero market value is not zero usefulness. */
  const capacity = C => { const L = window.LEAGUE || {}; const st = L.settings || {}; const ros = (L.rosters || []).find(r => r.roster_id == S.meRid) || {};
    const players = ros.players || [], taxi = ros.taxi || [], ir = ros.reserve || []; const active = players.length - taxi.length - ir.length;
    const activeMax = (L.roster_positions || []).length, taxiMax = st.taxi_slots || 0, irMax = st.reserve_slots || 0;
    return { activeMax, taxiMax, irMax, active, taxi: taxi.length, ir: ir.length, activeFree: Math.max(0, activeMax - active), taxiFree: Math.max(0, taxiMax - taxi.length), used: players.length,
             total: activeMax + taxiMax + irMax, free: Math.max(0, activeMax - active) + Math.max(0, taxiMax - taxi.length), irIds: ir }; };
  const proj = (id, i) => ((MODEL.players[id] || {}).tr || [])[i] ? MODEL.players[id].tr[i][0] : 0;
  const hasF = id => !!((MODEL.players[id] || {}).tr);   /* no forecast: left out of the planner's lineups (never 0); PL.unmodeled lists them */
  PL.unmodeled = C => (C.byRid[S.meRid].players || []).filter(id => ['QB', 'RB', 'WR', 'TE'].includes((DATA.players[id] || [])[1]) && !hasF(id));
  function cutList(C, n) {   // the n current players you'd cut: lowest projected 2027-29 PPG, never IR (injured players can't be cut into space they don't use)
    const cap = capacity(C); const ids = (C.byRid[S.meRid].players || []).filter(id => !cap.irIds.includes(id) && ['QB', 'RB', 'WR', 'TE'].includes((DATA.players[id] || [])[1]));   // K/DEF starters aren't cut
    return ids.map(id => ({ id, p: Math.max(proj(id, 0), proj(id, 1), proj(id, 2)), mv: C.mkt[id] || 0 })).sort((a, b) => a.p - b.p || a.mv - b.mv).slice(0, n); }
  function poolFor(C, names, playerId, cutIds, i) {   // the season-i pool lineupFor uses (same veterans, same constant-production rookies)
    const ids = (C.byRid[S.meRid].players || []).filter(id => ['QB', 'RB', 'WR', 'TE'].includes((DATA.players[id] || [])[1]) && hasF(id) && !(cutIds || []).includes(id));
    const pool = ids.map(id => ({ k: id, id, pos: DATA.players[id][1], pts: proj(id, i) }));
    if (playerId && DATA.players[playerId]) pool.push({ k: playerId, id: playerId, pos: DATA.players[playerId][1], pts: proj(playerId, i) });
    names.forEach(n => pool.push({ k: 'r' + n, pos: (ROOKIES.find(r => r[0] === n) || [])[1], pts: MODEL.pros[n].avg[3] || 0, rk: 1 })); return pool; }
  PL.lineupFor = (C, names, playerId, cutIds) => lineupFor(C, names, playerId, cutIds);   /* read-only, for the checks */
  function lineupFor(C, names, playerId, cutIds) {
    const me = S.meRid; const ids = (C.byRid[me].players || []).filter(id => ['QB', 'RB', 'WR', 'TE'].includes((DATA.players[id] || [])[1]) && hasF(id) && !(cutIds || []).includes(id));
    if (names.some(n => !((MODEL.pros[n] || {}).avg))) return null;   /* a rookie with no forecast: the whole lineup is UNKNOWN (never computed with him as 0) */
    if (playerId && DATA.players[playerId] && !hasF(playerId)) return null;   /* a target player with no forecast: UNKNOWN as well (never 0) */
    return YRS.map((y, i) => { const pool = ids.map(id => ({ k: id, pos: DATA.players[id][1], pts: proj(id, i) }));
      if (playerId && DATA.players[playerId]) pool.push({ k: playerId, pos: DATA.players[playerId][1], pts: proj(playerId, i) });
      /* CONSTANT-PRODUCTION SCENARIO: a rookie's year-1 base rate is repeated for 2028 and 2029; development is NOT modeled */
      names.forEach(n => pool.push({ k: 'r' + n, pos: (ROOKIES.find(r => r[0] === n) || [])[1], pts: MODEL.pros[n].avg[3] || 0 }));
      return DHQ.lineup(pool).total; });
  }
  /* market price of an acquired rookie = market value of the slot where the consensus usually takes him (same DATA.slots basis and date as
     pick values); a player's market value = C.mkt (same FantasyPros/KTC blend, same date) */
  const slotPrice = mu => DATA.slots[pcode(Math.max(0, Math.min(35, Math.round(mu) - 1)))] ?? 0;
  const priceOf = (R, n) => slotPrice(((window.HQ2draft.cs || {})[n] || {}).mu ?? R.P.find(x => x.n === n).mu);   // always the BASE consensus price, whatever the opponents' assumption set
  function outcomes(R) {
    const C = compute(); const cap = capacity(C); const cache = {}; const me = S.meRid;
    const fut = C.picks.filter(p => p.y > C.years[0] && p.own === me); const futAfter = fut.length + R.off.future.length;
    const futVal = fut.reduce((a, p) => a + DHQ.pick(p, 'market'), 0) + R.off.future.reduce((a, p) => a + DHQ.pick(p, 'market'), 0);
    // immediate exchange at today's market prices (only for trades): what you give vs what you get
    const gave = R.off.gave.map(code => R.cur.find(p => p.code === code)).filter(Boolean);
    const exch = (R.off.gave.length) ? { give: gave.reduce((a, p) => a + (p.mkt || 0), 0), get: (R.off.player ? (C.mkt[R.off.player] || 0) : 0) + R.cur.filter(p => R.off.got.includes(p.code)).reduce((a, p) => a + (p.mkt || 0), 0) + R.off.future.reduce((a, p) => a + DHQ.pick(p, 'market'), 0) } : null;
    /* FUTURE-PICK SCENARIOS (futpicks.js): your 2028-29 picks (and any received in an offer) are stood in for by past rookies at comparable
       slots, matched by simulated draft s (same past rookie for the same pick in strategy A and B). Separate rows; the rows above are unchanged. */
    const FX = window.FPS && FPS.on && R.o.futScen ? { own: C.picks.filter(p => FPS.inWindow(p) && p.own == me && !FPS.pending(p)), rec: (R.off.future || []).filter(p => FPS.inWindow(p) && !FPS.pending(p)), pend: C.picks.filter(p => FPS.inWindow(p) && p.own == me && FPS.pending(p)) } : null;
    const futB = FX ? (FX.rec.length ? ['any', 'early', 'mid', 'late'] : ['any']) : [], futPer = {}; futB.forEach(b => futPer[b] = []); const NFUT = Math.min(R.sims.length, 400);
    const per = []; let mv = 0, over = 0, cutsN = 0; const cutNames = {};
    for (const names of R.sims) { const k = names.join('|'); let x = cache[k];
      if (!x) { const rookies = names.length, vet = R.off.player ? 1 : 0;
        const taxiUse = Math.min(rookies, cap.taxiFree), activeNeed = rookies - taxiUse + vet; const ov = Math.max(0, activeNeed - cap.activeFree);
        const cuts = cutList(C, ov); const lu = lineupFor(C, names, R.off.player, cuts.map(c => c.id));
        x = cache[k] = { lu, mv: names.reduce((a, n) => a + priceOf(R, n), 0), over: ov, cuts, activeNeed }; }
      per.push(x.lu); mv += x.mv; over += x.over; x.cuts.forEach(c => cutNames[c.id] = (cutNames[c.id] || 0) + 1);
      const s = per.length - 1;
      if (FX && s < NFUT) futB.forEach(b => { if (!x.lu) { futPer[b].push(null); return; }
        const room = Math.max(0, cap.activeFree - x.activeNeed);   // open active spots left after the 2027 draft (0 when cuts were needed)
        const asg = FPS.assign(C, s, b === 'any' ? {} : Object.fromEntries(FX.rec.map(p => [p.key, b])));   // one coherent past class per year; same assignment in A and B
        futPer[b].push([1, 2].map(i => FPS.score(FPS.addRookies(poolFor(C, names, R.off.player, x.cuts.map(c => c.id), i), FX.own.concat(FX.rec).map(p => FPS.entry(p, asg[p.key], i)), room, cap.irIds)))); }); }
    const ns = R.sims.length, known = per.filter(Boolean); const mean = known.length ? YRS.map((y, i) => known.reduce((a, l) => a + l[i], 0) / known.length) : null;
    const tiers = R.mine.map(pk => { const a = R.avail[pk.key]; const t = {}; R.P.forEach((p, i) => { const k = tierOf(p.avgRank); t[k] = Math.max(t[k] || 0, a[i] / ns); }); return { code: pk.code, t }; });
    const cutTop = Object.entries(cutNames).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id, c]) => ({ id, share: c / ns, p: Math.max(proj(id, 0), proj(id, 1), proj(id, 2)), mv: C.mkt[id] || 0, n: DATA.players[id][0] }));
    const futMean = {}; futB.forEach(b => { const k = futPer[b].filter(Boolean); futMean[b] = k.length ? [0, 1].map(j => k.reduce((t, l) => t + l[j], 0) / k.length) : null; });
    return { fut: FX ? { per: futPer, mean: futMean, own: FX.own.map(p => p.key), rec: FX.rec.map(p => p.key), pend: FX.pend.map(p => p.key), n: NFUT } : null, ns, per, complete: known.length, unknown: ns - known.length, lineup: mean, mv: mv / ns, playerMv: R.off.player ? (C.mkt[R.off.player] || 0) : 0, exch, overflow: over / ns, cutTop,
      cap, futPicks: futAfter, futVal, tiers, combos: Object.entries(R.combos).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, c]) => [k, c / ns]) };
  }
  /* compare two strategies across assumption variants with SHARED scenarios; lineups compared only on PAIRED drafts where both are known */
  const VARIANTS = [['base', 'Base: consensus ranks, need bump 2.5, taste 0.5', {}], ['rankings', 'Opponents follow dynasty rankings only', { variant: 'rankings' }], ['ktc', 'Opponents follow KTC prices', { variant: 'ktc' }],
    ['nfl', 'Opponents lean on the NFL board', { variant: 'nfl' }], ['noneed', 'Opponents ignore team need', { needW: 0 }], ['bigneed', 'Opponents draft for need hard (bump 5)', { needW: 5 }], ['chaos', 'More unpredictable opponents (taste 1.5)', { taste: 1.5 }]];
  const THR = PL.THR = { lineup3: 1.0, y27: 0.5, mv: 2.0 };   // minimum differences that count (heuristics; editable in the card)
  function paired(a, b) { const idx = []; for (let s = 0; s < a.per.length; s++) if (a.per[s] && b.per[s]) idx.push(s);
    if (!idx.length) return null; const d = YRS.map((y, i) => idx.reduce((t, s) => t + a.per[s][i] - b.per[s][i], 0) / idx.length);
    return { n: idx.length, excluded: a.per.length - idx.length, d, sum: d.reduce((x, y) => x + y, 0) }; }
  function verdictOf(d, thr) { const v = d.filter(x => x != null); if (!v.length || v.length < d.length) return { k: 'cant', thr };
    const pos = v.every(x => x > 0), neg = v.every(x => x < 0), big = v.every(x => Math.abs(x) >= thr), small = v.every(x => Math.abs(x) < thr);
    if ((pos || neg) && big) return { k: 'robust', who: pos ? 'A' : 'B', thr };
    if (pos || neg) return { k: 'consistent', who: pos ? 'A' : 'B', thr, allSmall: small };
    if (small) return { k: 'none', thr };
    return { k: 'depends', thr }; }
  function compare(A, B, ns) {
    const rows = VARIANTS.map(([k, label, o]) => { const ra = simulate(A, Object.assign({ ns, futScen: k === 'base' }, o)), rb = simulate(B, Object.assign({ ns, futScen: k === 'base' }, o));
      if (ra.error || rb.error) return { k, label, error: ra.error || rb.error };
      const a = outcomes(ra), b = outcomes(rb);
      const fp = a.fut && b.fut ? (() => { const ix = []; for (let s = 0; s < Math.min(a.fut.per.any.length, b.fut.per.any.length); s++) if (a.fut.per.any[s] && b.fut.per.any[s]) ix.push(s);
        return ix.length ? { n: ix.length, d: [0, 1].map(j => ix.reduce((t, s) => t + a.fut.per.any[s][j] - b.fut.per.any[s][j], 0) / ix.length) } : null; })() : null;
      return { k, label, a, b, pair: paired(a, b), futPair: fp, ra: k === 'base' ? ra : null, rb: k === 'base' ? rb : null }; });
    const ok = rows.filter(r => !r.error);
    const dl3 = ok.map(r => r.pair ? r.pair.sum : null), d27 = ok.map(r => r.pair ? r.pair.d[0] : null), dmv = ok.map(r => (r.a.mv + r.a.playerMv) - (r.b.mv + r.b.playerMv));   // everything acquired: rookies at consensus price + any traded-for player
    const missDiff = Math.max(...ok.map(r => Math.abs(r.a.unknown - r.b.unknown) / r.a.ns)), excl = Math.max(...ok.map(r => r.pair ? r.pair.excluded / r.a.ns : 1));
    return { rows, d: { lineup3: dl3, y27: d27, mv: dmv }, missDiff, excl,
      biasFlag: missDiff > 0.02 || excl > 0.10,   // unknown rates differ between strategies, or many paired drafts dropped
      fairFlag: excl > 0.10 };
  }
  Object.assign(PL, { simulate, outcomes, compare, applyOffer, prospects, capacity, VARIANTS, DEF, lineupFor, verdictOf, paired, cutList, slotPrice });

  /* ---------------- UI (Draft tab) ---------------- */
  const e = s => (typeof esc === 'function' ? esc(s) : String(s)); const pc = x => x == null ? '–' : (x > 0 && x < .005 ? '<1%' : Math.round(x * 100) + '%');
  const f1_ = x => x == null ? '–' : (+x).toFixed(1);
  const st = PL.state = { A: null, B: null, res: null, preset: null, ns: 1000 };
  function myPicks() { const D = window.HQ2draft; return D ? D.cur.filter(p => p.own === S.meRid) : []; }
  function presets() {
    const C = compute(), me = S.meRid, mp = myPicks(); if (mp.length < 3) return [];
    const pr = C.proj && C.proj[me]; let pos = 'TE';
    if (pr) { let worst = 0; pr.lineup.forEach((x, i) => { if (x.slot === 'FLEX') return; const d = (x.p ? x.p.pts : 0) - (C.proj.med[i] || 0); if (d < worst) { worst = d; pos = x.slot; } }); }
    const plan = (window.HQ2draft.plan.picks[mp[2].key] || [])[0] || ROOKIES[5][0];
    /* "wait" only means something if other teams pick in between: skip picks that come right after the first one (e.g. 1.12 and 2.01 back to back) */
    const cur = window.HQ2draft.cur, ix = k => cur.findIndex(p => p.key === k); const later = mp.slice(2).find(p => ix(p.key) > ix(mp[1].key) + 1) || mp[2];
    const b2b = mp.slice(2).filter(p => ix(p.key) === ix(mp[1].key) + 1).map(p => p.code);
    const price = DHQ.pick(mp[1], 'market');
    const vets = Object.keys(C.mkt).filter(id => C.owner[id] && C.owner[id] != me && ['QB', 'RB', 'WR', 'TE'].includes((DATA.players[id] || [])[1]) && C.mkt[id] >= price * .85 && C.mkt[id] <= price * 1.15 && (MODEL.players[id] || {}).tr)
      .sort((a, b) => MODEL.players[b].tr[1][0] - MODEL.players[a].tr[1][0]);
    const v = vets[0];
    return [
      { id: 1, label: `Best available vs ${pos} need`, why: `${pos} is your biggest gap vs the league median in your projected 2027 lineup`, A: { type: 'bpa' }, B: { type: 'need', pos, window: 5 } },
      { id: 2, label: `${plan} at ${mp[1].code} vs wait until ${later.code}`, why: `${plan} is the first name on your ${mp[2].code} plan.${b2b.length ? ` ${mp[1].code} and ${b2b.join(', ')} are back-to-back (nobody picks in between), so waiting from ${mp[1].code} to ${b2b[0]} changes nothing; the real wait is to ${later.code}.` : ''}`, A: { type: 'target', target: plan, at: mp[1].key }, B: { type: 'target', target: plan, at: later.key } },
      v ? { id: 3, label: `Keep ${mp[1].code} vs trade it for ${DATA.players[v][0]}`, why: `${DATA.players[v][0]} (${DATA.players[v][1]}, ${e((C.byRid[C.owner[v]] || {}).name || '')}) has about the same market value as ${mp[1].code}: ${f1_(C.mkt[v])} vs ${f1_(price)}. A hypothetical offer for illustration, not a real one.`,
        A: { type: 'bpa' }, B: { type: 'player', give: mp[1].key, partner: C.owner[v], playerId: v } } : null].filter(Boolean);
  }
  const desc = (x) => { if (!x) return '–'; const C = compute(); const code = k => (window.HQ2draft.cur.find(p => p.key === k) || {}).code || k;
    return { bpa: 'Best available by market consensus at every pick', need: `Best ${x.pos} if within ${x.window} market-rank spots of the best available`, target: `Take ${x.target} at ${code(x.at)} if he's there (pass on him before)`,
      tradedown: `Trade ${code(x.give)} to ${e((C.byRid[x.partner] || {}).name || '?')} for ${(x.get || []).map(code).join(' + ') || '?'}, then best available`,
      player: `Trade ${code(x.give)} to ${e((C.byRid[x.partner] || {}).name || '?')} for ${e((DATA.players[x.playerId] || ['?'])[0])}, then best available` }[x.type]; };

  function editor(side) { const C = compute(), x = st[side] || { type: 'bpa' }, mp = myPicks(); const others = C.teams.filter(t => t.rid != S.meRid);
    const opt = (v, l, cur) => `<option value="${e(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${e(l)}</option>`;
    const partnerPicks = x.partner ? C.picks.filter(p => p.own == x.partner).map(p => [p.key, `${p.y} ${p.code && p.y === C.years[0] ? p.code : ['', '1st', '2nd', '3rd'][p.rd]}${p.orig != x.partner ? ' (via ' + ((C.byRid[p.orig] || {}).name || '') + ')' : ''}`]) : [];
    const roster = x.partner ? (C.byRid[x.partner].players || []).filter(id => ['QB', 'RB', 'WR', 'TE'].includes((DATA.players[id] || [])[1])).sort((a, b) => (C.mkt[b] || 0) - (C.mkt[a] || 0)) : [];
    return `<div class="pn-ed" data-side="${side}"><b>Strategy ${side}</b> <select data-pn="type">${[['bpa', 'Best available'], ['need', 'Prioritize a position'], ['target', 'Target / wait on a player'], ['tradedown', 'Trade down (enter offer)'], ['player', 'Trade a pick for a player (enter offer)']].map(([v, l]) => opt(v, l, x.type)).join('')}</select>
      ${x.type === 'need' ? `<select data-pn="pos">${['QB', 'RB', 'WR', 'TE'].map(p => opt(p, p, x.pos || 'TE')).join('')}</select> within <input data-pn="window" type="number" min="0" max="30" value="${x.window ?? 8}" style="width:52px"> spots` : ''}
      ${x.type === 'target' ? `<select data-pn="target">${ROOKIES.slice(0, 40).map(r => opt(r[0], r[0], x.target)).join('')}</select> at <select data-pn="at">${mp.map(p => opt(p.key, p.code, x.at)).join('')}</select>` : ''}
      ${x.type === 'tradedown' || x.type === 'player' ? `give <select data-pn="give">${mp.map(p => opt(p.key, p.code, x.give)).join('')}</select> to <select data-pn="partner"><option value="">partner…</option>${others.map(t => opt(t.rid, t.name, x.partner)).join('')}</select>` : ''}
      ${x.type === 'tradedown' && x.partner ? `for <select data-pn="get" multiple size="4">${partnerPicks.map(([k, l]) => `<option value="${e(k)}" ${(x.get || []).includes(k) ? 'selected' : ''}>${e(l)}</option>`).join('')}</select>` : ''}
      ${x.type === 'player' && x.partner ? `for <select data-pn="playerId">${roster.map(id => opt(id, `${DATA.players[id][0]} (${DATA.players[id][1]}, mkt ${f1_(C.mkt[id])})`, x.playerId)).join('')}</select>` : ''}</div>`; }

  const VTXT = (v, unit) => ({ robust: `<b>${v.who} ahead in every assumption set</b> (every gap ≥ ${v.thr} ${unit})`,
    consistent: v.allSmall ? `<b>consistent direction (${v.who} in every set), small practical difference</b> (every gap < ${v.thr} ${unit})` : `<b>consistent direction (${v.who} in every set)</b>; some gaps below ${v.thr} ${unit}`,
    none: `<b>no meaningful difference</b> (direction varies, every gap < ${v.thr} ${unit})`, depends: `<b>depends on assumptions</b> (direction changes, some gaps ≥ ${v.thr} ${unit})`, cant: `<b>can't compare</b> (missing forecasts)` })[v.k];
  /* future-pick scenario rows (base assumption set): your 2028-29 lineups with your future picks' scenario rookies; received picks by position */
  function futHTML(r) { if (!window.FPS) return ''; if (!FPS.on || !r || !r.a || !r.a.fut) return `<h4 style="margin:8px 0 4px">Future picks (2028–29) <span class="pill">optional scenario</span></h4><p class="note">Off: the lineups above leave out 2028–29 picks' rookies, as before. A retrospective scenario (fixed rosters, preseason lineup policy) can stand them in with past rookies from comparable slots.</p>${FPS.toggle('planner')}`; const A = r.a.fut, B = r.b.fut, C = compute(), Y = [2028, 2029];
    const pk = k => { const p = C.picks.find(x => x.key === k); return p ? `${p.y} ${['', '1st', '2nd', '3rd'][p.rd]}${p.orig != S.meRid && C.byRid[p.orig] ? ' (via ' + e(C.byRid[p.orig].name) + ')' : ''}` : k; };
    const lu = m => m ? m.map(f1_).join(' / ') : '<span class="note">unknown</span>';
    const recRows = (lab, F) => F.rec.length ? ['early', 'mid', 'late'].map(b => `<tr><td>${lab}: received ${F.rec.map(pk).join(' + ')} lands ${b === 'mid' ? 'middle' : b}</td><td class="n">${lu(F.mean[b])}</td></tr>`).join('') : '';
    return `<h4 style="margin:8px 0 4px">Future picks (2028–29): fixed-roster contribution under a preseason lineup policy <span class="pill">optional scenario</span> ${DHQ.tag('assumption', 'Historical base rates by rookie-draft slot; not a forecast of the 2028 or 2029 class')}</h4>
      ${FPS.toggle('planner')}<p class="note">${FPS.WHAT()} The picks' market value stays in “Value, kept apart” below.</p>
      <div class="scroll"><table class="stt pn-fut"><tr><th>Lineup points per week incl. future-pick scenario rookies (base assumption set)</th><th class="n">2028 / 2029</th></tr>
        <tr><td>A (${A.own.length + A.rec.length} future picks: ${A.own.concat(A.rec).map(pk).join(', ') || 'none'})</td><td class="n">${lu(A.mean.any)}</td></tr>
        <tr><td>B (${B.own.length + B.rec.length} future picks: ${B.own.concat(B.rec).map(pk).join(', ') || 'none'})</td><td class="n">${lu(B.mean.any)}</td></tr>
        ${recRows('A', A)}${recRows('B', B)}
        <tr><td><b>Gap A − B</b>, matched scenarios ${DHQ.tag('assumption', 'Same simulated draft and the same past rookie for the same pick in A and B')}</td><td class="n">${r.futPair ? r.futPair.d.map(x => (x >= 0 ? '+' : '') + x.toFixed(1)).join(' / ') + ` <span class="note">(${r.futPair.n} paired)</span>` : '–'}</td></tr></table></div>
      <p class="note">Each 2028–29 pick is stood in for by past rookies taken at comparable rookie-draft slots (${RHIST.meta.classes.join(', ')} classes) with what they actually did in NFL seasons 1–2, including those who didn't play (completed seasons only: 2028 picks from the 2021–24 classes, 2029 picks from 2021–25). Each year stands in for one past class, every pick on a different slot; a pick lands anywhere in its round unless a row says otherwise. ${FPS.RETRO()} ${FPS.AVAILNOTE()} ${FPS.CLASSNOTE()} In-season promotion (starting a rookie after a hot first month) can't be modelled from season-level history, so a mid-season breakout's value is understated. A scenario rookie takes an active spot (cutting your lowest-projected player if the roster is full). ${A.pend.length ? `Left out (pending condition): ${A.pend.map(pk).join(', ')}. ` : ''}The rows above (2027 draft lineups) are unchanged. Scenario assumptions, not validated forecasts; the future classes are unknown.</p>`; }
  function resultsHTML(res) { if (!res) return ''; if (res.error) return `<p class="note" style="color:var(--bad)">${e(res.error)}</p>`;
    const base = res.rows[0]; const A = base.a, B = base.b, T = PL.THR;
    const rng_ = d => { const v = d.filter(x => x != null); return v.length ? `A − B ranges ${Math.min(...v) >= 0 ? '+' : ''}${Math.min(...v).toFixed(1)} to ${Math.max(...v) >= 0 ? '+' : ''}${Math.max(...v).toFixed(1)}` : ''; };
    const V = (k, unit) => `${VTXT(verdictOf(res.d[k], T[k]), unit)} <span class="note">(${rng_(res.d[k])})</span>`;
    const sens = k => [0.5, 1, 2].map(f => { const v = verdictOf(res.d[k], T[k] * f); return `${T[k] * f}: ${({ robust: v.who + ' ahead', consistent: (v.allSmall ? 'consistent, small' : 'consistent') + ' (' + v.who + ')', none: 'no meaningful difference', depends: 'depends', cant: '–' })[v.k]}`; }).join(' · ');
    const avTable = (R) => { const top = R.P.map((p, i) => ({ p, i })).sort((a, b) => a.p.cmu - b.p.cmu).slice(0, 10);
      return `<table class="stt"><tr><th>Prospect <span class="note">(market consensus)</span></th>${R.mine.map(pk => `<th class="n">${pk.code}<div class="note">there · you take</div></th>`).join('')}</tr>
        ${top.map(({ p, i }) => `<tr><td>#${p.cmu.toFixed(1)} ${e(p.n)} <span class="note">${p.pos}</span></td>${R.mine.map(pk => `<td class="n">${pc(R.avail[pk.key][i] / R.ns)} · <b>${pc(R.sel[pk.key][i] / R.ns)}</b></td>`).join('')}</tr>`).join('')}</table>`; };
    const tierT = o => `<table class="stt"><tr><th>Pick</th>${[1, 2, 3, 4, 5].map(t => `<th class="n">${e(TIERS[t][1].split('·')[0])}</th>`).join('')}</tr>${o.tiers.map(r => `<tr><td>${r.code}</td>${[1, 2, 3, 4, 5].map(t => `<td class="n">${pc(r.t[t])}</td>`).join('')}</tr>`).join('')}</table>`;
    const side = (lab, o, R) => `<div><h4 style="margin:6px 0">${lab}: ${e(desc(lab === 'A' ? st.A : st.B))}</h4>
      <div class="note"><b>Most likely haul</b> ${DHQ.tag('assumption')}</div><table class="stt">${o.combos.map(([k, p]) => `<tr><td style="white-space:normal">${e(k.replace(/ \+ /g, ', ')) || '–'}</td><td class="n">${pc(p)}</td></tr>`).join('')}</table>
      <div class="note" style="margin-top:6px"><b>Availability before each of your picks vs your selection</b> (there · you take) ${DHQ.tag('assumption')}</div>${avTable(R)}
      <div class="note" style="margin-top:6px"><b>Chance at least one player of each tier is still there</b>: the drop from one of your picks to the next is the cost of passing ${DHQ.tag('assumption')}</div>${tierT(o)}</div>`;
    const lu = o => o.lineup ? o.lineup.map(f1_).join(' / ') : `<span class="note">unknown</span>`;
    const pr = r => r.pair ? `${r.pair.d.map(x => (x >= 0 ? '+' : '') + x.toFixed(1)).join(' / ')} <span class="note">(${r.pair.n} paired)</span>` : '–';
    const row = r => r.error ? `<tr><td>${e(r.label)}</td><td colspan="5" class="note">${e(r.error)}</td></tr>` : `<tr><td>${e(r.label)}</td><td class="n">${pc(r.a.unknown / r.a.ns)} / ${pc(r.b.unknown / r.b.ns)}</td><td class="n">${pr(r)}</td><td class="n">${lu(r.a)}</td><td class="n">${lu(r.b)}</td><td class="n">${f1_(r.a.mv + r.a.playerMv)} / ${f1_(r.b.mv + r.b.playerMv)}</td></tr>`;
    const ex = o => o.exch ? `${f1_(o.exch.give)} → ${f1_(o.exch.get)} <span class="note">(net ${o.exch.get - o.exch.give >= 0 ? '+' : ''}${f1_(o.exch.get - o.exch.give)})</span>` : '<span class="note">no trade</span>';
    const cutsT = o => o.cutTop.length ? o.cutTop.map(c => `${e(c.n)} <span class="note">(${pc(c.share)} of drafts; proj ${f1_(c.p)} PPG best year, mkt ${f1_(c.mv)})</span>`).join(' · ') : '<span class="note">none</span>';
    const cap = A.cap;
    return `<div class="pn-res">
      ${res.biasFlag ? `<p class="pn-flag">⚠ Possible missing-outcome bias: ${res.missDiff > 0.02 ? `the strategies' unknown-lineup rates differ by up to ${pc(res.missDiff)}` : ''}${res.missDiff > 0.02 && res.excl > 0.1 ? ' and ' : ''}${res.excl > 0.1 ? `up to ${pc(res.excl)} of paired drafts had to be dropped` : ''}. Lineup gaps below use only drafts where both strategies' lineups are known, but if the unknown drafts differ systematically the gap can still be biased. Not resolved.</p>` : ''}
      <h4 style="margin:4px 0">Does the answer change when the assumptions change?</h4><ul class="note" style="margin:4px 0">
        <li>Lineup points per week, 2027–29 summed, paired drafts (scenario): ${V('lineup3', 'PPG')}</li><li>2027 lineup points per week, paired (scenario): ${V('y27', 'PPG')}</li><li>Market value acquired (rookies at consensus-slot prices + any traded-for player): ${V('mv', 'value pts')}</li></ul>
      <div class="scroll"><table class="stt"><tr><th>Assumption set (shared random drafts)</th><th class="n">Lineup unknown A / B</th><th class="n">Gap A − B, PPG/wk '27/'28/'29 ${DHQ.tag('assumption', 'Paired: only drafts where BOTH lineups are known')}</th><th class="n">A lineup</th><th class="n">B lineup</th><th class="n">Value A / B ${DHQ.tag('market', 'Market value acquired: rookies at consensus-slot prices + any traded-for player')}</th></tr>${res.rows.map(row).join('')}</table></div>
      <p class="note"><b>Constant-production scenario:</b> each rookie's 2027 lineup contribution is the base rate for past players drafted near his NFL big-board rank (the rank stands in for draft slot, untested), and the <b>same number is repeated for 2028 and 2029</b>. Rookie development is not modeled. Veterans use their tested projections for each year.</p>
      ${futHTML(base)}
      <h4 style="margin:8px 0 4px">Value, kept apart</h4><table class="stt"><tr><th></th><th class="n">A</th><th class="n">B</th></tr>
        <tr><td>Immediate exchange at today's market prices (what you give → what you get) ${DHQ.tag('market')}</td><td class="n">${ex(A)}</td><td class="n">${ex(B)}</td></tr>
        <tr><td>Rookies acquired, valued where the consensus usually takes them ${DHQ.tag('market')}</td><td class="n">${f1_(A.mv)}</td><td class="n">${f1_(B.mv)}</td></tr>
        <tr><td>Established player acquired ${DHQ.tag('market')}</td><td class="n">${A.playerMv ? f1_(A.playerMv) : '–'}</td><td class="n">${B.playerMv ? f1_(B.playerMv) : '–'}</td></tr>
        <tr><td><b>Total market value acquired</b> (rookies + player) ${DHQ.tag('market')}</td><td class="n"><b>${f1_(A.mv + A.playerMv)}</b></td><td class="n"><b>${f1_(B.mv + B.playerMv)}</b></td></tr>
        <tr><td>Future picks kept (2028–29) / market value</td><td class="n">${A.futPicks} / ${f1_(A.futVal)}</td><td class="n">${B.futPicks} / ${f1_(B.futVal)}</td></tr></table>
      <p class="note">All values use the page's market measure (FantasyPros 45% + KTC 35% + FantasyCalc 20%; FantasyPros as of ${e(DATA.asof)}, KTC ${e(DATA.ktcasof || '–')}, FantasyCalc ${e(DATA.fcasof || '–')}) for every item: picks, prospects (at their consensus slot) and players. <b>Why an equal-price pick-for-player trade can show a market-value gap:</b> the trade itself is roughly even (first row). But when you keep the pick, the rookie you take there is valued at the slot where the market usually takes <i>him</i>, and players on your board often go earlier than your pick, so he's usually worth more than the slot you used. Trading the pick gives that up. That's a modelling consequence of valuing prospects at consensus price, not a guaranteed gain.</p>
      <h4 style="margin:8px 0 4px">Roster space ${DHQ.heurPill('Assumes your roster is unchanged until the draft and every drafted rookie is taxi-eligible')}</h4>
      <p class="note">Now: ${cap.active}/${cap.activeMax} active, ${cap.taxi}/${cap.taxiMax} taxi, ${cap.ir}/${cap.irMax} IR. Open: <b>${cap.activeFree} active + ${cap.taxiFree} taxi</b>. IR spots can't hold healthy draftees, and an established player needs an active spot. Average cuts needed: A ${f1_(A.overflow)}, B ${f1_(B.overflow)}. Cuts are your lowest-<i>projected</i> players, not lowest market value: near-zero market value isn't zero usefulness. Lineups above are computed without the cut players.<br>Most often cut, A: ${cutsT(A)}<br>Most often cut, B: ${cutsT(B)}</p>
      <h4 style="margin:8px 0 4px">Rule settings and sensitivity ${DHQ.heurPill()}</h4>
      <p class="note">Minimum gaps that count (rules of thumb, editable): lineup 2027–29 <input data-thr="lineup3" type="number" step="0.1" value="${T.lineup3}" style="width:56px"> PPG per week summed over 3 seasons · 2027 <input data-thr="y27" type="number" step="0.1" value="${T.y27}" style="width:56px"> PPG per week · market value acquired <input data-thr="mv" type="number" step="0.5" value="${T.mv}" style="width:56px"> value points on the page's market scale.</p>
      <table class="stt"><tr><th>Verdict at half / current / double the minimum</th><th>Result</th></tr><tr><td>Lineup 2027–29</td><td>${sens('lineup3')}</td></tr><tr><td>2027 lineup</td><td>${sens('y27')}</td></tr><tr><td>Market value acquired</td><td>${sens('mv')}</td></tr></table>
      ${res.win ? `<table class="stt" style="margin-top:6px"><tr><th>Positional window (board spots; base assumptions)</th><th class="n">Paired lineup gap A − B (2027–29 summed)</th><th class="n">Market value gap A − B</th><th class="n">Lineup unknown A / B</th></tr>${res.win.map(w => `<tr><td>${w.w} spots${w.w === res.winCur ? ' (current)' : ''}</td><td class="n">${w.l == null ? '–' : (w.l >= 0 ? '+' : '') + w.l.toFixed(1)}</td><td class="n">${(w.m >= 0 ? '+' : '') + w.m.toFixed(1)}</td><td class="n">${w.u}</td></tr>`).join('')}</table>` : ''}
      <div style="margin-top:8px">${side('A', A, base.ra)}</div><div style="margin-top:12px;border-top:1px solid var(--line);padding-top:6px">${side('B', B, base.rb)}</div>
      <p class="note">${st.ns.toLocaleString()} simulated drafts per strategy per assumption set. A and B face the same random drafts (seed ${DEF.seed}): every prospect's draft-day market noise and every opponent's taste noise are drawn before anyone picks, so they're identical for both strategies. Opponents still react to what's left and to who owns which pick. Your picks follow your board. These are scenarios under the simulator's assumptions; no strategy here is proven optimal.</p></div>`; }

  PL.card = function () { if (!window.HQ2draft) return ''; const ps = presets();
    return `<div class="card scroll" id="pncard"><h3>🧭 Whole-draft planner: compare strategies across all your picks ${DHQ.tag('assumption', 'Simulator scenarios, not validated odds')}</h3>
      <p class="note" style="margin-top:-4px">Your ${myPicks().length} picks: ${myPicks().map(p => p.code).join(', ')}${(() => { const cur = window.HQ2draft.cur, mp = myPicks(); const bb = mp.filter((p, i) => i && cur.indexOf(cur.find(x => x.key === p.key)) === cur.indexOf(cur.find(x => x.key === mp[i - 1].key)) + 1).map((p, i) => p.code);
        return bb.length ? ` (back-to-back with the pick before: ${bb.join(', ')}; nobody picks in between, so "waiting" across them changes nothing)` : ''; })()}.${(() => { const um = PL.unmodeled(compute()); return um.length ? ` <b>Incomplete:</b> your lineup totals leave out ${e(um.map(id => (DATA.players[id] || [id])[0]).join(', '))} (no forecast).` : ''; })()} Both strategies face the same simulated drafts; the answer is checked against 7 sets of assumptions about how opponents draft and which rankings they follow.</p>
      <div class="row">${ps.map(p => `<button class="chip ${st.preset === p.id ? 'on' : ''}" data-pnpre="${p.id}" title="${e(p.why)}">${p.id} · ${e(p.label)}</button>`).join('')}</div>
      <div class="two">${editor('A')}${editor('B')}</div>
      <div class="row" style="margin-top:6px"><button class="b" id="pnrun">Compare A vs B</button><span class="note" id="pnmsg">${st.res ? '' : 'Pick a preset or set up A and B, then compare.'}</span></div>
      ${resultsHTML(st.res)}</div>`; };
  PL.run = function () { const A = st.A || { type: 'bpa' }, B = st.B || { type: 'bpa' }; st.res = compare(A, B, st.ns);
    const needSide = A.type === 'need' ? 'A' : B.type === 'need' ? 'B' : null;
    if (needSide && !st.res.error) { const cur = (needSide === 'A' ? A : B).window ?? 5; st.res.winCur = cur;
      st.res.win = [2, 5, 8, 12].map(w => { const AA = needSide === 'A' ? Object.assign({}, A, { window: w }) : A, BB = needSide === 'B' ? Object.assign({}, B, { window: w }) : B;
        const a = outcomes(simulate(AA, { ns: st.ns })), b = outcomes(simulate(BB, { ns: st.ns })), pq = paired(a, b);
        return { w, l: pq ? pq.sum : null, m: (a.mv + a.playerMv) - (b.mv + b.playerMv), u: `${pc(a.unknown / a.ns)} / ${pc(b.unknown / b.ns)}` }; }); }
    return st.res; };
  PL.bind = function () { const c = document.getElementById('pncard'); if (!c) return; const rr = () => { const y = scrollY; render(); scrollTo(0, y); };
    c.querySelectorAll('[data-pnpre]').forEach(b => b.onclick = () => { const p = presets().find(x => x.id == b.dataset.pnpre); st.A = Object.assign({}, p.A); st.B = Object.assign({}, p.B); st.preset = p.id; st.res = null; rr(); });
    c.querySelectorAll('.pn-ed').forEach(ed => { const side = ed.dataset.side; ed.querySelectorAll('[data-pn]').forEach(inp => inp.onchange = () => { const x = st[side] = Object.assign({ type: 'bpa' }, st[side]); const k = inp.dataset.pn;
      x[k] = k === 'window' ? +inp.value : k === 'partner' ? +inp.value : k === 'get' ? [...inp.selectedOptions].map(o => o.value) : inp.value;
      if (k === 'type') { Object.keys(x).forEach(kk => kk !== 'type' && delete x[kk]); if (x.type === 'need') { x.pos = 'TE'; x.window = 8; } if (x.type === 'target') { x.target = ROOKIES[5][0]; x.at = myPicks()[1].key; } if (x.type === 'tradedown' || x.type === 'player') x.give = myPicks()[1].key; }
      st.preset = null; st.res = null; rr(); }); });
    c.querySelectorAll('[data-thr]').forEach(inp => inp.onchange = () => { const v = parseFloat(inp.value); if (v > 0) PL.THR[inp.dataset.thr] = v; rr(); });
    const run = document.getElementById('pnrun'); if (run) run.onclick = () => { document.getElementById('pnmsg').textContent = 'Running…'; setTimeout(() => { PL.run(); rr(); }, 30); }; };
  const css = document.createElement('style'); css.textContent = `.pn-fut td:first-child{white-space:normal;min-width:180px}.pn-fut td.n{white-space:nowrap}@media(max-width:760px){.pn-fut td:first-child{min-width:0;max-width:190px}.pn-fut th:first-child{white-space:normal}}.pn-ed{background:var(--panel2);border-radius:8px;padding:8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}.pn-ed select,.pn-ed input{max-width:240px}
.pn-flag{border:1px dashed var(--bad);color:var(--bad);border-radius:8px;padding:6px 10px;font-size:12.5px}.pn-res h4{font-size:13px}`; document.head.appendChild(css);
})();

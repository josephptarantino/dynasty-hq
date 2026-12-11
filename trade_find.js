/* Trade Finder 2.0 (Checkpoint 6, Dec 10 2026): engine v2 + Trade Lab card. LOCAL PREVIEW ONLY.
   Not loaded by dashboard/index.html. The preview (scripts/preview_tf.sh) copies dashboard/ to build/preview_tf/ and adds one
   <script> tag for this file. It never sends anything anywhere: no network calls, no Sleeper writes, no saved-settings writes
   (its own controls live in memory only).

   ENGINE v2 (window.TFX). Same problem as the Checkpoint 5 research engine (research/trade_opt.js, kept unchanged), with two changes:
     1. rookieMove (default ON): a 2027 pick's projected rookie moves WITH the pick. The page's lineup helper (hq2.js pools/rookiesOf)
        adds rookies by who owns the pick BEFORE the trade, so a traded 2027 pick's rookie stayed in the old owner's lineup.
        Here a side's rookies = the 2027 picks it owns AFTER the trade (the same pick set TSCN.after already uses for roster spots).
        The rookie is the page's "most likely draft" choice at that slot (hq2.js HQ2sim det run), or the round/position base rate
        when he has no forecast of his own: a projection, never a certainty. 2028+ picks have no rookie: they stay out of lineups
        and are shown separately as draft capital (market value).
     2. pickCredit (default OFF): the Coach's rule of thumb (pick market value / 20 per point) is an experimental toggle. When it is on
        together with rookieMove, a 2027 pick whose rookie is already counted in the lineup gets NO credit (no double counting).
   Objective  J(G,R) = sum_y w_y [L_y(players after, rookies after) - L_y(players now, rookies now)] + c * [cv(R) - cv(G)] / 20
     L_y = best legal lineup (DHQ.lineup, the page's own function), w = rebuild {2028: .5, 2029: .5} | contend {2027: 1}
     cv(x) = market value of pick x if it carries no counted rookie (or rookieMove is off), else 0; players 0.  c = 1 if credit on, else 0.
   Exactness proof (re-derived for v2). Let an "item" be a player or a counted rookie. With non-negative points and the league's slots
   (fixed slots + flex slots that all accept the same positions), DHQ.lineup's greedy fill is optimal, so L is
     monotone      L(X) <= L(Y) for X ⊆ Y                (a lineup of X is a lineup of Y)
     subadditive   L(X ∪ Y) <= L(X) + L(Y)               (split the best lineup of X ∪ Y by where each item came from)
   After the trade my items are a subset of (M \ G) ∪ R (cuts only remove players), so for every pair
     J <= UB1(R)   = sum_y w_y [L(M ∪ R) - L(M)] + c [cv(R) - cv(G)] / 20
     J <= UB2(G,R) = sum_y w_y [L(M \ G) + L(R) - L(M)] + c [cv(R) - cv(G)] / 20
   (w >= 0; the credit term is exact). Both assumptions are CHECKED at run time (assume.nonneg, assume.greedy); if either fails the
   result is labelled not exact. Packages are visited by descending UB1; a pair is scored only if min(UB1, UB2) > K-th best; a
   partner stops when UB1 <= K-th best. Unlimited budget -> top K exact over the defined space; budget or Cancel -> "not exact".
   Space: QB/RB/WR/TE players and picks with market value >= minValue (0.5), at most kG / kR per side, every other team (or one).

   RUNS IN SLICES. TFX.start() runs the search as a generator in ~12 ms slices (MessageChannel), so the page never freezes; it can be
   cancelled between slices. A Web Worker is not used: the engine needs the page's live objects (compute(), MODEL, DHQ, TSCN), which a
   worker cannot share. TFX.search() runs the same generator to completion synchronously (tests, scripts).
*/
(function () {
  'use strict';
  if (!window.HQ2fn || !window.TSCN || !window.DHQ) return;
  const F = window.HQ2fn, TS = window.TSCN, D = window.DHQ;
  const POSL = ['QB', 'RB', 'WR', 'TE'];
  const W = { rebuild: [0, 0.5, 0.5], contend: [1, 0, 0] };
  const DEF = { kG: 3, kR: 3, tol: 0.10, objective: 'rebuild', pickCredit: 0, rookieMove: true, minValue: 0.5, topK: 10, budget: 2e6,
                untouchable: [], mustGive: [], mustGet: [], giveOnly: null, getOnly: null, giveKinds: ['player', 'pick'], getKinds: ['player', 'pick'],
                needPos: null, keepPickYears: [], keepPickRounds: [], allowConditional: false, partnerMinGain: null, partners: null,
                minGive: 1, minGet: 1, mixed: false, veteranAge: null, sliceMs: 12 };
  const age = (id, y) => { const b = (P(id) || {}).b; return b ? (Date.UTC(y, 8, 1) - Date.parse(b)) / 3.15576e10 : null; };
  const now = () => performance.now();

  function combos(arr, k, min) { const out = []; const n = arr.length;
    const rec = (s, cur) => { if (cur.length >= min) out.push(cur.slice()); if (cur.length === k) return;
      for (let i = s; i < n; i++) { cur.push(arr[i]); rec(i + 1, cur); cur.pop(); } };
    rec(0, []); return out; }

  /* ---- lineup items: players + counted rookies (identical to hq2.js pools/rookiesOf; TFX.L(players, owned picks) == HQ2fn.gain is tested) ---- */
  function rookieOf(C, p) {
    if (!p || p.y !== C.years[0] || !p.rookie) return null;
    const pr = MODEL.pros[p.rookie[0]], f = pr && pr.avg ? (pr.avg[3] || 0) : null;
    const br = f == null ? D.rookieBase(p.code, p.rookie[1]) : null, ppg = f != null ? f : br ? br.ppg : null;
    return ppg == null ? null : { k: 'r' + p.code, n: p.rookie[0], pos: p.rookie[1], pts: ppg, rk: 1, code: p.code, base: !!br, pick: p.key };
  }
  const ownedPicks = (C, rid) => C.picks.filter(p => p.own === rid);
  const rookiesFor = (C, picks) => picks.map(p => rookieOf(C, p)).filter(Boolean);
  function L(ids, rk, y) {
    const pool = ids.filter(id => POSL.includes(F.pp(id)) && hasF(id, y)).map(id => ({ k: id, id, n: F.nm(id), pos: F.pp(id), pts: F.pj(id, y) }));
    rk.forEach(r => pool.push({ k: r.k, n: r.n, pos: r.pos, pts: r.pts, rk: 1, code: r.code }));
    return D.lineup(pool);
  }
  const Lt = (ids, rk, y) => L(ids, rk, y).total;
  /* MISSING vs ZERO (Checkpoint 8): the page's rule (hq2.js hasF). A player with no forecast is left out of lineups (never 0) and
     never offered in a package (his lineup effect is unknown). Teams holding such players get their totals marked incomplete. */
  const hasF = (id, y) => (window.HQ2ol && HQ2ol.hasF) ? HQ2ol.hasF(id, y) : !!((MODEL.players[id] || {}).tr || [])[y];
  const modeled = id => [0, 1, 2].every(y => hasF(id, y));
  const unmodeledOf = (C, rid) => C.byRid[rid].players.filter(id => POSL.includes(F.pp(id)) && !modeled(id));

  /* run-time checks of the two assumptions behind the bounds */
  function assumptions(C, teams) {
    const SL = D.slots(), flex = SL.filter(s => !POSL.includes(s)).map(s => POSL.filter(p => D.slotOk(s, p)).join(','));
    const greedy = new Set(flex).size <= 1;
    let neg = null;
    for (const rid of teams) { for (const id of C.byRid[rid].players) { if (!POSL.includes(F.pp(id))) continue;
        for (let y = 0; y < 3; y++) if (F.pj(id, y) < 0) { neg = neg || { id, y }; } }
      rookiesFor(C, ownedPicks(C, rid)).forEach(r => { if (r.pts < 0) neg = neg || { id: r.k }; }); }
    return { greedy, nonneg: !neg, slots: SL.join(' '), why: [greedy ? null : 'flex slots accept different positions', neg ? 'a negative projection' : null].filter(Boolean) };
  }

  function assets(C, rid, o, side) {
    const t = C.byRid[rid], kinds = side === 'give' ? o.giveKinds : o.getKinds, un = new Set(o.untouchable), out = [];
    const only = side === 'give' ? o.giveOnly : o.getOnly, onlyS = only && only.length ? new Set(only) : null;
    const must = new Set(side === 'give' ? o.mustGive : o.mustGet);
    const allowed = k => !onlyS || onlyS.has(k) || must.has(k);
    if (kinds.includes('player')) t.players.forEach(id => { if (!POSL.includes(F.pp(id)) || !modeled(id)) return; const v = F.mval(id) || 0;
      if (v < o.minValue || un.has(id) || !allowed(id)) return;
      if (side === 'get' && o.veteranAge && !(age(id, C.years[0]) >= o.veteranAge)) return;
      out.push({ k: id, v, pl: true, pos: F.pp(id), lab: F.nm(id), rk: null, cv: 0 }); });
    if (kinds.includes('pick')) C.picks.forEach(p => { if (p.own != rid) return; const v = F.npv(p) || 0;
      if (v < o.minValue || un.has(p.key) || !allowed(p.key)) return;
      if (p.obl && p.obl.status === 'pending' && !o.allowConditional) return;
      if (side === 'give' && (o.keepPickYears.includes(p.y) || o.keepPickRounds.includes(p.rd))) return;
      const rk = o.rookieMove ? rookieOf(C, p) : null;
      out.push({ k: p.key, v, pk: p, lab: p.label || p.key, rk, cv: rk ? 0 : v }); });
    out.sort((a, b) => b.v - a.v || String(a.k).localeCompare(String(b.k)));
    return out;
  }

  /* one side after the trade: players (with the Trade Lab's own cut order when over the limit) and the rookies it then holds */
  function sideAfter(C, rid, other, outKeys, inKeys, o) {
    const sel = new Set([...outKeys, ...inKeys]);
    const a = TS.after(C, rid, other, sel); let keep = a.keep.concat(a.inc), cuts = [];
    if (a.over > 0) { cuts = TS.candidates(C, a.keep.concat(a.inc).filter(id => !a.irKeep.includes(id)), a.irKeep).slice(0, a.over).map(c => c.id);
      keep = keep.filter(id => !cuts.includes(id)); }
    const picks = o.rookieMove ? a.rookPicks : ownedPicks(C, rid).filter(p => p.y === C.years[0]);   // rookPicks = 2027 picks held after the trade
    return { keep, cuts, over: a.over, rk: rookiesFor(C, picks) };
  }

  /* exact score of one package (also used by the tests as the independent recompute) */
  function score(C, me, other, o, G, R, base) {
    const w = W[o.objective], A = sideAfter(C, me, other, G.map(x => x.k), R.map(x => x.k), o);
    const d = [0, 1, 2].map(y => Lt(A.keep, A.rk, y) - base[y]);
    const lineup = d.reduce((s, x, y) => s + w[y] * x, 0);
    const credit = o.pickCredit * (R.reduce((a, x) => a + x.cv, 0) - G.reduce((a, x) => a + x.cv, 0)) / 20;
    return { J: lineup + credit, lineup, credit, d, cuts: A.cuts, keep: A.keep, rk: A.rk };
  }

  /* ---- the search as a generator (yields between slices) ---- */
  function* gen(C, o, me, st, bestAll) {
    const w = W[o.objective], ys = [0, 1, 2].filter(y => w[y]);
    const M = C.byRid[me].players, myRk = rookiesFor(C, ownedPicks(C, me));
    const base = [0, 1, 2].map(y => Lt(M, myRk, y));
    st.base = base;
    const tick = () => (++st.n & 31) === 0 && now() > st.deadline;
    const val = s => s.reduce((a, x) => a + x.v, 0), cred = s => s.reduce((a, x) => a + x.cv, 0) * o.pickCredit / 20;
    // my side: computed once, shared by every partner
    const Am = assets(C, me, o, 'give'), mg = new Set(o.mustGive);
    if ([...mg].some(k => !Am.some(x => x.k === k))) { st.note = 'a must-send asset is not offerable (untouchable, conditional or below the value floor)'; return; }
    const Gs = combos(Am, o.kG, o.minGive).filter(g => [...mg].every(k => g.some(x => x.k === k)));
    const G = [];
    for (const g of Gs) {
      const ids = new Set(g.filter(x => x.pl).map(x => x.k)), gone = new Set(g.filter(x => x.rk).map(x => x.rk.k));
      const rest = M.filter(id => !ids.has(id)), rkRest = myRk.filter(r => !gone.has(r.k));
      G.push({ g, v: val(g), c: cred(g), loss: ys.reduce((a, y) => a + w[y] * (base[y] - Lt(rest, rkRest, y)), 0),
               mixed: g.some(x => x.pl) && g.some(x => !x.pl) });
      if (tick()) yield;
    }
    G.sort((a, b) => a.v - b.v); const gv = G.map(x => x.v);
    const lo = x => { let a = 0, b = gv.length; while (a < b) { const m = (a + b) >> 1; if (gv[m] < x) a = m + 1; else b = m; } return a; };
    const partners = (o.partners || C.teams.map(t => t.rid)).filter(r => r != me);
    st.partnersTotal = partners.length;
    for (const other of partners) {
      // perPartner: an exact top K for EACH partner (own threshold); otherwise one exact top K over all partners
      const best = o.perPartner ? (st.lists[other] = []) : bestAll;
      const kth = () => best.length >= o.topK ? best[best.length - 1].J : -Infinity;
      const Ap = assets(C, other, o, 'get'), mt = new Set(o.mustGet);
      if ([...mt].some(k => !Ap.some(x => x.k === k))) { st.partnersDone++; continue; }
      let Rs = combos(Ap, o.kR, o.minGet).filter(r => [...mt].every(k => r.some(x => x.k === k)));
      if (o.needPos) Rs = Rs.filter(r => r.some(x => (x.pl && o.needPos.includes(x.pos)) || (x.rk && o.needPos.includes(x.rk.pos))));
      st.gSets = G.length; st.rSets += Rs.length; st.pairs += G.length * Rs.length;
      const R = [];
      for (const r of Rs) {
        const ids = r.filter(x => x.pl).map(x => x.k), rr = r.filter(x => x.rk).map(x => x.rk);
        R.push({ r, v: val(r), c: cred(r), add: ys.reduce((a, y) => a + w[y] * (Lt(M.concat(ids), myRk.concat(rr), y) - base[y]), 0),
                 alone: ys.reduce((a, y) => a + w[y] * Lt(ids, rr, y), 0), mixed: r.some(x => x.pl) && r.some(x => !x.pl) });
        if (tick()) yield;
      }
      R.forEach(x => { x.ub1 = x.add + x.c; }); R.sort((a, b) => b.ub1 - a.ub1 || a.v - b.v);
      const pPl = C.byRid[other].players, pRk = rookiesFor(C, ownedPicks(C, other));
      const pBase = [0, 1, 2].map(y => Lt(pPl, pRk, y));
      for (const r of R) {
        if (r.ub1 <= kth()) { st.prunedR++; break; }
        const a = lo(r.v * (1 - o.tol) - 1e-12), bnd = r.v / (1 - o.tol) + 1e-12;
        for (let i = a; i < G.length && G[i].v <= bnd; i++) { const g = G[i]; st.fairPairs++;
          if (tick()) yield;
          if (o.mixed && !(g.mixed || r.mixed)) continue;
          const ub = Math.min(r.ub1, r.alone - g.loss + r.c) - g.c;
          if (ub <= kth()) { st.prunedPairs++; continue; }
          if (st.evals >= o.budget) { st.budgetHit = true; return; }
          st.evals++;
          const ins = r.r.map(x => x.k), outs = g.g.map(x => x.k);
          if (TS.validate(C, me, other, new Set([...ins, ...outs])).length) { st.illegal++; continue; }
          const sc = score(C, me, other, o, g.g, r.r, base);
          if (sc.J > ub + 1e-9) st.boundViolations++;   // never expected: the proof above; counted so a test can catch it
          const P2 = sideAfter(C, other, me, ins, outs, o);
          const pd = [0, 1, 2].map(y => Lt(P2.keep, P2.rk, y) - pBase[y]);
          if (o.partnerMinGain != null && (W[o.objective === 'rebuild' ? 'contend' : 'rebuild'].reduce((s, wy, y) => s + wy * pd[y], 0)) < o.partnerMinGain) continue;
          if (sc.J <= kth()) continue;
          const rec = { partner: other, give: outs, get: ins, giveLab: g.g.map(x => x.lab), getLab: r.r.map(x => x.lab),
                        giveV: g.g.map(x => x.v), getV: r.r.map(x => x.v), vGive: g.v, vGet: r.v,
                        fairGap: (r.v - g.v) / Math.max(r.v, g.v), J: sc.J, lineup: sc.lineup, credit: sc.credit, myDelta: sc.d,
                        myCuts: sc.cuts, partnerCuts: P2.cuts, partnerDelta: pd,
                        rookiesIn: r.r.filter(x => x.rk).map(x => x.rk), rookiesOut: g.g.filter(x => x.rk).map(x => x.rk),
                        key: other + '|' + outs.slice().sort().join(',') + '>' + ins.slice().sort().join(',') };
          best.push(rec); best.sort(order);
          if (best.length > o.topK) best.length = o.topK;
        }
      }
      st.partnersDone++;
      yield;
    }
  }

  /* ranking: score, then (on an exact tie) the smaller package, then the fairer price, then a fixed key: deterministic */
  const nA = r => r.give.length + r.get.length;
  const order = (x, y) => (y.J - x.J > 1e-9 ? 1 : x.J - y.J > 1e-9 ? -1 : 0) || nA(x) - nA(y) || Math.abs(x.fairGap) - Math.abs(y.fairGap) || (x.key < y.key ? -1 : 1);
  function newState() { return { n: 0, deadline: Infinity, gSets: 0, rSets: 0, pairs: 0, fairPairs: 0, evals: 0, prunedPairs: 0, prunedR: 0,
    illegal: 0, lists: {}, budgetHit: false, boundViolations: 0, partnersDone: 0, partnersTotal: 0, slices: 0, maxSliceMs: 0, note: null }; }

  function finish(C, o, me, st, best, t0, status) {
    const as = assumptions(C, [me, ...(o.partners || C.teams.map(t => t.rid)).filter(r => r != me)]);
    if (o.perPartner) { best.length = 0; Object.values(st.lists).forEach(l => best.push(...l)); best.sort(order); }
    const exact = status === 'done' && !st.budgetHit && as.greedy && as.nonneg && !st.boundViolations;
    const unm = [me, ...(o.partners || C.teams.map(t => t.rid)).filter(r => r != me)].flatMap(rid => unmodeledOf(C, rid).map(id => ({ id, n: F.nm(id), rid })));
    best.forEach(r => { r.incomplete = unm.filter(u => u.rid == r.partner || u.rid == me).map(u => u.n); });
    return { unmodeled: unm, top: best, stats: st, status: status === 'cancelled' ? 'cancelled' : st.budgetHit ? 'budget' : 'done', exact, assume: as,
             ms: now() - t0, maxSliceMs: st.maxSliceMs, slices: st.slices, base: st.base,
             perPartner: !!o.perPartner, objective: o.objective, tol: o.tol, kG: o.kG, kR: o.kR, minValue: o.minValue, pickCredit: o.pickCredit, rookieMove: o.rookieMove, me };
  }

  /* synchronous: run the generator to the end */
  function search(opts) {
    const o = Object.assign({}, DEF, opts || {}); const C = o.C || compute(); const me = o.me != null ? o.me : S.meRid;
    const st = newState(), best = [], t0 = now(); const it = gen(C, o, me, st, best);
    while (!it.next().done) { /* slices ignored */ }
    return finish(C, o, me, st, best, t0, 'done');
  }

  /* sliced: ~sliceMs of work per slice, then hand the main thread back; cancel() stops between slices */
  function start(opts, onProg, onDone) {
    const o = Object.assign({}, DEF, opts || {}); const C = o.C || compute(); const me = o.me != null ? o.me : S.meRid;
    const st = newState(), best = [], t0 = now(); const it = gen(C, o, me, st, best);
    let cancelled = false, over = false;
    const ch = new MessageChannel();
    const end = status => { if (over) return; over = true; ch.port1.onmessage = null; onDone && onDone(finish(C, o, me, st, best, t0, status)); };
    ch.port1.onmessage = () => {
      if (cancelled) return end('cancelled');
      const s0 = now(); st.deadline = s0 + o.sliceMs; let r;
      try { r = it.next(); } catch (e) { over = true; onDone && onDone({ error: String(e && e.message || e), top: [], exact: false, status: 'error', stats: st }); return; }
      const dt = now() - s0; st.slices++; if (dt > st.maxSliceMs) st.maxSliceMs = dt;
      if (r.done) return end('done');
      onProg && onProg({ partnersDone: st.partnersDone, partnersTotal: st.partnersTotal, evals: st.evals, ms: now() - t0, found: best.length });
      ch.port2.postMessage(0);
    };
    ch.port2.postMessage(0);
    return { cancel() { cancelled = true; }, get running() { return !over; } };
  }

  /* naive full enumeration of the same space and objective (brute-force check on small spaces) */
  function brute(opts) {
    const o = Object.assign({}, DEF, opts || {}); const C = o.C || compute(); const me = o.me != null ? o.me : S.meRid; const all = [];
    const M = C.byRid[me].players, myRk = rookiesFor(C, ownedPicks(C, me)), base = [0, 1, 2].map(y => Lt(M, myRk, y));
    const partners = (o.partners || C.teams.map(t => t.rid)).filter(r => r != me);
    for (const p of partners) {
      const Gs = combos(assets(C, me, o, 'give'), o.kG, o.minGive), Rs = combos(assets(C, p, o, 'get'), o.kR, o.minGet);
      for (const g of Gs) for (const r of Rs) { const vg = g.reduce((a, x) => a + x.v, 0), vr = r.reduce((a, x) => a + x.v, 0);
        if (Math.abs(vg - vr) > o.tol * Math.max(vg, vr) + 1e-12) continue;
        if ([...o.mustGive].some(k => !g.some(x => x.k === k)) || [...o.mustGet].some(k => !r.some(x => x.k === k))) continue;
        if (o.needPos && !r.some(x => (x.pl && o.needPos.includes(x.pos)) || (x.rk && o.needPos.includes(x.rk.pos)))) continue;
        if (o.mixed && !((g.some(x => x.pl) && g.some(x => !x.pl)) || (r.some(x => x.pl) && r.some(x => !x.pl)))) continue;
        if (TS.validate(C, me, p, new Set([...g, ...r].map(x => x.k))).length) continue;
        const sc = score(C, me, p, o, g, r, base); all.push({ J: sc.J, key: p + '|' + g.map(x => x.k).sort().join(',') + '>' + r.map(x => x.k).sort().join(',') }); } }
    all.sort((a, b) => b.J - a.J || (a.key < b.key ? -1 : 1)); return all;
  }

  /* why a package ranks: starters that change in the year that matters most, plus the price */
  function explain(C, rec, o) {
    const me = o.me != null ? o.me : S.meRid, w = W[o.objective];
    const M = C.byRid[me].players, myRk = rookiesFor(C, ownedPicks(C, me));
    const A = sideAfter(C, me, rec.partner, rec.give, rec.get, Object.assign({}, DEF, o));
    const ys = [0, 1, 2].filter(y => w[y]); const y = ys.slice().sort((a, b) => Math.abs(rec.myDelta[b]) - Math.abs(rec.myDelta[a]))[0];
    const st = lu => new Map(lu.out.filter(x => x.p).map(x => [x.p.k, x.p]));
    const b = st(L(M, myRk, y)), a = st(L(A.keep, A.rk, y));
    const inS = [...a.values()].filter(p => !b.has(p.k)), outS = [...b.values()].filter(p => !a.has(p.k));
    return { y, inS: inS.map(p => ({ n: p.n, pos: p.pos, pts: p.pts, rk: !!p.rk })), outS: outS.map(p => ({ n: p.n, pos: p.pos, pts: p.pts, rk: !!p.rk })) };
  }

  /* FUTURE PICKS, INFORMATION ONLY (Checkpoint 7, policy C as a separate line; never part of J or the search).
     For a package that moves a 2028/2029 pick: the change in MY 2028 and 2029 lineup across the page's own matched base-rate scenarios
     (futpicks.js FPS: each future pick of both teams stands in for a historical rookie from a comparable rookie-draft round; starters chosen
     by a pre-season forecast, scored by what the rookie really did; roster room and cuts as on the page). Reported as the part that comes
     from future picks = mean(scenario change with future rookies) - deterministic change without them, with a 10-90% range. These are
     scenario assumptions from 2021-25 classes, not validated forecasts. 200 scenarios, seed 2028 (the page's). */
  function futurePlan(C, me, rec, nS) {
    const FP = window.FPS; if (!FP) return null; nS = nS || FP.NF;
    const sel = new Set([...rec.give, ...rec.get]), moved = C.picks.filter(p => sel.has(p.key) && FP.inWindow(p) && !FP.pending(p));
    if (!moved.length) return null;
    const own = FP.ownership(C, me, rec.partner, sel), M = C.byRid[me].players, myRk = rookiesFor(C, ownedPicks(C, me));
    const A = sideAfter(C, me, rec.partner, rec.give, rec.get, DEF), ir = (TS.capacity(me).ir || []);
    const room = { H: FP.room(C, me, rec.partner, new Set()), T: FP.room(C, me, rec.partner, sel) };
    const pool = (ids, rk, i) => ids.filter(id => POSL.includes(F.pp(id))).map(id => ({ k: id, id, n: F.nm(id), pos: F.pp(id), pts: F.pj(id, i) })).concat(rk.map(r => ({ k: r.k, n: r.n, pos: r.pos, pts: r.pts, rk: 1 })));
    const ys = [1, 2].filter(i => moved.some(p => FP.seasons(p).some(x => x.i === i)));
    const st = {}; ys.forEach(i => { st[i] = { pH: pool(M, myRk, i), pT: pool(A.keep, A.rk, i), det: Lt(A.keep, A.rk, i) - Lt(M, myRk, i), d: [] }; });
    // one chunk = scenarios [s0, s1) of season i (each ~5-10 ms for 40 scenarios)
    const run = (i, s0, s1) => { const x = st[i]; for (let s = s0; s < s1; s++) { const asg = FP.assign(C, s, {}), E = p => FP.entry(p, asg[p.key], i);
        const h = FP.score(FP.addRookies(x.pH, own.hold.a.map(E), room.H, ir)), t = FP.score(FP.addRookies(x.pT, own.trade.a.map(E), room.T, ir)); x.d.push(t - h - x.det); } };
    const chunks = []; ys.forEach(i => { for (let s = 0; s < nS; s += 40) chunks.push([i, s, Math.min(nS, s + 40)]); });
    const result = () => ({ moved: moved.map(p => p.label || p.key), years: Object.fromEntries(ys.map(i => [C.years[i], FP.sum(st[i].d)])) });
    return { chunks, run, result };
  }
  function futureEffect(C, me, rec, nS) { const P = futurePlan(C, me, rec, nS); if (!P) return null; P.chunks.forEach(c => P.run(...c)); return P.result(); }

  window.TFX = { hasF, modeled, unmodeledOf, futurePlan, futureEffect, order, search, start, brute, explain, combos, assets, score, sideAfter, rookieOf, rookiesFor, ownedPicks, L, Lt, assumptions, W, DEF, age };
})();

/* =====================================================================================================================
   TRADE FINDER CARD (window.TF): top of Trade Lab. Controls live in memory only (never saved, never sent).
   ===================================================================================================================== */
(function () {
  'use strict';
  if (!window.TFX || !window.HQ2fn) return;
  const F = window.HQ2fn, X = window.TFX;
  const isPhone = () => !!(window.matchMedia && matchMedia('(max-width:760px)').matches);
  const f1 = x => { const r = Math.round(x * 10) / 10 || 0; return (r > 0 ? '+' : '') + r.toFixed(1); }, v1 = x => (+x).toFixed(1);
  const pct = x => { const r = Math.round(x * 1000) / 10 || 0; return (r > 0 ? '+' : '') + r.toFixed(1) + '%'; };
  const E = s => (typeof esc === 'function' ? esc(s) : String(s));
  const TF = window.TF = { st: null, job: null, res: null, prog: null, stale: false, C: null, TOPK: 40, TOPK_PP: 12, SHOW: 10 };
  /* group the exact top-K packages: same partner, same score and the same lineup moves (who starts / who leaves in the year that
     matters) = one trade; the others are "variants" (different ways to balance the price). Best variant = smallest package first. */
  TF.group = (C, R, o) => { const G = [], by = {};
    R.top.forEach(r => { const ex = r._ex || (r._ex = X.explain(C, r, o));
      const k = r.partner + '|' + Math.round(r.J * 100) + '|' + ex.inS.map(p => p.n).sort().join(',') + '>' + ex.outS.map(p => p.n).sort().join(',');
      if (by[k]) by[k].vars.push(r); else { by[k] = { lead: r, vars: [] }; G.push(by[k]); } });
    return G; };

  function init(C) {
    const me = S.meRid; if (TF.st && TF.st.me === me) return;
    const Lk = window.COACH ? COACH.locks(C) : { players: new Set(), hard: new Set(), soft: new Set() };
    const mine = {}; [...Lk.players, ...Lk.hard, ...Lk.soft].forEach(k => { mine[k] = 'never'; });
    /* policy B (Checkpoint 7): my 2028-29 first-round picks start protected (never sent). They count 0 in the score, so without this the
       finder would spend them to balance prices. One tap unlocks each. */
    const prot = C.picks.filter(p => p.own === me && p.rd === 1 && p.y > C.years[0] && p.y <= C.years[0] + 2).map(p => p.key);
    prot.forEach(k => { if (!mine[k]) mine[k] = 'never'; });
    TF.st = { prot: new Set(prot), me, partner: 'all', mine, theirs: {}, k: isPhone() ? 2 : 3, tol: 0.10, objective: 'rebuild', need: [], keepYears: [], keepRounds: [],
              pickCredit: false, locks: new Set(Object.keys(mine)) };
    TF.res = null; TF.stale = false;
  }

  const teamName = (C, rid) => E((C.byRid[rid] || {}).name || ('team ' + rid));
  function chipList(C, rid, side) {
    const all = X.assets(C, rid, Object.assign({}, X.DEF, { untouchable: [], keepPickYears: [], keepPickRounds: [], allowConditional: true }), side === 'mine' ? 'give' : 'get');
    const m = side === 'mine' ? TF.st.mine : TF.st.theirs;
    return all.map(x => { const pend = x.pk && x.pk.obl && x.pk.obl.status === 'pending', s = pend ? 'pending' : (m[x.k] || 'open');
      const icon = { open: '○', must: '★', never: '✕', pending: '⚠' }[s];
      const title = pend ? 'Carries a pending condition: it cannot be offered' : side === 'mine' ? 'Tap: open → must send → keep (never send)' : 'Tap: open → must get → skip';
      const lock = side !== 'mine' ? '' : TF.st.locks.has(x.k) ? ' 🔒' : TF.st.prot.has(x.k) ? ' 🛡' : '';
      return `<button type="button" class="tf-chip tf-${s}" data-tfchip="${side}|${E(x.k)}" ${pend ? 'disabled' : ''} title="${title}">${icon} ${E(x.lab)}${x.pos ? ` <i>${x.pos}</i>` : ''} <b>${v1(x.v)}</b>${lock}</button>`; }).join('');
  }

  function opts() {
    const s = TF.st, mineE = Object.entries(s.mine), thE = Object.entries(s.theirs);
    const o = { me: s.me, kG: s.k, kR: s.k, tol: s.tol, objective: s.objective, pickCredit: s.pickCredit ? 1 : 0, rookieMove: true,
                untouchable: [...mineE.filter(([, v]) => v === 'never').map(([k]) => k), ...thE.filter(([, v]) => v === 'never').map(([k]) => k)],
                mustGive: mineE.filter(([, v]) => v === 'must').map(([k]) => k), keepPickYears: s.keepYears.slice(), keepPickRounds: s.keepRounds.slice(),
                needPos: s.need.length ? s.need.slice() : null, topK: TF.TOPK };
    if (s.partner === 'all') { o.perPartner = true; o.topK = TF.TOPK_PP; }
    if (s.partner !== 'all') { o.partners = [+s.partner]; o.mustGet = thE.filter(([, v]) => v === 'must').map(([k]) => k); }
    return o;
  }

  function controls(C) {
    const s = TF.st, yrs = C.years, sel = (v, cur) => String(v) === String(cur) ? 'selected' : '';
    const tg = (k, v, on, lab) => `<button type="button" class="tf-tg ${on ? 'on' : ''}" data-tftg="${k}|${v}" aria-pressed="${on}">${lab}</button>`;
    return `<div class="tf-ctl">
      <label>Trade partner<select data-tfset="partner"><option value="all" ${sel('all', s.partner)}>All 11 teams</option>${C.teams.filter(t => t.rid != s.me).map(t => `<option value="${t.rid}" ${sel(t.rid, s.partner)}>${E(t.name)}</option>`).join('')}</select></label>
      <label>Most assets per side<select data-tfset="k">${[1, 2, 3].map(k => `<option value="${k}" ${sel(k, s.k)}>${k}${k === 3 && isPhone() ? ' (deeper, slower on a phone)' : ''}</option>`).join('')}</select></label>
      <label>Fair within (market value)<select data-tfset="tol">${[0.05, 0.10, 0.15, 0.20].map(t => `<option value="${t}" ${sel(t, s.tol)}>${Math.round(t * 100)}%</option>`).join('')}</select></label>
      <label>Goal<select data-tfset="objective"><option value="rebuild" ${sel('rebuild', s.objective)}>Rebuild: 2028–29 lineup</option><option value="contend" ${sel('contend', s.objective)}>Contend: 2027 lineup</option></select></label>
    </div>
    <div class="tf-ctl2"><span class="tf-l">Must add a</span>${['QB', 'RB', 'WR', 'TE'].map(p => tg('need', p, s.need.includes(p), p)).join('')}
      <span class="tf-l">Keep my picks from</span>${yrs.map(y => tg('keepYears', y, s.keepYears.includes(y), y)).join('')}
      <span class="tf-l">Keep rounds</span>${[1, 2, 3, 4].map(r => tg('keepRounds', r, s.keepRounds.includes(r), 'R' + r)).join('')}
      <label class="tf-exp"><input type="checkbox" data-tfset="pickCredit" ${s.pickCredit ? 'checked' : ''}> Experimental: pick credit ${typeof DHQ.heurPill === 'function' ? DHQ.heurPill('Rule of thumb, never tested: a pick\'s market value ÷ 20 added to the score. Off by default.') : ''}</label></div>
    <details class="tf-assets" ${s.openMine ? 'open' : ''} data-tfdet="openMine"><summary><b>Your assets</b> <span class="note">tap: ○ open → ★ must send → ✕ keep · 🔒 = your locks (Coach rules) · 🛡 = 2028–29 1st, protected by default</span></summary><div class="tf-chips">${chipList(C, s.me, 'mine')}</div></details>
    ${s.partner === 'all' ? `<p class="note tf-pn">Pick one trade partner to choose which of their assets to target.</p>`
      : `<details class="tf-assets" ${s.openTheirs ? 'open' : ''} data-tfdet="openTheirs"><summary><b>${teamName(C, +s.partner)}'s assets</b> <span class="note">tap: ○ open → ★ must get → ✕ skip</span></summary><div class="tf-chips">${chipList(C, +s.partner, 'theirs')}</div></details>`}
    <p class="note tf-fpn">🛡 <b>Future picks:</b> 2028–29 picks add nothing to the score (their players are unknown); they count at market value in the price and as draft capital. ${[...s.prot].filter(k => s.mine[k] === 'never').length} of your ${s.prot.size} 2028–29 1sts are protected; tap one under Your assets to allow it. Cards that move a 2028–29 pick also show its typical contribution from past rookie classes, as a separate line.</p>
    <div class="row tf-go"><button type="button" class="g tf-run" data-tfrun="1" ${TF.job ? 'disabled' : ''}>🔎 Find trades</button>
      ${TF.job ? `<button type="button" class="g" data-tfcancel="1">Cancel</button>` : ''}
      <span class="note">Up to ${s.k}-for-${s.k} · ${s.partner === 'all' ? 'every team' : teamName(C, +s.partner)} · nothing is sent to anyone</span></div>`;
  }

  function progress() {
    if (!TF.job) return '';
    const p = TF.prog || { partnersDone: 0, partnersTotal: 0, evals: 0, ms: 0 }, f = p.partnersTotal ? p.partnersDone / p.partnersTotal : 0;
    return `<div class="tf-prog"><div class="tf-bar"><i style="width:${Math.max(3, Math.round(f * 100))}%"></i></div>
      <span class="note">Searching… team ${Math.min(p.partnersDone + 1, p.partnersTotal || 1)} of ${p.partnersTotal || '?'} · ${p.evals.toLocaleString()} packages scored in full · ${(p.ms / 1000).toFixed(1)} s</span></div>`;
  }

  function card(C, grp, i, o) {
    const r = grp.lead, yrs = C.years, ex = r._ex, w = X.W[o.objective];
    const side = (labs, vs, keys) => labs.map((l, j) => { const pk = C.picks.find(p => p.key === keys[j]);
      return `<span class="tf-a ${pk ? 'tf-pk' : ''}">${E(l)}${pk ? '' : ` <i>${F.pp(keys[j])}</i>`} <b>${v1(vs[j])}</b></span>`; }).join('');
    const pk = keys => keys.map(k => C.picks.find(p => p.key === k)).filter(Boolean);
    const pOut = pk(r.give), pIn = pk(r.get), dc = pIn.reduce((a, p) => a + F.npv(p), 0) - pOut.reduce((a, p) => a + F.npv(p), 0);
    const yrRow = (lab, d) => `<tr><td>${lab}</td>${d.map((x, y) => `<td class="${x > 0.05 ? 'up' : x < -0.05 ? 'dn' : ''}${w[y] ? ' tf-w' : ''}">${f1(x)}</td>`).join('')}</tr>`;
    const why = [];
    if (ex.inS.length) why.push(`New starters in ${yrs[ex.y]}: ${ex.inS.map(p => `${E(p.n)} (${p.pos}${p.rk ? ', projected rookie' : ''}, ${v1(p.pts)})`).join(', ')}`);
    if (ex.outS.length) why.push(`leaving your ${yrs[ex.y]} lineup: ${ex.outS.map(p => `${E(p.n)} (${p.pos}, ${v1(p.pts)})`).join(', ')}`);
    if (!ex.inS.length && !ex.outS.length) why.push(`your ${yrs[ex.y]} starting lineup doesn't change`);
    const rk = [...r.rookiesIn.map(x => `you get the ${E(x.code)} pick's projected rookie (${E(x.n)}, ${x.pos}, ${v1(x.pts)} PPG${x.base ? ', round base rate' : ''})`),
                ...r.rookiesOut.map(x => `the ${E(x.code)} pick's projected rookie (${E(x.n)}) leaves with it`)];
    const drv = [];
    if (Math.abs(r.lineup) >= 0.05) drv.push(`lineup ${f1(r.lineup)}`); if (o.pickCredit && Math.abs(r.credit) >= 0.05) drv.push(`pick credit ${f1(r.credit)} (rule of thumb)`);
    const scoreTxt = w.map((wy, y) => wy ? `${yrs[y]} ${f1(r.myDelta[y])} × ${wy}` : null).filter(Boolean).join(' + ') + (o.pickCredit ? ` + pick credit ${f1(r.credit)} (experimental)` : '');
    return `<div class="tf-res">
      <div class="tf-rh"><b>#${i + 1}</b> with <b>${teamName(C, r.partner)}</b> <span class="note">score ${f1(r.J)} pts/wk · ${o.objective === 'rebuild' ? 'rebuild: 2028–29 lineup' : 'contend: 2027 lineup'}${drv.length > 1 ? ' · drivers: ' + drv.join(', ') : ''}</span></div>
      <div class="tf-sides"><div><div class="tf-k">You send</div>${side(r.giveLab, r.giveV, r.give)}</div><div class="tf-arrow">⇄</div><div><div class="tf-k">You get</div>${side(r.getLab, r.getV, r.get)}</div></div>
      <div class="tf-num"><span><b class="k">Market value</b> send ${v1(r.vGive)} · get ${v1(r.vGet)} (${pct(r.fairGap)} to you)</span>
        <span><b class="k">Draft capital</b> ${pOut.length || pIn.length ? `${pIn.length - pOut.length >= 0 ? '+' : ''}${pIn.length - pOut.length} pick${Math.abs(pIn.length - pOut.length) === 1 ? '' : 's'} · ${f1(dc)} value` : 'no picks move'}</span></div>
      <table class="tf-t"><tr><th>Starting lineup, pts/wk</th>${yrs.map(y => `<th>${y}</th>`).join('')}</tr>${yrRow('You', r.myDelta)}${yrRow(teamName(C, r.partner), r.partnerDelta)}</table>
      ${r.get.concat(r.give).some(k => { const p = C.picks.find(x => x.key === k); return p && window.FPS && FPS.inWindow(p); }) ? `<div class="note tf-fut" data-tffut="${r._i}"><b class="k">Future picks moved (not in the score):</b> working out their typical contribution from past rookie classes…</div>` : ''}
      <div class="note"><b class="k">Why it ranks here:</b> ${why.join('; ')}. Score = ${scoreTxt}.${rk.length ? ' ' + rk.join('; ') + ' (most likely draft, not a certainty).' : ''}</div>
      ${(r.incomplete || []).length ? `<div class="note miss-note"><b>Incomplete:</b> lineup totals leave out ${E(r.incomplete.join(', '))} (no forecast); the change shown assumes ${r.incomplete.length > 1 ? 'they don\'t' : 'he doesn\'t'} start. Market values are complete.</div>` : ''}
      ${r.myCuts.length || r.partnerCuts.length ? `<div class="note"><b class="k">Roster cuts (Trade Lab order):</b> ${r.myCuts.length ? 'you drop ' + r.myCuts.map(id => E(F.nm(id))).join(', ') : ''}${r.myCuts.length && r.partnerCuts.length ? '; ' : ''}${r.partnerCuts.length ? 'they drop ' + r.partnerCuts.map(id => E(F.nm(id))).join(', ') : ''}</div>` : ''}
      ${grp.more ? `<div class="note">+ ${grp.more} other distinct trade${grp.more > 1 ? 's' : ''} with this team in its top ${TF.TOPK_PP} packages.</div>` : ''}
      ${grp.vars.length ? `<details class="tf-vars"><summary class="note">${grp.vars.length} other way${grp.vars.length > 1 ? 's' : ''} to balance the price (same score, same lineup moves in ${yrs[ex.y]})</summary>${grp.vars.map(v => `<div class="tf-var"><span class="note">send</span> ${side(v.giveLab, v.giveV, v.give)} <span class="note">get</span> ${side(v.getLab, v.getV, v.get)} <span class="note">${pct(v.fairGap)} to you</span> <button type="button" class="g" data-tfopen="${v._i}">Trade Lab →</button></div>`).join('')}</details>` : ''}
      <div class="row" style="margin-top:6px"><button type="button" class="g" data-tfopen="${r._i}">Open in Trade Lab →</button></div></div>`;
  }

  function results(C) {
    const R = TF.res; if (!R) return '';
    if (R.error) return `<div class="note tf-warn">The search stopped with an error: ${E(R.error)}. Nothing was changed.</div>`;
    const o = R.o, st = R.stats, status = R.exact
      ? `<span class="pill tf-ok">exact</span> Every legal package up to ${o.kG}-for-${o.kR} with ${o.partners ? teamName(C, o.partners[0]) : `all ${st.partnersTotal} teams`} was covered: ${st.pairs.toLocaleString()} possible packages, ${st.evals.toLocaleString()} scored in full; the rest were proven unable to beat the list.`
      : R.status === 'cancelled' ? `<span class="pill tf-bad">cancelled · stopped early</span> Stopped after ${st.partnersDone} of ${st.partnersTotal} teams: best found so far, not a complete search.`
      : R.status === 'budget' ? `<span class="pill tf-bad">stopped early</span> The evaluation budget ran out: best found so far.`
      : `<span class="pill tf-bad">approximate</span> An assumption behind the shortcut failed (${E(R.assume.why.join(', '))}): best found, not proven best.`;
    const um = (R.unmodeled || []), mine = um.filter(u => u.rid == o.me);
    const umNote = um.length ? `<div class="note miss-note">${mine.length ? `<b>Your totals are incomplete:</b> ${E(mine.map(u => u.n).join(', '))} ${mine.length > 1 ? 'have' : 'has'} no forecast, so every score compares the rest of your lineup. ` : ''}Left out of every package (no forecast, so his lineup effect is unknown): ${E(um.map(u => `${u.n} (${teamName(C, u.rid)})`).join(', '))}.</div>` : '';
    const stale = TF.stale ? `<p class="note tf-warn">Settings changed since this search: press Find trades again.</p>` : '';
    R.top.forEach((r, i) => { r._i = i; });   // one global index per package: buttons and future lines must point at THIS card's package
    let grps, intro;
    if (R.perPartner) {   // best trade with each team: that team's exact top packages, grouped; its best group leads
      const by = {}; R.top.forEach(r => (by[r.partner] = by[r.partner] || []).push(r));
      grps = Object.keys(by).map(p => { const g = TF.group(C, { top: by[p] }, o); g[0].more = g.length - 1; return g[0]; }).sort((a, b) => X.order(a.lead, b.lead));
      intro = `Best trade with each team (${grps.length} of ${R.stats.partnersTotal} teams have a fair package that fits), ranked by score. Each is that team's exact best; choose the team as partner to see its other trades.`;
    } else { grps = TF.group(C, R, o);
      intro = `${R.exact ? 'The exact' : 'The'} best ${R.top.length} packages${R.top.length >= o.topK ? '' : ' that exist'}, grouped into ${grps.length} distinct trade${grps.length === 1 ? '' : 's'}${grps.length > TF.SHOW ? ` (top ${TF.SHOW} shown)` : ''}.`; }
    const shown = grps.slice(0, TF.SHOW);
    const body = R.top.length ? `<p class="note">${intro}</p>` + shown.map((g, i) => card(C, g, i, o)).join('')
      : `<p class="tf-none">No legal package fits these settings${st.note ? ` (${E(st.note)})` : ''}. Try a wider fairness band, more assets per side, fewer "must" assets or another partner.</p>`;
    return `${stale}${umNote}<div class="note tf-status">${status} ${(R.ms / 1000).toFixed(1)} s.</div>${body}
      <div class="note tf-caveat"><b>How far to trust this.</b> Market value = today's blended market prices, the same numbers every manager sees. Lineup changes are projections from the page's tested model (Team Outlook); in the back-test whole-team totals missed by 13–19 pts/wk, so treat differences under about 1 pt/wk as ties. A 2027 pick counts its projected rookie (the page's most likely draft) for the team that holds it after the trade; 2028–29 picks count only as draft capital, not in the score: your 2028–29 1sts are protected by default (🛡), and "Keep my picks from" / "Keep rounds" protect the rest. There is no acceptance model: this doesn't say whether a manager would say yes. Open a package in Trade Lab for the full hold-vs-trade check before you message anyone.</div>`;
  }

  TF.html = C => {
    init(C);
    return `<div class="card tf-card" id="tfcard"><h3>🔎 Trade Finder <span class="pill lbl">preview</span></h3>
      <div id="tfbody">${TF.body(C)}</div></div>`;
  };
  TF.body = C => `<p class="note" style="margin-top:0">Finds the best fair packages (players and picks, up to 3 for 3) for your goal, checking every legal combination. It only suggests: nothing is sent, saved or offered.</p>${controls(C)}${progress()}<div class="tf-out">${results(C)}</div>`;
  /* fill the future-pick lines one card per slice after the cards are drawn (each ~10-20 ms), cached per package */
  TF.fut = {};
  TF.futLine = (C, r, fe) => { if (!fe) return '';
    const ys = Object.entries(fe.years), big = ys.some(([, m]) => Math.abs(m.mean) >= 1 || Math.abs(m.mean) >= 0.25 * Math.max(0.5, Math.abs(r.J)));
    const t = ys.map(([y, m]) => `${y} ${f1(m.mean)} (10–90%: ${f1(m.p10)} to ${f1(m.p90)})`).join(', ');
    return `<b class="k">Future picks moved (not in the score):</b> ${E(fe.moved.join(', '))}. Typical effect on your lineup, pts/wk, if they turn out like past rookies taken in the same round: ${t}. ${big ? '<span class="pill tf-bad">assumption-sensitive</span> This could change the ranking: check it in Trade Lab with the future-pick scenarios switch.' : 'Small next to the score.'} Base rates from the 2021–25 rookie classes, not a forecast.`; };
  TF.fillFut = () => { const els = [...document.querySelectorAll('#tfcard [data-tffut]')]; const R = TF.res; if (!R) return;
    const show = (el, r) => { if (document.body.contains(el)) el.innerHTML = TF.futLine(TF.C, r, TF.fut[r.key]) || 'Future picks moved: no base-rate scenario available.'; };
    const next = () => { const el = els.shift(); if (!el) return; const r = R.top[+el.dataset.tffut]; if (!r) return next();
      if (r.key in TF.fut) { show(el, r); return setTimeout(next, 0); }
      let P = null; try { P = X.futurePlan(TF.C, R.o.me, r); } catch (e) { P = null; }
      if (!P) { TF.fut[r.key] = null; show(el, r); return setTimeout(next, 0); }
      const q = P.chunks.slice(), step = () => { if (TF.res !== R) return;   // a new search replaced these results: stop
        const c = q.shift(); if (c) { try { P.run(...c); } catch (e) { TF.fut[r.key] = null; show(el, r); return setTimeout(next, 0); } return setTimeout(step, 0); }
        TF.fut[r.key] = P.result(); show(el, r); setTimeout(next, 0); };
      setTimeout(step, 0); };
    setTimeout(next, 0); };
  TF.paint = () => { const b = document.getElementById('tfbody'); if (b && TF.C) { b.innerHTML = TF.body(TF.C); TF.fillFut(); } };

  TF.run = () => {
    if (TF.job) return; const C = TF.C = TF.C || compute(); const o = opts();   // the state this render drew (no second full recompute on click) TF.stale = false; TF.prog = null;
    TF.job = X.start(Object.assign({ C }, o), p => { TF.prog = p; const el = document.querySelector('#tfbody .tf-prog'); if (el) el.outerHTML = progress(); },
      R => { TF.job = null; R.o = o; TF.res = R; TF.paint(); });
    TF.paint();
  };
  TF.cancel = () => { if (TF.job) TF.job.cancel(); };
  TF.open = i => { const R = TF.res, r = R && R.top[i]; if (!r) return; const C = TF.C;
    const key = k => C.picks.some(p => p.key === k) ? 'k' + k : 'p' + k;
    trade.a = R.o.me; trade.b = r.partner; trade.sel = new Set([...r.give, ...r.get].map(key)); tab = 'trade'; render(); scrollTo(0, 0); };

  const changed = () => { if (TF.res) TF.stale = true; TF.paint(); };
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('#tfcard [data-tfchip],#tfcard [data-tftg],#tfcard [data-tfrun],#tfcard [data-tfcancel],#tfcard [data-tfopen]'); if (!t) return;
    e.preventDefault(); const s = TF.st;
    if (t.dataset.tfrun) return TF.run();
    if (t.dataset.tfcancel) return TF.cancel();
    if (t.dataset.tfopen != null) return TF.open(+t.dataset.tfopen);
    if (t.dataset.tfchip) { const [side, k] = t.dataset.tfchip.split('|'), m = side === 'mine' ? s.mine : s.theirs, cyc = ['open', 'must', 'never'];
      const nx = cyc[(cyc.indexOf(m[k] || 'open') + 1) % 3]; if (nx === 'open') delete m[k]; else m[k] = nx; s[side === 'mine' ? 'openMine' : 'openTheirs'] = true; return changed(); }
    if (t.dataset.tftg) { const [k, v] = t.dataset.tftg.split('|'), val = k === 'need' ? v : +v, a = s[k], i = a.indexOf(val); if (i >= 0) a.splice(i, 1); else a.push(val); return changed(); }
  });
  document.addEventListener('change', e => {
    const t = e.target.closest && e.target.closest('#tfcard [data-tfset]'); if (!t) return; const s = TF.st, k = t.dataset.tfset;
    if (k === 'pickCredit') s.pickCredit = t.checked; else if (k === 'partner') { s.partner = t.value; s.theirs = {}; } else if (k === 'objective') s.objective = t.value; else s[k] = +t.value;
    changed();
  });
  document.addEventListener('toggle', e => { const d = e.target; if (d && d.dataset && d.dataset.tfdet && TF.st) TF.st[d.dataset.tfdet] = d.open; }, true);

  /* mount at the top of Trade Lab after every render; leaving Trade Lab cancels a running search */
  const css = `.tf-card h3{margin-top:0}.tf-ctl{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(170px,100%),1fr));gap:8px 12px;margin:8px 0}
  .tf-ctl label{display:flex;flex-direction:column;font-size:12px;color:var(--mute);gap:3px;min-width:0}.tf-ctl select{min-height:36px;width:100%;max-width:100%;min-width:0}
  .tf-ctl2{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0}.tf-l{font-size:12px;color:var(--mute);margin-left:4px}
  .tf-tg{min-height:32px;min-width:40px;padding:4px 9px;border:1px solid var(--line);background:var(--panel2);color:var(--ink);border-radius:8px;cursor:pointer}
  .tf-tg.on{border-color:var(--acc);color:var(--acc)}.tf-exp{font-size:12px;color:var(--mute);display:flex;gap:6px;align-items:center;margin-left:4px}
  .tf-assets{margin:8px 0}.tf-assets summary{cursor:pointer;padding:4px 0}.tf-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
  .tf-chip{min-height:34px;padding:4px 9px;border:1px solid var(--line);background:var(--panel2);color:var(--ink);border-radius:16px;cursor:pointer;font-size:13px}
  .tf-chip i{color:var(--mute);font-style:normal;font-size:11px}.tf-chip b{color:var(--acc2);font-weight:600}
  .tf-chip.tf-must{border-color:var(--acc);box-shadow:inset 0 0 0 1px var(--acc)}.tf-chip.tf-never{opacity:.55;text-decoration:line-through}
  .tf-chip.tf-pending{opacity:.45;cursor:not-allowed}.tf-go{align-items:center;gap:10px;margin-top:8px;flex-wrap:wrap}.tf-run{min-height:40px;font-weight:600}
  .tf-prog{margin:10px 0}.tf-bar{height:6px;background:var(--panel2);border-radius:4px;overflow:hidden}.tf-bar i{display:block;height:100%;background:var(--acc2);transition:width .2s}
  .tf-status{margin:10px 0}.tf-ok{border-color:var(--acc);color:var(--acc)}.tf-bad{border-color:var(--warn);color:var(--warn)}.tf-warn{color:var(--warn)}
  .tf-res{border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin:10px 0;background:var(--panel2)}
  .tf-rh{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap;margin-bottom:6px}
  .tf-sides{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:start}.tf-arrow{align-self:center;color:var(--mute);font-size:18px}
  .tf-k{font-size:11px;color:var(--mute);text-transform:uppercase;letter-spacing:.04em;margin-bottom:3px}
  .tf-a{display:inline-block;margin:2px 4px 2px 0;padding:3px 8px;border-radius:10px;background:var(--panel);border:1px solid var(--line);font-size:13px}
  .tf-a i{color:var(--mute);font-style:normal;font-size:11px}.tf-a b{color:var(--acc2);font-weight:600}.tf-pk{border-style:dashed}
  .tf-num{display:flex;flex-wrap:wrap;gap:4px 16px;margin:8px 0;font-size:13px}
  .tf-t{border-collapse:collapse;font-size:13px;margin:4px 0 6px;width:100%;max-width:440px}.tf-t th,.tf-t td{padding:3px 6px;text-align:right;border-bottom:1px solid var(--line)}
  .tf-t th:first-child,.tf-t td:first-child{text-align:left;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .tf-vars{margin:4px 0}.tf-vars summary{cursor:pointer}.tf-var{display:flex;flex-wrap:wrap;gap:4px;align-items:center;padding:4px 0;border-top:1px dashed var(--line)}
  .tf-t td.up{color:var(--acc)}.tf-t td.dn{color:var(--bad)}.tf-t td.tf-w{font-weight:700}.tf-none{padding:10px 0}.tf-fpn{margin:6px 0}.tf-caveat{margin-top:10px}
  @media (max-width:760px){.tf-sides{grid-template-columns:1fr}.tf-arrow{display:none}.tf-ctl{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const prev = window.HQ2after;
  window.HQ2after = function (C) {
    if (prev) prev(C);
    if (tab !== 'trade') { if (TF.job) TF.cancel(); return; }
    if (!C || document.getElementById('tfcard')) return;
    try { TF.C = C; const m = document.getElementById('main'); m.insertAdjacentHTML('afterbegin', TF.html(C)); } catch (e) { console.log('trade finder', e); }
  };
})();

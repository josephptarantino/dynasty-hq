/* Offseason planner × shared hold-vs-trade engine (Phase 7 follow-up).
   The planner's own quick screen (hq2.js planTrades / sellVets: 10% market band, lineup totals without roster limits) still
   GENERATES and RANKS the candidate offers. Only the strongest few are then checked with the SAME engine Trade Lab uses
   (trade_scn.js: TSCN.request / TSCN.summary). That gives, for both managers: market price (each piece once), full-availability
   and availability-adjusted lineup change, required cuts, partial seasons, verdict category and competitive window.
   Offers are carried in Trade Lab's own asset keys ('p<id>', 'k<year>-<round>-<orig>'), so "Open in Trade Lab" loads exactly
   the same inputs and shows the same result (same cache entry).
   Cost control: AUTO offers are checked when the planner opens (in the background, ~30 ms slices); the rest only on request.
   Results stay cached for the session; jobs still queued are dropped when you leave the planner. */
(function () {
  if (!window.TSCN) return;
  const PS = window.PSCN = { reg: {}, AUTO: 4, _C: null };
  const f1 = x => { const r = Math.round(x * 10) / 10 || 0; return (r > 0 ? '+' : '') + r.toFixed(1); }, v1 = x => (+x).toFixed(1);   // sign from the rounded value: never "-0.0"
  const pname = id => esc((P(id) || {}).n || id);
  /* planner asset -> Trade Lab key. Players: raw sleeper id -> 'p'+id. Picks: the pick object (key 'y-rd-orig') -> 'k'+key. */
  PS.tlKey = x => x.pk ? 'k' + x.pk.key : 'p' + x.k;
  PS.buyKeys = r => ['p' + r.T.id, ...r.ps.map(PS.tlKey)];
  PS.sellKeys = r => ['p' + r.id, ...r.g.map(PS.tlKey)];
  PS.register = (C, a, b, keys, qs) => { const sel = TSCN.norm(C, new Set(keys)), sig = TSCN.sig(C, a, b, sel), h = TSCN.hid(sig);
    PS.reg[h] = { a, b, keys: keys.slice(), sig, qs: qs || (PS.reg[h] || {}).qs || null }; return h; };
  /* slot under a planner card. check=false (Home): only the Trade Lab button, nothing is simulated */
  PS.slot = (C, a, b, keys, o = {}) => { const h = PS.register(C, a, b, keys, o.qs);
    const body = o.check === false ? '' : `<div class="pscn" data-pscn="${h}">${PS.body(C, h)}</div>`;
    return `${body}<div class="row" style="margin-top:6px;gap:8px"><button class="g" data-tlopen="${h}">Open in Trade Lab →</button></div>`; };
  PS.body = (C, h) => { const o = PS.reg[h], r = TSCN._res[o.sig];
    if (r && r.err) return `<span class="note">Shared check failed: ${esc(r.err)}</span>`;
    if (r) return PS.html(C, h, TSCN.summary(C, o.a, o.b, TSCN.norm(C, new Set(o.keys)), r.R));
    if (TSCN.pending(o.sig)) return `<span class="pill lbl lbl-missing">candidate · checking</span> <span class="note">Running the shared hold-vs-trade check (both rosters, 600 paired seasons)…</span>`;
    return `<span class="pill lbl lbl-missing">candidate · not checked</span> <span class="note">Quick screen only: not checked with the shared engine, so no verdict. <button class="g" data-pscheck="${h}">Check this offer</button></span>`; };
  PS.html = (C, h, SM) => { const nm = rid => esc(C.byRid[rid].name), yrs = HQ2ol.YRS;
    const line = side => SM.rows.map(r => r.p ? `${yrs[r.i]} partial` : `${yrs[r.i]} ${f1(r['full' + side])} / ${f1(r['adj' + side].mean)}`).join(' · ');
    const cut = (c, rid) => c.n ? `${c.n} cut${c.n > 1 ? 's' : ''} (${(d => d > 0 ? d + ' more than holding' : d < 0 ? -d + ' fewer than holding' : 'same as holding')(c.n - c.hn)}${c.trade.filter(id => !c.hold.includes(id)).length ? `; trade-only: ${c.trade.filter(id => !c.hold.includes(id)).map(pname).join(', ')}` : ''})` : 'no cuts';
    return `<div class="pl-row"><span>${SM.verdictA.kind === 'gain' && SM.verdictA.complete ? '<span class="pill pscn-ok" title="Checked with the same hold-vs-trade engine as Trade Lab: a lineup gain under both assumptions in every season it can judge. Still not a recommendation to accept: read it next to the price and the roster cost.">checked · gain under both</span>' : '<span class="pill lbl lbl-missing" title="Checked with the same hold-vs-trade engine as Trade Lab; negligible, partial, mixed or assumption-dependent, so it stays a candidate">candidate · checked</span>'} ${TS_scope(SM)}</span></div>
     <div><b class="k">You:</b> ${TSCN.vpill(SM.verdictA)} ${esc(SM.verdictA.text)}</div>
     <div><b class="k">${nm(SM.b)}:</b> ${TSCN.vpill(SM.verdictB)} ${esc(SM.verdictB.text)}</div>
     <div><b class="k">Market price</b> (each piece once): you give ${v1(SM.price.aGives)}, get ${v1(SM.price.bGives)}</div>
     <div><b class="k">Your lineup</b>, full / availability-adjusted pts/wk: ${line('A')}</div>
     <div><b class="k">Their lineup:</b> ${line('B')}</div>
     <div><b class="k">Required cuts:</b> you ${cut(SM.cutsA)} · them ${cut(SM.cutsB)}</div>
     <div><b class="k">Windows</b> (rank today → with the trade): you ${TSCN.winText(SM.win.a)} · them ${TSCN.winText(SM.win.b)} <span class="note">(${esc(SM.win.b.window)} for them)</span></div>
     ${SM.fut ? `<div><b class="k">Future-pick scenarios</b> <span class="note">(optional scenario)</span> (${FPS.BUCKETS.map(b => b === 'mid' ? 'middle' : b).join(' / ')} pick, adjusted, you): ${SM.fut.seasons.map(i => `${HQ2ol.YRS[i]} ${FPS.BUCKETS.map(b => f1(SM.fut.by[b][i].aA.mean)).join(' / ')} (${[...new Set(FPS.BUCKETS.map(b => FPS.VLAB[SM.fut.by[b][i].vA]))].join(' / ')})`).join(' · ')} <span class="note">historical slot base rates, not a forecast; open in Trade Lab for details</span></div>` : ''}
     ${PS.why(SM, PSCN.reg[h].qs)}
     ${SM.errs.length ? `<div style="color:var(--bad)">${SM.errs.map(esc).join('; ')}</div>` : ''}`; };
  /* why a checked offer that isn't a clear gain still sits high in the list: the planner ranks by its quick screen and the check does
     not re-rank. Names the concrete gaps between the two: seasons the check can't judge (partial), the availability adjustment, and
     roster limits / required cuts (quick screen vs the check's full-availability number). */
  PS.W = [0.3, 0.45, 0.25];
  PS.why = (SM, qs) => { if (!qs || SM.verdictA.kind === 'gain') return ''; const yrs = HQ2ol.YRS, W = PS.W;
    const parts = qs.d.map((d, i) => d * W[i]), pos = parts.reduce((t, x) => t + Math.max(0, x), 0), R = [];
    const pIdx = SM.rows.filter(r => r.p).map(r => r.i);
    if (pIdx.length && pos > 0) { const sh = pIdx.reduce((t, i) => t + Math.max(0, parts[i]), 0) / pos;
      if (sh >= 0.25) R.push(`${Math.round(sh * 100)}% of its quick-screen gain comes from ${pIdx.map(i => yrs[i]).join(' and ')}, which the check can't judge (a traded pick's rookie is left out)`); }
    const lim = SM.rows.filter(r => !r.p && Math.abs(r.fullA - qs.d[r.i]) > 0.3).map(r => `${yrs[r.i]} ${f1(qs.d[r.i])} → ${f1(r.fullA)}`);
    if (lim.length) R.push(`roster limits and required cuts change the full-availability number (quick screen → check: ${lim.join(', ')})`);
    const adj = SM.rows.filter(r => !r.p && r.fullA - r.adjA.mean > 0.5).map(r => `${yrs[r.i]} ${f1(r.fullA)} → ${f1(r.adjA.mean)}`);
    if (adj.length) R.push(`missed games and byes shrink it (full → availability-adjusted: ${adj.join(', ')})`);
    if (!R.length) R.push('its quick-screen gains are small, and the check puts them within ±0.5 in the seasons it can judge');
    const tot = parts.reduce((a, b) => a + b, 0);
    return `<div><b class="k">Why it ranks here anyway:</b> the list is ordered by the quick screen (${qs.d.map((d, i) => `${yrs[i]} ${f1(d)} × ${W[i]}`).join(' + ')} = ${f1(tot)}, ${qs.pd >= -1 ? 'plus 1.5 because their 2027 lineup drops 1 point or less' : 'minus 1.5 because their 2027 lineup drops more than 1 point'}), and the check doesn't re-rank it. ${R.map((x, k) => k ? x : x[0].toUpperCase() + x.slice(1)).join('; ')}.</div>`; };
  const TS_scope = SM => SM.verdictA.complete ? `<span class="pill">complete 2027–29</span>` : `<span class="pill lbl lbl-missing" title="${esc(SM.verdictA.scope)}">partial: ${SM.verdictA.partial.join(', ') || 'pending pick'}</span> <span class="note">${esc(SM.verdictA.scope)}</span>`;
  PS.fill = h => document.querySelectorAll(`[data-pscn="${h}"]`).forEach(el => { el.innerHTML = PS.body(PS._C, h); });
  PS.check = h => { const o = PS.reg[h], C = PS._C; if (!o || !C) return;
    TSCN.request(C, o.a, o.b, new Set(o.keys), { group: 'plan', done: () => PS.fill(h) }); PS.fill(h); };
  PS.open = h => { const o = PS.reg[h]; if (!o) return; trade.a = o.a; trade.b = o.b; trade.sel = new Set(o.keys); tab = 'trade'; render(); scrollTo(0, 0); };
  /* after the planner renders: check the first AUTO distinct offers in page order (the planner's own ranking), nothing else */
  PS.bind = C => { PS._C = C; const seen = [];
    document.querySelectorAll('[data-pscn]').forEach(el => { const h = el.dataset.pscn; if (!seen.includes(h)) seen.push(h); });
    seen.slice(0, PS.AUTO).forEach(h => { if (!TSCN._res[PS.reg[h].sig]) PS.check(h); }); return seen; };
  document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('[data-tlopen],[data-pscheck]'); if (!t) return; e.preventDefault();
    if (t.dataset.tlopen) PS.open(t.dataset.tlopen); else PS.check(t.dataset.pscheck); });
})();

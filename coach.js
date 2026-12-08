/* Dynasty coach + player finder (Joe, Dec 8, 2026). Joe's rules (memory: trade-coach-rules):
   - goal: raise the projected 2028-29 starting lineup without losing market value; both numbers shown on every offer
   - locked: the 2027 1.01 (Jeremiah Smith), Bijan Robinson, Carnell Tate; the OnlyTesta 2027 1st only for a big win
   - fair-ish: package within 10% of the player's market value either way (the other manager has a reason to say yes)
   - finder works both ways: another team's player -> best packages to get him; one of yours -> best returns
   Every offer is screened quickly (full availability, no roster limits), then the top ones are checked with the SAME hold-vs-trade
   engine as Trade Lab (PSCN.slot), which gives the verdict. Screen weights and the "big win" bar are rules of thumb (labelled). */
(function () {
  'use strict';
  if (!window.HQ2fn || !window.DHQ) return;
  const { gain, pkgV, outlook, posStr, mval, npv, pj, nm, pp, mp, YRS, H } = window.HQ2fn;
  const e = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const FAIR = 0.10, BIG = 2.0, MINGAIN = 0.3;   /* fairness band; OnlyTesta-1st "big win" bar (pts/wk, 2028-29 average); smallest gain worth showing */
  const LOCK_NAMES = ['Bijan Robinson', 'Carnell Tate'];
  const CO = window.COACH = { FAIR, BIG, MINGAIN };
  const idByName = n => Object.keys(DATA.players).find(id => DATA.players[id][0] === n);
  CO.locks = C => { const me = S.meRid, y = C.years[0];
    const players = new Set(LOCK_NAMES.map(idByName).filter(Boolean));
    const hard = new Set(C.picks.filter(p => p.own === me && p.y === y && p.rd === 1 && p.code === '1.01').map(p => p.key));
    const ot = C.teams.find(t => /onlytesta/i.test(t.name)); const soft = new Set(C.picks.filter(p => p.own === me && p.y === y && p.rd === 1 && ot && p.orig === ot.rid && !hard.has(p.key)).map(p => p.key));
    return { players, hard, soft }; };
  const score = d => (d[1] + d[2]) / 2;   /* 2028-29 lineup change, pts/wk (Joe's goal) */
  /* how do I get him: packages from my roster + picks, within the fairness band, best 2028-29 gain first */
  CO.buy = (C, focus, n = 3) => { const meT = C.byRid[S.meRid], L = CO.locks(C);
    const myBase = [0, 1, 2].map(i => gain(C, S.meRid, meT.players, i));
    const give = meT.players.filter(id => POS.includes(pp(id)) && mval(id) >= 1 && !L.players.has(id)).sort((a, b) => mval(b) - mval(a)).slice(0, 18);
    const picks = C.picks.filter(p => p.own === S.meRid && !L.hard.has(p.key) && npv(p) >= 0.5);
    const assets = [...give.map(id => ({ k: id, v: mval(id), pl: true, lab: nm(id) })), ...picks.map(p => ({ k: 'pk:' + p.key, v: npv(p), pk: p, lab: p.label, soft: L.soft.has(p.key) }))];
    let tg = []; C.teams.filter(t => t.rid != S.meRid).forEach(t => t.players.forEach(id => { const p = pp(id); if (!POS.includes(p) || !mp(id)) return;
      if (focus && id !== focus) return; const v = mval(id); if (v < 2) return; tg.push({ id, rid: t.rid, v, pos: p }); }));
    tg.sort((a, b) => (pj(b.id, 1) + pj(b.id, 2)) - (pj(a.id, 1) + pj(a.id, 2))); tg = tg.slice(0, focus ? 1 : 40);
    const out = [];
    tg.forEach(T => { const part = C.byRid[T.rid]; const pBase = gain(C, T.rid, part.players, 0); const found = [];
      const tryPkg = ps => { const pv = pkgV(ps.map(x => x.v)); if (Math.abs(pv - T.v) / T.v > FAIR) return;
        const outIds = ps.filter(x => x.pl).map(x => x.k); const mine = meT.players.filter(id => !outIds.includes(id)).concat([T.id]);
        const d = [0, 1, 2].map(i => gain(C, S.meRid, mine, i) - myBase[i]); const s = score(d); if (s <= MINGAIN) return;
        if (ps.some(x => x.soft) && s < BIG) return;   /* OnlyTesta 1st: only for a big win */
        const theirs = part.players.filter(id => id !== T.id).concat(outIds); const pd = gain(C, T.rid, theirs, 0) - pBase;
        found.push({ kind: 'buy', T, ps, pv, d, pd, s, part, mv: T.v - pv }); };
      for (let i = 0; i < assets.length; i++) { tryPkg([assets[i]]); for (let j = i + 1; j < assets.length; j++) { tryPkg([assets[i], assets[j]]);
        if (focus) for (let k = j + 1; k < assets.length; k++) tryPkg([assets[i], assets[j], assets[k]]); } }
      found.sort((a, b) => b.s - a.s || b.mv - a.mv); (focus ? found.slice(0, n) : found.slice(0, 1)).forEach(x => out.push(x)); });
    out.sort((a, b) => b.s - a.s); return focus ? out : out.slice(0, n); };
  /* what can I get for him: their players (any age) + picks, within the fairness band, best for my 2028-29 lineup */
  CO.sell = (C, id, n = 3) => { const meT = C.byRid[S.meRid], L = CO.locks(C); if (L.players.has(id)) return { locked: true };
    const myBase = [0, 1, 2].map(i => gain(C, S.meRid, meT.players, i)); const v = mval(id); const out = [];
    C.teams.filter(t => t.rid != S.meRid).forEach(t => { const pBase = gain(C, t.rid, t.players, 0); let best = null;
      const got = [...t.players.filter(x => POS.includes(pp(x)) && mp(x)).map(x => ({ k: x, v: mval(x), pl: true, lab: nm(x) })),
        ...C.picks.filter(p => p.own === t.rid).map(p => ({ k: 'pk:' + p.key, pk: p, v: npv(p), lab: p.label }))].filter(x => x.v >= v * .2 && x.v <= v * (1 + FAIR));
      const tryG = g => { const pv = pkgV(g.map(x => x.v)); if (Math.abs(pv - v) / v > FAIR) return;
        const mine = meT.players.filter(x => x !== id).concat(g.filter(x => x.pl).map(x => x.k)); const d = [0, 1, 2].map(i => gain(C, S.meRid, mine, i) - myBase[i]);
        const s = score(d) + g.filter(x => !x.pl).reduce((a, x) => a + x.v / 20, 0);   /* picks have no lineup points yet: small credit for their value */
        const theirs = t.players.filter(x => !g.some(y => y.k === x)).concat([id]); const pd = gain(C, t.rid, theirs, 0) - pBase;
        const o = { kind: 'sell', id, t, part: t, g, pv, d, pd, s, mv: pv - v }; if (!best || o.s > best.s) best = o; };
      for (let i = 0; i < got.length; i++) { tryG([got[i]]); for (let j = i + 1; j < got.length; j++) tryG([got[i], got[j]]); }
      if (best && best.s > -0.5) out.push(best); });
    out.sort((a, b) => b.s - a.s); return out.slice(0, n); };
  /* the moves list: best buys across the league + sells of players the model says to sell by 2028 */
  CO.plan = C => { const buys = CO.buy(C, null, 4);
    const L = CO.locks(C); const sellIds = C.byRid[S.meRid].players.filter(id => { const m = mp(id); return m && !L.players.has(id) && mval(id) >= 3 && ((m.sell && m.sell <= 2028) || (m.sell === 0 && (C.info[id]?.age || 0) >= 26)); })
      .sort((a, b) => mval(b) - mval(a)).slice(0, 3);
    const sells = sellIds.map(id => CO.sell(C, id, 1)[0]).filter(Boolean);
    return { buys, sells }; };
  /* ---------- rendering ---------- */
  const face = id => DHQ.nflFace(id, 'm');
  const pickBadge = pk => `<span class="co-pk">${e(pk.y === compute().years[0] && pk.code ? pk.code : pk.y + ' R' + pk.rd)}</span>`;
  const asset = x => x.pk ? `<div class="co-a">${pickBadge(x.pk)}<div><b>${e(x.lab)}</b><div class="note">pick · ${f1(x.v)}${x.soft ? ' · OnlyTesta 1st (big win only)' : ''}</div></div></div>`
    : `<div class="co-a">${face(x.k)}<div><a href="#" class="pl" data-pid="${e(x.k)}"><b>${e(x.lab)}</b></a><div class="note">${pp(x.k)} · ${e((DATA.players[x.k] || [])[2] || '')} · ${f1(x.v)}</div></div></div>`;
  const sg = v => (v >= 0 ? '+' : '') + v.toFixed(1);
  /* would they say yes? a contender rarely gives up 2+ pts/wk of 2027 lineup, even at a fair price (rule of thumb) */
  const tough = o => (o.part.mode === 'Contender' && o.pd < -2);
  const call = o => tough(o) ? (o.s >= 1 ? ['Worth asking', 'co-ask'] : ['Small edge', 'co-small']) : o.s >= BIG ? ['Do it', 'co-do'] : o.s >= 1 ? ['Worth asking', 'co-ask'] : ['Small edge', 'co-small'];
  const why = o => { const r = [], g = o.kind === 'buy' ? nm(o.T.id) : null;
    r.push(`your 2028–29 lineup ${o.s >= 0 ? 'gains' : 'loses'} ${Math.abs(o.s).toFixed(1)} pts/wk${g ? ` with ${e(g)} in it` : ''}`);
    r.push(o.mv >= 0.5 ? `you also gain ${o.mv.toFixed(1)} market value` : o.mv <= -0.5 ? `you pay ${(-o.mv).toFixed(1)} market value for the fit` : 'market value is even');
    if (tough(o)) r.push(`${e(o.part.name)} is contending and would lose ${(-o.pd).toFixed(1)} pts/wk in 2027: a hard sell`);
    else if (o.pd >= 0) r.push(`their 2027 lineup doesn't drop, so it fits them`);
    else r.push(`their 2027 lineup drops ${(-o.pd).toFixed(1)} pts/wk`);
    return r.join('; ') + '.'; };
  CO.card = (C, o) => { const get = o.kind === 'buy' ? [{ k: o.T.id, v: o.T.v, pl: true, lab: nm(o.T.id) }] : o.g, give = o.kind === 'buy' ? o.ps : [{ k: o.id, v: mval(o.id), pl: true, lab: nm(o.id) }];
    const keys = [...get, ...give].map(x => x.pk ? 'k' + x.pk.key : 'p' + x.k); const [cl, cc] = call(o);
    const gv = pkgV(get.map(x => x.v)), yv = pkgV(give.map(x => x.v));
    return `<div class="co-card"><div class="co-h"><span class="co-call ${cc}">${cl}</span> <span class="note">with <b>${e(o.part.name)}</b> · ${e(o.part.mode || '')}</span></div>
      <div class="co-sides"><div><div class="co-l">You get</div>${get.map(asset).join('')}</div><div class="co-arrow">⇄</div><div><div class="co-l">You give</div>${give.map(asset).join('')}</div></div>
      <p class="co-why">${why(o)}</p>
      <div class="co-num"><span><b>${sg(o.d[1])}</b> 2028</span><span><b>${sg(o.d[2])}</b> 2029</span><span class="note">your lineup pts/wk</span><span><b>${sg(gv - yv)}</b> <span class="note">market value (${Math.round((gv / yv - 1) * 100)}%)</span></span><span class="note">them 2027 ${sg(o.pd)}</span></div>
      <div class="co-eng">${window.PSCN ? PSCN.slot(C, S.meRid, o.part.rid, keys, { qs: { d: o.d, pd: o.pd } }) : ''}<button class="g co-more" type="button">Engine details ▾</button></div></div>`; };
  CO.view = C => { const ol = outlook(C), me = S.meRid, Y = YRS;
    const need = POS.map(p => { const v = posStr(C, me, 1)[p], m = C.teams.map(t => posStr(C, t.rid, 1)[p]).sort((a, b) => a - b); return { p, gap: v - m[Math.floor(m.length / 2)] }; }).sort((a, b) => a.gap - b.gap)[0];
    const L = CO.locks(C); const F = H.coachFocus; const opts = Object.keys(C.owner).filter(id => POS.includes(pp(id)) && mval(id) >= 1).sort((a, b) => mval(b) - mval(a));
    let finder = '';
    if (F) { const mine = C.owner[F] == me; const R = mine ? CO.sell(C, F, 3) : CO.buy(C, F, 3);
      finder = R.locked ? `<p class="note"><b>${e(nm(F))}</b> is on your untouchable list (your rule), so the coach won't shop him.</p>`
        : R.length ? R.map(o => CO.card(C, o)).join('') : `<p class="note">No fair offer (within ${FAIR * 100}% on market value) ${mine ? 'returns more 2028–29 lineup than he gives you' : `gets him without lowering your 2028–29 lineup`}${mine ? '' : ' or using a locked asset'}. ${mine ? 'Holding him is the call.' : 'Try a different target.'}</p>`; }
    const P = CO.plan(C);
    return `<div class="card co-top"><h3>🧠 Your coach</h3>
      <p style="margin:4px 0 8px"><b>Window: 2028–29.</b> Projected lineup rank ${Y.map((y, i) => `${y} <b>#${ol[me][i].rk || ol[me][i].rank || '–'}</b>`).join(' · ')}. ${need.gap<=-1?`Biggest hole in 2028: <b>${need.p}</b> (${sg(need.gap)} pts/wk vs the median team).`:`No real hole in 2028: every position is within 1 pt/wk of the median team (weakest ${need.p}, ${sg(need.gap)}), so the moves go for the biggest total gain.`}</p>
      <p class="note" style="margin:0">Moves below raise your 2028–29 starting lineup at a fair price (within ${FAIR * 100}% on market value). Locked: ${[...L.players].map(nm).join(', ')}, the 1.01${L.soft.size ? '; the OnlyTesta 1st only for a big win' : ''}. ${DHQ.heurPill('Ranking = average 2028-29 lineup change (quick screen, full availability). Do it = +2.0 pts/wk or more; Worth asking = +1.0; the fairness band and these bars are rules of thumb. The verdict under each offer comes from the same hold-vs-trade engine as Trade Lab.')}</p></div>
     <div class="card"><h3>🔎 Player finder</h3><div class="row" style="gap:8px"><input type="text" list="co-list" id="co-q" placeholder="Type any rostered player…" value="${F ? e(nm(F)) : ''}" style="flex:1;min-width:200px"><datalist id="co-list">${opts.map(id => `<option value="${e(nm(id))}">${C.owner[id] == me ? 'yours' : e(C.byRid[C.owner[id]].name)} · ${pp(id)} · ${f1(mval(id))}</option>`).join('')}</datalist>${F ? '<button class="g" id="co-clear">Clear</button>' : ''}</div>
      <p class="note" style="margin:6px 0 0">${F ? (C.owner[F] == me ? `Best returns for <b>${e(nm(F))}</b> (yours):` : `Best fair ways to get <b>${e(nm(F))}</b> from ${e(C.byRid[C.owner[F]].name)}:`) : 'Another team\'s player → the best fair packages to get him. One of yours → the best returns for him.'}</p>${finder}</div>
     <div class="card"><h3>✅ Moves I'd make</h3>${P.buys.length > 1 ? '<p class="note" style="margin-top:0">Best first. Some reuse the same players: they are alternatives, pick one.</p>' : ''}${P.buys.length ? P.buys.map(o => CO.card(C, o)).join('') : '<p class="note">No fair trade raises your 2028–29 lineup right now.</p>'}</div>
     ${P.sells.length ? `<div class="card"><h3>💰 Sell before they fade</h3><p class="note" style="margin-top:0">The model's sell-by year for these is 2028 or sooner ${DHQ.heurPill('Sell year: rule of thumb on top of tested projections')}: turn them into younger pieces or picks.</p>${P.sells.map(o => CO.card(C, o)).join('')}</div>` : ''}`; };
  CO.bind = () => { document.querySelectorAll('.co-more').forEach(b => b.onclick = () => { const w = b.closest('.co-eng'); w.classList.toggle('open'); b.textContent = w.classList.contains('open') ? 'Hide engine details ▴' : 'Engine details ▾'; });
    const q = document.getElementById('co-q'); if (q) q.onchange = () => { const v = q.value.trim(); const id = Object.keys(compute().owner).find(x => nm(x) === v); if (id) { H.coachFocus = id; render(); } };
    const c = document.getElementById('co-clear'); if (c) c.onclick = () => { H.coachFocus = null; render(); }; };
  try { const st = document.createElement('style'); st.textContent = `.co-card{border:1px solid var(--line);border-radius:12px;padding:12px;margin:10px 0;background:var(--panel2)}.co-h{display:flex;align-items:center;gap:8px;margin-bottom:8px}
.co-call{font:800 12px Inter,system-ui;border-radius:999px;padding:3px 10px;text-transform:uppercase;letter-spacing:.04em}.co-do{background:var(--acc);color:#0d1117}.co-ask{background:var(--acc2,#5aa9ff);color:#0d1117}.co-small{border:1px solid var(--line);color:var(--mute)}
.co-sides{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:start}.co-arrow{align-self:center;font-size:20px;color:var(--mute)}.co-l{font:700 11px Inter,system-ui;text-transform:uppercase;letter-spacing:.05em;color:var(--mute);margin-bottom:4px}
.co-a{display:flex;align-items:center;gap:2px;padding:4px 0}.co-pk{display:inline-flex;align-items:center;justify-content:center;min-width:34px;height:34px;padding:0 6px;margin-right:8px;border-radius:9px;background:var(--panel);border:1px solid var(--acc2,#5aa9ff);font:800 11px Inter,system-ui;color:var(--acc2,#5aa9ff)}
.co-why{margin:8px 0 0;font-size:13.5px}.co-eng .pscn>div:nth-child(n+3){display:none}.co-eng.open .pscn>div{display:block!important}.co-eng .row{display:inline-flex;margin-right:8px}.co-more{margin-top:6px}
.co-num{display:flex;flex-wrap:wrap;gap:6px 14px;margin:8px 0 2px;font-size:13px}.co-num b{font-size:15px}
@media(max-width:760px){.co-sides{grid-template-columns:1fr}.co-arrow{display:none}}`; document.head.appendChild(st); } catch (err) { }
})();

/* Availability-aware Team Outlook (Phase 6). The FULL-AVAILABILITY BASELINE stays the main number: with the page's own forecasts the
   availability adjustment did not demonstrably improve next-season accuracy (docs/PHASE6_REPORT.md §6). Availability-adjusted scoring is
   shown beside it, with evidence by year.
   Simulation: window.SCN (scenario.js), separate from shared valuation (core.js). Inputs: avail.js (base rates + test results).
   Performance: results are cached by a signature of the actual inputs (every team's lineup pools, availability data version, your team,
   the rookie toggle). A cache miss shows a placeholder and computes in small background chunks, so the page never freezes. */
(function () {
  const A = window.AVAIL; if (!A || !window.SCN) return;
  const OA = window.OAV = { dev: false, _cache: {}, _job: null };
  const bucket = a => a == null ? '≤24' : a < 24.5 ? '≤24' : a < 27.5 ? '25–27' : a < 30.5 ? '28–30' : '31+';
  const cell = (pos, a) => ((A.avail || {})[pos] || {})[bucket(a)] || { exit: 0.03, share: 0.8, n: 0 };
  const rgOf = n => { const pk = ((MODEL.pros || {})[n] || {}).pick; return pk == null ? 'Rd 3+' : pk <= 32 ? 'Rd 1' : pk <= 64 ? 'Rd 2' : 'Rd 3+'; };
  const rook = (pos, rg, k) => (((A.rookie || {})[`${pos} ${rg}`]) || {})['y' + k] || null;
  OA.rookieInputs = (n, pos, i, dev) => {        // participation and points-when-playing kept separate (attrition counted once)
    const rg = rgOf(n), y1 = rook(pos, rg, 1), yk = rook(pos, rg, dev ? i + 1 : 1);
    return { rg, exit: yk ? 1 - yk.part : 0.3, ppgFactor: dev && y1 && yk && y1.ppg_if_part ? yk.ppg_if_part / y1.ppg_if_part : 1 }; };
  const ageNow = (C, id) => { const i = C.info[id]; return i && i.age != null ? i.age : null; };
  OA.pool = (C, rid, i, opt) => HQ2ol.pools(C, rid, i).map(p => {
    if (p.rk) { const r = OA.rookieInputs(p.n, p.pos, i, opt.dev); const s = cell(p.pos, 22).share;
      return { ...p, team: 'rk' + p.k, pts: p.pts * r.ppgFactor, exit: opt.avail ? r.exit : 0, share: opt.avail ? s : 1, rg: r.rg }; }
    const a = ageNow(C, p.id); const c = cell(p.pos, a != null ? a + 0.75 + i : null);
    return { ...p, team: (P(p.id) || {}).t || p.k, exit: opt.avail ? c.exit : 0, share: opt.avail ? c.share : 1 }; });
  OA.team = (C, rid, i, opt) => {
    const pool = OA.pool(C, rid, i, opt);
    if (!opt.avail) { const lu = DHQ.lineup(pool); return { mean: lu.total, p10: lu.total, p90: lu.total, pool, fill: {}, empty: {} }; }
    const sd = 2027 + i * 101 + [...String(rid)].reduce((a, c) => a + c.charCodeAt(0), 0);
    return Object.assign(SCN.season({ pool, n: opt.ns || 1500, seed: sd, mode: opt.mode || 'indep', spell: A.meta.spell_mean }), { pool }); };
  /* cache key = the actual inputs, not object identity (compute() rebuilds C on every render) */
  OA.sig = C => JSON.stringify([A.meta.built, S.meRid, OA.dev, C.teams.map(t => [t.rid, [0, 1, 2].map(i => HQ2ol.pools(C, t.rid, i).map(p => [p.k, p.pos, Math.round(p.pts * 100), p.id ? ((C.info[p.id] || {}).age || 0).toFixed(1) : 0, p.id ? (P(p.id) || {}).t : '']))])]);
  OA.projEvidence = (C, rid, i) => { const lu = DHQ.lineup(HQ2ol.pools(C, rid, i)).out.filter(x => x.p); let t = 0, u = 0, r = 0, k = 0;
    lu.forEach(x => { const p = x.p; if (p.rk) { r += p.pts; return; } /* tested = the PPG METHOD for this position and season passed the rolling test (build_model tt flag). The method label can read
         'market|untested' when only the separate STARTER-ODDS piece is untested; that must not mark the PPG projection untested (fixed Dec 2, 2026). */
      const tier = DHQ.evTier(p.id, i); if (tier === 'selected') t += p.pts; else if (tier === 'baseline') k += p.pts; else u += p.pts; });
    const s = t + u + k + r || 1; return { tested: Math.round(100 * t / s), baseline: Math.round(100 * k / s), untested: Math.round(100 * u / s), rookie: Math.round(100 * r / s) }; };
  const f1 = x => x == null ? '–' : (+x).toFixed(1), sg = x => (x >= 0 ? '+' : '') + f1(x);
  /* background job: one small task per (team, season) so the interface stays responsive */
  OA.card = C => {
    const sig = OA.sig(C); if (OA._cache[sig]) return OA._cache[sig];
    if (!OA._job || OA._job.sig !== sig) OA._start(C, sig);
    return `<div class="card" id="oavcard" data-pending="1"><h3>🩺 Availability-aware outlook <span class="pill">scenario</span></h3><p class="note">Calculating availability scenarios for all 12 teams in the background (${OA._job ? Math.round(100 * OA._job.done / OA._job.tasks.length) : 0}%)…</p></div>`; };
  OA._start = (C, sig) => {
    /* every simulation is split into chunks of CH seasons (own seed each) and merged, so no single task blocks the page for long */
    const me = S.meRid, CH = 100, R = { me: {}, rank: {} }, tasks = [], acc = {};
    const chunked = (key, rid, i, opt, total, done) => { const pool = OA.pool(C, rid, i, opt), base = 2027 + i * 101 + [...String(rid)].reduce((a, c) => a + c.charCodeAt(0), 0) + (opt.mode === 'spell' ? 7 : 0) + (opt.dev ? 13 : 0);
      for (let c = 0; c < total / CH; c++) tasks.push(() => { (acc[key] = acc[key] || []).push(SCN.season({ pool, n: CH, seed: base + c * 7919, mode: opt.mode || 'indep', spell: A.meta.spell_mean, raw: true }));
        if (acc[key].length === total / CH) done(Object.assign(SCN.merge(acc[key]), { pool })); }); };
    [0, 1, 2].forEach(i => { R.me[i] = {};
      chunked(`me-av-${i}`, me, i, { avail: true }, 1500, r => R.me[i].av = r);
      chunked(`me-sp-${i}`, me, i, { avail: true, mode: 'spell' }, 1500, r => R.me[i].sp = r);
      if (OA.dev) chunked(`me-dv-${i}`, me, i, { avail: true, dev: true }, 1500, r => R.me[i].dv = r);
      C.teams.forEach(t => chunked(`rk-${t.rid}-${i}`, t.rid, i, { avail: true, dev: OA.dev }, 500, r => (R.rank[i] = R.rank[i] || {})[t.rid] = r.mean)); });
    const job = OA._job = { sig, tasks, done: 0 };
    const step = () => { if (OA._job !== job) return; const t0 = performance.now();
      try { while (job.done < tasks.length && performance.now() - t0 < 30) tasks[job.done++](); }
      catch (err) { OA._job = null; const e = document.getElementById('oavcard'); if (e) e.querySelector('.note').textContent = 'Scenario calculation failed: ' + err.message + '. The full-availability baseline below is unaffected.'; console.log('oav', err); return; }
      const el = document.getElementById('oavcard');
      if (job.done < tasks.length) { if (el && el.dataset.pending) el.querySelector('.note').textContent = `Calculating availability scenarios for all 12 teams in the background (${Math.round(100 * job.done / tasks.length)}%)…`; setTimeout(step, 0); return; }
      OA._cache[sig] = OA._compose(C, R); OA._job = null;
      if (el && el.dataset.pending) el.outerHTML = OA._cache[sig]; };
    setTimeout(step, 0); };
  OA.setDev = on => { OA.dev = !!on; const y = scrollY; render(); scrollTo(0, y); };
  document.addEventListener('change', e => { if (e.target && e.target.id === 'oavDev') OA.setDev(e.target.checked); });
  OA._compose = (C, R) => {
    const ol = HQ2ol.outlook(C), me = S.meRid, yrs = HQ2ol.YRS, T = (k, tip) => DHQ.tag(k, tip), ev = A.meta.evidence, pe = ev.pipeline || {};
    const rows = [0, 1, 2].map(i => ({ i, y: yrs[i], base: ol[me][i].total, inc: (ol[me][i].missing || []).length, ...R.me[i], pe: OA.projEvidence(C, me, i), e: pe[String(i + 1)] || {} }));
    const ranks = [0, 1, 2].map(i => { const L = C.teams.map(t => ({ rid: t.rid, base: ol[t.rid][i].total, inc: (ol[t.rid][i].missing || []).length, adj: R.rank[i][t.rid] }));
      const rk = k => Object.fromEntries(L.filter(x => !x.inc).sort((a, b) => b[k] - a[k]).map((x, j) => [x.rid, j + 1]));
      return { b: rk('base'), a: rk('adj'), n: L.filter(x => !x.inc).length, inc: L.find(x => x.rid == me).inc }; });
    const ac = e => { const f = e.final || {}, d = e.dev || {}; if (!f.drop && f.drop !== 0) return '–';
      const sup = f.drop_ci && f.drop_ci[0] > 0; return `${sup ? '<b>better in exploratory follow-up</b> (not confirmed)' : 'not demonstrated'}: MAE ${f.mae_full}→${f.mae_adj} (drop ${f1(f.drop)}, 95% ${f.drop_ci.map(v => f1(v)).join(' to ')}); bias ${sg(f.bias_full)}→${sg(f.bias_adj)}${d.drop != null ? `; development drop ${f1(d.drop)} (${d.drop_ci.map(v => f1(v)).join(' to ')})` : ''}`; };
    const r0 = rows[0], fills = Object.entries(r0.av.fill).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n, c]) => `${esc(n)} ${Math.round(100 * c / r0.av.weeksSimulated)}%`).join(' · ');
    const rk = r0.av.pool.filter(p => p.rk);
    const NOWAIV = '<span class="pill" title="Rosters as they are now plus your projected draft picks; no waiver pickups, trades or free agents">fixed rosters · no waivers</span>';
    return `<div class="card" id="oavcard"><h3>🩺 Availability-aware outlook <span class="pill">scenario</span></h3>
     <p class="note" style="margin-top:0"><b>Full-availability baseline</b> (every starter plays every week) stays the main number. <b>Availability-adjusted scoring</b> adds missed games, byes and season exits; weekly starters are chosen by <b>forecast</b> among players available before kickoff, never by realized points. <b>Neither number is a validated team forecast.</b> With this page's own past forecasts, the adjustment did <b>not</b> demonstrably improve next-season accuracy (it over-corrects). In an exploratory follow-up it improved accuracy 2–3 seasons out; that result is not independently confirmed (method frozen for a future test on unseen seasons). See evidence by year below.</p>
     <div class="scroll"><table class="stt"><tr><th>Season</th><th class="n">Full-availability baseline</th><th class="n">Availability-adjusted scoring</th><th class="n">Typical week 10th–90th ${T('assumption', 'Scenario ranges; not calibrated forecasts')}<br><span class="note">independent · multi-week spells</span></th>${OA.dev ? '<th class="n">+ rookie growth <span class="note">(scenario)</span></th>' : ''}<th class="n">Rank: baseline → adjusted ${NOWAIV}</th></tr>
      ${rows.map((r, j) => `<tr><td>${r.y}</td><td class="n"><b>${f1(r.base)}</b>${r.inc ? ' ' + DHQ.incomplete(ol[me][r.i].missing) : ''}</td><td class="n">${f1(r.av.mean)} <span class="note">(${sg(r.av.mean - r.base)})</span></td><td class="n">${f1(r.av.p10)}–${f1(r.av.p90)} · ${f1(r.sp.p10)}–${f1(r.sp.p90)}</td>${OA.dev ? `<td class="n">${f1(r.dv.mean)} <span class="note">(${sg(r.dv.mean - r.av.mean)})</span></td>` : ''}<td class="n">${ranks[j].inc ? '<span class="note">not ranked (incomplete)</span>' : `#${ranks[j].b[me]} → #${ranks[j].a[me]} <span class="note">of ${ranks[j].n} complete</span>`}</td></tr>`).join('')}</table></div>
     <label class="note"><input type="checkbox" id="oavDev" ${OA.dev ? 'checked' : ''}> show rookie growth scenario (off by default: no demonstrated improvement over repeating year one)</label>
     <h4 style="margin:10px 0 4px;font-size:13px">Evidence, by component and season</h4>
     <style>#oavcard table.ev td,#oavcard table.ev th{white-space:normal;vertical-align:top;min-width:170px}#oavcard table.ev td:first-child,#oavcard table.ev th:first-child{min-width:120px;max-width:200px}</style>
     <div class="scroll"><table class="stt ev"><tr><th>Component</th>${rows.map(r => `<th>${r.y} <span class="note">(${r.i + 1} season${r.i ? 's' : ''} ahead)</span></th>`).join('')}</tr>
      <tr><td>Player projections in your baseline lineup <span class="note">(the PPG method; weekly-starter odds are tested separately, mostly one or two seasons ahead)</span></td>${rows.map(r => `<td class="note">${r.pe.tested}% from a method selected on development seasons and tested · ${r.pe.baseline}% market baseline kept (too little data to select; error known) · ${r.pe.untested}% untested${r.pe.rookie ? ` · ${r.pe.rookie}% rookie (pre-draft scenario)` : ''}. Tested ≠ accurate: typical misses are 3–6 PPG per player.</td>`).join('')}</tr>
      <tr><td>Availability adjustment, tested with <b>this page's own</b> past forecasts (rosters fixed at the forecast date; final seasons 2024–25)</td>${rows.map(r => `<td class="note">${ac(r.e)} ${r.i === 0 ? T('assumption', 'Not demonstrated for next season') : T('exploratory', 'Follow-up analysis on two final seasons, run after the pre-registered test; not independently validated')}</td>`).join('')}</tr>
      <tr><td>Weekly range</td>${rows.map(() => `<td class="note">scenario ${T('assumption')}; ranges ran slightly wide in testing (80% ranges covered ${Math.round(ev.coverage.indep.final * 100)}%)</td>`).join('')}</tr>
      <tr><td>Rookie growth</td>${rows.map(r => `<td class="note">${r.i === 0 ? 'year 1 (no growth applied)' : 'off by default'}; post-draft test: no demonstrated improvement over repeating year one</td>`).join('')}</tr>
      <tr><td>Role loss</td>${rows.map(() => `<td class="note">not added: already inside the projections (points when playing); a lost job shows up as a season exit</td>`).join('')}</tr>
      <tr><td>Team total</td>${rows.map(r => `<td class="note">${r.i === 0 ? 'not a validated team forecast; adjusted total not demonstrated' : 'not a validated team forecast; adjusted total more accurate in an exploratory follow-up only; projections partly untested'}</td>`).join('')}</tr></table></div>
     <p class="note"><b>${yrs[0]} detail:</b> most-used fill-ins when a starter is out or on bye: ${fills || '–'} of weeks.${rk.length ? ` Rookies: season participation from players drafted 2013–2023 in the same round group by board rank (${rk.map(p => `${esc(p.n)} ${p.rg} ${Math.round((1 - p.exit) * 100)}%`).join(' · ')}).` : ''} Future bye weeks unknown: one random bye per NFL team.</p>
     <details><summary class="note" style="cursor:pointer"><b>Availability rates used</b> (season-exit chance · share of games when active · n)</summary><div class="scroll"><table class="stt"><tr><th>Pos</th>${['≤24', '25–27', '28–30', '31+'].map(b => `<th class="n">${b}</th>`).join('')}</tr>
      ${['QB', 'RB', 'WR', 'TE'].map(p => `<tr><td>${p}</td>${['≤24', '25–27', '28–30', '31+'].map(b => { const c = A.avail[p][b]; return `<td class="n">${(c.exit * 100).toFixed(1)}% · ${Math.round(c.share * 100)}% <span class="note">n=${c.n}${c.thin ? ', thin (shrunk to position)' : ''}</span></td>`; }).join('')}</tr>`).join('')}</table></div>
      <p class="note">${esc(A.meta.seasons)}. Season exit is drawn once per season; byes are separate from absences.</p></details></div>`;
  };
})();

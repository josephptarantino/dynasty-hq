/* Phase 4 preview: Breakout Radar. Three SEPARATE lanes, never blended into one score:
     1. Opportunity growth   (opp.js)      : is playing time opening up in front of him?
     2. Scoring improvement  (breakout.js) : will his own PPG jump to weekly-starter level next season?
     3. Market-value change  (drivers.js, valpath.js) : will his dynasty price move?
   What each lane may CLAIM comes from the rolling-origin validation (radar_eval.js, pipeline/eval_radar_rolling.py), not from the
   builders' single-split flags. A lane that failed shows facts and historical base rates, labelled, never a player score. */
(function () {
  const BO = window.BO || { players: {}, meta: { report: {} } }, OPP = window.OPP || { players: {}, meta: { report: {} } },
    DRV = window.DRV || { players: {}, report: {} }, VP = window.VP || { p: {}, meta: { report: {} }, base: {} }, EV = window.RADAR_EVAL || null;
  const R = window.RADAR = {};
  const UI = { pos: 'ALL', own: 'all', below: true, sort: 'rank', n: 30 };
  const f1 = x => x == null ? '–' : (+x).toFixed(1), pct = x => x == null ? '–' : `${x > 0 ? '+' : ''}${Math.round(x)}%`;
  const T = (k, tip) => DHQ.tag(k, tip);
  const ci = a => a ? `${Math.round(a[0] * 100) / 100}–${Math.round(a[1] * 100) / 100}` : '?';
  const cip = a => a ? `${a[0]}–${a[1]}%` : '?';
  R.ev = (lane, p) => EV && EV[lane] ? EV[lane][p] || null : null;
  /* Phase 5 candidates (p5facts.js): facts only; none passed the pre-registered test */
  const P5 = window.P5 || null, p5 = id => P5 && P5.players[id] || null;
  const P5TIP = 'Phase 5 candidate: no demonstrated improvement in this evaluation (pre-registered, rolling cutoffs, completed seasons). A fact, not a forecast.';
  const CANDNAME = { A1: 'targets per pass play on the field', A2: 'red-zone share', A3: 'NGS tracking efficiency', B1: 'on-field rate', B2: 'second-half share trend', C1: 'targets per pass play, wks 1–9', C2: 'red-zone share, wks 1–9' };
  const candTip = (lane, cand, pos) => { const t = P5 && (P5.eval[lane] || []).find(x => x.cand === cand && x.pos === pos); if (!t) return P5TIP; const e = t.effect || {};
    return `${CANDNAME[cand]} (${pos}): no demonstrated improvement in this evaluation. Forecast test, development ${t.dev_gain} (${(t.dev_ci || []).join(' to ')}, n=${t.dev_n}); final ${t.fin_gain} (${(t.fin_ci || []).join(' to ')}, n=${t.fin_n}); Holm p=${t.holm}. Historical coverage ${t.cover}%. Association across ${e.seasons || '?'} (n=${e.n || '?'}): ${e.per_sd} per 1 SD (95% ${(e.ci || []).join(' to ')}), descriptive only.`; };
  const NODEMO = (lane, cand, pos) => `<span class="pill" title="${esc(candTip(lane, cand, pos))}">no demonstrated improvement in this evaluation</span>`;
  const LAST = '<span class="pill lbl lbl-missing" title="From the 2025 season: participation data has no 2026 file. Does not reflect 2026 roles, rookies or role changes.">2025 season · not current</span>';
  const pctf = v => v == null ? null : (Math.round(v * 1000) / 10) + '%';
  R.shown = (lane, p) => !!(R.ev(lane, p) || {}).shown;      // false unless the rolling test passed

  /* plain-English test summaries, reused by the player card */
  R.aucText = (p) => { const e = R.ev('breakout', p); if (!e) return ''; const f = e.final, d = e.dev;
    return `Ranking test (AUC): pick one ${p} who broke out and one who didn't; the model ranked the breakout higher ${Math.round(d.auc * 100)}% of the time on ${EV.dev} and ${Math.round(f.auc * 100)}% on ${EV.final} (range ${ci(f.auc_ci)}; 50% = coin flip). AUC measures ranking only. It is not the share of calls that came true.`; };
  R.boVerdict = (p) => { const e = R.ev('breakout', p); if (!e) return ''; const f = e.final;
    return `${e.shown ? 'Shown' : '<b>Player-specific odds withdrawn</b>'}: the odds did not beat the plain base rate reliably (Brier skill ${f.brier_skill >= 0 ? '+' : ''}${Math.round(f.brier_skill * 100)}%, range ${Math.round(f.brier_skill_ci[0] * 100)} to ${Math.round(f.brier_skill_ci[1] * 100)}%; development-period test failed after correcting for 3 positions, p = ${e.holm}). Final period: ${f.n} ${p} seasons below the line, ${f.events} breakouts, ${f.players} players.`; };
  // compared with the rate actually observed in the same test seasons (not the training base rate)
  R.EXPL = 'Exploratory: the top-10 hit rate was looked at after the main test (Brier skill) failed, so it is not independently validated. Treat it as a description of past results, not a forecast.';
  R.top10 = (p) => { const e = R.ev('breakout', p); if (!e) return null; return { dev: [e.dev.top10_precision, e.dev.top10_ci, e.dev.base_rate], fin: [e.final.top10_precision, e.final.top10_ci, e.final.base_rate],
    clear: e.dev.top10_ci[0] > e.dev.top10_vs_base && e.final.top10_ci[0] > e.final.top10_vs_base }; };
  R.oppBase = (p) => { const e = R.ev('opportunity', p); return e ? e.base : null; };

  /* current model rank among players at his position who are below the starter line (ranking only; probabilities withdrawn) */
  let _rank = null;
  const rankOf = id => { const b = BO.players[id]; return b && b.rk != null && !b.already ? b.rk : null; };   // set by apply_radar_gate.py, exploratory positions only
  R.rankOf = rankOf;

  R.rows = C => {
    const ids = new Set([...Object.keys(BO.players), ...Object.keys(OPP.players).filter(id => OPP.players[id].pos !== 'QB')]);
    const out = [];
    ids.forEach(id => {
      const p = typeof P === 'function' ? P(id) : null; if (!p || !p.n || !['RB', 'WR', 'TE'].includes(p.p)) return;
      const b = BO.players[id] || null, o = OPP.players[id] || null, d = DRV.players[id] || null, v = VP.p[id] || null, m = (MODEL.players || {})[id] || {};
      if (!b && !o) return;
      const own = C.owner[id], mv = DHQ.player(C, id, 'market');
            out.push({ id, n: p.n, pos: p.p, team: p.t, age: m.age != null ? m.age : (o && o.age), own, ownName: own == null ? 'Free agent' : own == S.meRid ? 'You' : (C.byRid[own] || {}).name || '?',
        mv, t4: p.t4, below: b ? !b.already : null, b, o, d, v, rank: b && !b.already ? rankOf(id) : null,
        vacNow: o ? o.aheadgone : null, vol: ((BO.vol || {}).p || {})[id] || null });
    });
    return out;
  };
  const SORTS = { rank: ['WR breakout ranking (exploratory)', r => r.rank == null ? null : -r.rank], vac: ['Volume ahead of him out now', r => r.vacNow], mv: ['Market value', r => r.mv], t4: ['4-week market trend', r => r.t4], age: ['Youngest', r => r.age == null ? null : -r.age] };
  R.filter = (rows) => rows.filter(r => (UI.pos === 'ALL' || r.pos === UI.pos) && (!UI.below || r.below !== false) &&
    (UI.own === 'all' || (UI.own === 'mine' && r.own == S.meRid) || (UI.own === 'others' && r.own != null && r.own != S.meRid) || (UI.own === 'fa' && r.own == null)))
    .sort((a, b) => { const g = SORTS[UI.sort][1], x = g(a), y = g(b); return (y == null ? -1e9 : y) - (x == null ? -1e9 : x) || b.mv - a.mv; });

  /* ---- cells ---- */
  const cOpp = r => { const o = r.o;
    if (!o) return DHQ.missing('depth chart', 'Not on the Dec 1 depth chart and no 2026 volume');
    const who = o.ahead ? `more 2026 volume: ${esc(o.ahead[0])} (age ${o.ahead[1]}${o.ahead[2] ? ', ' + esc(o.ahead[2]) : ''}${o.ahead[3] ? ', ' + esc(o.ahead[3]) : ''})` : 'nobody at his position had more 2026 volume';
    const now = o.aheadgone ? `<b>${o.aheadgone}%</b> of his group's volume belongs to players ahead of him who are out / IR now` : '';
    const q = p5(r.id);
    const ex1 = q && q.onfield25 != null ? `<div class="note">${LAST} on the field for ${pctf(q.onfield25)} of team pass plays (proxy for routes) ${NODEMO('B', 'B1', r.pos)}</div>` : '';
    const ex2 = q && q.trend26 != null ? `<div class="note">2026: opportunity share ${q.trend26 >= 0 ? '+' : ''}${(q.trend26 * 100).toFixed(1)} pts in weeks 10+ vs 1–9 ${NODEMO('B', 'B2', r.pos)}</div>` : '';
    return `<div class="note">${o.depth ? `depth chart ${r.pos}${o.depth} · ` : ''}${who}</div>${now ? `<div class="note">${now}</div>` : ''}${ex2}${ex1}<span class="pill" title="Facts, not a forecast: no opportunity model passed the rolling test">facts</span>`; };
  const cBo = r => { const b = r.b;
    if (!b) return DHQ.missing('2026 role data', 'Fewer than 3 games of 2026 weekly data');
    if (b.already) return `<span class="note">already at starter level</span>`;
    const e = R.ev('breakout', r.pos), t = R.top10(r.pos);
    const base = `<span class="note">${e ? e.final.base_rate : b.base}% of ${r.pos}s below the line broke out in 2022–25</span> ${T('base rate', 'Completed seasons only, ' + (EV ? EV.final : ''))}`;
    const rk = r.rank != null && t ? `<div class="note">exploratory ranking: <b>${r.pos} #${r.rank}</b> of those below the line${r.rank <= 10 ? ` · <span title="${esc('Out-of-sample: of the model\'s top 10 ' + r.pos + 's at each past cutoff, this share broke out. Development ' + t.dev[0] + '% (' + cip(t.dev[1]) + ') vs ' + t.dev[2] + '% of all; final ' + t.fin[0] + '% (' + cip(t.fin[1]) + ') vs ' + t.fin[2] + '%.')}">past top-10 groups: ${t.fin[0]}% broke out (range ${cip(t.fin[1])}) vs ${t.fin[2]}%</span> ${T('exploratory', R.EXPL)}` : ''}</div>` : '';
    const vol = r.vol ? `<div class="note" title="Information only">🎯 ${r.pos}${r.vol.tsr} in target share, ${r.pos}${r.vol.pr} in PPG <span class="pill">info</span></div>` : '';
    const q = p5(r.id); let p5c = '';
    if (q) { const cur = [q.rz26 != null ? `${pctf(q.rz26)} of team red-zone looks ${NODEMO('A', 'A2', r.pos)}` : null,
        q.sep26 != null ? `${q.sep26} yds separation (NGS) ${NODEMO('A', 'A3', r.pos)}` : null, q.ryoe26 != null ? `${q.ryoe26 >= 0 ? '+' : ''}${q.ryoe26} rush yds over expected / att (NGS) ${NODEMO('A', 'A3', r.pos)}` : null].filter(Boolean);
      p5c = (cur.length ? `<div class="note">2026: ${cur.join(' · ')}</div>` : '') + (q.tpp25 != null ? `<div class="note">${LAST} ${q.tpp25.toFixed(2)} targets per pass play on the field (proxy) ${NODEMO('A', 'A1', r.pos)}</div>` : ''); }
    return base + rk + vol + p5c; };
  const cMkt = r => { const e = R.ev('market', r.pos);
    const trend = r.t4 != null ? `<div class="note">market moved ${pct(r.t4)} in the last 4 weeks ${T('market')}</div>` : '';
    const vb = ((VP.base || {})[r.pos] || {})[1];
    const vp = vb ? (r.mv >= 15 ? `<div class="note">${r.pos}s valued 15+: median ${vb.med}% a year later (middle half ${vb.lo}% to ${vb.hi}%; ${vb.up}% gained) ${T('base rate', `Position-level, ${vb.n} player-seasons ${vb.seasons}. Not a forecast for him: player- and age-specific paths were not supported.`)}</div>` : `<div class="note">no value base rate under 15</div>`) : '';
    const drv = e && e.shown ? '' : `<span class="note" title="${esc(e ? `Development (${EV.mdev}) failed; final (${EV.mfinal}): direction right ${e.final.direction_hit}% of big calls (${cip(e.final.direction_hit_ci)}), size slope ${e.final.magnitude_slope}` : '')}">no tested price edge</span>`;
    return drv + trend + vp; };

  R.card = (C) => {
    if (!window.BO || !window.DHQ) return '';
    _rank = null; const all = R.rows(C), rows = R.filter(all).slice(0, UI.n);
    const opt = (v, l, cur) => `<option value="${v}"${cur === v ? ' selected' : ''}>${l}</option>`;
    const lanes = ['RB', 'WR', 'TE'].map(p => { const b = R.ev('breakout', p), o = R.ev('opportunity', p), m = R.ev('market', p), t = R.top10(p); if (!b) return '';
      return `<tr><td>${posTag(p)}</td><td class="note">no score (model failed: ${o ? `unseen R² ${o.final.r2_controls} → ${o.final.r2_with_opportunity}` : '?'})</td>
        <td class="note">no odds · ranking AUC ${b.dev.auc} / ${b.final.auc}${t && t.clear ? ` · exploratory ranking shown ${T('exploratory', R.EXPL)}` : ' · no ranking shown'}</td>
        <td class="note">no edge${m && m.final ? ` · final-period direction ${m.final.direction_hit}% (${cip(m.final.direction_hit_ci)})` : ''}</td></tr>`; }).join('');
    const ob = ['RB', 'WR', 'TE'].map(p => { const x = R.oppBase(p); return x ? `${p}: ${x.ahead20.share_up3}% gained 3+ PPG when 20%+ of the volume ahead of them left (n=${x.ahead20.n}), vs ${x.none.share_up3}% when none did (n=${x.none.n})` : ''; }).filter(Boolean).join(' · ');
    const body = rows.map(r => `<tr class="${r.own == S.meRid ? 'me' : ''}"><td class="hn">${posTag(r.pos)} <a href="#" class="pl" data-pid="${esc(r.id)}">${esc(r.n)}</a><div class="note">${esc(r.team || 'FA')} · age ${r.age != null ? (+r.age).toFixed(1) : '?'} · ${esc(r.ownName)}</div></td>
      <td class="n">${f1(r.mv)}</td>
      <td style="white-space:normal;min-width:200px">${cOpp(r)}</td><td style="white-space:normal;min-width:210px">${cBo(r)}</td><td style="white-space:normal;min-width:190px">${cMkt(r)}</td></tr>`).join('');
    const dt = s => s ? String(s).slice(0, 10) : '?';
    if (!EV) return `<div class="card" id="radarcard"><h3>🛰️ Breakout Radar <span class="pill">preview</span></h3><p class="note">${DHQ.missing('validation results', 'radar_eval.js not loaded')} Nothing is shown until the rolling validation file is present.</p></div>`;
    return `<div class="card" id="radarcard"><h3>🛰️ Breakout Radar <span class="pill">preview</span></h3>
     <p class="note" style="margin-top:0">Three questions, kept in separate columns and <b>never added together</b>: <b>Opportunity growth</b> (is playing time opening up?), <b>Scoring improvement</b> (will his points per game reach weekly-starter level next season?) and <b>Market-value change</b> (will his dynasty price move?).</p>
     <p class="note" style="border-left:3px solid var(--warn);padding-left:8px"><b>Validation result (rolling cutoffs, completed seasons only, ${EV.built}):</b> none of the three player-level models beat its simple baseline reliably, so this card shows <b>no player scores, odds or price edges</b>. It shows facts and historical base rates instead. The breakout model's WR ranking is shown as <b>exploratory</b>: its AUC was above chance, but the top-10 hit rate was examined only after the main test failed, so it is not independently validated.</p>
     <div class="scroll"><table class="stt" style="width:auto"><tr><th>Position</th><th>1 · Opportunity growth</th><th>2 · Scoring improvement</th><th>3 · Market-value change</th></tr>${lanes}</table></div>
     <div class="row" style="margin-top:10px"><span class="note">Position</span><select id="rdPos">${['ALL', 'RB', 'WR', 'TE'].map(x => opt(x, x === 'ALL' ? 'RB / WR / TE' : x, UI.pos)).join('')}</select>
      <span class="note">Owner</span><select id="rdOwn">${opt('all', 'Everyone', UI.own)}${opt('mine', 'Your roster', UI.own)}${opt('others', 'Other teams', UI.own)}${opt('fa', 'Free agents', UI.own)}</select>
      <span class="note">Sort by</span><select id="rdSort">${Object.entries(SORTS).map(([k, v]) => opt(k, v[0], UI.sort)).join('')}</select>
      <label class="note"><input type="checkbox" id="rdBelow" ${UI.below ? 'checked' : ''}> below the starter line only</label>
      <span class="note">${R.filter(all).length} players</span></div>
     <div class="scroll"><table class="stt"><tr><th>Player</th><th class="n">Market value ${T('market')}</th><th>1 · Opportunity growth <span class="note">(facts)</span></th><th>2 · Scoring improvement</th><th>3 · Market-value change</th></tr>${body || '<tr><td colspan="5" class="note">No players match.</td></tr>'}</table></div>
     <p class="note"><b>Departed volume isn't inheritance.</b> Historically (2014–2024 seasons, teammates who actually left before the next season): ${ob}. Most players with work leaving ahead of them did <b>not</b> gain 3+ PPG; someone else, a rookie or a free agent often took it. Today's numbers are in-season absences (injury reports, IR), which are not the same as offseason departures.</p>
     <p class="note"><b>Mispricing test (Dec 3, 2026):</b> do price vs production (cheap for his recent PPG) or the market trend (4- or 13-week value change) tell which players' dynasty value will rise or fall against similar players (same position, value and age) 4, 13 or 26 weeks later? 36 pre-registered tests on DynastyProcess value history (Apr 2019 to Nov 2026, about 15,800 player checks), chosen on 2021–22 with a Holm correction, scored once on 2023 on: <b>none passed</b>. So no buy-low / sell-high flag is shown as tested, and a month's rise or dip is not evidence of where a value goes next. Source disagreement (KTC, FantasyCalc) is not testable yet: too little history.</p>
     ${P5 ? `<p class="note"><b>Phase 5 research (${esc(P5.meta.built)}):</b> ${P5.eval.A.length + P5.eval.B.length + P5.eval.C.length} pre-registered tests of new signals (targets per pass play on the field, red-zone share, NGS separation / rush yards over expected, on-field rate, share trend), each against the simple baseline with rolling cutoffs and completed seasons: <b>${P5.meta.passed.length ? P5.meta.passed.join(', ') + ' passed' : 'none passed'}</b>. Their values are shown as facts marked "no demonstrated improvement in this evaluation" (hover for sample size, coverage, effect and uncertainty; full table below). Participation data stops at 2025, so on-field numbers are <b>last season's</b> (marked "2025 season · not current"); NGS covers only high-volume players. Stats through week ${P5.meta.stats_through_week}.</p>
     <details><summary class="note" style="cursor:pointer"><b>Phase 5 test results</b>: sample sizes, coverage, effect estimates, uncertainty</summary><div class="scroll"><table class="stt"><tr><th>Lane</th><th>Candidate</th><th>Pos</th><th class="n">Coverage</th><th class="n">Dev gain (95%) · n</th><th class="n">Final gain (95%) · n</th><th class="n">Association per SD (95%) · n, seasons</th><th>Result</th></tr>
      ${['A', 'B', 'C'].map(L => (P5.eval[L] || []).map(t => { const e = t.effect || {}; return `<tr><td>${({ A: 'Scoring', B: 'Opportunity', C: 'Market' })[L]}</td><td>${CANDNAME[t.cand]}</td><td>${t.pos}</td><td class="n">${t.cover}%</td><td class="n">${t.dev_gain} (${(t.dev_ci || []).join(', ')}) · ${t.dev_n}</td><td class="n">${t.fin_gain} (${(t.fin_ci || []).join(', ')}) · ${t.fin_n}</td><td class="n">${e.per_sd} (${(e.ci || []).join(', ')}) · ${e.n}, ${e.seasons}</td><td class="note">${t.passed ? 'passed' : 'no demonstrated improvement'}${L === 'C' && t.cand === 'C2' && t.pos === 'RB' ? ' · <b>exploratory</b>' : ''}</td></tr>`; }).join('')).join('')}</table></div>
      <p class="note">Gain = drop in out-of-sample squared error vs the baseline on the same players (positive = better). Association = change in the outcome per 1 standard deviation of the candidate across all completed seasons, holding the baseline fixed: a description, not a forecast test. ${(P5.meta.exploratory || []).map(esc).join(' ')}</p></details>` : ''}
     <p class="note"><b>How to read the ranking:</b> ${R.aucText('WR')}</p>
     <p class="note"><b>Data dates:</b> 2026 stats through week ${(BO.vol || {}).wk || '?'} · depth charts ${dt(OPP.meta.depth_chart)}, injury report week ${OPP.meta.injury_week || '?'} · market values FantasyPros ${dt(DATA.asof)}, KTC ${dt(DATA.ktcasof)}${DATA.ktcstale ? ' (stale)' : ''} · value-path origin ${dt((VP.meta || {}).origin)} · validation ${EV.built}${EV.manifest ? ` · model build ${esc(EV.manifest.code)}, inputs checked ${esc(EV.manifest.inputs_checked.slice(0, 10))} (${esc(EV.manifest.inputs)})` : ` · ${DHQ.missing('model manifest', 'radar_eval.js has no manifest: not from a checked rebuild')}`}. The 2026 season is unfinished: it is not used as an outcome anywhere; today's forecasts are saved (forecasts/2026-12-01_live) to be scored once it ends.</p>
     <p class="note"><b>Limits:</b> breakout = a 3+ PPG jump to the weekly-starter line (WR36 / RB30 / TE12) next season. Samples are small (final period: ${['RB', 'WR', 'TE'].map(p => { const e = R.ev('breakout', p); return e ? `${p} ${e.final.events} breakouts in ${e.final.n} seasons` : ''; }).join(', ')}). Market tests have only 2 development cohorts. Free agency, the NFL draft and coaching changes (Mar–May 2027) are not in any of this yet.</p></div>`;
  };
  R.bind = () => {
    const g = id => document.getElementById(id), re = () => { const y = scrollY; render(); scrollTo(0, y); };
    if (!g('radarcard') || !g('rdPos')) return;
    g('rdPos').onchange = e => { UI.pos = e.target.value; re(); };
    g('rdOwn').onchange = e => { UI.own = e.target.value; re(); };
    g('rdSort').onchange = e => { UI.sort = e.target.value; re(); };
    g('rdBelow').onchange = e => { UI.below = e.target.checked; re(); };
  };
  R.UI = UI;
})();

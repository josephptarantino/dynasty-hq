/* Draft & Prospects, Phase 1 (Dec 2026). Reads prospects.js (window.PROSP: dated, typed source snapshots + draft-capital base rates).
   Adds, inside the EXISTING Prospects tab, Draft tab and prospect card:
     - one dated column per source, grouped by kind (dynasty rankings / dynasty mocks / ADP / market price / NFL big board / NFL mock)
     - movement since each source's previous snapshot, disagreement, freshness and explicit missing-data marks
     - dossier sections: price vs production vs your valuation (kept apart), draft-capital scenarios with sample sizes, acquisition estimates
   Labels: market = what others say or pay · base rate = what happened historically · assumption = simulator / rule of thumb · yours = your settings.
   Nothing here is a new forecast. */
(function () {
  const PS = window.PROSP; window.PL = null; if (!PS) return;
  const DAY = 864e5;
  const KINDS = [['dynasty_rank', 'Dynasty rankings'], ['dynasty_mock', 'Dynasty mocks'], ['rookie_adp', 'ADP'], ['market_value', 'Market price'], ['nfl_board', 'NFL big board'], ['nfl_mock', 'NFL mock selections'], ['nfl_mock_consensus', 'Mock consensus']];
  const KTIP = { dynasty_rank: 'Who the source thinks is better for dynasty', dynasty_mock: 'What the source expects dynasty managers to do', rookie_adp: 'What real drafts did (The Big Board simulates from real Sleeper rookie drafts: ADP-derived, not raw ADP)',
    market_value: 'Crowd trade values (KTC devy, 1QB). Rank = order within the 2027 class by value', nfl_board: 'Ranks every prospect at every position for the NFL draft; not a draft forecast', nfl_mock: 'One analyst\'s pick-by-pick NFL mock: selection number, round + NFL team (rounds captured vary by source: Drafttek 1-7, WalterFootball 1-2)', nfl_mock_consensus: 'Consensus of other outlets\' mocks: a DEPENDENT source (may repeat the mocks to its left)', rookie_adp: PS.adp_status || 'No real rookie ADP' };
  const e = s => (typeof esc === 'function' ? esc(s) : String(s));
  const byDate = (a, b) => (a.date || '0000') < (b.date || '0000') ? -1 : (a.date || '0000') > (b.date || '0000') ? 1 : 0;
  const SRC = {}; PS.sources.forEach(s => { s.snapshots.sort(byDate); SRC[s.id] = s; });
  const COLS = []; KINDS.forEach(([k, l]) => { const ss = PS.sources.filter(s => s.kind === k); if (ss.length) ss.forEach(s => COLS.push({ k, l, s })); else COLS.push({ k, l, s: null }); });
  const latestSnap = s => s.snapshots[s.snapshots.length - 1];
  const prevSnap = s => s.snapshots.length > 1 ? s.snapshots[s.snapshots.length - 2] : null;
  const ageDays = d => d ? Math.max(0, Math.round((Date.now() - Date.parse(d + 'T12:00:00')) / DAY)) : null;
  const fmtD = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'undated';
  /* freshness: <=14 days fresh, <=28 aging, older stale; approximate/undated dates are always shown as such */
  const fresh = snap => { if (!snap || !snap.date) return { cls: 'stale', txt: 'undated', tip: 'This list has no publication date' };
    const a = ageDays(snap.date), pre = snap.date_quality === 'approximate' ? '~' : '';
    return { cls: a <= 14 ? 'fresh' : a <= 28 ? 'aging' : 'stale', txt: `${pre}${fmtD(snap.date)} · ${a}d`, a, tip: `${snap.date_quality === 'approximate' ? 'Approximate date. ' : ''}${a} days old${a > 28 ? ': stale' : a > 14 ? ': aging' : ''}` }; };
  const entry = (n, s, snap) => { if (!snap) return null; const xs = ((((PS.players[n] || {}).ranks || {})[s.kind] || {})[s.id]) || []; const x = xs.find(v => (v[0] || null) === (snap.date || null)); return x ? x[2] : null; };
  const extraOf = (n, s, snap) => { if (!snap) return {}; const xs = ((((PS.players[n] || {}).ranks || {})[s.kind] || {})[s.id]) || []; const x = xs.find(v => (v[0] || null) === (snap.date || null)); return (x && x[3]) || {}; };
  const isMock = k => k === 'nfl_mock' || k === 'nfl_mock_consensus';
  /* a player absent from a mock: "not selected" only when the mock covers the whole draft; otherwise he is outside its coverage */
  const covTxt = L => L.full_draft ? `all 7 rounds, picks ${L.coverage_picks[0]}-${L.coverage_picks[1]}` : `round${(L.rounds || '1').includes('-') ? 's' : ''} ${L.rounds || '1'} only${L.coverage_picks ? `, picks ${L.coverage_picks[0]}-${L.coverage_picks[1]}` : ''}`;
  const covWhy = L => L.full_draft ? `not selected in this mock (${fmtD(L.date)}; it covers ${covTxt(L)})` : `outside this mock's coverage (${fmtD(L.date)}; it publishes ${covTxt(L)}), so this does not mean undrafted`;
  /* one source, one player: current rank, previous rank, movement, or why it's missing */
  const cellData = (n, s) => { const L = latestSnap(s), P = prevSnap(s); const cur = entry(n, s, L), prev = entry(n, s, P);
    if (s.kind === 'nfl_board') { const b = (PS.players[n] || {}).board || {};
      if (cur == null) return { cur: null, why: b.status === 'not_captured_latest' ? `not captured in the ${fmtD(L.date)} pull (copied to #${L.captured_to})${b.last_ranked ? `; last #${b.last_ranked[1]} on ${fmtD(b.last_ranked[0])}` : ''}` : `never captured on the NFL board (pulls copied to #${L.captured_to} at most)` }; }
    if (cur == null && isMock(s.kind)) { const x = (((PS.players[n] || {}).mocks || {}).latest || []).find(z => z.source === s.id && z.date === L.date);
      return { cur: null, why: x && x.status === 'not_found_incomplete' ? `not found / coverage incomplete (${x.why})` : covWhy(L) }; }
    if (cur == null) return { cur: null, why: prev != null ? `on the ${fmtD(P.date)} list (#${prev}) but not on the ${fmtD(L.date)} list` : `not on this list${L.list_length ? ` (top ${L.list_length})` : ''}` };
    return { cur, prev, mv: prev != null ? prev - cur : null, newIn: P && prev == null }; };
  const mvTxt = d => d == null || d === 0 ? '' : d > 0 ? `<span class="pl-up">▲${d}</span>` : `<span class="pl-dn">▼${-d}</span>`;
  const cellHTML = (n, c) => { if (!c.s) return `<td class="n pl-na" title="${e(KTIP[c.k])}: not collected">n/a</td>`;
    const d = cellData(n, c.s); if (d.cur == null) return `<td class="n pl-miss" title="${e(d.why)}">–</td>`;
    if (isMock(c.k)) { const x = extraOf(n, c.s, latestSnap(c.s)); return `<td class="n" title="${e(c.s.name)} (${fmtD(latestSnap(c.s).date)}): pick ${d.cur}${x.round ? ', round ' + x.round : ''}${x.team ? ' to ' + x.team : ''}${x.share ? ` (${x.share}% of ${x.mocks} mocks)` : ''}"><b>${d.cur}</b> <span class="note">${e(x.team || '')}</span></td>`; }
    if (c.k === 'market_value') { const x = extraOf(n, c.s, latestSnap(c.s)); if (x.value) return `<td class="n" title="${e(c.s.name)}: #${d.cur} in the 2027 class, value ${x.value} (1QB devy scale, top = 9999)${d.prev != null ? `; was #${d.prev}` : ''}"><b>${d.cur}</b>${mvTxt(d.mv)}<div class="pl-date">${x.value}</div></td>`; }
    return `<td class="n" title="${e(c.s.name)}: #${d.cur}${d.prev != null ? ` (was #${d.prev} on ${fmtD(prevSnap(c.s).date)})` : d.newIn ? ' (new on this list)' : ''}"><b>${d.cur}</b>${mvTxt(d.mv)}${d.newIn ? '<span class="pl-new">new</span>' : ''}</td>`; };
  const dis = n => ((PS.players[n] || {}).disagreement) || {};
  /* meaningful disagreement (rule of thumb, stated): spread of 8+ spots AND at least half his consensus rank. 3 vs 9 for a top-5 player matters; 40 vs 48 doesn't */
  const meaningful = n => { const s = dis(n).dynasty_spread, c = (window.HQ2draft && HQ2draft.cs[n] || {}).mu; return s != null && c != null && s >= 8 && s >= 0.5 * c; };
  const spreadHTML = n => { const s = dis(n).dynasty_spread; return s == null ? '<span class="note" title="Fewer than two dynasty sources list him">–</span>' : `<span class="${meaningful(n) ? 'pl-hi' : 'note'}" title="Highest minus lowest rank across dynasty rankings, mocks, ADP and KTC${meaningful(n) ? '. Meaningful: 8+ spots and at least half his consensus rank (rule of thumb)' : ''}">${s}${meaningful(n) ? ' ⚑' : ''}</span>`; };
  const gapHTML = n => { const g = dis(n).order_gap_dynasty_vs_nfl; return g == null ? '<span class="note" title="Not on the latest NFL board pull">–</span>' : Math.abs(g) < 5 ? `<span class="note">${g > 0 ? '+' : ''}${g}</span>` : `<span class="pl-gap" title="Among prospects on both lists: dynasty order minus NFL-board order. + = the NFL board likes him more than dynasty sources do">${g > 0 ? 'NFL +' + g : 'dyn +' + (-g)}</span>`; };
  const staleCount = n => COLS.filter(c => c.s && c.s.kind !== 'nfl_board').filter(c => { const d = cellData(n, c.s); return d.cur != null && fresh(latestSnap(c.s)).cls === 'stale'; }).length;
  const headCells = () => COLS.map(c => { if (!c.s) return `<th class="n pl-na" title="${e(KTIP[c.k])}">none<div class="pl-date">not collected</div></th>`;
    const L = latestSnap(c.s), f = fresh(L); return `<th class="n" title="${e(c.s.name)} · ${e(c.s.format || '')}${L.list_length ? ' · top ' + L.list_length : ''}${L.captured_to ? ' · copied to #' + L.captured_to : ''} · ${c.s.snapshots.length} snapshot(s)">${e(c.s.id)}<div class="pl-date pl-${f.cls}" title="${e(f.tip)}">${e(f.txt)}</div></th>`; }).join('');
  const groupHead = () => { const g = []; COLS.forEach(c => { const last = g[g.length - 1]; if (last && last.k === c.k) last.n++; else g.push({ k: c.k, l: c.l, n: 1 }); });
    return g.map(x => `<th colspan="${x.n}" class="pl-grp" title="${e(KTIP[x.k])}">${e(x.l)}</th>`).join(''); };

  /* ---------- Prospects tab: dated source table ---------- */
  let sortMode = 'board';
  function table(C) {
    const D = window.HQ2draft, cs = D ? D.cs : {};
    let list = ROOKIES.filter(r => typeof pfPos === 'undefined' || pfPos === 'ALL' || r[1] === pfPos);
    const key = { board: r => ROOKIES.indexOf(r), market: r => (cs[r[0]] || {}).mu ?? 999, nfl: r => { const b = (PS.players[r[0]] || {}).board || {}; return b.rank ?? 999; }, spread: r => -(dis(r[0]).dynasty_spread ?? -1) }[sortMode];
    list = [...list].sort((a, b) => key(a) - key(b));
    const rows = list.map(r => { const n = r[0], c = cs[n]; const st = staleCount(n);
      return `<tr><td class="n"><b>#${ROOKIES.indexOf(r) + 1}</b></td><td>${posTag(r[1])} <a href="#" class="pl" data-pl="${e(n)}">${e(n)}</a> <span class="note">${e(r[2])}</span></td>
        ${COLS.map(col => cellHTML(n, col)).join('')}
        <td class="n pl-l">${c ? `<b>${c.mu.toFixed(1)}</b><span class="note"> ±${c.sd.toFixed(1)}</span>` : '–'}</td><td class="n">${spreadHTML(n)}</td><td class="n">${gapHTML(n)}</td>
        <td class="n">${st ? `<span class="pl-stale" title="${st} of the lists that rank him are more than 28 days old">${st} stale</span>` : '<span class="note">–</span>'}</td></tr>`; }).join('');
    const chip = (k, l) => `<button class="chip ${sortMode === k ? 'on' : ''}" data-plsort="${k}">${l}</button>`;
    return `<div class="card scroll"><h3>Every source, dated ${DHQ.tag('market', 'Rankings, mocks, ADP, prices and the NFL board are what others say or pay; none is a forecast')}</h3>
      <div class="row" style="margin:0 0 8px"><span class="note">Sort:</span>${chip('board', 'Your board')}${chip('market', 'Market consensus')}${chip('nfl', 'NFL big board')}${chip('spread', 'Most disagreement')}</div>
      <table class="pl-t"><thead><tr><th colspan="2"></th>${groupHead()}<th colspan="4" class="pl-grp pl-l">Across sources</th></tr>
      <tr><th class="n">You</th><th>Prospect</th>${headCells()}<th class="n pl-l" title="Recency-weighted consensus rank ± how much the sources disagree. This is the draft simulator's input (it blends all kinds).">Consensus</th><th class="n">Spread</th><th class="n">NFL vs dyn</th><th class="n">Freshness</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="note">Each column is one source's latest list; the date under it is when that list was published (age in days: <span class="pl-fresh">≤14 fresh</span>, <span class="pl-aging">15–28 aging</span>, <span class="pl-stale">older stale</span>; ~ = approximate date). ▲▼ = move since that source's previous list${''}; "new" = not on its previous list. – = not on that list (hover for why: dropped off, never listed, or not captured on the NFL board). <b>n/a</b> under ADP: ${e(PS.adp_status || '')} The Big Board is a ranking built from simulated drafts, so it sits under rankings. NFL mock cells = selection number and NFL team (round 1 only); the mock consensus is built from other outlets' mocks, so it can repeat the mocks to its left. Spread = highest minus lowest dynasty-side rank; ⚑ = meaningful disagreement (8+ spots and at least half his consensus rank: a rule of thumb). NFL vs dyn = order among prospects on both lists (NFL + = the NFL board likes him more). Your board is your own order and isn't part of the consensus.</p>
      ${missingNote()}</div>`;
  }
  function missingNote() { return `<p class="note">Not available: ${PS.missing.map(e).join(' · ')}.</p>`; }

  /* ---------- Draft tab: sources card ---------- */
  function sourcesCard() {
    const rows = PS.sources.filter(s => s.kind !== 'personal').map(s => { const L = latestSnap(s), P = prevSnap(s), f = fresh(L);
      const moves = P ? ROOKIES.map(r => ({ n: r[0], d: cellData(r[0], s) })).filter(x => x.d.mv) : [];
      const up = moves.filter(x => x.d.mv > 0).sort((a, b) => b.d.mv - a.d.mv).slice(0, 2), dn = moves.filter(x => x.d.mv < 0).sort((a, b) => a.d.mv - b.d.mv).slice(0, 2);
      const kl = (KINDS.find(k => k[0] === s.kind) || [0, s.kind])[1];
      return `<tr><td>${e(kl)}</td><td>${e(s.name)}</td><td class="n"><span class="pl-${f.cls}" title="${e(f.tip)}">${e(f.txt)}</span></td><td class="n">${s.snapshots.length}</td><td class="n">${P ? e(fmtD(P.date)) : '–'}</td>
        <td class="n">${isMock(s.kind) ? (L.full_draft ? 'rounds 1-7' : 'round' + ((L.rounds || '1').includes('-') ? 's ' : ' ') + (L.rounds || '1')) : L.list_length ? 'top ' + L.list_length : L.captured_to ? 'to #' + L.captured_to : '–'}</td>
        <td>${up.map(x => `${e(x.n)} ${mvTxt(x.d.mv)}`).join(' · ') || '<span class="note">–</span>'}</td><td>${dn.map(x => `${e(x.n)} ${mvTxt(x.d.mv)}`).join(' · ') || '<span class="note">–</span>'}</td></tr>`; }).join('');
    return evidenceCard() + `<div class="card scroll" id="srccard"><h3>Prospect sources: freshness, depth and movement ${DHQ.tag('market')}</h3>
      <table class="stt"><tr><th>Kind</th><th>Source</th><th class="n">Latest list</th><th class="n">Snapshots</th><th class="n">Previous</th><th class="n">Depth</th><th>Biggest risers</th><th>Biggest fallers</th></tr>${rows}
</table>
      <p class="note">The simulator below blends every dynasty-side list into one recency-weighted consensus (a list loses half its weight every 14 days). The NFL board isn't in that consensus. Per-player columns for every source are on Draft → Prospects → "Every source, dated".</p></div>`;
  }
  const TGT = { pts1: 'Rookie-season PPR points', st1: 'Rookie-season starter finish', pts3: 'First 3 seasons PPR points', hit3: 'Starter finish within 3 seasons' };
  const HZN = { H_mar: 'mid-March list (~6 wks before draft)', H_pre: 'last list before the draft', H_post: 'first list after the draft' };
  const MDL = { M0: 'position average', M1: '+ rookie-list rank', M2: '+ rank + age', B0: 'draft capital', B1: '+ post-draft rookie rank' };
  function evidenceCard() { const E = PS.evidence; if (!E) return '';
    const err = (r, k) => { const d = r.final && r.final[k]; if (!d) return '–'; return d.mae != null ? `${f1(d.mae)} pts <span class="note">(80% range covered ${Math.round(d.cover80 * 100)}%</span> ${DHQ.tag('assumption', 'UNVALIDATED: the 80% ranges have not passed an independent coverage test (development classes covered 70%, final 83-84%). Do not read them as 80% intervals.')}<span class="note">)</span>` : `Brier ${d.brier.toFixed(3)} <span class="note">(pred ${Math.round(d.mean_pred * 100)}% vs actual ${Math.round(d.observed_rate * 100)}%)</span>`; };
    const dv = (r, k) => { const d = r.dev && r.dev[k]; return !d ? '–' : d.mae != null ? f1(d.mae) : d.brier.toFixed(3); };
    return `<div class="card scroll" id="evcard"><h3>Do rookie rankings predict production? Tested on 2020–2025 classes ${DHQ.tag('forecast', 'Rolling test by draft class: trained on earlier classes only; development classes choose, final classes scored once')}</h3>
      <table class="stt"><tr><th>When</th><th>Target</th><th>Baseline → candidate</th><th class="n">Dev error (base / cand)</th><th class="n">Final: baseline</th><th class="n">Final: candidate</th><th>Decision</th></tr>
      ${E.results.map(r => `<tr><td>${e(HZN[r.horizon])}</td><td>${e(TGT[r.target])}</td><td>${e(MDL[r.baseline])} → ${e(MDL[r.candidate])}</td><td class="n">${dv(r, r.baseline)} / ${dv(r, r.candidate)}</td><td class="n">${err(r, r.baseline)}</td><td class="n">${err(r, r.candidate)}</td>
        <td>${r.primary ? (r.decision.startsWith('use') ? `<b style="color:var(--acc)">${e(MDL[r.candidate])} adds value</b>` : `<span class="note">keep ${e(MDL[r.baseline])}</span>`) : '<span class="note">secondary</span>'}</td></tr>`).join('')}</table>
      <p class="note">Error = average miss (mean absolute error) in PPR points, or Brier score for yes/no outcomes (lower is better). Development classes 2022–23 decide (Holm-corrected); final classes 2024–25 (2023 for 3-season targets) are reported once. Starter finish = top-24 RB/WR or top-12 QB/TE in total PPR points. Undrafted and returning players stay in; unmatched players are excluded as "outcome unavailable", never counted as zero. ${E.notes.map(e).join(' ')} <b>80% ranges are unvalidated:</b> they covered only 70% of outcomes on the development classes and have not passed an independent coverage test, so no range is shown for any 2027 prospect. Research result: shown as evidence only, not used in any value on this page.</p></div>`; }
  const boardCell = n => { const b = (PS.players[n] || {}).board || {}; return b.rank != null ? `#${b.rank}` : `<span class="note" title="${e(b.status === 'not_captured_latest' ? 'not captured in the latest pull' : 'never captured')}">–</span>`; };

  /* ---------- prospect card: dossier sections ---------- */
  const pc = x => x == null ? '–' : (x > 0 && x < .005 ? '<1%' : Math.round(x * 100) + '%');
  function sourcesBlock(n) {
    const rows = COLS.map(c => { if (!c.s) return `<tr><td>${e(c.l)}</td><td colspan="4">${DHQ.missing('not collected', KTIP[c.k])}</td></tr>`;
      const L = latestSnap(c.s), P = prevSnap(c.s), f = fresh(L), d = cellData(n, c.s);
      return `<tr><td>${e(c.l)}</td><td>${e(c.s.name)}</td><td class="n"><span class="pl-${f.cls}" title="${e(f.tip)}">${e(f.txt)}</span></td><td class="n">${d.cur != null ? '<b>#' + d.cur + '</b>' : `<span class="note" title="${e(d.why || '')}">–</span>`}</td>
        <td class="n">${P ? (d.prev != null ? `#${d.prev} <span class="note">(${e(fmtD(P.date))})</span> ${mvTxt(d.mv)}` : d.newIn ? '<span class="pl-new">new</span>' : '<span class="note">–</span>') : '<span class="note">one list only</span>'}</td></tr>`; }).join('');
    const me = ((((PS.players[n] || {}).ranks || {}).personal || {}).me || []).slice(-1)[0];
    const sp = dis(n).dynasty_spread, g = dis(n).order_gap_dynasty_vs_nfl;
    return `<h3>Where each source has him (dated) ${DHQ.tag('market')}</h3><div class="scroll"><table class="stt"><tr><th>Kind</th><th>Source</th><th class="n">List date</th><th class="n">Rank</th><th class="n">Previous list</th></tr>${rows}
      <tr class="me"><td>Your board</td><td>your own order</td><td class="n">${me ? e(fmtD(me[0])) : '–'}</td><td class="n"><b>#${ROOKIES.findIndex(r => r[0] === n) + 1}</b></td><td class="n note">not in the consensus</td></tr></table></div>
      <p class="note">Disagreement: dynasty-side spread <b>${sp ?? '–'}</b> spots${g != null ? ` · order among prospects on both lists: ${g > 0 ? `the NFL board has him ${g} places higher than dynasty sources` : g < 0 ? `dynasty sources have him ${-g} places higher than the NFL board` : 'same order on both'}` : ' · not on the latest NFL board pull'}. – = not on that list (hover for why).</p>`;
  }
  function bandsBlock(n, pos) {
    const B = (PS.bands || {})[pos] || []; const info = DHQ.pickInfo(n); const at = info.known ? info.rank : null; const inB = x => at != null && at >= x.lo && at <= x.hi;
    const q = (v, k) => k < 5 ? '<span class="note">too few</span>' : v.map(x => x == null ? '–' : f1(x)).join(' / ');
    return `<h3>Draft-capital scenarios: what past ${e(pos)}s did ${DHQ.tag('base rate')}</h3><div class="scroll"><table class="stt"><tr><th>If drafted at</th><th class="n">Players</th><th class="n">Rookie PPG (8+ games)<div class="note">25th / median / 75th</div></th><th class="n">Best PPG, first 3 seasons<div class="note">25th / median / 75th (0 = no 6-game season)</div></th><th class="n">Weekly-starter season in 3 yrs</th><th class="n">No 6-game season in 3 yrs</th></tr>
      ${B.map(x => `<tr class="${inB(x) ? 'me' : ''}"><td style="white-space:nowrap" title="${e(x.band)}">Picks ${x.hi >= 260 ? x.lo + '+' : x.lo + '–' + x.hi}${x.n < 15 ? ' <span class="pill" title="Fewer than 15 players: treat as rough">small n</span>' : ''}</td><td class="n">${x.n}</td><td class="n">${q(x.rookie_ppg, x.n_rookie_8g)} <span class="note">(${x.n_rookie_8g})</span></td><td class="n">${q(x.best3, x.n3)} <span class="note">(${x.n3})</span></td><td class="n">${x.starter3 != null ? x.starter3 + '%' : '–'}</td><td class="n">${x.no_6g_season != null ? x.no_6g_season + '%' : '–'}</td></tr>`).join('')}</table></div>
      <p class="note">Every ${e(pos)} drafted ${e(PS.meta.classes_rookie || '')} (3-season columns: ${e(PS.meta.classes_3yr || '')} classes), grouped by NFL pick. Numbers in brackets = players behind each figure. <b>No chance is attached to any row</b>: where he's drafted is unknown until April. ${at != null ? `Green row = the range containing his NFL big-board rank (#${at}), shown only as a reference point: the board rank standing in for his draft slot is an untested assumption ${DHQ.tag('assumption')}.` : `${DHQ.missing('NFL big-board rank')} so no row is highlighted.`} Undrafted players aren't in these rows. <b>Why no weighted forecast:</b> weighting these rows would need a tested link from today's signals to NFL draft position. We have no archived NFL boards or mocks from past years to test one, and only ${PS.sources.filter(s => s.kind === 'nfl_mock').length} independent round-1 mocks today, so the rows stay unweighted.</p>`;
  }
  function valueBlock(n, pos, r) {
    const D = window.HQ2draft; const c = D && D.cs[n]; const { typ, price } = marketPrice(n);   /* one price formula for the card's Overview tile and this block */
    const m = (MODEL.pros[n] || {}); const ys = m.ys; const B = ((PS.bands || {})[pos] || []).find(x => m.pick != null && m.pick >= x.lo && m.pick <= x.hi);
    const pv = (typeof prospectVal === 'function') ? prospectVal(n) : 0;
    return `<h3>Price, production and your valuation (kept apart)</h3><div class="tiles" style="margin:6px 0">
      <div class="tile"><div class="k">Market price ${DHQ.tag('market')}</div><div class="v">${price != null ? f1(price) : '–'}</div><div class="s">${typ ? `consensus #${c.mu.toFixed(1)}; usually goes at ${typ} in market-style simulated drafts; that slot's market value (FantasyPros + KTC blend)` : 'no consensus rank'}</div></div>
      <div class="tile"><div class="k">Production ${DHQ.tag('base rate')}</div><div class="v">${ys ? f1(ys[1]) : '–'}</div><div class="s">${ys ? `rookie-year PPG of ${ys[3]} past ${e(pos)}s drafted near pick #${m.pick} (his board rank standing in for his draft slot ${DHQ.tag('assumption')})${B ? `; ${B.starter3}% of picks in that range had a weekly-starter season within 3 years` : ''}` : DHQ.missing('NFL big-board rank') + ' no slot-based production line'}</div></div>
      <div class="tile"><div class="k">Market-informed forecast ${DHQ.tag('forecast', 'Tested on 2020-2025 classes; see Draft tab evidence card')}</div><div class="v">–</div><div class="s">${(() => { const E = PS.evidence; const x = E && E.results.find(r => r.horizon === 'H_pre' && r.target === 'pts1');
        return x ? `Tested: on the last pre-draft FantasyPros rookie list, rank cut rookie-season points error from ${f1(x.final[x.baseline].mae)} to ${f1(x.final[x.candidate].mae)} (final classes). ${DHQ.missing('FantasyPros 2027 rookie list', 'Appears late January to mid-March; applying the tested model to today\'s different sources is not tested')} Not shown until then.` : 'not tested'; })()}</div></div>
      <div class="tile"><div class="k">Your valuation ${DHQ.tag('assumption', 'Your settings and your board; not a forecast')}</div><div class="v">#${ROOKIES.indexOf(r) + 1}</div><div class="s">on your board · position weight ×${(M[pos] ?? 1)} · draft-capital value used in your 1st-round pick math: ${pv ? f1(pv) : '–'} ${DHQ.heurPill('Prospect anchor and draft-capital value: an in-sample fit, not tested')}</div></div></div>
      <details><summary class="note" style="cursor:pointer">What these four numbers mean</summary><p class="note">These never mix. Market price = what managers pay for the slot he usually goes at. Production = what past draftees in that NFL range scored (a base rate, not a forecast for him). Market-informed forecast = the tested rookie-list model, shown only once its tested input exists. Your valuation = your own board and settings.</p></details>`;
  }
  function acqBlock(n) {
    const D = window.HQ2draft; if (!D) return ''; const { R, plan } = D; const st = R.strategy, mk = R.market; const my = D.cur.filter(p => p.own === S.meRid);
    const av = (X, k) => ((X.avail[k] || []).find(x => x[0] === n) || [0, 0])[1], sl = (X, k) => ((X.sel[k] || []).find(x => x[0] === n) || [0, 0])[1];
    return `<h3>Acquisition estimates: your picks ${DHQ.tag('assumption', 'Simulator output: there are no past rookie drafts in this league to calibrate it')}</h3><div class="scroll"><table class="stt"><tr><th>Your pick</th><th class="n">On your plan</th><th class="n">Still there (your plan)</th><th class="n">You take him</th><th class="n">Still there (market-style)</th></tr>
      ${my.map(pk => { const L = plan.picks[pk.key] || []; const i = L.indexOf(n); return `<tr><td>${pk.code} <span class="note">${pk.orig === S.meRid ? 'own' : 'via ' + e((compute().byRid[pk.orig] || {}).name || '')}</span></td><td class="n">${i >= 0 ? '#' + (i + 1) : '–'}</td><td class="n">${pc(av(st, pk.key))}</td><td class="n"><b>${pc(sl(st, pk.key))}</b></td><td class="n">${pc(av(mk, pk.key))}</td></tr>`; }).join('')}
      <tr class="me"><td colspan="3"><b>You end up with him (any pick)</b></td><td class="n"><b>${pc(st.acq[n])}</b></td><td class="n">${pc(mk.acq[n])} <span class="note">market-style</span></td></tr></table></div>
      <p class="note">${R.ns.toLocaleString()} seeded simulated drafts of your league (seed ${R.seed}). "Your plan" follows your plan card; "market-style" drafts every team, you included, by market rank and need. Estimates under the simulator's assumptions, not calibrated odds.</p>`;
  }
  /* NFL mocks: the latest capture of every mock, selection (pick, round, NFL team) or coverage status; earlier captures in history */
  function mockLatest(n) { return ((((PS.players[n] || {}).mocks || {}).latest) || []).slice().sort((a, b) => (a.kind === 'nfl_mock_consensus') - (b.kind === 'nfl_mock_consensus') || (a.status !== 'selected') - (b.status !== 'selected') || (a.pick || 999) - (b.pick || 999)); }
  function mockSummary(n) { const L = mockLatest(n), ind = L.filter(x => x.kind === 'nfl_mock'), sel = ind.filter(x => x.status === 'selected');
    const rg = sel.length ? [Math.min(...sel.map(x => x.pick)), Math.max(...sel.map(x => x.pick))] : null;
    return { ind, sel, rg, cons: L.find(x => x.kind === 'nfl_mock_consensus'), text: sel.length ? `${sel.length} of ${ind.length} independent mocks select him (pick${rg[0] !== rg[1] ? 's ' + rg[0] + '-' + rg[1] : ' ' + rg[0]})` : `${ind.length} independent mocks: none select him within what they publish` }; }
  const MOCKNAME = { dt_mock: 'Drafttek', wf_walt: 'Walt (WalterFootball)', wf_charlie: 'Charlie Campbell (WalterFootball)', pfn_cons: 'PFN consensus (dependent)' };
  function mockLine(x) { const nm = MOCKNAME[x.source] || x.source, L = { full_draft: x.full_draft, rounds: x.rounds, coverage_picks: x.coverage, date: x.date };
    return x.status === 'selected' ? `${e(nm)}: <b>#${x.pick}</b> <span class="note">round ${x.round || '?'}${x.team ? ', ' + e(x.team) : ''}</span>` : `${e(nm)}: <span class="note" title="${e(x.why || covTxt(L))}">${STAT[x.status]}${x.status === 'not_found_incomplete' ? '' : ' (' + covTxt(L) + ')'}</span>`; }
  /* absent players: "not selected" = complete 7-round capture; "outside coverage" = complete capture of a mock that publishes fewer rounds;
     "not found / coverage incomplete" = blank picks, an incomplete capture, or a listing that could be him under another name */
  const STAT = { not_selected: 'not selected', outside_coverage: 'outside coverage', not_found_incomplete: 'not found / coverage incomplete' };
  function mocksBlock(n) {
    const M = (PS.players[n] || {}).mocks || {}; const H = M.history || []; const L = mockLatest(n); const sm = mockSummary(n);
    const name = id => (SRC[id] || {}).name || id;
    return `<h3>NFL mock selections ${DHQ.tag('market', 'Analysts\' guesses at the NFL draft. Not a forecast we have tested')}</h3>
      <div class="scroll"><table class="stt"><tr><th>Mock (latest capture)</th><th class="n">Date</th><th>Covers</th><th>Selection</th><th>Kind</th></tr>${L.map(x => `<tr><td>${e(name(x.source))}</td><td class="n">${e(fmtD(x.date))}</td><td class="note">${e(covTxt({ full_draft: x.full_draft, rounds: x.rounds, coverage_picks: x.coverage }))}</td>
        <td>${x.status === 'selected' ? `<b>pick ${x.pick}</b> · round ${x.round || '?'}${x.team ? ' · ' + e(x.team) : ''}` : `<span class="note">${STAT[x.status]}</span>${x.why ? `<div class="note">${e(x.why)}</div>` : ''}`}</td><td class="note">${x.kind === 'nfl_mock' ? 'independent' : 'consensus (DEPENDENT: built from other outlets\' mocks)'}</td></tr>`).join('')}</table></div>
      <p class="note">${sm.text}. "Not selected" = absent from a complete capture of a 7-round mock. "Outside coverage" = absent from a complete capture of a mock that publishes fewer rounds (does not mean undrafted). "Not found / coverage incomplete" = the capture has blank or missing picks, or a listing there could be him under another name. Drafttek's rounds 2-7 pages carry no date of their own (shown under the round 1 page's date). This is separate from his NFL big-board rank and from dynasty rankings.</p>
      ${H.length ? `<details><summary class="note" style="cursor:pointer">Every captured selection, by date (${H.length})</summary><div class="scroll"><table class="stt"><tr><th>Mock</th><th class="n">Date</th><th class="n">Pick</th><th class="n">Round</th><th>NFL team</th></tr>${H.map(m => `<tr><td>${e(name(m.source))}</td><td class="n">${e(fmtD(m.date))}</td><td class="n"><b>${m.pick}</b></td><td class="n">${m.round || '–'}</td><td>${e(m.team || '–')}</td></tr>`).join('')}</table></div></details>` : ''}`;
  }
  const mockCell = n => { const sm = mockSummary(n); return sm.rg ? `<span title="${e(sm.text + ': ' + sm.sel.map(x => (MOCKNAME[x.source] || x.source) + ' #' + x.pick + ' (round ' + x.round + ')').join(', '))}">${sm.rg[0]}${sm.rg[1] !== sm.rg[0] ? '–' + sm.rg[1] : ''}</span>` : `<span class="note" title="${e(sm.ind.map(x => (MOCKNAME[x.source] || x.source) + ': ' + (x.status === 'not_selected' ? 'not selected (all 7 rounds)' : x.status === 'outside_coverage' ? 'outside coverage (rounds ' + x.rounds + ')' : 'not found / coverage incomplete')).join('; '))}">–</span>`; };
  function dossier(n, pos, r) {
    /* key numbers stay open; per-source tables, NFL mocks, draft-capital scenarios and the per-pick acquisition table sit behind one Details toggle (nothing removed) */
    try { return `<div class="pl-dossier">${valueBlock(n, pos, r)}<details class="pl-more"><summary class="note" style="cursor:pointer;font-size:13px"><b>Details:</b> every source's rank, NFL mocks, draft-capital scenarios, the full per-pick acquisition table</summary>${sourcesBlock(n)}${mocksBlock(n)}${bandsBlock(n, pos)}${acqBlock(n)}</details></div>`; }
    catch (err) { console.log('dossier', err); return `<p class="note">Dossier unavailable: ${e(err.message)}</p>`; }
  }
  /* prospect card tabs (Dec 7, 2026): the same blocks, handed out one by one so the card can put each in its own tab */
  function marketPrice(n) { const D = window.HQ2draft; const c = D && D.cs[n]; const st = D && D.R && (D.R.market.stats || []).find(x => x.n === n);
    const typ = st && st.p50 != null ? `${Math.floor(st.p50 / 12) + 1}.${String(st.p50 % 12 + 1).padStart(2, '0')}` : null;
    return { typ, mu: c ? c.mu : null, price: typ && DATA.slots[typ] != null ? DATA.slots[typ] : null }; }
  function parts(n, pos, r) { const g = f => { try { return f(); } catch (err) { console.log('PL.parts', err); return `<p class="note">Unavailable: ${e(err.message)}</p>`; } };
    return { value: g(() => valueBlock(n, pos, r)), sources: g(() => sourcesBlock(n)), mocks: g(() => mocksBlock(n)), bands: g(() => bandsBlock(n, pos)), acq: g(() => acqBlock(n)) }; }
  window.PL = { table, sourcesCard, boardCell, spreadHTML, mockCell, mockSummary, mockLine, mockLatest, dossier, parts, marketPrice, setSort: k => { sortMode = k; } };
  document.addEventListener('click', ev => { const b = ev.target.closest('[data-plsort]'); if (!b) return; sortMode = b.dataset.plsort; const y = scrollY; render(); scrollTo(0, y); });
  const st = document.createElement('style'); st.textContent = `
.pl-t th,.pl-t td{padding:5px 6px}.pl-t th.pl-grp{font-size:11px;color:var(--ink);text-align:center;border-bottom:1px solid var(--line)}.pl-t .pl-l,.pl-t th.pl-l{border-left:1px solid var(--line)}
.pl-date{font:500 10px Inter;margin-top:2px;white-space:nowrap}.pl-fresh{color:var(--acc)}.pl-aging{color:var(--warn)}.pl-stale{color:var(--bad)}
.pl-up{color:var(--acc);font-size:10px;font-weight:700;margin-left:2px}.pl-dn{color:var(--bad);font-size:10px;font-weight:700;margin-left:2px}
.pl-new{font:700 9px Inter;color:#c9a7ff;margin-left:3px}.pl-miss{color:var(--mute)}.pl-na{color:var(--mute);font-style:italic}
.pl-hi{color:var(--bad);font-weight:700}.pl-mid{color:var(--warn);font-weight:700}.pl-gap{font:700 10.5px Inter;color:var(--acc2)}
.pl-dossier h3{margin-top:16px}`; document.head.appendChild(st);
})();

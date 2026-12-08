/* Formula sheet (Under the hood → Formula sheet): every Dynasty number in plain English, with worked examples that are computed
   from the SAME functions the other tabs use (mvB, ageMult, compute(), DHQ.*, HQ2ol, HQ2draft). Nothing here calculates a value of its
   own: each example re-reads the page's number and shows the arithmetic, and tests/check_formulas.js checks that the arithmetic adds up
   to the number every other tab shows. Read-only: it changes no setting, value, ranking or projection. */
(function () {
  if (!window.DHQ || typeof compute !== 'function') return;
  const FX = window.FX = { pid: null };
  const e = s => esc(s);
  const f1 = x => (x == null || isNaN(x)) ? '–' : (+x).toFixed(1);
  const f2 = x => (x == null || isNaN(x)) ? '–' : (+x).toFixed(2);
  const pct = x => (x * 100).toFixed(0) + '%';
  const ORDN = ['', '1st', '2nd', '3rd', '4th', '5th'];
  const METHOD = {
    persistence: "his last season's points per game",
    market: 'what players at his market value have scored (plus the aging curve for later seasons)',
    comps: 'what the most similar past players scored',
    blend_one: 'a mix of similar past players and market value',
    blend_h: 'a mix of similar past players and market value, weighted by how far ahead'
  };
  const card = (title, body) => `<div class="card fx"><h3>${title}</h3>${body}</div>`;
  const parts = (o) => `<dl class="fx-dl">${o.what ? `<dt>What it measures</dt><dd>${o.what}</dd>` : ''}${o.formula ? `<dt>Formula</dt><dd class="fx-f">${o.formula}</dd>` : ''}${o.why ? `<dt>Why each part is there</dt><dd>${o.why}</dd>` : ''}${o.read ? `<dt>Higher or lower means</dt><dd>${o.read}</dd>` : ''}${o.kind ? `<dt>What kind of number</dt><dd>${o.kind}</dd>` : ''}</dl>`;
  const ex = (title, rows, foot) => `<div class="fx-ex"><div class="fx-exh">Worked example: ${title}</div><table>${rows.map(r => `<tr><td>${r[0]}</td><td class="n">${r[1]}</td></tr>`).join('')}</table>${foot ? `<p class="note">${foot}</p>` : ''}</div>`;

  /* ---------- the worked numbers (also used by tests/check_formulas.js) ---------- */
  FX.player = (C, id) => {
    const r = DATA.players[id]; if (!r) return null;
    const w = SRCW(), src = [['FantasyPros', r[4], w.fp, null], ['KeepTradeCut', r[10], w.ktc, r[11]], ['FantasyCalc', r[13], w.fc, r[14]]];
    const have = src.filter(s => s[1] != null), wsum = have.reduce((t, s) => t + s[2], 0);
    const blend = wsum ? have.reduce((t, s) => t + s[1] * s[2], 0) / wsum : 0;
    const pos = r[1], age = ageOf(r[3]), am = ageMult(pos, age), pw = M[pos] ?? 1, adjPct = (S.adj || {})[id] || 0;
    const personal = Math.max(0, blend * am * pw * (1 + adjPct / 100));
    return { id, n: r[0], pos, src, have, wsum, blend, market: DHQ.player(C, id, 'market'), age, peak: PEAK[pos], am, pw, adjPct, personal,
      personalPage: DHQ.player(C, id, 'personal'), flag: srcVals(r).disagree };
  };
  FX.pick = (C, pk) => {
    const n = C.n, k = pk.y - C.years[0], o = C.byRid[pk.orig];
    const out = { pk, k, label: pk.label, mkt: DHQ.pick(pk, 'market'), mine: DHQ.pick(pk, 'personal'), boost: M.pickBoost };
    if (k === 0) { out.rank = o ? o.rank : null; out.slot = pk.slot; out.code = pk.code; out.ov = (pk.rd - 1) * n + pk.slot;
      out.w = out.ov > 12 ? 0 : out.ov === 1 ? .8 : out.ov <= 6 ? .5 : .3; out.anchor = pk.anchor || null; out.anchorV = pk.anchorV;
      out.blended = pk.anchor ? (1 - out.w) * pk.slotV + out.w * pk.anchorV : out.mkt; }
    else { const key = `${pk.y} ${ORDN[pk.rd]}`; out.key = key; out.direct = DATA.picks[key] != null; }
    return out;
  };
  FX.team = (C, rid) => { const t = C.byRid[rid]; return t ? { t, mk: DHQ.team(C, rid, 'market'), my: DHQ.team(C, rid, 'personal') } : null; };

  /* ---------- sections ---------- */
  function sPlayer(C, me) {
    const ids = me.players.filter(id => DATA.players[id] && POS.includes(DATA.players[id][1])).sort((a, b) => DHQ.player(C, b, 'market') - DHQ.player(C, a, 'market'));
    if (!FX.pid || !DATA.players[FX.pid]) FX.pid = ids[0];
    const x = FX.player(C, FX.pid); if (!x) return '';
    const pick = `<div class="row" style="margin:4px 0 8px"><span class="note">Show the working for:</span> <select id="fx-pid">${ids.map(id => `<option value="${e(id)}" ${id === FX.pid ? 'selected' : ''}>${e(DATA.players[id][0])} (${DATA.players[id][1]})</option>`).join('')}</select></div>`;
    const srows = x.src.map(s => [`${s[0]}${s[3] != null ? ` <span class="note">(his rank #${s[3]} there)</span>` : ''}`, s[1] == null ? '<span class="note">does not list him: left out</span>' : `${f1(s[1])} × weight ${f2(s[2])}`]);
    const sum = x.have.map(s => `${f1(s[1])}×${f2(s[2])}`).join(' + ');
    const mkt = card('1. Market value of a player', parts({
      what: 'A neutral trade price for the player: what the dynasty market says he is worth in a 1QB league. Every team is priced with the same formula.',
      formula: 'Market value = (FantasyPros × 0.45 + KeepTradeCut × 0.35 + FantasyCalc × 0.20) ÷ (sum of the weights used)',
      why: '<b>FantasyPros</b> is the expert consensus, so it gets the most weight. <b>KeepTradeCut</b> is a crowd of managers voting on trades. <b>FantasyCalc</b> is built from real trades. KeepTradeCut and FantasyCalc use different scales, so they are converted by rank: their 30th-ranked player gets the value of FantasyPros\' 30th-ranked player. <b>Dividing by the weights used</b> means that if one source does not list a player, the other two are rescaled to 100% instead of counting him as 0. The weights are dials (News & model) and these are the defaults.',
      read: 'Higher = the market would pay more for him. The scale is FantasyPros\' 0-100 trade-value scale (the top player is about 100).',
      kind: `${DHQ.tag('market')} what others say or pay; not a forecast of points.`
    }) + pick + ex(`${e(x.n)}`, [...srows, ['Sum of the weights used', f2(x.wsum)], ['Arithmetic', `(${sum}) ÷ ${f2(x.wsum)}`], ['<b>Market value</b>', `<b>${f1(x.market)}</b>`]],
      x.flag ? '⚑ The sources disagree a lot about him: one values him at least twice another (see below).' : ''));
    const flag = card('2. ⚑ "Sources disagree" flag', parts({
      what: 'A warning that the market is split on a player.',
      formula: 'Shown when at least two sources list him, his market value is 3 or more, and the highest source value is at least twice the lowest.',
      why: 'When experts, the crowd and real trades disagree this much, the blended price is less reliable. It is a sign to look closer, not a buy or sell signal.',
      kind: `${DHQ.tag('market')} a fact about the three prices.`
    }));
    const tilt = M.tilt;
    const mine = card('3. Your value of a player', parts({
      what: 'The market price adjusted for your own preferences: your rebuild timeline, how you rate each position and any player you marked up or down.',
      formula: 'Your value = Market value × Age factor × Position weight × (1 + your adjustment %)<br>Age factor = 1 + tilt × 0.05 × (peak age − his age), kept between 0.5 and 1.5',
      why: `<b>Age factor</b>: each position has a peak age (QB ${PEAK.QB}, RB ${PEAK.RB}, WR ${PEAK.WR}, TE ${PEAK.TE}). With your tilt of ${tilt}, every year younger than the peak adds ${(tilt * 5).toFixed(0)}% and every year older takes ${(tilt * 5).toFixed(0)}% off. A rebuilding team gains more from youth. <b>Position weight</b>: 1 means you agree with the market about that position. <b>Your adjustment</b>: the +/- % you set on a single player (All players tab). All of these are your dials, not tested.`,
      read: 'Higher than market = you like him more than the market does (usually young players, since you are rebuilding). Lower = you would sell him for market price.',
      kind: `${DHQ.heurPill('Your preferences, not tested')} Used for "Your value" columns and the Trade Lab when you pick that measure. Never used in team rankings.`
    }) + ex(`${e(x.n)}`, [['Market value', f1(x.blend)], [`Age ${x.age != null ? x.age.toFixed(1) : '–'} vs ${x.pos} peak ${x.peak}`, `× ${f2(x.am)}`], [`${x.pos} weight`, `× ${f2(x.pw)}`], ['Your adjustment', `× ${f2(1 + x.adjPct / 100)} (${x.adjPct >= 0 ? '+' : ''}${x.adjPct}%)`], ['<b>Your value</b>', `<b>${f1(x.personal)}</b>`]]));
    return mkt + flag + mine;
  }

  function sPicks(C, me) {
    const mine = C.picks.filter(p => p.own === me.rid).sort((a, b) => a.y - b.y || a.rd - b.rd || (a.slot || 0) - (b.slot || 0));
    const cur = mine.find(p => p.y === C.years[0]), later = mine.find(p => p.y > C.years[0]);
    let exs = '';
    if (cur) { const x = FX.pick(C, cur); const o = C.byRid[cur.orig];
      const rows = [[`Original owner ${e(o ? o.name : '?')} is #${x.rank} in the standings`, `slot ${x.slot} of ${C.n} = pick ${e(x.code)}`], ['Market price for that slot', f1(cur.slotV != null ? cur.slotV : x.mkt)]];
      if (x.anchor) rows.push([`Player expected at overall pick ${x.ov}: ${e(x.anchor)}`, `${f1(x.anchorV)} (weight ${pct(x.w)})`], ['Blend (your value only)', `${f1(cur.slotV)}×${f2(1 - x.w)} + ${f1(x.anchorV)}×${f2(x.w)} = ${f1(x.blended)}`]);
      rows.push(['<b>Market value</b> = the slot price (team rankings use this)', `<b>${f1(x.mkt)}</b>`], [`<b>Your value</b> = ${x.anchor ? `blend ${f1(x.blended)}` : `market ${f1(x.mkt)}`} × pick boost ${f2(x.boost)}`, `<b>${f1(x.mine)}</b>`]);
      exs += ex(`your ${e(cur.label)}`, rows); }
    if (later) { const x = FX.pick(C, later);
      exs += ex(`your ${e(later.label)}`, [[`Market price for a ${e(x.key)}${x.direct ? '' : ' (not listed: next year\'s price × 0.85)'}`, `<b>${f1(x.mkt)}</b>`], [`Your value = market × pick boost ${f2(x.boost)}`, `<b>${f1(x.mine)}</b>`]]); }
    return card('4. Value of a draft pick', parts({
      what: 'What a rookie-draft pick is worth on the same scale as players.',
      formula: `<b>${C.years[0]} picks:</b> slot = ${C.n} + 1 − the original owner\'s standings rank (worst record picks first). Price = the blended (45/35/20) Early, Mid and Late price of each round, each placed at its middle pick and joined smoothly from pick to pick, so each group of 4 picks averages exactly its blended price and a later pick is never priced above an earlier one (since Dec 7, 2026; before, FantasyPros\' own steep slot curve priced late 1sts at about half what the three sources pay for one).<br><b>Later picks:</b> the blended price for that year and round (FantasyPros 45%, KeepTradeCut 35%, FantasyCalc 20%; a source with only early/mid/late prices uses their average). A year with no listed price uses the next year\'s price × 0.85. Newer trades (2024 and later) suggest managers discount those picks less, 0–5% a year, so the page also shows that price next to them as a best guess, not proven ${DHQ.heurPill(DHQ.FAR_TIP)}; every total and verdict still uses 0.85.<br><b>Your value</b> = market × pick boost; ${C.years[0]} 1st-rounders are first blended with the prospect expected at that pick: 1.01 is 80% player, 1.02–1.06 50%, 1.07–1.12 30%.`,
      why: 'The slot is projected from today\'s standings because the draft order is not set yet. Using each source\'s Early / Mid / Late prices keeps slot prices in line with what all three sources pay for that part of the round. The prospect blend (your value only) reflects that a pick is really a chance at a specific player. The pick boost is how much more than the market you value picks while rebuilding.',
      read: 'Higher = a more valuable pick. Picks move as the standings change: a worse record for the original owner means an earlier slot and a higher value.',
      kind: `${DHQ.tag('market')} for market value. ${DHQ.heurPill('Pick boost and prospect anchor are your preferences, not tested')} on the pick boost and prospect blend.`
    }) + exs);
  }

  function sTeam(C, me) {
    const x = FX.team(C, me.rid), t = x.t;
    return card('5. Team value, Power # and team window', parts({
      what: 'How much each roster is worth, players and picks together, and where it ranks.',
      formula: '<b>Team market value</b> = sum of every rostered player\'s market value + sum of every owned pick\'s market value. <b>Power #</b> = rank by team market value.<br><b>Team "Your value"</b> = the same sums using your values.<br><b>Core age</b> = average age of the team\'s 10 most valuable players (your value above 1).<br><b>Window</b>: standings rank and market-value rank both in the top half = Contender; both in the bottom half = Rebuilder; otherwise Middle.',
      why: 'Team rankings use market value so every team is priced the same way. Using your personal dials there would flatter your own roster (your dials favour your own young players). Core age shows how soon a roster\'s value will fade.',
      read: 'Higher value = a stronger long-term roster. Power #1 is the most valuable roster.',
      kind: `${DHQ.tag('market')} totals. ${DHQ.heurPill('Team window: Contender / Middle / Rebuilder is a rule of thumb')} on the window.`
    }) + ex(e(t.name), [['Players (market)', f1(x.mk.pl)], ['Picks (market)', f1(x.mk.pk)], ['<b>Total (market)</b>', `<b>${f1(x.mk.tv)}</b> · Power #${x.mk.rank} of ${C.n}`], ['Total (your value)', `${f1(x.my.tv)} · #${x.my.rank}`], ['Standings', `#${t.rank} (${t.w}-${t.l}${t.t ? '-' + t.t : ''})`], ['Core age', f1(t.age)], ['Window', e(t.mode)]]));
  }

  function sProj(C, me) {
    const R = ((MODEL.meta || {}).eval || {}).report || {};
    const yrs = [0, 1, 2, 3].map(i => C.years[0] + i);
    const head = `<tr><th>Position</th>${yrs.map(y => `<th>${y}</th>`).join('')}</tr>`;
    const body = POS.map(p => `<tr><td><b>${p}</b></td>${[0, 1, 2, 3].map(i => { const r = (R[p] || {})[String(i)]; if (!r) return '<td class="note">–</td>';
      const ch = r.chosen, miss = (r.rmse_final || {})[ch], base = (r.rmse_final || {}).persistence;
      return `<td style="white-space:normal;min-width:120px"><b>${e(METHOD[ch] || ch)}</b>${r.chosen_is_baseline ? '' : ` ${DHQ.tag('forecast')}`}<div class="note">typical miss ${f1(miss)} PPG${base != null ? `; using last season's PPG instead: ${f1(base)}` : ''}${r.note ? '; too little early data to choose, simple method kept' : ''}</div></td>`; }).join('')}</tr>`).join('');
    const x = FX.player(C, FX.pid), m = MODEL.players[FX.pid] || {};
    const pr = (m.tr || []).slice(0, 3).map((v, i) => [`${C.years[0] + i}: ${DHQ.EVTIER[DHQ.evTier(FX.pid, i)] || ''}`, v ? `<b>${f1(v[0])}</b> PPG` : '–']);
    return card('6. Projected points per game (2027–2031)', parts({
      what: 'How many PPR points per game a veteran is expected to score each season he plays (4+ games).',
      formula: 'For each position and each season ahead, the method is chosen by a test that only uses information available at the time. Several methods are tried (last season\'s PPG, market value, similar past players, mixes of these). One is picked on the 2022–23 outcomes, with a correction for trying several, and then scored once on 2024–25.',
      why: 'A more complicated method is only used if it beat the simple one on seasons it never saw. Where nothing beat the simple method, the simple one is used. That is why most cells below say "market value".',
      read: 'Higher = more points expected. "Typical miss" is the average size of the error in that final test (root-mean-square, in points per game): about ±3-4 PPG for next season and more further out.',
      kind: `${DHQ.tag('forecast')} only where a method beat the baseline; elsewhere it is the baseline. Seasons beyond the tested range are carried forward on the aging curve and marked untested.`
    }) + `<div class="scroll"><table>${head}${body}</table></div>` + (x ? ex(`${e(x.n)}`, pr) : ''));
  }

  function sOutlook(C, me) {
    const ol = window.HQ2ol && HQ2ol.outlook(C); if (!ol) return '';
    const mo = ol[me.rid], y0 = C.years[0];
    const lu = (mo[0].out || []).filter(s => s.p).map(s => [`${s.s}: ${e(s.p.n)}${s.p.rk ? ' <span class="note">(rookie)</span>' : ''}`, f1(s.p.pts)]);
    return card('7. Team Outlook lineup totals (2027–2029)', parts({
      what: 'How many points per week each team\'s best starting lineup is projected to score in each season.',
      formula: 'Lineup total = sum of the projected PPG of the best legal lineup from the league\'s starting slots. Fixed slots (QB, RB, WR, TE) are filled first with the highest projections, then the FLEX spots. Current-year picks enter as the rookie the draft simulator expects there, using his rookie forecast.',
      why: 'Weekly points are what wins games, so this is the "how good will my team be" number, separate from trade value. A rookie with no forecast of his own (no NFL big-board rank) counts at the base rate: the median year-1 points per game of past rookies taken in the same rookie-draft round at his position (2021-25 classes, players who played), labelled base rate. Only if even that is missing is he left out, never counted as 0; the total is then marked incomplete and ranked as a floor: "#N or better", because the rookie can only add points.',
      read: 'Higher = a stronger weekly lineup that season. Compare with the league median shown on the Outlook chart. It assumes everyone plays every game; the availability-adjusted version is shown beside it. Back-tested on public leagues (Dec 2026): the ORDER of teams held up about as well as ranking by market value; the level depends on the yardstick (next-season totals ran low against best possible lineups, high once missed games count), so compare teams, not raw points (Team Outlook → How far to trust these ranks).',
      kind: `${DHQ.tag('forecast')} built from the tested projections above. It assumes the roster stays as it is today.`
    }) + ex(`your best ${y0} lineup`, [...lu, ['<b>Total</b>', `<b>${f1(mo[0].total)}</b> PPG · #${mo[0].rk}${mo[0].floor ? ' or better (incomplete)' : ''}`], ...[1, 2].map(i => [`${y0 + i} total`, `${f1(mo[i].total)} · #${mo[i].rk}${mo[i].floor ? ' or better' : ''}`])]));
  }

  function sTrade() {
    return card('8. Trade Lab numbers', parts({
      what: 'Whether a trade is fair on price, and what it does to each team\'s weekly lineup.',
      formula: '<b>Price difference</b> = (what you get − what you give) ÷ the larger of the two. Within ±7% is called "fair".<br><b>Hold vs trade</b>: each team\'s best lineup points per week with and without the trade, under full availability and under availability-adjusted simulations, after any cuts the roster limit forces.',
      why: 'Price and lineup impact are kept apart on purpose: a deal can be fair on price and still hurt your lineup, or the other way round. A lineup change smaller than ±0.5 points per week is treated as no real change. Seasons that depend on a 2028-29 pick are marked partial with no verdict.',
      read: 'A positive price difference = you receive more value than you send. A positive lineup change = more points per week for that team.',
      kind: `${DHQ.heurPill('7% fairness band and ±0.5 points per week threshold are judgment, not tested')} The values come from sections 1-4 and the projections from section 6.`
    }));
  }

  function sDraft() {
    const D = window.HQ2draft; let exs = '';
    if (D && D.cs) { const top = ROOKIES.map(r => [r[0], D.cs[r[0]]]).filter(x => x[1]).sort((a, b) => a[1].mu - b[1].mu).slice(0, 3);
      exs = ex('top of the 2027 market consensus', top.map(([n, c]) => [e(n), `average rank ${f1(c.mu)}, spread ±${f1(c.sd)}`])); }
    return card('9. Rookie draft numbers', parts({
      what: 'Where each prospect is likely to go in this league\'s rookie draft and the chance he is still there at your picks.',
      formula: '<b>Consensus rank</b> = weighted average of the outside rankings; a ranking counts half as much for every 14 days of age. A full list that leaves a player off counts him at (list length + 1).<br><b>Spread</b> = how much those sources disagree, with a small floor so two agreeing lists are not treated as certain.<br><b>Simulation</b> (10,000 drafts, same random numbers each time): each prospect\'s draft-day rank is a random draw with the consensus as its average and the spread as its spread, on a log scale so it can never fall below zero (a long shot stays a long shot; fixed Dec 7, 2026). Each other team takes the best of the 6 highest left, after a bump of up to 2.5 spots for its weakest position (halved each time it drafts that position) and a small 0.5-spot taste wobble. At your picks: the best player left by market consensus, unless you set a target.<br><b>NFL role comparisons</b> (WR, RB): every NFL season 2012–2025 is grouped into 6 roles by how the player was used (targets, depth, yards after catch, carries…). A prospect\'s twins are the past draftees whose final college season was used most like his; his best / worst case are the best and worst NFL outcome among the 6 most similar drafted in a similar range. Tested before showing (rules written first): college usage did not predict the exact role better than draft slot, and no single college habit (carries, catches, depth, catch rate…) was proven to carry into the NFL, so twins are history, not odds.<br><b>Prospects in the rankings</b> (switch on Players): estimated value = average of (1) where past rookies at his consensus rookie rank first landed in FantasyPros dynasty rankings after their NFL draft (2021–2025), valued as that overall rank is worth today, and (2) today\'s price of the rookie pick he usually goes at; range from both. Rankings only: never in team values (your pick already carries it). <b>Model flag</b>: same-type twins\' starter rate vs the starter rate at his draft range, ±20 points = likes / dislikes (not proven).',
      why: 'Fresher rankings tell you more, so older ones count less. Random draws show the range of outcomes rather than a single mock. The three numbers on each pick card are kept apart: <b>there</b> (still available when you pick), <b>price</b> (consensus rank vs the pick number) and <b>you take</b> (the chance your plan picks him).',
      read: 'A lower consensus rank = a better prospect. A larger spread = more disagreement. A higher "there" % = more likely to last to your pick.',
      kind: `${DHQ.tag('market')} for the consensus. ${DHQ.tag('assumption')} for the draft odds: this league has no past rookie drafts to check them against. ${DHQ.heurPill('Draft simulator behaviour is set by judgment')}`
    }) + exs);
  }

  function sCalls() {
    return card('10. Roster calls (Cornerstone, Core, Sell high, Sell, Hold, Stash, Depth, Cut)', parts({
      what: 'A one-word suggestion for each of your players.',
      formula: `Checked in this order: <b>Cornerstone</b> = dynasty top-24 and younger than the sell age. <b>Sell high</b> = within a year of the sell age, your value 1.5+, and he ranks much higher for this season than in dynasty (rest-of-season rank under 70% of his dynasty rank). <b>Sell</b> = at or past the sell age with your value 1.5+. <b>Cut</b> = past the sell age with no trade value. <b>Core</b> = dynasty top-60 and at least 2 years under the sell age. <b>Stash / Hold</b> = 24 or younger and top-150 (Hold if his value just fell). <b>Hold</b> = your value 3+. Otherwise <b>Depth</b>. Sell ages: QB ${SELLAGE.QB}, RB ${SELLAGE.RB}, WR ${SELLAGE.WR}, TE ${SELLAGE.TE}.`,
      why: 'Age is when value usually starts to fall at each position. A player ranked much higher for this season than in dynasty is worth more to a contender right now than to the long-term market.',
      read: 'These are prompts to look closer, not orders. Until Dec 4, 2026 a 20%+ value rise or fall in a month could also trigger Sell high / Sell; that was removed because the mispricing test (Dec 3, 2026) found a 4- or 13-week value change did not predict where a player\'s value went next compared with similar players (36 tests, none passed). A 20%+ dip now only changes Stash to Hold (do not sell low).',
      kind: DHQ.heurPill('Rules of thumb on age, dynasty rank and this-season vs dynasty rank. Not backtested.')
    }));
  }

  function sLabels() {
    const L = DHQ.LABELS;
    return card('11. What the labels mean', `<table>${Object.keys(L).map(k => `<tr><td>${DHQ.tag(k)}</td><td class="note" style="white-space:normal">${e(L[k])}</td></tr>`).join('')}
      <tr><td>${DHQ.heurPill()}</td><td class="note" style="white-space:normal">rule of thumb: a judgment call that has not been tested against results</td></tr>
      <tr><td><span class="pill lbl lbl-missing">incomplete</span></td><td class="note" style="white-space:normal">a total that leaves something out (for example a rookie with no forecast); its rank is a floor, shown "#N or better"</td></tr></table>
      <p class="note">Something unknown is shown as "–" or "missing", never as 0.</p>`)
      + card('12. Every rule of thumb on the Dynasty tabs', `<table>${DHQ.HEURISTICS.map(h => `<tr><td><b>${e(h[0])}</b></td><td class="note" style="white-space:normal">${e(h[1])}</td></tr>`).join('')}</table>`);
  }

  function vFormulas(C) {
    if (!C) return '<div class="card"><p class="note">Connect your league first (Under the hood → Connect league).</p></div>';
    const me = C.byRid[S.meRid]; if (!me) return '';
    return `<div class="hero"><b>🧮 Formula sheet.</b> Every number on the Dynasty tabs, in plain English: what it measures, how it is calculated, why each part is there and what higher or lower means. The worked examples use today\'s live numbers for <b>${e(me.name)}</b> and the same calculations as the other tabs, so they always match what you see there. Your dials (age tilt, position weights, pick boost, source weights) are in <a href="#" data-fxgo="news">News & model</a>.</div>
      ${sPlayer(C, me)}${sPicks(C, me)}${sTeam(C, me)}${sProj(C, me)}${sOutlook(C, me)}${sTrade()}${sDraft()}${sCalls()}${sLabels()}`;
  }

  window.HQ2V = window.HQ2V || {};
  window.HQ2V.formulas = C => { try { return vFormulas(C); } catch (err) { console.log('formulas', err); return '<div class="card"><p class="note">The formula sheet could not be drawn.</p></div>'; } };
  document.addEventListener('change', ev => { if (ev.target && ev.target.id === 'fx-pid') { FX.pid = ev.target.value; const y = scrollY; render(); scrollTo(0, y); } });
  document.addEventListener('click', ev => { const a = ev.target.closest && ev.target.closest('[data-fxgo]'); if (!a) return; ev.preventDefault(); tab = a.dataset.fxgo; render(); scrollTo(0, 0); });
  try { const st = document.createElement('style'); st.textContent = '.fx .fx-dl{margin:4px 0 8px}.fx .fx-dl dt{font-weight:700;margin-top:8px;font-size:13px}.fx .fx-dl dd{margin:2px 0 0;line-height:1.45}.fx .fx-f{font-family:ui-monospace,Menlo,monospace;font-size:12.5px;background:rgba(127,127,127,.08);padding:6px 8px;border-radius:6px}.fx-ex{border-left:3px solid var(--acc,#3ddc97);padding:4px 0 4px 10px;margin-top:8px}.fx-exh{font-weight:700;font-size:13px;margin-bottom:4px}.fx-ex table td{white-space:normal}.fx-ex table td.n{text-align:right;white-space:nowrap}'; document.head.appendChild(st); } catch (x) { }
})();

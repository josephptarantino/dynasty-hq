/* Draft & Prospects upgrade (Dec 2, 2026): pick-aware targets, prospect comparison, take-now / wait / compare summary.
   Nothing new is modelled here. It reads what already exists:
     HQ2draft   10,000-draft simulator (hq2.js): market + strategy modes, Joe's OWNED picks from league data, the saved plan (S.plan)
     HQ2draft.cs market consensus rank (recency-weighted average of the dynasty-side sources) and how much the sources disagree (sd)
     PROSP      dated source snapshots (draftlab.js), MODEL.pros draft-slot base rates, PROF scouting notes
   Three readings stay apart everywhere:
     THERE     chance he is still on the board when Joe is on the clock (simulator; in strategy mode it depends on Joe's earlier picks)
     PRICE     where the market prices him against this pick (consensus rank vs overall pick number): value / fair / reach
     YOU TAKE  chance Joe's saved plan selects him at this pick (strategy simulation)
   The take-now / consider-waiting / compare-alternatives call is a RULE OF THUMB (listed in DHQ.HEURISTICS), not an optimal strategy. */
(function () {
  if (typeof ROOKIES === 'undefined' || !window.DHQ) return;
  const e = s => esc(s);
  const LS = 'dynhq_cmp', MAXC = 4;
  let CMP = []; try { CMP = JSON.parse(localStorage.getItem(LS) || '[]'); } catch (x) { CMP = []; }
  CMP = (Array.isArray(CMP) ? CMP : []).filter(n => ROOKIES.some(r => r[0] === n)).slice(0, MAXC);
  const keep = () => { try { localStorage.setItem(LS, JSON.stringify(CMP)); } catch (x) { } };
  const D = () => window.HQ2draft;
  const phone = () => !!(window.matchMedia && matchMedia('(max-width:760px)').matches);
  const mode = () => (window.HQ2 && HQ2.simMode) || 'strategy';
  const MODE = { strategy: 'your strategy', market: 'market-style' };
  const rk = n => ROOKIES.find(r => r[0] === n);
  /* one probability format on every new screen: simulator estimates never show a bare 0% / 100%; rounded extremes read <1% / >99%.
     exact = true only where the value is certain by construction (the first pick of the draft; back-to-back picks). */
  const pc = (x, exact) => x == null ? '–' : exact ? Math.round(x * 100) + '%' : x < .005 ? '<1%' : x >= .995 ? '>99%' : Math.round(x * 100) + '%';
  const pcA = (X, x, n) => pc(A(X, x.p.key, n) || 0, x.j === 0);   /* availability at the draft's first pick is exactly 100% */
  const nT = () => ((typeof compute === 'function' && compute()) || {}).n || 12;
  const pcode = j => j == null ? '–' : `${Math.floor(j / nT()) + 1}.${String(j % nT() + 1).padStart(2, '0')}`;
  const fmtD = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'undated';

  /* ---------- age: from a birth date only (pipeline/build_bio.py -> bio.js). Context, not a tested predictor. Unknown stays unknown. ----------
     current age = today; draft-year age = on the first day of the 2027 NFL Draft (Apr 29, 2027). Both floored to one decimal (20.96 -> 20.9). */
  const BIO = (window.PBIO || { players: {}, meta: {} }), DRAFT_DAY = (BIO.meta && BIO.meta.draft_day) || '2027-04-29';
  const yrs = (dob, on) => { const a = new Date(dob + 'T12:00:00'), b = new Date(on + 'T12:00:00'); let y = b.getFullYear() - a.getFullYear(); const m = new Date(a); m.setFullYear(a.getFullYear() + y); if (m > b) { y--; m.setFullYear(a.getFullYear() + y); }
    const nx = new Date(a); nx.setFullYear(a.getFullYear() + y + 1); return Math.floor((y + (b - m) / (nx - m)) * 10) / 10; };
  const todayISO = () => { const d = new Date(Date.now()); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  function age(n) { const b = BIO.players[n] || { status: 'unknown' };
    if (b.dob) return { status: b.status, dob: b.dob, now: yrs(b.dob, todayISO()), draft: yrs(b.dob, DRAFT_DAY), src: b.src, url: b.url, cite: b.cite, retrieved: b.retrieved, manual: !!b.manual };
    if (b.status === 'reported_age') return { status: b.status, reportedAge: b.age, asOf: b.as_of, src: b.src, url: b.url, retrieved: b.retrieved };
    return { status: 'unknown', why: b.why }; }
  const fmtDOB = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const AGESTAT = { verified: ['Verified age', 'Birth date published with a cited source'], reported: ['Reported age', 'Birth date published without a cited source (English Wikipedia infobox, uncited)'], reported_age: ['Reported age', 'An age figure was reported; no birth date'] };
  const DD = (BIO.meta && BIO.meta.draft_day_source) ? `draft day = Apr 29, 2027 (first day of the 2027 NFL Draft, per the NFL's announcement)` : 'draft day = Apr 29, 2027 (assumed reference date)';
  const ageTip = a => a.status === 'unknown' ? 'No attributable birth date found (left unknown; never estimated)' : `${AGESTAT[a.status][1]}. ${a.dob ? 'Born ' + fmtDOB(a.dob) + '. ' : ''}Source: ${a.src || '–'}${a.retrieved ? ', retrieved ' + fmtD(a.retrieved) : ''}. ${DD}. Age is context, not a tested predictor here.`;
  function ageShort(n) { const a = age(n); if (a.status === 'unknown') return `<span class="note" title="${e(ageTip(a))}">age unknown</span>`;
    if (a.status === 'reported_age') return `<span title="${e(ageTip(a))}">Reported age ${a.reportedAge}</span>`;
    return `<span title="${e(ageTip(a))}">${AGESTAT[a.status][0]} ${a.now.toFixed(1)}</span>`; }
  function ageFull(n) { const a = age(n); if (a.status === 'unknown') return `${DHQ.missing('birth date', ageTip(a))} <span class="note">age unknown (never estimated)</span>`;
    const det = `<details class="dk-agedet"><summary class="note">source</summary><div class="note">${a.dob ? 'Born ' + fmtDOB(a.dob) + ' · ' : ''}${a.url ? `<a href="${e(a.url)}" target="_blank" rel="noopener">${e(a.src)}</a>` : e(a.src || '')}${a.cite ? ` · cited: <a href="${e(a.cite)}" target="_blank" rel="noopener">source</a>` : a.status === 'reported' ? ' · no citation on the page' : ''}${a.retrieved ? ' · retrieved ' + fmtD(a.retrieved) : ''}. ${DD}.</div></details>`;
    if (a.status === 'reported_age') return `<span class="dk-agelab dk-age-reported_age">Reported age</span> <b>${a.reportedAge}</b>${a.asOf ? ` <span class="note">as of ${fmtD(a.asOf)}</span>` : ''} ${det}`;
    return `<span class="dk-agelab dk-age-${a.status}">${AGESTAT[a.status][0]}</span> <b>${a.now.toFixed(1)}</b> now · <b>${a.draft.toFixed(1)}</b> on draft day ${det}`; }

  /* ---------- reads ---------- */
  /* Joe's picks this draft, straight from league data (owner, original team, today's slot). Never a pick he doesn't own. */
  function mine() { const d = D(); if (!d) return []; return d.cur.map((p, j) => ({ p, j, o: j + 1 })).filter(x => x.p.own === S.meRid); }
  const A = (X, key, n) => { const a = ((X && X.avail[key]) || []).find(x => x[0] === n); return a ? a[1] : null; };
  const G = (X, key, n) => { const a = ((X && X.sel[key]) || []).find(x => x[0] === n); return a ? a[1] : null; };
  /* market consensus: only when at least one outside source ranks him (otherwise no price and no value call) */
  const mkt = n => { const d = D(), c = d && d.cs[n]; return c && c.ranks && Object.keys(c.ranks).length ? { ok: true, mu: c.mu, sd: c.sd, nsrc: Object.keys(c.ranks).length } : { ok: false }; };
  const typ = n => { const d = D(), st = d && (d.R.market.stats || []).find(s => s.n === n); return st ? st.p50 : null; };

  /* ---------- rules of thumb (stated in Details and in DHQ.HEURISTICS) ---------- */
  const RULE = { reach: sd => Math.max(3, sd), value: 3, wait: .6, there: .5, gone: .03, tier: (a, b) => Math.min(3, Math.max(1, Math.hypot(a, b))), needBonus: .75 };
  function price(n, o) { const m = mkt(n); if (!m.ok) return { k: 'none' }; const gap = m.mu - o; return { k: gap > RULE.reach(m.sd) ? 'reach' : gap < -RULE.value ? 'value' : 'fair', gap, mu: m.mu, sd: m.sd }; }
  const sameTier = (a, b) => Math.abs(a.mu - b.mu) <= RULE.tier(a.sd, b.sd);
  /* "if you pass here, is he still there at your next pick?" A conditional estimate with a stated denominator:
     among simulated drafts where he is on the board at this pick AND you take someone else, the share where he is still there at your next pick.
     It is exact arithmetic on the simulator counts: there(next) / (there(now) - you take him(now)); nothing else of yours happens in between.
     Back-to-back picks (no other manager picks in between) need no simulation: if you pass, he is certainly there. */
  function passOdds(n, x, nx) { const d = D(), ns = d.R.ns;
    for (const md of [mode(), mode() === 'strategy' ? 'market' : 'strategy']) { const X = d.R[md], den = (A(X, x.p.key, n) || 0) - (G(X, x.p.key, n) || 0);
      if (den * ns >= 300) return { p: Math.min(1, (A(X, nx.p.key, n) || 0) / den), den: Math.round(den * ns), md }; }
    return null; }
  function call(n, x, M) {
    const d = D(), m = mkt(n); if (!d) return { k: 'none', why: '' };
    if (!m.ok) return { k: 'none', why: 'no outside source ranks him, so there is no market price to judge' };
    const X = d.R[mode()], now = A(X, x.p.key, n) || 0, pr = price(n, x.o);
    const nx = (M || mine()).find(y => y.j > x.j), btb = !!nx && nx.j === x.j + 1;
    const out = (k, why, extra) => Object.assign({ k, why, now, nx, pr, btb }, extra || {});
    if (now < RULE.gone) return out('gone', `gone before ${x.p.code} in ${pc(1 - now)} of simulated drafts`);
    const mk = pr.k === 'reach' ? `market usually takes him ~${pcode(typ(n))}; ` : '';
    if (btb) return out('either', `${mk}your ${x.p.code} and ${nx.p.code} are back-to-back: no other manager picks in between, so if you pass here he is certainly still there at ${nx.p.code}`, { nxt: 1 });
    let nxt = null, last = '';
    if (nx) { const lp = passOdds(n, x, nx);
      if (lp) { nxt = lp.p; last = `if you pass: still there at your ${nx.p.code} in ${pc(nxt)} of ${lp.den.toLocaleString()} simulated drafts (${MODE[lp.md]}) where he's there at ${x.p.code} and you take someone else`; }
      else { nxt = A(d.R.market, nx.p.key, n) || 0; last = `when he's there at ${x.p.code} you almost always take him, so passing is rarely simulated; across all market-style drafts he's there at your ${nx.p.code} ${pc(nxt)} of the time`; } }
    if (pr.k === 'reach') return nxt != null && nxt >= RULE.wait ? out('wait', mk + last, { nxt }) : out('compare', `priced later than ${x.p.code} (consensus #${m.mu.toFixed(1)})${nx ? `; ${last}` : ''}`, { nxt });
    if (nxt != null && nxt >= RULE.wait) return out('wait', last, { nxt });
    const alts = ROOKIES.map(r => r[0]).filter(a => a !== n).filter(a => { const q = mkt(a); return q.ok && price(a, x.o).k !== 'reach' && (A(X, x.p.key, a) || 0) >= RULE.there && sameTier(q, m); });
    if (alts.length) return out('compare', `same tier as ${alts.slice(0, 2).join(', ')}${alts.length > 2 ? ` +${alts.length - 2}` : ''}, also usually there${nx ? `; ${last}` : ''}`, { alts, nxt });
    return out('take', nx ? `priced at or before this pick; ${last}` : `priced at or before this pick; your last pick`, { nxt });
  }
  const CALL = { take: ['Take now', 'dk-take'], wait: ['Move on', 'dk-wait'], either: ['Either pick', 'dk-wait'], compare: ['Close call', 'dk-cmp'], gone: ['Usually gone', 'dk-gone'], none: ['No value call', 'dk-none'] };
  const badge = c => `<span class="dk-b ${CALL[c.k][1]}" title="${e(c.why)}. Rule of thumb, not an optimal strategy.">${c.k === 'take' && c.now < .5 ? 'Take if there' : CALL[c.k][0]}</span>`;
  const priceTag = pr => pr.k === 'none' ? DHQ.missing('market rank') : `<span class="dk-pr dk-${pr.k}" title="Consensus rank #${pr.mu.toFixed(1)} (sources disagree by ±${pr.sd.toFixed(1)}) against overall pick ${Math.round(pr.mu - pr.gap)}">${pr.k === 'fair' ? 'fair price' : pr.k} · mkt #${pr.mu.toFixed(1)}</span>`;
  function needSet(C) { const pr = C && C.proj && C.proj[S.meRid]; return new Set(pr ? pr.lineup.map((x, i) => (!x.p || x.p.pts < C.proj.med[i] * .75) ? x.slot : null).filter(Boolean) : []); }
  const fits = (need, pos) => need.has(pos) || (need.has('FLEX') && pos !== 'QB');
  /* "good value here": priced at or before this pick (not a reach), usually there (50%+), ordered by market price.
     Need only breaks near-ties (0.75 of a spot); it can never lift a player priced later than the pick into this list. */
  function goodValue(x, plan, need) { const X = D().R[mode()];
    return ROOKIES.filter(r => !plan.includes(r[0])).map(r => ({ n: r[0], pos: r[1], m: mkt(r[0]), a: A(X, x.p.key, r[0]) || 0 }))
      .filter(c => c.m.ok && c.a >= RULE.there && price(c.n, x.o).k !== 'reach')
      .sort((a, b) => (a.m.mu - (fits(need, a.pos) ? RULE.needBonus : 0)) - (b.m.mu - (fits(need, b.pos) ? RULE.needBonus : 0))).slice(0, 3); }

  /* ---------- controls ---------- */
  const inCmp = n => CMP.includes(n);
  const cmpBtn = (n, span, small) => { const on = inCmp(n), t = small ? (on ? '✓ Compare' : '⇄ Compare') : on ? '✓ Comparing' : '⇄ Compare', tip = on ? 'Remove from the comparison' : 'Add to the comparison (2–4 prospects)';
    return span ? `<span class="dk-cbtn dk-sm ${on ? 'on' : ''}" role="button" aria-label="${on ? 'Remove ' + e(n) + ' from' : 'Add ' + e(n) + ' to'} the comparison" tabindex="0" data-cmp="${e(n)}" title="${tip}">${t}</span>` : `<button type="button" class="dk-cbtn ${on ? 'on' : ''}" data-cmp="${e(n)}" title="${tip}">${t}</button>`; };
  function addSel(n, small) { const d = D(); if (!d) return ''; const M = mine(); if (!M.length) return '';
    const o = M.map(x => { const on = (d.plan.picks[x.p.key] || []).includes(n); return `<option value="${e(x.p.key)}" ${on ? 'disabled' : ''}>${x.p.code}${on ? ' (already on plan)' : ''} · there ${pcA(d.R[mode()], x, n)} est.</option>`; }).join('');
    return `<select class="dk-add" data-dkadd="${e(n)}" aria-label="Add ${e(n)} to my pick plan"><option value="">＋ ${small ? 'Plan' : 'Add to my pick plan'}…</option>${o}</select>`; }
  const dossierBtn = n => `<button type="button" class="dk-cbtn" data-pl="${e(n)}">Open full dossier</button>`;

  /* availability across Joe's picks, compact: stops once he is essentially always gone */
function availLine(n, short) { const d = D(); if (!d) return ''; const X = d.R[mode()], M = mine(); if (!M.length) return '';
    const v = M.map(x => A(X, x.p.key, n) || 0), lab = i => `${short ? '' : 'at '}${M[i].p.code}`, parts = [];
    for (let i = 0; i < M.length; i++) { const gone = v[i] < .005 && i < M.length - 1; parts.push(`${lab(i)}${gone ? '+' : ''}: <b>${pc(v[i], M[i].j === 0)}</b>`); if (gone) break; }
    return parts.join(' · '); }
  /* the one pick that matters by default: the earliest of your picks where he is still there (1%+) and not a reach; if he is a reach at every pick he can be had at, the latest such pick */
  function nextRel(n) { const d = D(); if (!d) return null; const X = d.R[mode()], M = mine();
    return M.find(x => (A(X, x.p.key, n) || 0) >= .01 && price(n, x.o).k !== 'reach') || [...M].reverse().find(x => (A(X, x.p.key, n) || 0) >= .01) || null; }
  const PAV = new Set();
  function cardAvail(n) { const d = D(); if (!d || !mine().length) return ''; const x = nextRel(n), X = d.R[mode()], open = PAV.has(n);
    return `<div class="dk-pav">${x ? `At your ${x.p.code}: <b>${pcA(X, x, n)}</b>` : `Gone before your ${mine()[0].p.code} (<1%)`} <span class="note">sim. estimate</span>
      <span class="dk-more" role="button" tabindex="0" data-pav="${e(n)}" aria-expanded="${open}">My other picks ${open ? '▴' : '▾'}</span><div class="dk-pavx" ${open ? '' : 'hidden'}>${availLine(n, 1)}</div></div>`; }

  /* ---------- Draft tab: pick-aware targets ---------- */
  function row(n, x, M, need, actions) { const d = D(), r = rk(n) || [n, '?', ''], a = A(d.R[mode()], x.p.key, n), g = G(d.R.strategy, x.p.key, n), c = call(n, x, M);
    return `<div class="dk-row"><div class="dk-nm"><span>${posTag(r[1])} <a href="#" class="pl" data-pl="${e(n)}">${e(n)}</a>${need && fits(need, r[1]) ? ' <span class="pill" title="Fills a 2027 lineup hole (used only to break near-ties)">need</span>' : ''}</span></div>
      <div class="dk-nums"><span title="Chance he is still on the board at ${x.p.code} (${MODE[mode()]} simulation)">there <b>${pc(a, x.j === 0)}</b></span><span title="Chance your saved plan selects him at ${x.p.code} (strategy simulation)">you take <b>${pc(g, x.j === 0)}</b></span>${priceTag(c.pr || price(n, x.o))}${badge(c)}</div>
      <div class="dk-foot"><span class="note dk-why">${e(c.why)}</span>${actions ? `<span class="dk-act dk-inl">${addSel(n, 1)}${cmpBtn(n, 0, 1)}</span>` : ''}</div></div>`; }
  function targetsCard(C) { const d = D(); if (!d || !C) return ''; const M = mine(), y = C.years[0];
    if (!M.length) return `<div class="card" id="dkcard"><h3>Your ${y} picks</h3><p class="note">You own no ${y} picks right now (from your league's pick ownership).</p></div>`;
    const need = needSet(C), md = mode();
    const tog = `<div class="row dk-tog"><button class="chip ${md === 'strategy' ? 'on' : ''}" data-simmode="strategy">My picks: best available</button><button class="chip ${md === 'market' ? 'on' : ''}" data-simmode="market">Market-style</button></div>`;
    const cards = M.map(x => { const plan = d.plan.picks[x.p.key] || [];
      /* most likely best available by market at this pick = the simulator's "you take" when you follow market consensus (strategy mode) */
      const best = ROOKIES.map(r => ({ n: r[0], g: G(d.R.strategy, x.p.key, r[0]) || 0 })).filter(z => z.g >= .03 && !plan.includes(z.n)).sort((a, b) => b.g - a.g).slice(0, 3);
      const gv = goodValue(x, plan.concat(best.map(z => z.n)), need);
      const top = plan[0] || (best[0] && best[0].n), lead = top ? call(top, x, M) : null, open = !phone() || x === M[0];
      return `<details class="dk-pick" data-dkpick="${e(x.p.key)}" ${open ? 'open' : ''}><summary class="dk-ph"><b class="dk-code">${x.p.code}</b> <span class="note">${x.p.orig === S.meRid ? 'own' : 'via ' + e((C.byRid[x.p.orig] || {}).name || '')} · overall #${x.o}</span>${lead ? `<span class="dk-sum">${plan[0] ? 'target' : 'most likely'}: ${e(top)} ${badge(lead)}</span>` : ''}</summary>
        ${plan.length ? `<div class="dk-sec">Your targets <span class="dk-secn">optional, set in the targets card</span></div>${plan.map(n => row(n, x, M, null, false)).join('')}` : ''}
        <div class="dk-sec">Best available here <span class="dk-secn">most likely top market player left when you pick</span></div>${best.map(z => row(z.n, x, M, need, true)).join('') || '<div class="note">No clear favourite: see the value list below.</div>'}
        <div class="dk-sec">Other good value <span class="dk-secn">priced at or before ${x.p.code}, there 50%+</span></div>${gv.map(c => row(c.n, x, M, need, true)).join('') || '<div class="note">Nobody else priced at this pick is usually still there.</div>'}</details>`; }).join('');
    return `<div class="card" id="dkcard"><h3>Your ${y} picks: who's there, at what price ${DHQ.tag('assumption', 'Availability comes from 10,000 simulated drafts; the calls are rules of thumb')}</h3>${tog}
      <p class="note dk-lead">${md === 'strategy' ? '<b>Best available:</b> at each of your picks you take the top player left by 1QB market consensus, so later availability depends on who you took earlier.' : '<b>Market-style:</b> every team, you included, drafts by market rank and need.'} Order = today's standings. <b>there</b> = still on the board · <b>price</b> = market rank vs this pick · <b>you take</b> = chance he's your pick · <b>Take now</b> / <b>Move on</b> (likely there at your next pick) / <b>Either pick</b> (back-to-back) / <b>Close call</b>.</p>
      <div class="dk-grid">${cards}</div>
      <details class="dk-det"><summary class="note">Details: modes, calls and limits ${DHQ.heurPill('Take now / move on / close call: a rule of thumb')}</summary>
      <p class="note"><b>Simulator.</b> ${d.R.ns.toLocaleString()} seeded drafts of your league (seed ${d.R.seed}), in today's pick order with today's owners. <b>Market-style</b>: every team, you included, drafts by market rank, team need and a little taste noise. <b>My picks: best available</b>: the same random draws, but at your picks you take your forced pick (draft-room menu), else the first optional target still left, else the best player left by today's 1QB market consensus (the ranks you can see; other teams still draft with draft-day noise), so availability at a later pick is conditional on what you took earlier in that same draft. These are estimates under the simulator's assumptions; this league has no past rookie drafts to calibrate them.</p>
      <p class="note"><b>Price</b> compares his market consensus rank with the overall pick number: <b>reach</b> = consensus rank later than the pick by more than 3 spots or by more than the sources disagree, whichever is larger; <b>value</b> = 3+ spots earlier; otherwise <b>fair price</b>. No outside rank = no price and no call.</p>
      <p class="note"><b>Calls</b> (rule of thumb, not an optimal strategy, never tested). <b>If you pass</b> = among simulated drafts where he is on the board at this pick and you take someone else, the share where he is still there at your next pick (that number of drafts is shown; your own pick is excluded, so it only counts other managers). <b>Either pick</b> = your next pick comes right after this one, so no other manager can take him in between. <b>Take now</b> (or <b>Take if there</b> when he's on the board less than half the time) = priced at or before this pick, still there if you pass in under 60% of those drafts, and no player of the same market tier (within min(3, max(1, combined source disagreement)) spots) is usually there too. <b>Move on</b> = still there if you pass in 60%+ of those drafts. <b>Close call</b> = a same-tier player is usually there too, or he's a reach that may not last. If you almost always take him whenever he's there at this pick, passing is rarely simulated (fewer than 300 drafts); the call then uses all market-style drafts and says so. <b>Good value here</b> lists only players priced at or before the pick and there 50%+, ordered by market price; a lineup need only breaks near-ties (0.75 of a spot) and never lifts a later-priced player into the list. <b>Percentages</b> are simulator estimates: rounded extremes show as &lt;1% or &gt;99%; a plain 0% or 100% appears only where it is certain (the draft's first pick, back-to-back picks).</p></details></div>`; }

  /* ---------- comparison (2–4 prospects) ---------- */
  function latestDate(n) { const R = ((window.PROSP || {}).players || {})[n]; if (!R) return null; let best = null, k = 0;
    Object.entries(R.ranks || {}).forEach(([kind, srcs]) => { if (kind === 'personal') return; Object.values(srcs).forEach(xs => xs.forEach(v => { if (v[0] && (!best || v[0] > best)) best = v[0]; })); k += Object.keys(srcs).length; });
    return best ? { d: best, k } : null; }
  function col(n) { const r = rk(n) || [n, '?', '']; const m = mkt(n), pm = (MODEL.pros || {})[n] || {}, cp = ((pm.col || {}).prof) || {}, pf = (window.PROF || {})[n] || (typeof PROF !== 'undefined' ? PROF[n] : null) || {};
    const b = (((window.PROSP || {}).players || {})[n] || {}).board || {}; const mk = (((window.PROSP || {}).players || {})[n] || {}).mocks || {};
    return { n, pos: r[1], school: r[2], m, board: b.rank != null ? { rank: b.rank, date: b.date } : null, mock: mk.pick_range ? { lo: mk.pick_range[0], hi: mk.pick_range[1], k: mk.independent_in_r1 } : null,
      col: cp.final_ppg != null ? { ppg: cp.final_ppg, share: cp.best_share, lvl: (pm.col || {}).lvl, seasons: cp.seasons, last: ((pm.col || {}).rows || []).slice(-1)[0] } : null, ys: pm.ys ? { lo: pm.ys[0], med: pm.ys[1], hi: pm.ys[2], k: pm.ys[3], pick: pm.pick } : null,
      good: (pf.good || [])[0] || null, bad: (pf.bad || [])[0] || null, src: latestDate(n) }; }
  let VIS = [];   /* phone view: which two of 3-4 compared prospects are shown side by side */
  function compareCard(C) { if (!CMP.length || !D()) return ''; const cols = CMP.map(col), M = mine(), d = D(), X = d.R[mode()];
    VIS = VIS.filter(n => CMP.includes(n)); for (const n of CMP) if (VIS.length < 2 && !VIS.includes(n)) VIS.push(n);
    const off = i => cols.length > 2 && !VIS.includes(cols[i].n), offC = (h, i) => off(i) ? h.replace(/^<(td|th) class="/, '<$1 class="dk-off ').replace(/^<th>/, '<th class="dk-off">') : h;
    const chipX = n => `<span class="chip dk-chip">${e(n)} <button type="button" class="dk-x" data-cmpx="${e(n)}" title="Remove ${e(n)}" aria-label="Remove ${e(n)} from the comparison">✕</button></span>`;
    if (cols.length < 2) return `<div class="card dk-tray" id="dkcmp"><b>Compare:</b> ${cols.map(c => chipX(c.n)).join(' ')} <span class="note">add 1–3 more with ⇄ Compare on any prospect.</span></div>`;
    /* meaningful-difference rules: market 3+ spots (outside one tier), NFL board 10+ ranks, availability 25+ points, same-position base rate 2+ PPG */
    const best = (vals, better, gap) => { const v = vals.map((x, i) => [x, i]).filter(z => z[0] != null).sort((a, b) => better(a[0], b[0]) ? -1 : 1); return v.length >= 2 && Math.abs(v[0][0] - v[1][0]) >= gap ? v[0][1] : -1; };
    const hi = (i, k) => i === k ? ' dk-hi' : '';
    const mB = best(cols.map(c => c.m.ok ? c.m.mu : null), (a, b) => a < b, 3), bB = best(cols.map(c => c.board ? c.board.rank : null), (a, b) => a < b, 10);
    const samePos = cols.every(c => c.pos === cols[0].pos), yB = samePos ? best(cols.map(c => c.ys ? c.ys.med : null), (a, b) => a > b, 2) : -1;
    /* desktop: label column + one column per prospect. phone: the label becomes a full-width line above the values, so all prospects fit side by side */
    const tr = (lab, cells, tip) => `${lab ? `<tr class="dk-lrow"><th colspan="${Math.min(2, cols.length)}" title="${e(tip || '')}">${lab}</th></tr>` : ''}<tr><th scope="row" title="${e(tip || '')}">${lab}</th>${cells.map(offC).join('')}</tr>`;
    const td = (h, cls) => `<td class="${cls || ''}">${h}</td>`;
    const rows = [
      tr('Position · school', cols.map(c => td(`${posTag(c.pos)} ${e(c.school)}`))),
      tr(`Age <span class="note">now · draft day</span>`, cols.map(c => td(ageFull(c.n))), 'Context, not a tested predictor. Draft day = Apr 29, 2027. "reported" = birth date published without a cited source; unknown is never estimated'),
      tr(`Dynasty market rank ${DHQ.tag('market')}`, cols.map((c, i) => td(c.m.ok ? `<b>#${c.m.mu.toFixed(1)}</b> <span class="note">±${c.m.sd.toFixed(1)} · ${c.m.nsrc} lists</span>` : DHQ.missing('market rank'), hi(i, mB))), 'Recency-weighted consensus of the dynasty-side sources; ± = how much they disagree'),
      tr(`NFL big board ${DHQ.tag('market')}`, cols.map((c, i) => td(c.board ? `<b>#${c.board.rank}</b> <span class="note">${e(fmtD(c.board.date))}</span>` : '<span class="note">not on the latest pull</span>', hi(i, bB))), 'Ranks every prospect for the NFL draft; not a draft forecast'),
      tr(`NFL mock selections ${DHQ.tag('market')}`, cols.map(c => td(window.PL && PL.mockLatest ? PL.mockLatest(c.n).map(x => `<div class="dk-mk">${PL.mockLine(x)}</div>`).join('') || '<span class="note">–</span>' : '–', 'dk-txt')), 'Separate from the NFL big board and dynasty ranks: each mock\'s latest capture. "Outside coverage" = that mock does not publish those rounds (not the same as undrafted)'),
      tr('College production', cols.map(c => td(c.col ? `<b>${f1(c.col.ppg)}</b> PPG${c.col.last ? ` in ${c.col.last[0]} (${c.col.last[2]} g)` : ' latest'} · best share ${c.col.share != null ? c.col.share + '%' : '–'} <span class="note">${e(c.col.lvl || '')}</span>` : DHQ.missing('college stats'))), 'College fantasy points per game in his latest season and his best share of the offense: context, not a forecast (college stats did not beat draft slot in testing)'),
      tr(`Rookie-year scenario ${DHQ.tag('base rate', 'What past rookies drafted near this slot scored; not a forecast for him')}`, cols.map((c, i) => td(c.ys ? `<b>${f1(c.ys.med)}</b> PPG <span class="note">(${f1(c.ys.lo)}–${f1(c.ys.hi)}) · ${c.ys.k} past ${e(c.pos)}s near pick #${c.ys.pick}</span>` : DHQ.missing('NFL big-board rank', 'No board rank, so no draft-slot scenario'), hi(i, yB))), 'Board rank stands in for draft slot: an untested assumption'),
      ...M.map(x => { const v = cols.map(c => A(X, x.p.key, c.n) || 0), mx = Math.max(...v), mn = Math.min(...v), sig = mx - mn >= .25;
        return tr(`There at your ${x.p.code} <span class="note">sim. estimate, ${MODE[mode()]}</span>`, cols.map((c, i) => { const k = call(c.n, x, M); return td(`<b>${pc(v[i], x.j === 0)}</b> ${badge(k)}`, sig && v[i] === mx ? 'dk-hi' : ''); }), 'Chance he is still on the board at this pick; the badge is the rule-of-thumb call there'); }),
      tr('You end up with him <span class="note">sim. estimate, best available</span>', cols.map(c => td(`<b>${pc(d.R.strategy.acq[c.n])}</b>`)), 'You take the best player left by market consensus at every pick (or a target you set)'),
      tr('Main strength', cols.map(c => td(c.good ? e(c.good) : '<span class="note">none noted in our sources</span>', 'dk-txt'))),
      tr('Main risk', cols.map(c => td(c.bad ? e(c.bad) : '<span class="note">none noted in our sources</span>', 'dk-txt'))),
      tr('Latest source list', cols.map(c => td(c.src ? `${e(fmtD(c.src.d))} <span class="note">${c.src.k} sources</span>` : DHQ.missing('dated source')))),
      tr('', cols.map(c => td(`<div class="dk-act">${addSel(c.n)}${dossierBtn(c.n)}</div>`)))];
    /* one short takeaway: up to three meaningful differences */
    const T = []; const byMu = cols.filter(c => c.m.ok).sort((a, b) => a.m.mu - b.m.mu);
    if (byMu.length >= 2) T.push(byMu[1].m.mu - byMu[0].m.mu >= 3 ? `${e(byMu[0].n)} is priced clearly ahead (consensus #${byMu[0].m.mu.toFixed(1)} vs #${byMu[1].m.mu.toFixed(1)})` : `${e(byMu[0].n)} and ${e(byMu[1].n)} are the same market tier (#${byMu[0].m.mu.toFixed(1)} vs #${byMu[1].m.mu.toFixed(1)})`);
    for (const x of M) { const v = cols.map(c => [c.n, A(X, x.p.key, c.n) || 0]).sort((a, b) => b[1] - a[1]); if (v[0][1] - v[v.length - 1][1] >= .25 && v[0][1] >= .2) { T.push(`at your ${x.p.code}, ${e(v[0][0])} is there ${pc(v[0][1], x.j === 0)} vs ${e(v[v.length - 1][0])} ${pc(v[v.length - 1][1], x.j === 0)} (sim. estimates)`); break; } }
    if (!samePos) T.push('different positions: compare scenarios within a position'); else if (yB >= 0) T.push(`${e(cols[yB].n)}'s draft-slot scenario is ${f1(cols[yB].ys.med)} PPG vs ${f1(Math.max(...cols.filter((c, i) => i !== yB && c.ys).map(c => c.ys.med)))}`);
    return `<div class="card" id="dkcmp"><h3>Compare ${cols.length} prospects</h3><div class="row" style="margin:0 0 6px">${cols.map(c => chipX(c.n)).join(' ')}${cols.length < MAXC ? '<span class="note">add up to ' + (MAXC - cols.length) + ' more with ⇄ Compare</span>' : ''}</div>
      <p class="dk-take-line"><b>Takeaway:</b> ${T.join('; ')}.</p>
      ${cols.length > 2 ? `<div class="dk-pair"><span class="note">Showing two at a time. Tap a name to swap it in:</span>${cols.map(c => `<button type="button" class="dk-cbtn dk-sm ${VIS.includes(c.n) ? 'on' : ''}" data-cmpv="${e(c.n)}" aria-pressed="${VIS.includes(c.n)}">${e(c.n)}</button>`).join('')}</div>` : ''}
      <div class="scroll dk-cwrap"><table class="dk-ct dk-n${cols.length}"><thead><tr><th class="dk-corner"></th>${cols.map((c, i) => offC(`<th class="dk-nmh"><a href="#" class="pl" data-pl="${e(c.n)}">${e(c.n)}</a></th>`, i)).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>
      <details class="dk-det"><summary class="note">Details: what is highlighted and why</summary><p class="note">Green cells mark a meaningful difference only: market rank 3+ spots apart (outside one tier), NFL board 10+ ranks apart, availability 25+ points apart at the same pick, draft-slot scenario 2+ PPG apart (same position only). Missing data stays marked missing; nothing is filled in. Availability is from the ${MODE[mode()]} simulation (${d.R.ns.toLocaleString()} drafts); the draft-slot scenario uses his NFL big-board rank as a stand-in for draft slot, an untested assumption.</p></details></div>`; }

  /* ---------- prospect card (profile): key numbers, one takeaway, actions ---------- */
  function profileTop(n) { const d = D(); if (!d || !rk(n)) return ''; const M = mine(); const pf = (typeof PROF !== 'undefined' ? PROF[n] : null) || {};
    let fit = null; for (const x of M) { const c = call(n, x, M); if (c.k !== 'gone' && c.pr && c.pr.k !== 'reach') { fit = { x, c }; break; } }
    if (!fit) for (const x of M) { const c = call(n, x, M); if (c.k !== 'gone') { fit = { x, c }; break; } }
    const sm = window.PL && PL.mockSummary ? PL.mockSummary(n) : null;
    return `<div class="dk-top">${pf.take ? `<p class="dk-take-line"><b>Takeaway:</b> ${e(pf.take)}</p>` : ''}
      <div class="dk-avl"><b>Age</b> ${ageFull(n)}</div>
      ${sm ? `<div class="dk-avl"><b>NFL mocks</b> ${sm.text}${sm.cons ? ` · PFN consensus (dependent): ${sm.cons.status === 'selected' ? '#' + sm.cons.pick : 'outside its round-1 coverage'}` : ''} <span class="note">(per-mock detail under Details)</span></div>` : ''}
      ${M.length ? `<div class="dk-avl"><b>There at your picks</b> <span class="note">(${MODE[mode()]} simulation)</span>: ${availLine(n)} ${DHQ.tag('assumption', d.R.ns.toLocaleString() + ' simulated drafts; estimates, not calibrated odds')}</div>
      <div class="dk-avl">${fit ? `Earliest pick where he's there and not a reach: <b>${fit.x.p.code}</b> · ${priceTag(fit.c.pr)} ${badge(fit.c)} <span class="note">${e(fit.c.why)}</span>` : `<span class="note">Gone before all of your picks in nearly every simulated draft: you'd need to trade up.</span>`}</div>` : '<div class="note">You own no picks in this draft.</div>'}
      <div class="dk-act">${addSel(n)}${cmpBtn(n)}</div></div>`; }

  /* ---------- events ---------- */
  const rerender = () => { const y = scrollY; render(); scrollTo(0, y); };
  const modalOpen = () => { const m = document.getElementById('modal'); return m && m.classList.contains('on'); };
  function toggleCmp(n) { const i = CMP.indexOf(n); if (i >= 0) CMP.splice(i, 1); else { if (CMP.length >= MAXC) CMP.shift(); CMP.push(n); } keep(); }
  document.addEventListener('click', ev => { const v = ev.target.closest('[data-cmpv],[data-pav]'); if (v) { ev.preventDefault(); ev.stopPropagation();
      if (v.dataset.cmpv) { const n = v.dataset.cmpv; if (!VIS.includes(n)) VIS = [VIS[VIS.length - 1], n].filter(Boolean); rerender(); return; }
      const n = v.dataset.pav, open = !PAV.has(n); if (open) PAV.add(n); else PAV.delete(n); const x = v.parentElement.querySelector('.dk-pavx'); if (x) x.hidden = !open;
      v.setAttribute('aria-expanded', open); v.textContent = 'My other picks ' + (open ? '▴' : '▾'); return; }
    const t = ev.target.closest('[data-cmp],[data-cmpx]'); if (!t) return; ev.preventDefault(); ev.stopPropagation();
    const n = t.dataset.cmp || t.dataset.cmpx; if (t.dataset.cmpx) { CMP = CMP.filter(x => x !== n); keep(); } else toggleCmp(n);
    if (modalOpen() && t.closest('#modal')) { t.classList.toggle('on', inCmp(n)); t.textContent = inCmp(n) ? '✓ Comparing' : '⇄ Compare'; }
    rerender(); }, true);
  document.addEventListener('keydown', ev => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches && ev.target.matches('span[data-cmp],span[data-pav]')) { ev.preventDefault(); ev.target.click(); } });
  /* add to plan: only a pick Joe owns; appended to that pick's ordered list (same list the plan card edits) */
  document.addEventListener('change', ev => { const s = ev.target.closest && ev.target.closest('select[data-dkadd]'); if (!s || !s.value) return; const n = s.dataset.dkadd, k = s.value;
    if (!mine().some(x => x.p.key === k) || !S.plan) return; const L = S.plan.picks[k] = S.plan.picks[k] || []; if (!L.includes(n)) L.push(n); save();
    const inModal = !!s.closest('#modal'); rerender(); if (inModal && typeof openProfile === 'function') openProfile(n); });

  DHQ.HEURISTICS = DHQ.HEURISTICS || [];
  if (!DHQ.HEURISTICS.some(h => /Take now/.test(h[0]))) DHQ.HEURISTICS.push(['Draft calls: Take now / Move on / Either pick / Close call',
    'Rule of thumb on market price vs the pick, same-tier alternatives (within min(3, max(1, combined source disagreement)) spots) and the chance he lasts to your next pick in market-style simulated drafts (60%+ = move on). Not tested; not an optimal strategy. No market rank = no call.']);

  const st = document.createElement('style'); st.textContent = `
#dkcard .dk-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));gap:10px}
.dk-pick{border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:var(--panel2)}
.dk-ph{display:flex;align-items:center;gap:6px 8px;flex-wrap:wrap;cursor:pointer;list-style:none;min-height:30px}.dk-ph::-webkit-details-marker{display:none}.dk-code{font:800 18px Inter}
.dk-sum{margin-left:auto;font-size:13px;display:inline-flex;gap:6px;align-items:center;flex-wrap:wrap}.dk-pick[open] .dk-sum{display:none}
.dk-secn{text-transform:none;letter-spacing:0;font-weight:500}.dk-nm{display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap}.dk-inl{margin-top:0;gap:6px}
.dk-cbtn.dk-sm{min-height:28px;padding:2px 9px;font-size:12px}select.dk-add.dk-sm,.dk-inl select.dk-add{min-height:28px;font-size:12px;width:auto;max-width:120px;padding:2px 4px}
.dk-sec{font:700 11px Inter;text-transform:uppercase;letter-spacing:.04em;color:var(--mute);margin:10px 0 2px}
.dk-row{padding:6px 0;border-top:1px solid var(--line)}.dk-row:first-of-type{border-top:0}
.dk-nm{font-size:14px}.dk-nums{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;margin-top:3px;font-size:13px}
.dk-why{margin-top:2px}.dk-foot{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:4px 8px}.dk-foot .dk-why{flex:1 1 180px}.dk-act{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:6px}
.dk-b{display:inline-block;border-radius:999px;padding:2px 9px;font:700 12px Inter;border:1px solid currentColor;white-space:nowrap}
.dk-take{color:var(--acc)}.dk-wait{color:var(--warn)}.dk-cmp{color:#7fb6ff}.dk-gone,.dk-none{color:var(--mute)}
.dk-pr{font-size:12px;white-space:nowrap}.dk-value{color:var(--acc)}.dk-fair{color:var(--ink)}.dk-reach{color:var(--bad)}
.dk-cbtn{display:inline-flex;align-items:center;min-height:32px;padding:4px 12px;border-radius:8px;border:1px solid var(--line);background:transparent;color:var(--ink);font:600 13px Inter;cursor:pointer;white-space:nowrap}
.dk-cbtn.on{border-color:var(--acc);color:var(--acc)}
select.dk-add{min-height:32px;font-size:13px;max-width:100%}
.dk-pair{display:none}.dk-more{display:inline-flex;align-items:center;min-height:26px;padding:0 6px;margin-left:2px;border-radius:6px;color:var(--acc2);cursor:pointer;white-space:nowrap}.dk-pavx{margin-top:2px}
.dk-agelab{font-weight:700}.dk-age-verified{color:var(--acc)}.dk-age-reported,.dk-age-reported_age{color:var(--warn)}.dk-agedet{display:inline-block;vertical-align:top}.dk-agedet[open]{display:block}.dk-agedet summary{cursor:pointer;min-height:24px;display:inline-flex;align-items:center}.dk-mk{margin:1px 0}
.dk-chip{display:inline-flex;align-items:center;gap:4px;padding-right:2px}.dk-x{min-width:28px;min-height:28px;border:0;background:transparent;color:var(--mute);font-size:14px;cursor:pointer;border-radius:6px}.dk-x:hover{color:var(--bad)}
.dk-tog{margin:2px 0 6px}.dk-lead{margin-top:0}.dk-det{margin-top:8px}.dk-det summary{cursor:pointer}
.dk-take-line{margin:6px 0;font-size:14px}
.dk-ct{border-collapse:separate;border-spacing:0;min-width:100%}.dk-ct th,.dk-ct td{padding:7px 9px;border-bottom:1px solid var(--line);vertical-align:top;font-size:13px;text-align:left;min-width:150px}
.dk-ct thead th{font-size:14px}.dk-ct th[scope=row]{position:sticky;left:0;background:var(--panel);min-width:120px;max-width:150px;font-weight:600;color:var(--mute);white-space:normal;z-index:1}
.dk-ct td{white-space:normal}.dk-ct tr.dk-lrow{display:none}
.dk-ct td.dk-hi{background:rgba(61,220,151,.10);box-shadow:inset 3px 0 0 var(--acc)}.dk-ct td.dk-txt{white-space:normal;min-width:170px}
.dk-top{border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin:10px 0;background:var(--panel2)}.dk-avl{margin:4px 0;font-size:13px}
.pcard .dk-pav{font-size:12px;color:var(--mute);margin-top:6px;line-height:1.5}.pcard .dk-pav b{color:var(--ink)}
.pc-top{flex-wrap:wrap;row-gap:4px}.pc-top .dk-tr{margin-left:auto;display:inline-flex;align-items:center;gap:2px}.pc-top .dk-tr .wstar{margin-left:0}
@media(max-width:760px){.dk-ct{table-layout:fixed;width:100%}.dk-ct th,.dk-ct td{min-width:0;padding:6px 5px;overflow-wrap:anywhere}.dk-ct th[scope=row],.dk-ct .dk-corner{display:none}
.dk-ct tr.dk-lrow{display:table-row}.dk-ct tr.dk-lrow th{border-bottom:0;padding:8px 5px 0;color:var(--mute);font:600 12px Inter;text-align:left}
.dk-ct thead th{font-size:13px;overflow-wrap:anywhere}.dk-ct .dk-act{flex-direction:column;align-items:stretch}.dk-ct select.dk-add{width:100%}.dk-ct .dk-cbtn{justify-content:center;white-space:normal}
.dk-ct .dk-b{white-space:normal;font-size:12px;padding:1px 6px}.dk-ct .dk-off{display:none}.dk-pair{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0 6px}
.dk-ct thead th.dk-nmh{font:700 14px Inter;color:var(--ink);border-bottom:2px solid var(--acc)}.dk-cwrap{overflow-x:visible}}`;
  document.head.appendChild(st);
  window.DPK = { age, ageShort, ageFull, cardAvail, nextRel, targetsCard, compareCard, profileTop, availLine, call, price, mine, cmp: () => CMP.slice(), setCmp: a => { CMP = a.slice(0, MAXC); keep(); }, cmpBtn, addSel, RULE, _goodValue: goodValue, _needSet: needSet };
})();

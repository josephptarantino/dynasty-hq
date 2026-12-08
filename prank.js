/* 2027 prospects in the dynasty rankings (Joe, Dec 8, 2026). Rules: docs/PROSPECT_VALUE_RULES.md (written before any number).
   est(n): value = average of (A) history: where past rookies at his consensus rookie rank first landed in FantasyPros dynasty
   rankings after their NFL draft (2021-2025), each turned into TODAY's market value at that overall rank, median of the classes;
   and (B) market: today's market price of the rookie pick he usually goes at. Range = lowest..highest of A's 25th / 75th
   percentile and B. Overall / position rank = where that value sits among today's players.
   flag(n): twins vs his price (WR/RB): likes / dislikes / undetermined. Description only, not proven, never used in any value.
   Prospects appear ONLY in the Players rankings (switch) and on their cards: never in team values, power rankings or Trade Lab. */
(function () {
  'use strict';
  const e = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const f1 = v => v == null ? '–' : (+v).toFixed(1);
  const TOP = 36, MIN_CLASSES = 4, FLAG_PTS = 20;
  const pct = (a, q) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
  let cache = null;
  function market() {   /* today's players by market value: the same blend every tab uses (mvB) */
    const key = DATA.asof + '|' + DATA.ktcasof + '|' + DATA.fcasof + '|' + JSON.stringify([M.wFP, M.wKTC, M.wFC]) + '|' + (window.HQ2draft ? 1 : 0);
    if (cache && cache.key === key) return cache;
    const L = Object.entries(DATA.players).filter(([, r]) => ['QB', 'RB', 'WR', 'TE'].includes(r[1])).map(([id, r]) => ({ id, pos: r[1], v: mvB(r) || 0 })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
    cache = { key, L, k: null }; return cache;
  }
  const valueAtRank = r => { const L = market().L; if (!L.length) return null; const i = Math.max(0, Math.min(L.length - 1, r - 1)), lo = Math.floor(i), hi = Math.ceil(i); return L[lo].v + (L[hi].v - L[lo].v) * (i - lo); };
  const rankOf = (v, pos) => 1 + market().L.filter(x => (!pos || x.pos === pos) && x.v > v).length;
  function order() {   /* consensus rookie order (market consensus, not Joe's board) */
    const c = market(); if (c.k) return c.k;
    let cs = window.HQ2draft && HQ2draft.cs ? HQ2draft.cs : null; if (!cs) { try { compute(); cs = window.HQ2draft && HQ2draft.cs; } catch (err) { cs = null; } }
    const R = ROOKIES.map((r, i) => ({ n: r[0], pos: r[1], mu: cs && cs[r[0]] ? cs[r[0]].mu : i + 1, i })).sort((a, b) => a.mu - b.mu || a.i - b.i);
    c.k = {}; R.forEach((x, j) => { c.k[x.n] = j + 1; }); return c.k;
  }
  const listed = n => Object.values(DATA.players).some(r => r[0] === n && (r[4] != null || r[10] != null || r[13] != null));   /* real market value exists: use it */
  function est(n) {
    const r = ROOKIES.find(x => x[0] === n); if (!r) return null; const k = order()[n]; if (!k || k > TOP) return { n, k, out: true };
    if (listed(n)) return { n, k, listed: true };
    const PV = (window.PVALS || {}).classes || {}; const hist = [];
    Object.entries(PV).forEach(([y, c]) => { const x = c.rookies[k - 1]; if (x) { const v = valueAtRank(x[2]); if (v != null) hist.push({ y: +y, name: x[0], pos: x[1], ecr: x[2], v }); } });
    const A = hist.length >= MIN_CLASSES ? { mid: pct(hist.map(h => h.v), .5), lo: pct(hist.map(h => h.v), .25), hi: pct(hist.map(h => h.v), .75), hist } : null;
    let B = null; try { const mp = window.PL && PL.marketPrice ? PL.marketPrice(n) : null; if (mp && mp.price != null) B = { v: mp.price, slot: mp.typ }; } catch (err) { B = null; }
    if (!A && !B) return { n, k, none: true };
    const mid = A && B ? (A.mid + B.v) / 2 : A ? A.mid : B.v;
    const pts = [A && A.lo, A && A.hi, B && B.v].filter(x => x != null); const lo = Math.min(...pts, mid), hi = Math.max(...pts, mid);
    const pos = r[1];
    return { n, k, pos, A, B, v: mid, lo, hi, ovr: rankOf(mid), ovrHi: rankOf(hi), ovrLo: rankOf(lo), pr: rankOf(mid, pos), prHi: rankOf(hi, pos), prLo: rankOf(lo, pos) };
  }
  function flag(n) {
    const R = window.ROLES; const o = R && R.prospects[n]; const pos = (ROOKIES.find(x => x[0] === n) || [])[1];
    const und = why => ({ k: 'und', why });
    if (!['WR', 'RB'].includes(pos)) return und('no role twins for ' + (pos || 'this position') + ' yet');
    if (!o || !o.twins_slot || o.twins_slot.length < 4 || !o.slot) return und('fewer than 4 same-type twins in his draft range');
    const line = ((MODEL.meta || {}).start || {})[pos]; if (line == null) return und('no starter line');
    const tw = o.twins_slot, hit = tw.filter(t => t[5] != null && t[5] >= line).length, rt = 100 * hit / tw.length;
    const band = (((window.PROSP || {}).bands || {})[pos] || []).find(b => o.slot >= b.lo && o.slot <= b.hi);
    if (!band || band.starter3 == null) return und('no draft-range base rate');
    const d = rt - band.starter3, k = d >= FLAG_PTS ? 'like' : d <= -FLAG_PTS ? 'dislike' : 'und';
    return { k, rt: Math.round(rt), base: band.starter3, d: Math.round(d), hit, n: tw.length, line, band: band.band || `picks ${band.lo}-${band.hi}`,
      why: `${hit} of ${tw.length} same-type twins drafted in his range became weekly starters (${Math.round(rt)}%) vs ${band.starter3}% of all ${pos}s drafted at picks ${band.lo}–${band.hi >= 260 ? band.lo + '+' : band.hi}` };
  }
  const FL = { like: ['Model likes', '#3ddc97'], dislike: ['Model dislikes', '#ff6b6b'], und: ['Undetermined', 'var(--mute)'] };
  const flagPill = (n, short) => { const f = flag(n); const [l, c] = FL[f.k]; return `<span class="rl-pill" style="border-color:${c};color:${c}" title="${e(f.why + '. Not proven: the twins did not beat draft slot in testing; never used in any value.')}">${short && f.k === 'und' ? '–' : l}</span>`; };
  function cardBox(n) {
    const x = est(n); if (!x) return '';
    if (x.out) return `<div class="pf-snap"><h3>📍 Projected dynasty spot</h3><p class="note" style="margin:0">Only the top ${TOP} prospects by consensus get a projected spot; he is rookie #${x.k}.</p></div>`;
    if (x.listed) return `<div class="pf-snap"><h3>📍 Dynasty spot</h3><p class="note" style="margin:0">The value sources list him now, so the rankings use his real market value.</p></div>`;
    if (x.none) return '';
    const f = flag(n);
    const hist = x.A ? x.A.hist.map(h => `${h.y}: ${e(h.name)} (${h.pos}, #${Math.round(h.ecr)} overall → ${f1(h.v)} today)`).join(' · ') : '';
    return `<div class="pf-snap"><h3>📍 Projected dynasty spot ${DHQ.tag('assumption', 'An estimate until the value sources list him after the NFL draft')}</h3>
      <div class="pf-kv"><span>Expected range</span><b>${x.pos}${x.prHi}–${x.pos}${x.prLo} · #${x.ovrHi}–#${x.ovrLo} overall</b></div>
      <div class="pf-kv"><span>Rankings use</span><b>${x.pos}${x.pr} · #${x.ovr} overall · value ${f1(x.v)}</b></div>
      <div class="pf-kv"><span>Model</span><b>${flagPill(n)} <span class="note">${e(f.why)}${f.k === 'und' ? '' : ' · not proven'}</span></b></div>
      <details class="pf-more"><summary class="note" style="cursor:pointer">How this is estimated</summary><p class="note">Consensus rookie #${x.k}. ${x.A ? `<b>History</b> (median ${f1(x.A.mid)}, middle half ${f1(x.A.lo)}–${f1(x.A.hi)}): the #${x.k} rookie of each class in his first FantasyPros dynasty ranking after the NFL draft, valued as that overall rank is worth today: ${hist}.` : 'History: fewer than 4 classes.'} ${x.B ? `<b>Market</b>: ${f1(x.B.v)}, today's price of pick ${e(x.B.slot)}, where he usually goes.` : ''} Value = the average of the two (equal weights: an assumption, there is no history of rookie-pick prices to test which predicts better). Past rookie order is after their NFL draft, his is before it: draft capital will reshuffle some of this class. Updates automatically once he has an NFL team and the sources list him. Shown in the rankings only, never in team values (your pick already carries that value).</p></details></div>`;
  }
  function rows(C) {
    return ROOKIES.map(r => est(r[0])).filter(x => x && !x.out && !x.listed && !x.none).map(x => {
      const a = window.DPK && DPK.age ? DPK.age(x.n) : null; const f = flag(x.n);
      return { id: 'pro:' + x.n, pro: x.n, name: x.n, pos: x.pos, team: 'TBD', age: a ? (a.now != null ? +(+a.now).toFixed(1) : a.reportedAge != null ? +(+a.reportedAge).toFixed(1) : null) : null, mv: x.v, val: x.v, ecr: x.ovr, ep: x.pr, ktc: 999, ros: 999, t4: null, sp: null,
        adj: 0, call: f.k, why: f.why, owner: '2027 draft', _cls: 'pro-row', est: x };
    });
  }
  window.PRANK = { est, flag, flagPill, cardBox, rows, TOP, _valueAtRank: valueAtRank, _order: order };
  try { const st = document.createElement('style'); st.textContent = 'tr.pro-row td{background:rgba(90,169,255,.06)}tr.pro-row td:first-child{box-shadow:inset 3px 0 0 var(--acc2,#5aa9ff)}.pr-tog{display:inline-flex;border:1px solid var(--line);border-radius:999px;overflow:hidden}.pr-tog button{background:none;border:0;color:var(--mute);font:700 13px Inter,system-ui;padding:7px 12px;cursor:pointer;min-height:36px}.pr-tog button.on{background:var(--acc);color:#0d1117}'; document.head.appendChild(st); } catch (err) { }
})();

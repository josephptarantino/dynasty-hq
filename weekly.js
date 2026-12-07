/* Dynasty Weekly tab (Dec 3, 2026): Matchup (scoreboard, my lineup | opponent lineup, up to three lineup alerts, Win / Tank goal),
   Scoreboard (every matchup, standings, race for the 1.01), Week by week (history). Data: weekdata.js (window.WEEK) and status.js
   (window.SRCSTAT), rebuilt every morning from Sleeper (read-only). Loaded after hq2.js; registers views through window.HQ2V.
   WEEKLY advice answers "who helps this week?" only. It reads no dynasty value and writes none: a bye, a bad matchup or an injury
   here never changes a player's long-term value or a roster call on the other tabs.
   Estimate for a player this week = whichever of (Sleeper projection in this league's scoring, his season average) the rolling test
   in WEEK.eval picked for his position. Projections shown for games that already started are only the ones SAVED before kickoff
   (WEEK.saved); nothing is rebuilt afterwards. The TANK lineup is a rule of thumb (heuristic pill): it never benches a clear starter.
   Lineup lock: a player whose game has kicked off cannot be moved, so suggestions leave him where he is. */
(function () {
  const WK = window.WEEK;
  const X = window.WKX = { wk: null, sbWk: null, mid: null, open: {}, d: {}, now: () => Date.now() };
  const CLOSE_POS = 3, CLOSE_FLEX = 5;                       /* tank: how close (points) two players must be to call it a close call */
  const STUD_N = { QB: 12, RB: 24, WR: 24, TE: 12 };         /* tank: "clear starter" = top-N at his position this week among rostered players */
  const NOGO = ['Out', 'IR', 'PUP', 'Doubtful', 'Sus', 'NA', 'COV', 'DNR'];
  const FLEXOK = { FLEX: ['RB', 'WR', 'TE'], WRRB_FLEX: ['RB', 'WR'], REC_FLEX: ['WR', 'TE'], SUPER_FLEX: ['QB', 'RB', 'WR', 'TE'] };
  const f1 = x => (x == null || isNaN(x)) ? '–' : (+x).toFixed(1);
  const sg = x => { const r = Math.round(x * 10) / 10 || 0; return (r > 0 ? '+' : '') + r.toFixed(1); };
  const N = id => (WK.nm[id] || (window.DATA && DATA.players[id] && [DATA.players[id][0], DATA.players[id][1], '']) || [String(id), '?', '']);
  const posOf = id => N(id)[1];
  const link = id => (window.DATA && DATA.players[id]) ? `<a href="#" class="pl" data-pid="${esc(id)}">${esc(N(id)[0])}</a>` : esc(N(id)[0]);
  const tn = (C, rid) => esc((C.byRid[rid] || {}).name || ('Team ' + rid));
  const pt = p => `<span class="pos" style="background:var(--${p},#999)">${esc(p)}</span>`;
  const slotName = s => s === 'FLEX' ? 'FLEX' : s === 'SUPER_FLEX' ? 'SFLX' : s.replace('_FLEX', '');
  const use = pos => ((WK.eval[pos] || {}).use) || 'avg';
  const heur = t => (window.DHQ && DHQ.heurPill) ? DHQ.heurPill(t) : '<span class="pill heur">heuristic</span>';
  const mode = () => S.wkMode === 'tank' ? 'tank' : 'win';
  const fmt = ms => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

  /* ----- NFL game of a player in a week, and where it stands NOW: pre | started (kicked off after the last sync) | live (in progress at the last sync) | final | bye ----- */
  function game(id, w) { const g = (WK.games[w] || {})[N(id)[2]]; return g ? { opp: g[0], ha: g[1], kick: g[2], st: g[3] } : null; }
  function kickMs(g) { if (!g || !g.kick) return null; return g.kick.includes('T') ? Date.parse(g.kick) : Date.parse(g.kick + 'T17:00:00Z'); }   /* date only: noon ET, shown as "time not known" */
  function gstate(id, w) {
    if (!WK.games[w]) return +w <= WK.scored ? 'final' : 'unknown';
    const g = game(id, w); if (!g) return N(id)[2] ? 'bye' : 'none';
    if (g.st === 'complete' || +w <= WK.scored) return 'final'; if (g.st === 'in_game') return 'live';
    const k = kickMs(g); return k != null && X.now() >= k ? 'started' : 'pre';
  }
  const locked = (id, w) => ['final', 'live', 'started'].includes(gstate(id, w));
  function kickLabel(id, w) {
    const s = gstate(id, w), g = game(id, w);
    if (s === 'bye') return 'BYE'; if (s === 'none' || s === 'unknown') return ''; const vs = (g.ha === '@' ? '@ ' : 'vs ') + g.opp;
    if (s === 'final') return vs + ' · Final'; if (s === 'live') return vs + ' · in progress at last sync'; if (s === 'started') return vs + ' · started (score not synced yet)';
    return vs + ' · ' + (g.kick.includes('T') ? new Date(kickMs(g)).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : g.kick.slice(5) + ' (time not known)');
  }

  /* ----- estimate for one player in one week: {v, src, opp, inj, proj, avg, gp} ; v = null when he has no game or no number ----- */
  function est(id, w) {
    const r = (WK.est[w] || {})[id]; if (!r) return { v: null, src: '', opp: '', inj: '' };
    const [proj, avg, gp, opp, inj] = r; let v = null, src = '';
    if (opp && opp !== 'BYE' && proj != null) {
      if (use(posOf(id)) === 'proj' || gp < 3 || avg == null) { v = proj; src = 'proj'; } else { v = avg; src = 'avg'; }
    }
    return { v, src, opp, inj, proj, avg, gp };
  }
  const savedProj = (id, w) => { const s = (WK.saved[w] || {})[id]; return s ? s[0] : null; };
  const rowOf = (rid, w) => (WK.weeks[w] || []).find(r => r[0] == rid);
  function actual(rid, id, w) { const r = rowOf(rid, w); if (!r) return null; const i = r[3].indexOf(id); return i >= 0 ? (r[4][i] ?? null) : (id in r[5] ? r[5][id] : null); }
  /* one cell of the lineup tables: what is known about this player in this week, right now.
     proj = the projection to SHOW (live estimate before kickoff; afterwards only the one saved before kickoff, else null)
     pts  = actual points when his game is final or was in progress at the last sync
     fin  = his contribution to the projected final: actual once known, never actual + a full-game projection */
  function cell(rid, id, w) {
    const s = gstate(id, w), e = est(id, w), a = actual(rid, id, w), sv = savedProj(id, w);
    const o = { id, pos: posOf(id), st: s, inj: e.inj || '', proj: null, pts: null, fin: 0, left: false, note: '' };
    if (s === 'final') { o.pts = a; o.proj = sv; o.fin = a || 0; }
    else if (s === 'live') { o.pts = a; o.proj = sv; o.fin = a || 0; o.left = true; o.note = 'in progress at the last sync: points so far only'; }
    else if (s === 'started') { o.proj = sv != null ? sv : e.v; o.fin = o.proj || 0; o.left = true; o.note = 'kicked off after the last sync: pre-game number'; }
    else if (s === 'pre') { o.proj = e.v; o.fin = e.v || 0; o.left = true; }
    return o;
  }
  const roster = rid => (S.rosters || []).find(r => r.rid == rid) || { players: [] };
  /* who may be newly started: on the active roster (not IR, not taxi), game not kicked off, has a number, and is not ruled out */
  function eligible(rid, w) {
    const r = roster(rid), off = new Set([...(r.reserve || []), ...(r.taxi || [])]);
    return (r.players || []).filter(id => !off.has(id) && !locked(id, w)).map(id => ({ id, pos: posOf(id), ...est(id, w) })).filter(p => p.v != null && !NOGO.includes(p.inj));
  }
  function whyOut(rid, id, w) {
    const r = roster(rid), e = est(id, w);
    if ((r.reserve || []).includes(id)) return 'on IR'; if ((r.taxi || []).includes(id)) return 'taxi squad';
    if (e.opp === 'BYE' || gstate(id, w) === 'bye') return 'bye week'; if (NOGO.includes(e.inj)) return e.inj; if (e.v == null && !locked(id, w)) return 'no game / not expected to play'; return '';
  }
  /* submitted starters whose game has kicked off: they stay exactly where they are */
  function fixedSlots(rid, w) {
    const r = rowOf(rid, w), st = r ? r[3] : [], fx = {};
    WK.slots.forEach((s, i) => { const id = st[i]; if (id && id !== '0' && locked(id, w)) { const c = cell(rid, id, w); fx[i] = { id, pos: c.pos, ...est(id, w), v: c.fin, locked: true }; } });
    return fx;
  }
  /* fill the open spots: fixed positions first, then flex (best remaining) */
  function fill(pool, slots, pick, fx) {
    fx = fx || {}; const used = new Set(Object.values(fx).map(p => p.id)), out = slots.map((s, i) => ({ slot: s, p: fx[i] || null, locked: !!fx[i] }));
    const order = [...out.keys()].filter(i => !fx[i]).sort((a, b) => (FLEXOK[slots[a]] ? 1 : 0) - (FLEXOK[slots[b]] ? 1 : 0));
    order.forEach(i => { const ok = FLEXOK[slots[i]] || [slots[i]]; const c = pool.filter(p => !used.has(p.id) && ok.includes(p.pos)); const p = pick(c, slots[i]); if (p) { used.add(p.id); out[i].p = p; } });
    return out;
  }
  const top = c => c.slice().sort((a, b) => b.v - a.v)[0] || null;
  function freeAgents(w, pos) { return (((WK.fa[w] || {})[pos]) || []).filter(id => !locked(id, w)).map(id => ({ id, pos, fa: true, ...est(id, w) })).filter(p => p.v != null && !NOGO.includes(p.inj)); }
  /* league-wide position ranks this week among rostered players (for "clear starter") */
  function studs(w) {
    const by = {}; (S.rosters || []).forEach(r => (r.players || []).forEach(id => { const e = est(id, w), p = posOf(id); if (e.v != null && STUD_N[p]) (by[p] = by[p] || []).push([e.v, id]); }));
    const s = new Set(); Object.keys(by).forEach(p => by[p].sort((a, b) => b[0] - a[0]).slice(0, STUD_N[p]).forEach(x => s.add(x[1]))); return s;
  }
  function winLineup(rid, w, stream) {
    const fx = fixedSlots(rid, w), pool = eligible(rid, w).concat(stream ? freeAgents(w, 'K').concat(freeAgents(w, 'DEF')) : []);
    const L = fill(pool, WK.slots, c => top(c), fx);
    L.forEach(x => { if (x.p) x.why = x.locked ? 'locked: his game has started' : x.p.fa ? 'best available: free agent, needs an add' : 'highest estimate'; });
    return L;
  }
  /* TANK (rule of thumb): start from the best lineup. Clear starters stay. At every other spot start the LOWEST healthy option that is a
     close call (within 3 points at QB/RB/WR/TE, 5 at flex). Kicker and defense: your own if it plays; if it does not (bye), the lowest free agent with a game. */
  function tankLineup(rid, w) {
    const pool = eligible(rid, w), st = studs(w), L = winLineup(rid, w, false).map(x => ({ ...x }));
    const used = () => new Set(L.filter(x => x.p).map(x => x.p.id));
    const order = [...L.keys()].sort((a, b) => (FLEXOK[L[a].slot] ? 1 : 0) - (FLEXOK[L[b].slot] ? 1 : 0));
    order.forEach(i => { const x = L[i], s = x.slot; if (!x.p || x.locked) return;
      if (s === 'K' || s === 'DEF') return;
      if (st.has(x.p.id)) { x.why = 'clear starter: always starts'; return; }
      const m = FLEXOK[s] ? CLOSE_FLEX : CLOSE_POS, ok = FLEXOK[s] || [s], u = used();
      const c = pool.filter(p => !u.has(p.id) && ok.includes(p.pos) && !st.has(p.id) && p.v < x.p.v && p.v >= x.p.v - m).sort((a, b) => a.v - b.v)[0];
      if (c) { x.was = x.p; x.p = c; x.why = `close call: ${N(x.was.id)[0]} is only ${f1(x.was.v - c.v)} higher`; } else x.why = 'no close call on the bench';
    });
    L.forEach(x => { if ((x.slot !== 'K' && x.slot !== 'DEF') || x.locked) return;
      const mine = pool.filter(p => p.pos === x.slot).sort((a, b) => a.v - b.v), fas = freeAgents(w, x.slot).sort((a, b) => a.v - b.v), what = x.slot === 'DEF' ? 'defense' : 'kicker';
      x.was = x.p;
      if (mine[0]) { x.p = mine[0]; x.why = `your own ${what} plays, so it starts` + (fas[0] && fas[0].v < mine[0].v ? ` (lowest free agent: ${N(fas[0].id)[0]} ${f1(fas[0].v)})` : ''); }
      else if (fas[0]) { x.p = fas[0]; x.why = `yours has no game: lowest free-agent ${what} with a game, needs an add`; }
      else { x.p = null; x.why = 'no ' + what + ' with a game'; }
    });
    return L;
  }
  const total = L => L.reduce((s, x) => s + (x.p ? x.p.v : 0), 0);
  /* a team's lineup AS SUBMITTED in Sleeper at the last sync */
  function setLineup(rid, w) {
    const row = rowOf(rid, w); const st = (row ? row[3] : []);
    return WK.slots.map((s, i) => { const id = st[i]; if (!id || id === '0') return { slot: s, p: null, prob: 'empty spot' };
      const c = cell(rid, id, w), e = est(id, w); let prob = '';
      if (c.st === 'bye') prob = 'bye week'; else if (c.st === 'pre' && NOGO.includes(e.inj)) prob = e.inj; else if (c.st === 'pre' && e.v == null) prob = whyOut(rid, id, w) || 'not expected to play';
      return { slot: s, p: { id, pos: c.pos, ...e, v: c.fin, c }, prob, locked: locked(id, w) }; });
  }
  function benchOf(rid, w) { const row = rowOf(rid, w); const ids = row ? Object.keys(row[5]) : []; return ids.map(id => ({ id, c: cell(rid, id, w), out: whyOut(rid, id, w) })).sort((a, b) => ((b.c.pts ?? b.c.proj) ?? -1) - ((a.c.pts ?? a.c.proj) ?? -1)); }
  function oppOf(rid, w) { const rows = WK.weeks[w] || [], me = rows.find(r => r[0] == rid); if (!me || me[1] == null) return null; const o = rows.find(r => r[1] === me[1] && r[0] != rid); return o ? o[0] : null; }
  const played = w => (WK.weeks[w] || []).some(r => r[2] > 0);

  /* ----- up to three lineup alerts for my team: submitted lineup vs the suggested one (Win or Tank), never touching locked players ----- */
  function alerts(rid, w) {
    if (!WK.est[w]) return { list: [], more: 0, lockedN: 0, same: false };
    const sub = setLineup(rid, w), sug = mode() === 'tank' ? tankLineup(rid, w) : winLineup(rid, w, true);
    const subIds = new Set(sub.filter(x => x.p).map(x => x.p.id)), sugIds = new Set(sug.filter(x => x.p).map(x => x.p.id));
    const stSet = studs(w); const outs = sub.map((x, i) => ({ ...x, i })).filter(x => !x.locked && (!x.p || !sugIds.has(x.p.id))), list = [];
    sug.forEach((x, i) => { if (!x.p || x.locked || subIds.has(x.p.id)) return;
      const ok = FLEXOK[x.slot] || [x.slot]; let k = outs.findIndex(o => o.p && o.p.pos === x.p.pos && (o.slot === x.slot || o.i === i)); if (k < 0) k = outs.findIndex(o => o.p && o.p.pos === x.p.pos); if (k < 0) k = outs.findIndex(o => o.i === i); if (k < 0) k = outs.findIndex(o => !o.p || ok.includes(o.p.pos) || o.slot === x.slot); if (k < 0) return;
      const o = outs.splice(k, 1)[0], ov = o.p && !o.prob ? o.p.v : 0, gain = x.p.v - ov;
      list.push({ slot: x.slot, inP: x.p, outP: o.p, prob: o.prob, gain, why: o.prob ? `${o.p ? N(o.p.id)[0] : 'this spot'}: ${o.prob}` + (x.p.fa && mode() === 'tank' ? '; lowest one you can add' : '') : mode() === 'tank' ? (stSet.has(x.p.id) ? `clear starter, must start (${f1(x.p.v)} vs ${f1(ov)})` : `lower option the tank rules allow (${f1(x.p.v)} vs ${f1(ov)})`) : `${f1(x.p.v)} vs ${f1(ov)}` }); });
    outs.filter(o => o.prob).forEach(o => list.push({ slot: o.slot, inP: null, outP: o.p, prob: o.prob, gain: 0, why: 'nobody eligible to replace him' }));
    list.sort((a, b) => (b.prob ? 1 : 0) - (a.prob ? 1 : 0) || Math.abs(b.gain) - Math.abs(a.gain));
    const keep = mode() === 'win' ? list.filter(a => a.prob || a.gain >= 0.5) : list;
    return { list: keep.slice(0, 3), more: Math.max(0, keep.length - 3), lockedN: sub.filter(x => x.locked).length, same: !keep.length };
  }

  /* ----- source status (status.js): checked vs worked vs changed, kept apart ----- */
  function srcState(s) { const g = s.good ? Date.parse(s.good) : null; if (!s.ok) return 'failed'; if (g == null) return 'unknown'; return (X.now() - g) / 36e5 > s.staleH ? 'stale' : 'ok'; }
  const when = t => !t ? 'not recorded' : /T/.test(t) ? fmt(Date.parse(/Z$|[+-]\d\d:\d\d$/.test(t) ? t : t)) : t;
  const badge = st => `<span class="wk-b wk-${st}">${st === 'ok' ? 'OK' : st === 'stale' ? 'STALE' : st === 'failed' ? 'LAST TRY FAILED' : 'NOT RECORDED'}</span>`;
  function statusLine() {
    const SS = (window.SRCSTAT || {}).sources || [], g = k => SS.find(s => s.key === k), l = g('league'), p = g('pd');
    const one = (lbl, s) => s ? `${lbl}: ${badge(srcState(s))} last worked ${esc(when(s.good))}` : `${lbl}: ${badge('unknown')}`;
    return `<div class="note wk-src">${one('League data', l)} · ${one('Potential Dynasty', p)}</div>`;
  }
  function statusCard() {
    const SS = (window.SRCSTAT || {}).sources || [];
    if (!SS.length) return `<p class="note">Source status has not been recorded yet.</p>`;
    const devOld = window.LEAGUE && S.leagueTs && S.leagueTs < LEAGUE.ts;
    return `<p class="note">Three different times per source. <b>Last worked</b> = the age of what this page shows. <b>Last checked</b> = the last try (a failed try keeps the last good data). <b>Source changed</b> = when the source's own data last moved. Updates run on this Mac at the times shown, when the Claude app is open; nothing here is live during games.</p>
    <div class="tw"><table><thead><tr><th>Source</th><th>State</th><th>Last worked</th><th>Last checked</th><th>Source changed</th><th>Runs</th></tr></thead><tbody>${SS.map(s => `<tr><td>${esc(s.name)}</td><td>${badge(srcState(s))}</td><td>${esc(when(s.good))}</td><td>${esc(when(s.checked))}</td><td>${esc(when(s.changed))}<div class="note">${esc(s.what || '')}</div></td><td class="note">${esc(s.schedule || '')}${s.note ? '<div style="color:var(--warn)">' + esc(s.note) + '</div>' : ''}</td></tr>`).join('')}</tbody></table></div>
    <p class="note">This screen is using league data from ${S.leagueTs ? esc(fmt(S.leagueTs)) : 'nowhere yet'}${devOld ? ' <b style="color:var(--warn)">(older than the newest file: reload the page)</b>' : ' (the newest file)'}; weekly data from ${esc(fmt(WK.ts))}.</p>`;
  }

  /* ---------- MATCHUP ---------- */
  const badges = c => `${c.inj ? `<span class="flag">${esc(c.inj)}</span>` : ''}${c.st === 'bye' ? '<span class="flag">BYE</span>' : ''}`;
  function sideTable(C, rid, w, L, title, sub) {
    const tp = L.reduce((s, x) => s + (x.p ? x.p.c.fin : 0), 0), ta = L.some(x => x.p && x.p.c.pts != null) ? L.reduce((s, x) => s + (x.p && x.p.c.pts != null ? x.p.c.pts : 0), 0) : null;
    const tr = (slot, c, prob) => `<tr><td class="note">${esc(slot)}</td><td>${pt(c.pos)} ${link(c.id)}${badges(c)}${prob && c.st !== 'bye' && prob !== c.inj ? `<span class="flag">${esc(prob)}</span>` : ''}<div class="note wk-k">${esc(kickLabel(c.id, w))}</div></td><td class="n" title="${c.st === 'pre' ? 'estimate for this week' : 'saved before kickoff'}">${f1(c.proj)}</td><td class="n"><b>${f1(c.pts)}</b></td></tr>`;
    const bench = benchOf(rid, w);
    return `<div><div class="wk-th"><b>${title}</b> <span class="note">${sub}</span></div>
      <div class="tw"><table class="wk-lt"><thead><tr><th></th><th>Player</th><th class="n">Proj</th><th class="n">Pts</th></tr></thead><tbody>${L.map(x => x.p ? tr(slotName(x.slot), x.p.c, x.prob) : `<tr><td class="note">${esc(slotName(x.slot))}</td><td colspan="3"><span class="flag" style="margin:0">empty spot</span></td></tr>`).join('')}
      <tr><td></td><td><b>Total</b></td><td class="n"><b>${f1(tp)}</b></td><td class="n"><b>${f1(ta)}</b></td></tr></tbody></table></div>
      <details data-wkd="bench${rid}" ${X.d['bench' + rid] ? 'open' : ''}><summary class="note" style="cursor:pointer">Bench (${bench.length})</summary><div class="tw"><table class="wk-lt"><tbody>${bench.map(b => `<tr><td class="note">BN</td><td>${pt(b.c.pos)} ${link(b.id)}${badges(b.c)}<div class="note wk-k">${esc(b.out && b.out !== 'bye week' ? b.out : kickLabel(b.id, w))}</div></td><td class="n">${f1(b.c.proj)}</td><td class="n"><b>${f1(b.c.pts)}</b></td></tr>`).join('')}</tbody></table></div></details></div>`;
  }
  function vWeek(C) {
    if (!WK) return `<div class="card"><h3>Weekly</h3><p class="note">Weekly data has not loaded.</p></div>`;
    const me = C.byRid[S.meRid], ws = Object.keys(WK.weeks).map(Number).sort((a, b) => a - b);
    const w = ws.includes(X.wk) ? X.wk : (ws.includes(WK.week) ? WK.week : ws[ws.length - 1]); X.wk = w;
    const rows = WK.weeks[w] || [], mids = [...new Set(rows.map(r => r[1]).filter(m => m != null))].filter(m => rows.filter(r => r[1] === m).length === 2);
    const myRow = rows.find(r => r[0] == me.rid), myMid = myRow ? myRow[1] : null;
    const mid = mids.includes(X.mid) ? X.mid : (mids.includes(myMid) ? myMid : mids[0]);
    if (mid == null) return `<div class="card"><h3>Week ${w}</h3><p class="note">No matchups for this week.</p></div>`;
    let [a, b] = rows.filter(r => r[1] === mid).map(r => r[0]); if (b == me.rid) [a, b] = [b, a];
    const mine = a == me.rid, hasEst = !!WK.est[w], md = mode();
    const LA = setLineup(a, w), LB = setLineup(b, w);
    const fin = L => L.reduce((s, x) => s + (x.p ? x.p.c.fin : 0), 0), act = (rid) => (rowOf(rid, w) || [])[2] || 0, leftN = L => L.filter(x => x.p && x.p.c.left).length;
    const anyPts = played(w), done = w <= WK.scored, allPre = !anyPts && !done;
    const liveN = LA.concat(LB).filter(x => x.p && x.p.c.st === 'live').length, startN = LA.concat(LB).filter(x => x.p && x.p.c.st === 'started').length;
    const tile = (rid, L, lead) => `<div class="wk-tile ${lead ? 'wk-lead' : ''}"><div class="l">${tn(C, rid)}${rid == me.rid ? ' <span class="pill">you</span>' : ''}</div><div class="v">${done || anyPts ? f1(act(rid)) : '–'}</div>
      <div class="s">${done ? 'final' : hasEst ? `projected final <b>${f1(fin(L))}</b> · ${leftN(L)} not final yet` : 'no projections yet'}</div></div>`;
    const pa = done ? act(a) : fin(LA), pb = done ? act(b) : fin(LB);
    const AL = mine && hasEst && !done ? alerts(a, w) : null;
    const sugL = mine && hasEst && !done ? (md === 'tank' ? tankLineup(a, w) : winLineup(a, w, true)) : null;
    const defs = sugL ? eligible(a, w).filter(p => p.pos === 'DEF').concat(freeAgents(w, 'DEF')).sort((x, y) => md === 'tank' ? x.v - y.v : y.v - x.v) : [];
    const ks = sugL ? eligible(a, w).filter(p => p.pos === 'K').concat(freeAgents(w, 'K')).sort((x, y) => md === 'tank' ? x.v - y.v : y.v - x.v) : [];
    const strm = (list, what) => `<div class="tw"><table><thead><tr><th>${what}</th><th>Opp</th><th class="n">Est.</th><th class="n">Season avg</th><th></th></tr></thead><tbody>${list.slice(0, 8).map((p, i) => `<tr class="${p.fa ? '' : 'me'}"><td>${i === 0 ? '<b>' : ''}${esc(N(p.id)[0])}${i === 0 ? '</b>' : ''}</td><td class="note">${esc(p.opp)}</td><td class="n">${f1(p.v)}</td><td class="n">${f1(p.avg)}</td><td class="note">${p.fa ? 'free agent' : 'on your roster'}</td></tr>`).join('') || `<tr><td colspan="5" class="note">None with a game that has not started.</td></tr>`}</tbody></table></div>`;
    const det = (k, title, body) => `<details data-wkd="${k}" ${X.d[k] ? 'open' : ''}><summary><b>${title}</b></summary><div class="wk-db">${body}</div></details>`;
    const alertHtml = !AL ? '' : `<div class="card wk-al"><div class="row" style="margin-bottom:6px"><h3 style="margin:0">Lineup alerts</h3><span class="note">goal:</span><button class="chip ${md === 'win' ? 'on' : ''}" data-wkmode="win">🏆 Win</button><button class="chip ${md === 'tank' ? 'on' : ''}" data-wkmode="tank">🪂 Tank (legal)</button>${md === 'tank' ? heur('Tank lineup: clear starter = top 12 QB/TE or top 24 RB/WR this week among rostered players; close call = within 3 points (5 at flex). Not backtested.') : ''}</div>
      ${AL.same ? `<div class="wk-a ok">✓ Your submitted lineup already matches the ${md === 'tank' ? 'legal tank' : 'best'} lineup${AL.lockedN ? ` (${AL.lockedN} spot${AL.lockedN > 1 ? 's' : ''} locked)` : ''}.</div>` : AL.list.map(x => `<div class="wk-a ${x.prob ? 'bad' : ''}"><b>${esc(slotName(x.slot))}:</b> ${x.inP ? `start <b>${esc(N(x.inP.id)[0])}</b>${x.inP.fa ? ' <span class="pill">free agent: add needed</span>' : ''}${x.outP ? ` instead of ${esc(N(x.outP.id)[0])}` : ''}` : `<b>${x.outP ? esc(N(x.outP.id)[0]) : 'empty'}</b> cannot score`} <span class="note">${md === 'win' && x.inP ? '(' + sg(x.gain) + ') ' : ''}${esc(x.why || '')}</span></div>`).join('')}
      ${AL.more ? `<div class="note">+${AL.more} more in the full suggested lineup under Details.</div>` : ''}${AL.lockedN && !AL.same ? `<div class="note">${AL.lockedN} spot${AL.lockedN > 1 ? 's are' : ' is'} locked (game started) and left alone.</div>` : ''}
      <div class="note">Suggestions only: nothing here changes Sleeper. Set the lineup in the Sleeper app.</div></div>`;
    return `<div class="wkx">
    <div class="card">
      <div class="wk-nav"><button class="g" data-wknav="-1" ${ws.indexOf(w) <= 0 ? 'disabled' : ''} aria-label="Previous week">◀</button><h3 style="margin:0">Week ${w}${w === WK.week ? ' · this week' : w > WK.regEnd ? ' · playoffs' : ''}</h3><button class="g" data-wknav="1" ${ws.indexOf(w) >= ws.length - 1 ? 'disabled' : ''} aria-label="Next week">▶</button>
        <select id="wk-mid" aria-label="Matchup">${mids.map(m => { const [x, y] = rows.filter(r => r[1] === m).map(r => r[0]); return `<option value="${m}" ${m === mid ? 'selected' : ''}>${m === myMid ? '★ ' : ''}${tn(C, x)} vs ${tn(C, y)}</option>`; }).join('')}</select></div>
      <div class="wk-sb">${tile(a, LA, pa > pb)}<div class="wk-vs">vs</div>${tile(b, LB, pb > pa)}</div>
      <div class="note">${done ? 'Final score.' : allPre ? (hasEst ? 'Not started. Scores are projections for the lineups submitted in Sleeper.' : 'Not started.') : 'Scores as of the last sync, not live.'}${liveN ? ` ${liveN} starter${liveN > 1 ? 's were' : ' was'} mid-game at the last sync: points so far only, no added projection.` : ''}${startN ? ` ${startN} starter${startN > 1 ? 's have' : ' has'} kicked off since the last sync: pre-game number shown until the next sync.` : ''}</div>
      ${statusLine()}
    </div>
    ${alertHtml}
    <div class="card"><div class="wk-2">${sideTable(C, a, w, LA, tn(C, a), 'submitted in Sleeper')}${sideTable(C, b, w, LB, tn(C, b), 'submitted in Sleeper')}</div>
      <div class="note">Proj = ${done || !hasEst ? 'the number saved before kickoff, where one was saved (saving began week 13); never rebuilt afterwards' : 'this week\'s estimate; after kickoff, the number saved before the game'}. Pts = actual. ${(WK.recon || []).some(r => r[0] === w) ? '<b style="color:var(--warn)">A team score this week differs from its players\' points (commissioner adjustment).</b>' : ''}</div></div>
    <div class="card"><h3>Details</h3>
      ${sugL ? det('sug', `Full suggested ${md === 'tank' ? 'tank' : 'win'} lineup (not submitted)`, `<div class="tw"><table><thead><tr><th>Spot</th><th>Player</th><th class="n">Est.</th><th>Why</th></tr></thead><tbody>${sugL.map(x => x.p ? `<tr class="${x.was && x.was.id !== x.p.id ? 'wk-ch' : ''}"><td>${esc(slotName(x.slot))}</td><td>${pt(x.p.pos)} ${link(x.p.id)}${x.p.fa ? ' <span class="pill">free agent</span>' : ''}${x.p.inj ? `<span class="flag">${esc(x.p.inj)}</span>` : ''}</td><td class="n">${f1(x.p.v)}</td><td class="note">${esc(x.why || '')}</td></tr>` : `<tr><td>${esc(slotName(x.slot))}</td><td colspan="3" class="note">${esc(x.why || 'nobody available')}</td></tr>`).join('')}<tr><td colspan="2"><b>Total</b></td><td class="n"><b>${f1(total(sugL))}</b></td><td class="note">submitted lineup: ${f1(fin(LA))}</td></tr></tbody></table></div>
        <p class="note">${md === 'tank' ? 'Tank keeps every spot filled with a healthy player who has a game and never sits a clear starter. It takes the lower option only on close calls (within 3 points, 5 at flex). Kicker and defense: yours if it plays; if yours is on bye, the lowest-scoring one you can add.' : 'Win is the highest total from healthy players whose game has not started; kicker and defense include free agents.'} Free-agent adds need a roster spot: you choose who to drop.</p>`) : ''}
      ${sugL ? det('def', `Defenses and kickers to stream (${md === 'tank' ? 'lowest' : 'highest'} first)`, strm(defs, 'Defense') + strm(ks, 'Kicker')) : ''}
      ${det('how', 'How the weekly numbers are made and tested', evalBody())}
      ${det('src', 'Data sources: last worked, last checked, last changed', statusCard())}
      ${det('dyn', 'Weekly advice vs dynasty value', `<p class="note">This tab answers one question: who helps this week. It uses this league's own scoring (${WK.slots.length} starters: ${esc(WK.slots.map(slotName).join(', '))}), its schedule and Sleeper's lineup lock. It reads no dynasty value and changes none: a bye, a bad matchup or a short injury here does not move a player's market value, your value, roster call or sell window on the other tabs.</p>`)}
    </div></div>`;
  }
  function evalBody() {
    const E = WK.eval, ew = WK.evalWeeks;
    return `<p class="note">Estimate per position: ${['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map(p => `${p} ${use(p) === 'proj' ? 'Sleeper projection' : 'season average'}`).join(' · ')}, re-scored with your league's rules. Tested on this season's finished weeks: for each player-week, which was closer to what he scored, Sleeper's projection or his own average before that week? Picked on weeks ${ew.dev[0]}-${ew.dev[1]}; had to win again on weeks ${ew.fin[0]}-${ew.fin[1]}, looked at once. A typical miss is 4 to 6 points per player, so a few points between two lineups is not a prediction. A win chance was tested on this league's finished games (pipeline/eval_dynasty_winchance.py)${window.WINCH ? ` (result: it ${WINCH.beats_coin_final ? 'beat' : 'did worse than'} a 50/50 coin on weeks ${WINCH.final_weeks.join('-')})` : ''}. Home shows how often favourites by a similar margin won this season (a base rate), not a model percentage. Caveat: for that test Sleeper's past projections were read today; we cannot prove they were not updated after kickoff, so they are never displayed as original forecasts.</p>
      <div class="tw"><table><thead><tr><th>Pos</th><th class="n">Avg miss, projection</th><th class="n">Avg miss, season average</th><th class="n">Player-weeks</th><th>Used</th></tr></thead><tbody>${['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map(p => { const e = E[p] || {}; return `<tr><td>${pt(p)}</td><td class="n">${f1(e.proj_fin)}</td><td class="n">${f1(e.avg_fin)}</td><td class="n">${e.n_fin ?? '–'}</td><td class="note"><b>${e.use === 'proj' ? 'Sleeper projection' : 'Season average'}</b>: ${esc(e.why || '')}</td></tr>`; }).join('')}</tbody></table></div>`;
  }
  function age() { const d = Math.floor((X.now() - WK.ts) / 864e5);
    return `<span class="note">Sleeper data read ${esc(fmt(WK.ts))}${d >= 2 ? ` · <b style="color:var(--warn)">${d} days old</b>: the morning sync has not run` : ''}. Refreshes every morning, not live.</span>`; }

  /* ---------- SCOREBOARD ---------- */
  function sideTotal(row, w) { return played(w) ? row[2] : null; }
  function vScore(C) {
    if (!WK) return ''; const ws = Object.keys(WK.weeks).map(Number).sort((a, b) => a - b); const w = ws.includes(X.sbWk) ? X.sbWk : (ws.includes(WK.week) ? WK.week : ws[ws.length - 1]); X.sbWk = w;
    const rows = WK.weeks[w] || [], by = {}; rows.forEach(r => { (by[r[1]] = by[r[1]] || []).push(r); });
    const pl = played(w), hasEst = !!WK.est[w];
    const side = r => { const L = hasEst && !pl ? setLineup(r[0], w) : null; return { rid: r[0], pts: pl ? r[2] : (L ? L.reduce((s, x) => s + (x.p ? x.p.c.fin : 0), 0) : null), row: r, L }; };
    const lineup = s => `<div class="tw"><table><tbody>${WK.slots.map((sl, i) => { const id = s.row[3][i]; const v = pl ? s.row[4][i] : (s.L && s.L[i].p ? s.L[i].p.c.fin : null); return `<tr><td class="note">${esc(slotName(sl))}</td><td>${id && id !== '0' ? pt(posOf(id)) + ' ' + link(id) : '<span class="note">empty</span>'}</td><td class="n">${f1(v)}</td></tr>`; }).join('')}</tbody></table></div>`;
    const games = Object.keys(by).filter(k => k !== 'null' && by[k].length === 2).map(k => by[k].map(side));
    const cards = games.map((g, i) => { const [a, b] = g, mine = a.rid == S.meRid || b.rid == S.meRid, k = w + ':' + i, lead = a.pts != null && b.pts != null ? (a.pts > b.pts ? 0 : b.pts > a.pts ? 1 : -1) : -1;
      return `<div class="card wk-g ${mine ? 'wk-me' : ''}"><div class="wk-gl" data-wkopen="${k}"><div class="${lead === 0 && pl ? 'wk-w' : ''}">${tn(C, a.rid)}<b>${f1(a.pts)}</b></div><div class="${lead === 1 && pl ? 'wk-w' : ''}">${tn(C, b.rid)}<b>${f1(b.pts)}</b></div><span class="note">${X.open[k] ? 'hide lineups ▲' : 'show lineups ▼'}</span></div>
        ${X.open[k] ? `<div class="wk-2"><div><div class="note"><b>${tn(C, a.rid)}</b></div>${lineup(a)}</div><div><div class="note"><b>${tn(C, b.rid)}</b></div>${lineup(b)}</div></div>` : ''}</div>`; }).join('');
    /* standings + race for the 1.01 (worst record picks first; ties broken by fewer points for: assumption) */
    const left = rid => { const o = []; for (let k = WK.scored + 1; k <= WK.regEnd; k++) { const op = oppOf(rid, k); if (op) o.push(`wk ${k} ${tn(C, op)}`); } return o.join(' · '); };
    const order = WK.stand.slice().sort((a, b) => (a.w + a.t / 2) - (b.w + b.t / 2) || a.pf - b.pf);
    const meS = WK.stand.find(s => s.rid == S.meRid), first = order[0];
    const gamesLeft = Math.max(0, WK.regEnd - WK.scored);
    /* worst record outright: losses still needed so that even winning the rest leaves you under the next-worst team's current wins */
    const nextW = order[1] ? order[1].w + order[1].t / 2 : null, need = meS && nextW != null ? (meS.w + meS.t / 2) + gamesLeft - nextW + 1 : null;
    const clinch = need == null ? '' : need <= 0 ? 'The worst record is already guaranteed outright.' : need <= gamesLeft ? `${need} more loss${need === 1 ? '' : 'es'} guarantee${need === 1 ? 's' : ''} the worst record outright, whatever the other teams do.` : 'It cannot be guaranteed by your results alone yet.';
    const race = order.map((s, i) => `<tr class="${s.rid == S.meRid ? 'me' : ''}"><td class="n">${i < 9 ? '1.0' + (i + 1) : '1.' + (i + 1)}</td><td>${window.HOME ? HOME.tlink(C, s.rid) : tn(C, s.rid)}</td><td class="n">${s.w}-${s.l}${s.t ? '-' + s.t : ''}</td><td class="n">${f1(s.pf)}</td><td class="n">${f1(s.pa)}</td><td class="n">${f1(s.mpf)}</td><td class="note">${left(s.rid)}</td></tr>`).join('');
    return `<div class="wkx"><div class="card"><h3>Scoreboard: week ${w}${w > WK.regEnd ? ' (playoffs / consolation)' : ''}</h3>
      <div class="row">${ws.map(k => `<button class="chip ${k === w ? 'on' : ''}" data-sbw="${k}">${k}</button>`).join('')}</div>
      <p class="note">${pl ? (w > WK.scored ? 'In progress or just finished: scores as of the last morning sync.' : 'Final.') : hasEst ? 'Not played yet: numbers are estimates for the lineups set in Sleeper now.' : 'Not played yet.'} ${age()}</p></div>
      ${cards || '<div class="card"><p class="note">No matchups for this week.</p></div>'}
      <div class="card"><h3>Race for the 1.01 (worst record picks first)</h3>
      <p class="note">Order if the regular season ended after week ${WK.scored}. Your league gives the first pick to the worst record; ties are shown by fewer points scored, which is an assumption: check your league's tiebreak. ${gamesLeft} regular-season game${gamesLeft === 1 ? '' : 's'} left${meS && first ? (first.rid == S.meRid ? ': you hold the 1.01 spot right now. ' + clinch : `: you are ${f1(meS.w + meS.t / 2 - first.w - first.t / 2)} win${meS.w - first.w === 1 ? '' : 's'} above the worst record.`) : '.'} ${WK.standMismatch && WK.standMismatch.length ? '<b style="color:var(--warn)">Record differs from Sleeper for ' + WK.standMismatch.length + ' team(s): treat with care.</b>' : ''}</p>
      <div class="tw"><table><thead><tr><th class="n">Pick</th><th>Team</th><th class="n">Record</th><th class="n">Points for</th><th class="n">Against</th><th class="n" title="Points with the best possible lineup every week">Max PF</th><th>Left to play</th></tr></thead><tbody>${race}</tbody></table></div></div></div>`;
  }

  /* ---------- WEEK BY WEEK ---------- */
  function txLine(C, t) {
    const who = t.r.map(r => tn(C, r)).join(' ↔ ');
    const adds = Object.keys(t.a).map(id => esc(N(id)[0]) + (t.t === 'trade' ? ' → ' + tn(C, t.a[id]) : '')), drops = Object.keys(t.d).map(id => esc(N(id)[0]));
    const picks = (t.p || []).map(p => `${p[0]} round ${p[1]}${p[2] !== p[3] ? ' (' + tn(C, p[2]) + '\'s)' : ''} → ${tn(C, p[4])}`);
    if (t.t === 'trade') return `<li><b>Trade</b> ${who}: ${adds.concat(picks).join(', ')}</li>`;
    return `<li>${who}: ${adds.length ? 'added ' + adds.join(', ') : ''}${t.b ? ' ($' + t.b + ')' : ''}${adds.length && drops.length ? ', ' : ''}${drops.length ? 'dropped ' + drops.join(', ') : ''}</li>`;
  }
  function vHist(C) {
    if (!WK) return ''; const rid = S.meRid, me = C.byRid[rid]; let w_ = 0, l_ = 0, left = 0, n = 0;
    const rows = []; for (let w = 1; w <= Math.min(WK.scored, 17); w++) { const R = WK.weeks[w]; if (!R) continue; const m = R.find(r => r[0] == rid); if (!m) continue; const op = oppOf(rid, w), o = op ? R.find(r => r[0] == op) : null;
      const res = !o ? '' : m[2] > o[2] ? 'W' : m[2] < o[2] ? 'L' : 'T'; if (w <= WK.regEnd) { if (res === 'W') w_++; if (res === 'L') l_++; }
      const all = m[3].map((id, i) => [m[4][i] || 0, id]).filter(x => x[1] && x[1] !== '0').sort((a, b) => b[0] - a[0]); const benchTop = Object.keys(m[5]).map(id => [m[5][id], id]).sort((a, b) => b[0] - a[0])[0];
      if (m[6] != null) { left += m[6] - m[2]; n++; }
      rows.push(`<tr><td class="n">${w}${w > WK.regEnd ? '*' : ''}</td><td>${o ? tn(C, op) : '<span class="note">no opponent</span>'}</td><td class="n"><b style="color:${res === 'W' ? 'var(--acc)' : res === 'L' ? 'var(--warn)' : 'inherit'}">${res}</b> ${f1(m[2])}–${o ? f1(o[2]) : '–'}</td><td class="n">${w <= WK.regEnd ? w_ + '-' + l_ : ''}</td><td class="n">${f1(m[6])}</td><td class="n">${m[6] != null ? f1(m[6] - m[2]) : '–'}</td><td>${all[0] ? esc(N(all[0][1])[0]) + ' ' + f1(all[0][0]) : ''}</td><td class="note">${benchTop && benchTop[0] > 0 ? esc(N(benchTop[1])[0]) + ' ' + f1(benchTop[0]) : ''}</td></tr>`); }
    const moves = Object.keys(WK.tx).map(Number).sort((a, b) => b - a).map(w => { const T = WK.tx[w], mine = T.filter(t => t.r.includes(rid));
      return `<details ${w === WK.week ? 'open' : ''}><summary style="cursor:pointer"><b>Week ${w}</b> <span class="note">${T.length} move${T.length === 1 ? '' : 's'}${mine.length ? ' · ' + mine.length + ' yours' : ''}${T.some(t => t.t === 'trade') ? ' · ' + T.filter(t => t.t === 'trade').length + ' trade(s)' : ''}</span></summary><ul class="wk-tx">${T.slice().reverse().map(t => txLine(C, t)).join('')}</ul></details>`; }).join('');
    return `<div class="wkx"><div class="card"><h3>${esc(me.name)}: week by week</h3>
      <p class="note">Every scored week. "Best possible" is the highest lineup you could have started that week; "left on bench" is the gap to what you did start (${n ? 'average ' + f1(left / n) + ' a week' : '–'}). ${age()}</p>
      <div class="tw"><table><thead><tr><th class="n">Wk</th><th>Opponent</th><th class="n">Result</th><th class="n">Record</th><th class="n">Best possible</th><th class="n">Left on bench</th><th>Top starter</th><th>Top bench</th></tr></thead><tbody>${rows.join('') || '<tr><td colspan="8" class="note">No scored weeks yet.</td></tr>'}</tbody></table></div>
      <p class="note">* after the regular season (not counted in the record).</p></div>
      <div class="card"><h3>League moves by week</h3>${moves || '<p class="note">No moves recorded.</p>'}</div></div>`;
  }

  const safe = (f, what) => C => { try { return f(C); } catch (e) { console.log('weekly', e); return `<div class="card"><h3>${what} hit an error</h3><p class="note">${esc(String(e && e.message || e))}</p></div>`; } };
  window.HQ2V = window.HQ2V || {};
  window.HQ2V.wk = safe(vWeek, 'Matchup'); window.HQ2V.wkscore = safe(vScore, 'Scoreboard'); window.HQ2V.wkhist = safe(vHist, 'Week by week');
  window.WKX.api = { est, eligible, winLineup, tankLineup, setLineup, studs, total, oppOf, freeAgents, alerts, cell, gstate, locked, game, kickLabel, benchOf, srcState, statusCard, CLOSE_POS, CLOSE_FLEX, STUD_N, NOGO };
  if (window.DHQ && DHQ.HEURISTICS && !DHQ.HEURISTICS.some(h => h[0] === 'Tank lineup (Weekly tab)'))
    DHQ.HEURISTICS.push(['Tank lineup (Weekly tab)', 'Every spot filled with a healthy player who has a game; clear starters (top 12 QB/TE, top 24 RB/WR this week among rostered players) always start; elsewhere the lower option only on close calls (within 3 points, 5 at flex); own kicker / defense if it plays, otherwise the lowest free agent with a game. Not backtested.']);
  document.addEventListener('click', ev => { const t = ev.target.closest && ev.target.closest('[data-wkmode],[data-wknav],[data-sbw],[data-wkopen]'); if (!t) return;
    const y = scrollY;
    if (t.dataset.wkmode) { S.wkMode = t.dataset.wkmode; save(); } else if (t.dataset.wknav) { if (t.disabled) return; const ws = Object.keys(WK.weeks).map(Number).sort((a, b) => a - b); X.wk = ws[Math.max(0, Math.min(ws.length - 1, ws.indexOf(X.wk) + (+t.dataset.wknav)))]; X.mid = null; } else if (t.dataset.sbw) X.sbWk = +t.dataset.sbw; else if (t.dataset.wkopen) X.open[t.dataset.wkopen] = !X.open[t.dataset.wkopen];
    render(); scrollTo(0, y); });
  document.addEventListener('change', ev => { if (ev.target && ev.target.id === 'wk-mid') { X.mid = +ev.target.value; const y = scrollY; render(); scrollTo(0, y); } });
  document.addEventListener('toggle', ev => { const d = ev.target; if (d && d.dataset && d.dataset.wkd) X.d[d.dataset.wkd] = d.open; }, true);
  try { const st = document.createElement('style'); st.textContent = '.wk-nav{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px}.wk-nav select{margin-left:auto;max-width:100%;min-height:36px;background:var(--panel2);color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:4px 8px}.wk-nav button[disabled]{opacity:.35;cursor:default}.wk-sb{display:grid;grid-template-columns:1fr auto 1fr;gap:10px;align-items:stretch;margin-bottom:8px}.wk-vs{align-self:center;color:var(--mute);font-size:12px}.wk-tile{background:var(--panel2);border:1px solid var(--line);border-radius:10px;padding:10px 12px;min-width:0}.wk-tile.wk-lead{border-color:var(--acc)}.wk-tile .l{font-weight:700;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wk-tile .v{font:700 28px Inter;font-variant-numeric:tabular-nums}.wk-tile .s{font-size:12px;color:var(--mute)}.wk-th{margin:0 0 6px}.wkx table.wk-lt td{padding-top:5px;padding-bottom:5px;vertical-align:top}.wkx table.wk-lt td:first-child{width:38px}.wk-k{font-size:11px;margin-top:1px}.wkx table.wk-lt td:nth-child(2){white-space:normal;overflow-wrap:anywhere}.wkx table.wk-lt th,.wkx table.wk-lt td{padding-left:4px;padding-right:4px}.wk-a{border-left:3px solid var(--acc);padding:5px 0 5px 10px;margin:6px 0;line-height:1.4}.wk-a.bad{border-left-color:var(--warn)}.wk-a.ok{color:var(--acc)}.wk-b{font:700 10px Inter;border-radius:4px;padding:2px 5px;white-space:nowrap}.wk-ok{background:rgba(61,220,151,.15);color:var(--acc)}.wk-stale,.wk-failed{background:rgba(240,180,60,.18);color:var(--warn)}.wk-unknown{background:var(--panel2);color:var(--mute)}.wk-src{margin-top:6px;line-height:1.7}.wkx details{border-top:1px solid var(--line);padding:8px 0}.wkx details>summary{cursor:pointer}.wkx .wk-2 details{border-top:0}.wk-db{margin-top:8px}@media(max-width:640px){.wk-tile .v{font-size:22px}.wk-nav select{margin-left:0;width:100%}}.wkx .tw{overflow-x:auto}.wkx .statg{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:8px}.wkx .stat{background:var(--panel2);border:1px solid var(--line);border-radius:10px;padding:10px 12px;min-width:0}.wkx .stat .l{font-size:12px;color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.wkx .stat .v{font:700 24px Inter;font-variant-numeric:tabular-nums}.wkx .stat .s{font-size:12px;color:var(--mute)}.wkx table{width:100%}.wkx td.note{white-space:normal}.wkx tr.wk-ch td{background:rgba(240,180,60,.10)}.wk-g{padding:10px 14px!important}.wk-me{border-color:var(--acc)!important}.wk-gl{cursor:pointer;display:grid;grid-template-columns:1fr 1fr auto;gap:10px;align-items:center}.wk-gl>div{display:flex;justify-content:space-between;gap:8px;min-width:0}.wk-gl>div b{font-variant-numeric:tabular-nums}.wk-w{color:var(--acc)}.wk-2{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:10px}.wk-tx{margin:6px 0 10px 18px;padding:0;font-size:13px;line-height:1.5}@media(max-width:640px){.wk-gl{grid-template-columns:1fr auto}.wk-gl>div{grid-column:1}.wk-gl>span{grid-row:1/3;grid-column:2}.wk-2{grid-template-columns:1fr}}'; document.head.appendChild(st); } catch (x) { }
})();

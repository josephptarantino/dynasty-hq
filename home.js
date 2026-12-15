/* Dynasty HQ Home (Dec 6, 2026 redesign): header facts, my snapshot, power rankings with strengths / weaknesses, standings,
   this week's matchups. Everything else that used to sit on Home moved behind the tabs (League & Targets: latest-sync moves,
   value movers, deadline; Offseason planner: trade candidates; League & Targets table: team value bars).
   Every value comes from core.js (DHQ.player / DHQ.team / DHQ.lineup), market measure only, so Home matches every other tab.
   Records and the 1.01 order come from the same compute() result the Picks tab uses (pick slot = teams + 1 - standing).
   Loaded after hq2.js and weekly.js; registers HQ2V.home. */
(function () {
  const H = window.HOME = { open: null };
  const POS4 = ['QB', 'RB', 'WR', 'TE'];
  const SN = { QB: 1, RB: 2, WR: 3, TE: 1 };                       /* starters counted per position (1QB league: QB1, RB1-2, WR1-3, TE1) */
  const NOGO = ['Out', 'IR', 'PUP', 'Doubtful', 'Sus', 'NA'];
  const nm = id => (DATA.players[id] || [String(id)])[0];
  const pp = id => (DATA.players[id] || [])[1] || '';
  const bday = id => (DATA.players[id] || [])[3];
  const f0 = x => (x == null || isNaN(x)) ? '–' : Math.round(x).toString();
  const f1 = x => (x == null || isNaN(x)) ? '–' : (+x).toFixed(1);
  const pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '–';
  const ord = k => k + (k % 100 >= 11 && k % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][k % 10] || 'th');
  const tName = (C, rid) => esc((C.byRid[rid] || {}).name || ('Team ' + rid));
  const ago = ms => { const m = (Date.now() - ms) / 6e4; return m < 60 ? Math.max(1, Math.round(m)) + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; };
  const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

  /* ---------- the rule of thumb behind Strengths / Weaknesses (listed in DHQ.HEURISTICS and the formula sheet) ---------- */
  const RULE = 'Every team is ranked against the league on each measure, all at market value (core.js, same for every team): star power = players in the league\'s top 24 by market value (a typical team has 2); starting lineup = best legal lineup by market value; positions = starters at each position (QB1, RB1-2, WR1-3, TE1) by market value; age = starters\' age weighted by market value (younger ranks higher); window = projected 2028-29 lineup rank (Team Outlook) next to 2027; pick capital = picks at market price; injuries = share of the top-10 players\' market value listed Out, IR, PUP, Doubtful or suspended this week. A strength is a top-3 rank (top-2 for a position); a weakness is a bottom-3 rank (bottom-2 for a position; injuries only when 15% or more of top-10 value is out). Row labels: contending = 2027 and 2028-29 lineups both top 4; rising for 2028-29 = only 2028-29 top 4; win-now, fading = only 2027 top 4; rebuilding = both in the bottom 4; otherwise middle. Thresholds are judgment, not tested.';
  if (window.DHQ && DHQ.HEURISTICS && !DHQ.HEURISTICS.some(h => h[0] === 'Power rankings: strengths and weaknesses'))
    DHQ.HEURISTICS.push(['Power rankings: strengths and weaknesses', RULE]);

  /* ---------- per-team measures, market value only ---------- */
  function profiles(C) {
    if (H._p && H._p.C === C) return H._p.o;
    const n = C.n || C.teams.length, mv = id => DHQ.player(C, id, 'market');
    const ol = window.HQ2ol ? HQ2ol.outlook(C) : null;
    const W = window.WEEK, wk = W && W.est && (W.est[W.week] || W.est[W.week + 1]);
    const all = C.teams.flatMap(t => t.players.filter(id => POS4.includes(pp(id))).map(id => ({ id, rid: t.rid, v: mv(id) }))).sort((a, b) => b.v - a.v);
    const top24 = all.slice(0, 24);
    const o = {};
    C.teams.forEach(t => {
      const mine = all.filter(x => x.rid === t.rid);
      const L = DHQ.lineup(mine.map(x => ({ k: x.id, pos: pp(x.id), pts: x.v })));
      const st = L.out.filter(x => x.p).map(x => x.p);
      const pos = {}; POS4.forEach(p => { const v = mine.filter(x => pp(x.id) === p).slice(0, SN[p]); pos[p] = { v: v.reduce((s, x) => s + x.v, 0), ids: v.map(x => x.id) }; });
      const ageW = st.reduce((s, x) => { const b = bday(x.k); return b ? s + x.pts * ((Date.now() - new Date(b)) / 31557600000) : s; }, 0) / (st.filter(x => bday(x.k)).reduce((s, x) => s + x.pts, 0) || 1);
      const top10 = mine.slice(0, 10), inj = top10.filter(x => wk && wk[x.id] && NOGO.includes(wk[x.id][4]));
      const tm = DHQ.team(C, t.rid, 'market');
      const own = C.picks.filter(p => p.own === t.rid);
      o[t.rid] = {
        star: { v: top24.filter(x => x.rid === t.rid).length, ids: top24.filter(x => x.rid === t.rid).map(x => x.id) },
        lineup: { v: L.total }, pos, age: { v: ageW },
        win: ol ? { now: ol[t.rid][0].total, later: (ol[t.rid][1].total + ol[t.rid][2].total) / 2, miss: (ol[t.rid][1].missing || []).length } : null,
        picks: { v: tm.pk, firsts: own.filter(p => p.rd === 1).length, firstsNext: own.filter(p => p.rd === 1 && p.y === C.years[0]).length },
        inj: { v: top10.reduce((s, x) => s + x.v, 0) ? inj.reduce((s, x) => s + x.v, 0) / top10.reduce((s, x) => s + x.v, 0) : 0, ids: inj.map(x => x.id), tags: inj.map(x => wk[x.id][4]) },
        tv: tm.tv, rank: tm.rank
      };
    });
    /* league rank of each measure (1 = best), and the league median for the sentence */
    const rk = (get, asc) => { const s = [...C.teams].sort((a, b) => asc ? get(a.rid) - get(b.rid) : get(b.rid) - get(a.rid)); const r = {}; s.forEach((t, i) => { r[t.rid] = i + 1; }); return { r, med: median(C.teams.map(t => get(t.rid))) }; };
    const R = { star: rk(r => o[r].star.v), lineup: rk(r => o[r].lineup.v), age: rk(r => o[r].age.v, true), picks: rk(r => o[r].picks.v), inj: rk(r => o[r].inj.v, true) };
    POS4.forEach(p => { R[p] = rk(r => o[r].pos[p].v); });
    if (ol) { R.now = rk(r => o[r].win.now); R.later = rk(r => o[r].win.later); }
    const out = { o, R, n, top24 };
    H._p = { C, o: out }; return out;
  }

  /* strengths / weaknesses for one team: each point = {good, title, text, rank, n} */
  function points(C, rid) {
    const { o, R, n } = profiles(C), t = o[rid], P = [];
    /* every measure becomes a point with its league rank; thresholds then decide strength / weakness */
    const add = (key, title, text, rank, gTop, wFrom, wOk) => P.push({ key, title, text: text.replace(/\.<\/a>\.$/, '.</a>'), rank, n, gTop, wFrom, wOk: wOk !== false, ext: Math.abs(rank - (n + 1) / 2) });
    const names = ids => ids.slice(0, 3).map(id => `<a href="#" class="pl" data-pid="${esc(id)}">${esc(nm(id))}</a>`).join(', ') + (ids.length > 3 ? ` +${ids.length - 3}` : '');
    add('star', 'Star power', `<b>${t.star.v}</b> of the league's top-24 players (a typical team has ${Math.round(24 / n)})${t.star.v ? ': ' + names(t.star.ids) : ''}.`, R.star.r[rid], 3, n - 2);
    add('lineup', 'Starting lineup', `Best lineup worth <b>${f0(t.lineup.v)}</b> at market value, league median ${f0(R.lineup.med)}.`, R.lineup.r[rid], 3, n - 2);
    POS4.forEach(p => { const k = R[p].r[rid], x = t.pos[p], lab = p + (SN[p] > 1 ? '1–' + SN[p] : '1');
      add(p, k <= 2 ? `${p} strength` : k >= n - 1 ? `${p} hole` : p, `${lab} worth <b>${f0(x.v)}</b>, league median ${f0(R[p].med)}${x.ids.length ? ': ' + names(x.ids) : ': nobody'}.`, k, 2, n - 1); });
    { const k = R.age.r[rid]; add('age', k <= 3 ? 'Young core' : k >= n - 2 ? 'Old core' : 'Age', `Starters average <b>${f1(t.age.v)}</b> years, weighted by market value (league median ${f1(R.age.med)}).`, k, 3, n - 2); }
    if (t.win) { const a = R.now.r[rid], b = R.later.r[rid];
      add('win', b <= 3 ? 'Window: 2028–29' : b >= n - 2 ? 'Window closing' : 'Window', `Projected 2028–29 lineup <b>#${b}</b> of ${n} (2027: #${a})${t.win.miss ? ', total leaves out a rookie with no forecast' : ''}.`, b, 3, n - 2); }
    add('picks', 'Pick capital', `Picks worth <b>${f0(t.picks.v)}</b> at market price (median ${f0(R.picks.med)}); ${t.picks.firsts} first-rounder${t.picks.firsts === 1 ? '' : 's'} in ${C.years[0]}–${String(C.years[2]).slice(2)}.`, R.picks.r[rid], 3, n - 2);
    if (t.inj.v > 0) add('inj', 'Injuries', `<b>${pct(t.inj.v, 1)}</b> of top-10 value listed out this week: ${t.inj.ids.map((id, i) => `<a href="#" class="pl" data-pid="${esc(id)}">${esc(nm(id))}</a> (${esc(t.inj.tags[i])})`).join(', ')}.`, R.inj.r[rid], 0, n - 2, t.inj.v >= 0.15);
    const s = P.filter(x => x.rank <= x.gTop).sort((a, b) => b.ext - a.ext).slice(0, 4);
    const w = P.filter(x => x.wOk && x.rank >= x.wFrom).sort((a, b) => b.ext - a.ext).slice(0, 4);
    /* nothing past the thresholds: show the two closest measures, marked as relative so they are not read as league-wide extremes */
    const near = (good) => P.filter(x => x.key !== 'inj' && (good ? x.rank <= (n + 1) / 2 : x.rank > (n + 1) / 2)).sort((a, b) => good ? a.rank - b.rank : b.rank - a.rank).slice(0, 2).map(x => ({ ...x, rel: true }));
    return { s: s.length ? s : near(true), w: w.length ? w : near(false), sRel: !s.length, wRel: !w.length };
  }

  /* window label for a power-ranking row: from Outlook ranks (2027 vs 2028-29) */
  function windowTag(C, rid) {
    const { R, n } = profiles(C); if (!R.now) return '';
    const a = R.now.r[rid], b = R.later.r[rid];
    if (a <= 4 && b <= 4) return '<span class="hm-win now">contending</span>';
    if (b <= 4) return '<span class="hm-win fut">rising for 2028–29</span>';
    if (a <= 4) return '<span class="hm-win fade">win-now, fading</span>';
    if (a >= n - 3 && b >= n - 3) return '<span class="hm-win low">rebuilding</span>';
    return '<span class="hm-win mid">middle</span>';
  }

  /* ---------- this week's matchups ---------- */
  /* Pre-kickoff margin = each roster's best legal lineup by the Weekly tab's estimate (saved before kickoff when available),
     exactly as pipeline/eval_dynasty_winchance.py scores it. */
  function preKick(rid, w) {
    const W = window.WEEK, A = window.WKX && WKX.api; if (!W || !A) return null;
    const row = (W.weeks[w] || []).find(r => r[0] == rid); if (!row) return null;
    const ids = [...row[3].filter(x => x && x !== '0'), ...Object.keys(row[5] || {})];
    const pool = ids.map(id => { const s = (W.saved[w] || {})[id]; const e = A.est(id, w); const v = s ? s[0] : (A.locked(id, w) ? null : e.v);
      return { id, pos: (W.nm[id] || [])[1] || pp(id), v }; }).filter(x => x.v != null).sort((a, b) => b.v - a.v);
    const FX = { FLEX: ['RB', 'WR', 'TE'], WRRB_FLEX: ['RB', 'WR'], REC_FLEX: ['WR', 'TE'], SUPER_FLEX: ['QB', 'RB', 'WR', 'TE'] };
    const slots = [...W.slots.filter(s => !FX[s]), ...W.slots.filter(s => FX[s])], used = new Set(); let tot = 0;
    slots.forEach(s => { const p = pool.find(x => !used.has(x.id) && (FX[s] || [s]).includes(x.pos)); if (p) { used.add(p.id); tot += p.v; } });
    return tot;
  }
  function baseRate(margin) {
    const B = window.WINCH && WINCH.margin_base_rate; if (!B) return null;
    const b = B.find(x => Math.abs(margin) >= x.lo && Math.abs(margin) < x.hi); return b && b.n ? b : null;
  }
  /* Dec 15: after the regular season the weekly data stops at its last week (build_weekly.py REG_END); like the Weekly tab, show that
     week's final results instead of an empty card for a playoff week */
  const hmWeek = W => (W.weeks[W.week] || W.week <= W.regEnd ? W.week : W.regEnd);
  function matchups(C) {
    const W = window.WEEK, A = window.WKX && WKX.api; if (!W || !A) return '<p class="note">Weekly data has not loaded.</p>';
    const w = hmWeek(W), over = w !== W.week, rows = W.weeks[w] || [], by = {}; rows.forEach(r => { if (r[1] != null) (by[r[1]] = by[r[1]] || []).push(r); });
    const played = w <= W.scored, wc = window.WINCH;
    const showPct = wc && wc.beats_coin_final;
    const games = Object.values(by).filter(g => g.length === 2).map(g => g.map(r => {
      const L = !played && W.est[w] ? A.setLineup(r[0], w) : null;
      return { rid: r[0], now: played ? r[2] : (L ? L.reduce((s, x) => s + (x.p ? x.p.c.fin : 0), 0) : null), pre: preKick(r[0], w) };
    })).sort((a, b) => (b.some(x => x.rid == S.meRid) ? 1 : 0) - (a.some(x => x.rid == S.meRid) ? 1 : 0));
    const card = ([a, b]) => {
      const mine = a.rid == S.meRid || b.rid == S.meRid, m = a.pre != null && b.pre != null ? a.pre - b.pre : null, fav = m == null || Math.abs(m) < 0.05 ? null : m > 0 ? a : b;
      const br = m != null ? baseRate(m) : null;
      const side = (x) => `<div class="hm-side ${fav === x ? 'fav' : ''}"><span class="hm-tn">${tlink(C, x.rid)}</span><span class="hm-sc">${f1(x.now)}</span></div>`;
      const line = fav && br ? `<div class="hm-odds"><span class="hm-big">${pct(br.won, br.n)}</span><span class="note">${tName(C, fav.rid)} favoured by ${f1(Math.abs(m))} before kickoff. Teams favoured by ${br.hi > 900 ? br.lo + '+' : br.lo + '–' + br.hi} points won <b>${br.won} of ${br.n}</b> games this season.</span></div>`
        : `<div class="note">No pre-kickoff projection for one side.</div>`;
      return `<div class="hm-game ${mine ? 'me' : ''}"><div class="hm-gl"><span>${mine ? 'Your game' : ''}</span><span>${played ? 'final' : 'projected final'}</span></div>${side(a)}${side(b)}${line}</div>`;
    };
    const what = played ? 'Final scores.' : 'Projected final = points so far + projections for submitted starters yet to play, as of the morning sync.';
    return `${over ? `<p class="note">The regular season ended in week ${w}: these are its final results. Playoff games are not tracked here.</p>` : ''}<div class="hm-games">${games.map(card).join('')}</div>
      <p class="note">Big number = <b>win chance as a base rate</b> ${DHQ.tag('base rate', 'How often teams favoured by a similar margin before kickoff actually won, this season, in this league. Not a fitted model.')}: how often the pre-kickoff favourite by that margin won this season (${wc ? wc.games : '–'} games).${showPct ? '' : ` A fitted win-chance model did worse than a 50/50 coin on weeks ${wc ? wc.final_weeks.join('–') : '9–12'}, so it is not shown.`} ${what}</p>
      <button class="g hm-more" data-go="wkscore">Full scoreboard and lineups</button>`;
  }

  /* ---------- standings ---------- */
  function standings(C) {
    const t = [...C.teams].sort((a, b) => a.rank - b.rank), n = t.length;
    return `<table class="hm-st"><thead><tr><th class="n">#</th><th>Team</th><th class="n">W-L</th><th class="n">PF</th><th class="n" title="Rookie pick this team would hold if the regular season ended now (worst record picks first)">2027 pick</th></tr></thead><tbody>
      ${t.map(x => `<tr class="${x.rid == S.meRid ? 'me' : ''}"><td class="n">${x.rank}</td><td>${tlink(C, x.rid)}</td><td class="n">${x.w}-${x.l}${x.t ? '-' + x.t : ''}</td><td class="n">${f0(x.pf)}</td><td class="n">1.${String(n + 1 - x.rank).padStart(2, '0')}</td></tr>`).join('')}</tbody></table>
      <p class="note">Same order the Picks tab uses: worst record picks first, ties by fewer points for.</p>`;
  }

  /* ---------- snapshot ---------- */
  function snapshot(C) {
    const me = C.byRid[S.meRid], n = C.n || C.teams.length, W = window.WEEK, slot = n + 1 - me.rank;
    const worst = [...C.teams].sort((a, b) => b.rank - a.rank);
    const lead = worst[0], next = worst.find(t => t.rid !== me.rid);
    const left = W ? Math.max(0, W.regEnd - W.scored) : null;
    const raceTxt = slot === 1 ? `You hold the 1.01 right now${next ? `; next-worst ${esc(next.name)} is ${next.w - me.w} win${next.w - me.w === 1 ? '' : 's'} better` : ''}.`
      : `${esc(lead.name)} holds the 1.01 (${lead.w}-${lead.l}); you are ${me.w - lead.w} win${me.w - lead.w === 1 ? '' : 's'} better.`;
    const ol = window.HQ2ol ? HQ2ol.outlook(C) : null;
    /* Outlook rank counted the way the Outlook trust card does: complete teams ranked, plus any incomplete team whose total is already higher */
    const olRank = i => ol[me.rid][i].rk;   /* rank among all 12 totals (core.js DHQ.rankAll); incomplete = "#N or better" */
    const yr = i => { const k = olRank(i), mo = ol[me.rid][i]; return `<div class="hm-k fut"><div class="hm-l">${HQ2ol.YRS[i]} outlook</div><div class="hm-n">${k ? '#' + k : '–'}${mo.floor ? '<small> or better</small>' : ''}</div><div class="hm-s">${f1(mo.total)} pts/wk projected${DHQ.incomplete(mo.missing)}${DHQ.baseTag(mo)}</div>${DHQ.missNote(mo)}${DHQ.baseNote(mo)}</div>`; };
    return `<section class="hm-snap" aria-label="My team">
      <div class="hm-who"><span class="hm-you">${esc(me.name)}</span><span class="note">${ord(me.rank)} of ${n} · power #${DHQ.team(C, me.rid, 'market').rank} on market value</span></div>
      <div class="hm-ks">
        <div class="hm-k"><div class="hm-l">Record</div><div class="hm-n">${me.w}–${me.l}${me.t ? '–' + me.t : ''}</div><div class="hm-s">${f0(me.pf)} points for${left != null ? ` · ${left} game${left === 1 ? '' : 's'} left` : ''}</div></div>
        <div class="hm-k race"><div class="hm-l">1.01 race</div><div class="hm-n">1.${String(slot).padStart(2, '0')}</div><div class="hm-s">${raceTxt}</div></div>
        ${ol ? yr(1) + yr(2) : ''}
      </div>
      <div class="hm-acts"><button class="g" data-go="outlook">Team Outlook</button><button class="g" data-go="wk">This week's lineup</button><button class="g" data-go="plan">Offseason planner</button></div>
    </section>`;
  }

  /* strengths / weaknesses block: the same on Home and on every team page */
  function paneHTML(C, rid, link) {
    const P = points(C, rid), li = x => `<li><span class="hm-pt">${esc(x.title)}</span><span class="hm-rk">#${x.rank}<small> of ${x.n}</small></span><div class="hm-tx">${x.text}</div></li>`;
    const col = (cls, h, L, rel, relTxt) => `<div class="hm-col ${cls}${rel ? ' rel' : ''}"><h4>${h}</h4>${rel ? `<p class="note">${relTxt}</p>` : ''}${L.length ? `<ul>${L.map(li).join('')}</ul>` : ''}</div>`;
    const t = C.byRid[rid];
    return `<div class="hm-sw">${col('good', 'Strengths', P.s, P.sRel, 'Nothing ranks in the league\'s top 3. Best measures:')}${col('bad', 'Weaknesses', P.w, P.wRel, 'Nothing ranks in the league\'s bottom 3. Weakest measures:')}</div>`
      + (link && t ? `<div class="hm-open"><a href="#team/${esc(teamSlug(t))}" data-team="${rid}" class="hm-tlink">Open ${esc(t.name)}'s team page</a></div>` : '');
  }
  /* shareable address of a team page: the manager's Sleeper name (unique in the league), e.g. #team/kegan232 */
  function teamSlug(t) { return String(t.user || t.name || ('team-' + t.rid)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || ('team-' + t.rid); }
  const tlink = (C, rid) => { const t = C.byRid[rid]; return t ? `<a href="#team/${esc(teamSlug(t))}" data-team="${rid}" class="hm-tlink">${esc(t.name)}</a>` : tName(C, rid); };

  /* ---------- power rankings ---------- */
  function power(C) {
    const { o, n } = profiles(C), t = DHQ.rankBy(C, 'market'), max = Math.max(...t.map(x => DHQ.team(C, x.rid, 'market').tv)) || 1;
    const pane = rid => paneHTML(C, rid, true);
    const rows = t.map(x => { const v = DHQ.team(C, x.rid, 'market'), op = H.open === x.rid;
      return `<li class="hm-pr ${x.rid == S.meRid ? 'me' : ''} ${op ? 'open' : ''}"><button class="hm-row" data-hmteam="${x.rid}" aria-expanded="${op}">
        <span class="hm-pn">${v.rank}</span><span class="hm-pm"><span class="hm-tn">${esc(x.name)}</span><span class="hm-sub">${x.w}-${x.l} · ${windowTag(C, x.rid)}</span></span>
        <span class="hm-pv"><b>${f0(v.tv)}</b><i style="width:${Math.max(4, v.tv / max * 100)}%"></i></span><span class="hm-chev" aria-hidden="true">${op ? '−' : '+'}</span></button>
        ${op ? pane(x.rid) : ''}</li>`; }).join('');
    return `<ol class="hm-power">${rows}</ol>
      <p class="note">Order = team value at market prices (players + picks, same formula for every team), the same Power # as League &amp; Targets. Tap a team for its strengths and weaknesses ${DHQ.heurPill(RULE)}.</p>`;
  }

  function vHome(C) {
    if (!C) return '';
    return `${snapshot(C)}
      <div class="hm-grid">
        <section class="hm-card hm-a"><h2>Power rankings</h2>${power(C)}</section>
        <section class="hm-card hm-b"><h2>Week ${window.WEEK ? hmWeek(WEEK) : ''} matchups</h2>${matchups(C)}</section>
        <section class="hm-card hm-c"><h2>Standings</h2>${standings(C)}</section>
      </div>`;
  }

  /* header facts (all tabs): league name, week, "updated X ago" */
  window.HOMEhead = function (C) {
    const W = window.WEEK, L = window.LEAGUE || {}, ts = S.leagueTs || L.ts;
    const wk = W ? (W.week <= W.regEnd ? `Week ${W.week} of ${W.regEnd}` : `Playoffs · week ${W.week}`) : '';
    const set = (id, h) => { const e = document.getElementById(id); if (e) e.innerHTML = h; };
    const lg = ((S.league && S.league.name) || '').trim();
    set('lgname', 'Dynasty HQ');
    set('hsub', [lg ? `Sleeper league “${esc(lg)}”` : 'Sleeper dynasty league', wk, '12 teams · 1QB · full PPR'].filter(Boolean).join(' · '));
    set('upd', ts ? `<b>Updated ${ago(ts)}</b><span>League ${esc(fmtDT(ts))} · values ${esc(fmtD(DATA.asof))}</span>` : '<b>Not synced yet</b>');
  };


  /* ---------- theme: night game under stadium lights (applies to every tab; injected last so it wins the cascade) ---------- */
  const st = document.createElement('style'); st.id = 'hq-theme'; st.textContent = `
:root{--bg:#060A13;--panel:#0D1526;--panel2:#16213A;--line:#223152;--ink:#E9F0FF;--mute:#8C9BBB;--acc:#3EF0C8;--acc2:#6FA8FF;--warn:#FFB547;--bad:#FF5D7A;--fut:#A88BFF;
 --glass:rgba(16,26,48,.62);--edge:rgba(130,160,230,.16);--disp:'Barlow Condensed',Inter,system-ui,sans-serif}
html{background:var(--bg)}
body{background:radial-gradient(1100px 520px at 8% -12%,rgba(62,240,200,.11),transparent 62%),radial-gradient(900px 620px at 105% -5%,rgba(168,139,255,.12),transparent 60%),
 repeating-linear-gradient(180deg,transparent 0 71px,rgba(140,170,255,.035) 71px 72px),var(--bg);background-attachment:fixed;min-height:100vh}
:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
header.top{padding:18px 22px 16px;align-items:center;position:relative;background:linear-gradient(180deg,rgba(13,21,38,.92),rgba(6,10,19,.2));border-bottom:1px solid var(--line)}
header.top::after{content:'';position:absolute;left:0;right:0;bottom:-1px;height:1px;background:linear-gradient(90deg,transparent 2%,var(--acc) 30%,var(--fut) 70%,transparent 98%);opacity:.75}
.brand{display:flex;gap:14px;align-items:center;min-width:0}
.mark{flex:0 0 auto;width:48px;height:48px;border-radius:13px;display:grid;place-items:center;font:800 21px var(--disp);color:#03140F;background:linear-gradient(140deg,var(--acc),#38B6FF);box-shadow:0 0 26px rgba(62,240,200,.35)}
h1#lgname{font:700 32px/1.02 var(--disp);letter-spacing:.005em;margin:1px 0 3px}
header.top .sub{font-size:12.5px}
.hdr-r{display:flex;flex-direction:column;align-items:flex-end;gap:8px}
.upd{background:var(--glass);border:1px solid rgba(62,240,200,.35);border-radius:12px;padding:7px 13px;text-align:right;box-shadow:0 0 22px rgba(62,240,200,.10)}
.upd b{display:block;font:700 17px/1.15 var(--disp);color:var(--ink)}.upd span{font-size:11.5px;color:var(--mute)}
#sync{font-size:11.5px}
nav{border-bottom:1px solid var(--line)}
nav button{font-size:13.5px}nav button.on{color:var(--ink);border-color:var(--acc);text-shadow:0 0 14px rgba(62,240,200,.45)}
main{max-width:1240px;margin:0 auto}
.card,.tile,.hero,.room,.step{background:var(--glass);border:1px solid var(--edge);border-radius:16px;-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
.hero{background:linear-gradient(135deg,rgba(62,240,200,.10),rgba(16,26,48,.66) 55%)}
.card h3{font:700 19px/1.2 var(--disp);letter-spacing:.005em}.card h3 .note,.card h3 .pill{font-family:Inter,system-ui;font-weight:400}.card h3 .note{font-size:12px}
.tile .v{font:800 30px/1.1 var(--disp)}
tr.me td,.stt tr.me td{background:rgba(62,240,200,.09)}
th{color:var(--mute)}
button.b{background:linear-gradient(135deg,var(--acc),#38B6FF);color:#03140F;box-shadow:0 0 18px rgba(62,240,200,.25)}
button.g{background:rgba(22,33,58,.8);border-color:var(--edge);border-radius:10px}
button.g:hover{border-color:rgba(62,240,200,.5)}
.chip{background:rgba(22,33,58,.8);border-color:var(--edge)}.chip.on{background:var(--acc);color:#03140F;border-color:var(--acc);box-shadow:0 0 14px rgba(62,240,200,.3)}
select,input[type=text],input[type=number]{background:var(--panel2);border-color:var(--edge)}
.pf{background:#0D1526;border-color:var(--edge)}
#bnav{background:rgba(9,15,28,.9)!important;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border-top:1px solid var(--edge)!important}
#bmore.open{background:#0D1526!important}

/* ---------- Home ---------- */
.hm-snap{position:relative;border-radius:20px;padding:20px 22px 18px;margin-bottom:18px;border:1px solid rgba(62,240,200,.28);
 background:radial-gradient(700px 260px at 0% 0%,rgba(62,240,200,.14),transparent 70%),radial-gradient(600px 260px at 100% 100%,rgba(168,139,255,.14),transparent 70%),var(--glass);
 -webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);box-shadow:0 0 40px rgba(62,240,200,.07)}
.hm-who{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline;margin-bottom:12px}.hm-you{font:700 24px/1.1 var(--disp)}
.hm-ks{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.hm-k{border-left:2px solid rgba(62,240,200,.45);padding:2px 0 2px 14px;min-width:0}
.hm-k.fut{border-color:rgba(168,139,255,.55)}
.hm-l{font:600 15px var(--disp);color:var(--mute);letter-spacing:.01em}
.hm-n{font:800 68px/.95 var(--disp);letter-spacing:-.01em;font-variant-numeric:tabular-nums;color:var(--ink);text-shadow:0 0 26px rgba(62,240,200,.35);margin:2px 0 4px}
.hm-k.race .hm-n{color:var(--acc)}
.hm-k.fut .hm-n{color:#D9CCFF;text-shadow:0 0 26px rgba(168,139,255,.5)}
.hm-s{font-size:12.5px;color:var(--mute);line-height:1.4}
.hm-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
.hm-grid{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);grid-template-areas:"a c" "a b";gap:16px;align-items:start}
.hm-a{grid-area:a}.hm-b{grid-area:b}.hm-c{grid-area:c}
.hm-card{background:var(--glass);border:1px solid var(--edge);border-radius:18px;padding:16px 16px 12px;-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
.hm-card h2{font:700 24px/1.1 var(--disp);margin:0 0 12px;letter-spacing:.005em}
.hm-power{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.hm-pr{border:1px solid transparent;border-radius:12px;background:rgba(22,33,58,.45)}
.hm-pr.me{border-color:rgba(62,240,200,.45);box-shadow:inset 3px 0 0 var(--acc)}
.hm-pr.open{background:rgba(22,33,58,.85);border-color:rgba(130,160,230,.3)}
.hm-row{all:unset;box-sizing:border-box;width:100%;display:grid;grid-template-columns:40px minmax(0,1fr) minmax(70px,30%) 22px;gap:10px;align-items:center;padding:9px 12px;cursor:pointer;min-height:52px;border-radius:12px}
.hm-row:focus-visible{outline:2px solid var(--acc);outline-offset:-2px}
.hm-row:hover .hm-tn{color:var(--acc)}
.hm-pn{font:800 28px/1 var(--disp);color:var(--mute);text-align:center;font-variant-numeric:tabular-nums}
.hm-pr.me .hm-pn,.hm-pr:first-child .hm-pn{color:var(--acc);text-shadow:0 0 16px rgba(62,240,200,.45)}
.hm-pm{display:flex;flex-direction:column;min-width:0}.hm-tn{font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hm-sub{font-size:12px;color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hm-pv{display:flex;flex-direction:column;gap:4px;align-items:flex-end}.hm-pv b{font:700 20px/1 var(--disp);font-variant-numeric:tabular-nums}
.hm-pv i{display:block;height:4px;border-radius:3px;background:linear-gradient(90deg,rgba(62,240,200,.25),var(--acc));align-self:stretch;max-width:100%;margin-left:auto}
.hm-chev{font:600 20px var(--disp);color:var(--mute);text-align:center}
.hm-win{font-weight:600}.hm-win.now{color:var(--acc)}.hm-win.fut{color:var(--fut)}.hm-win.fade{color:var(--warn)}.hm-win.low{color:var(--mute)}.hm-win.mid{color:var(--mute)}
.hm-sw{display:grid;grid-template-columns:1fr 1fr;gap:14px;padding:4px 14px 14px}
.hm-col h4{font:700 16px var(--disp);margin:6px 0 6px;letter-spacing:.01em}.hm-col.good h4{color:var(--acc)}.hm-col.bad h4{color:var(--warn)}
.hm-col ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.hm-col li{display:grid;grid-template-columns:1fr auto;gap:2px 8px;padding:8px 10px;border-radius:10px;background:rgba(6,10,19,.45);border-left:3px solid var(--acc)}
.hm-col.bad li{border-left-color:var(--warn)}.hm-col.rel li{border-left-color:var(--line)}.hm-col.rel .hm-rk{color:var(--mute)}.hm-col .note{margin:0 0 6px}
.hm-pt{font-weight:700}.hm-rk{font:700 18px/1 var(--disp);font-variant-numeric:tabular-nums}.hm-rk small{font:500 11px Inter,system-ui;color:var(--mute)}
.hm-col.good .hm-rk{color:var(--acc)}.hm-col.bad .hm-rk{color:var(--warn)}
.hm-tx{grid-column:1/-1;font-size:12.5px;color:#C3CDE3;line-height:1.45;white-space:normal}.hm-tx b{color:var(--ink)}
.hm-games{display:grid;grid-template-columns:1fr;gap:8px}
.hm-game{border-radius:12px;background:rgba(22,33,58,.5);padding:10px 12px;border:1px solid transparent}
.hm-game.me{border-color:rgba(62,240,200,.45)}
.hm-gl{display:flex;justify-content:space-between;font-size:11.5px;color:var(--mute);margin-bottom:2px}.hm-game.me .hm-gl span:first-child{color:var(--acc);font-weight:600}
.hm-side{display:flex;justify-content:space-between;gap:10px;align-items:baseline}.hm-side .hm-tn{font-weight:500;color:#C3CDE3}.hm-side.fav .hm-tn{font-weight:700;color:var(--ink)}
.hm-sc{font:700 22px/1.2 var(--disp);font-variant-numeric:tabular-nums}
.hm-odds{display:grid;grid-template-columns:auto 1fr;gap:10px;align-items:center;margin-top:6px;padding-top:6px;border-top:1px solid var(--line)}
.hm-big{font:800 30px/1 var(--disp);color:var(--acc);text-shadow:0 0 18px rgba(62,240,200,.35);font-variant-numeric:tabular-nums}
.hm-odds .note{white-space:normal}
.hm-more{margin:4px 0 6px}
a.hm-tlink{color:inherit;text-decoration:underline dotted rgba(140,155,187,.6);text-underline-offset:3px}a.hm-tlink:hover{color:var(--acc)}
.hm-open{padding:0 14px 14px}.hm-open .hm-tlink{display:inline-block;padding:8px 12px;border-radius:10px;background:rgba(62,240,200,.1);border:1px solid rgba(62,240,200,.35);color:var(--acc);text-decoration:none;font-weight:600}
.hm-st td,.hm-st th{padding:6px 6px}.hm-st td:nth-child(2){overflow:hidden;text-overflow:ellipsis;max-width:180px}
@media(max-width:980px){.hm-ks{grid-template-columns:repeat(2,minmax(0,1fr));row-gap:16px}}
@media(max-width:760px){
 header.top{padding:14px 14px 12px;flex-direction:column;align-items:stretch}
 .hdr-r{flex-direction:row;flex-wrap:wrap;align-items:center;justify-content:space-between}
 .upd{text-align:left}
 h1#lgname{font-size:26px}.mark{width:42px;height:42px;font-size:18px}
 main{padding:14px 12px 110px}
 .hm-snap{padding:16px 14px}.hm-n{font-size:50px}
 .hm-grid{grid-template-columns:1fr;grid-template-areas:"a" "c" "b"}
 .hm-card{padding:14px 10px 10px}
 .hm-row{grid-template-columns:32px minmax(0,1fr) 64px 18px;gap:8px;padding:8px}
 .hm-pn{font-size:24px}
 .hm-sw{grid-template-columns:1fr;padding:2px 8px 12px}
}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
`; document.head.appendChild(st);

  window.HQ2V = window.HQ2V || {};
  window.HQ2V.home = C => { try { return vHome(C); } catch (e) { console.log('home', e); return `<div class="card">Home could not be drawn: ${esc(e.message)}</div>`; } };
  window.HOME.profiles = profiles; window.HOME.points = points; window.HOME.paneHTML = paneHTML; window.HOME.windowTag = windowTag; window.HOME.teamSlug = teamSlug; window.HOME.tlink = tlink; window.HOME.preKick = preKick; window.HOME.RULE = RULE;

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-hmteam]'); if (!b) return;
    const rid = +b.dataset.hmteam; H.open = H.open === rid ? null : rid; const y = scrollY; render(); scrollTo(0, y);
    const r = document.querySelector(`[data-hmteam="${rid}"]`); if (r) r.focus({ preventScroll: true });
  });
  /* hq2.js drew the first screen before this file loaded: draw Home (and the header) again now that it is registered */
  try { if (typeof render === 'function') render(); } catch (e) { console.log('home first render', e); }
})();

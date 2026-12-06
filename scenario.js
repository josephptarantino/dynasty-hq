/* Scenario engine (window.SCN): season simulation of weekly fantasy lineups. Deliberately SEPARATE from core.js (shared valuation):
   it never changes a value, a ranking input or a projection; it only describes what a roster's weekly lineup could look like.
   Reusable by Team Outlook now and trade tools later.

   SCN.season({ pool, weeks, n, seed, mode, spell })
     pool : [{ k, n, pos, team, pts, exit, share }]   pts   = forecast PPR points per game WHEN HE PLAYS (the page's projection)
                                                        exit  = chance of a season exit (0 games): drawn ONCE per simulated season
                                                        share = share of his team's games he appears in, given he isn't out for the season
     weeks: fantasy weeks simulated (default 14). Byes: future NFL schedules are unknown, so each NFL team gets one random bye
            week between weeks 5 and 14 per simulated season (labelled on the page); a bye is not an absence.
     mode : 'indep' (each week independent) or 'spell' (absences come in runs, mean length `spell` games; same average availability)
   Weekly starters: the best legal lineup (league slots, DHQ.lineup) BY FORECAST POINTS among players available before kickoff.
   Never by realized points: there are none in a simulation, and hindsight lineups are not a scenario. */
(function () {
  const S = window.SCN = {};
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  /* PAIRED comparison (Trade Lab): each player's season-exit and weekly availability, and each NFL team's bye, come from their OWN
     random stream keyed by (seed, simulated season, player or team). Two rosters that share a player therefore give him identical
     draws, so the hold-vs-trade difference reflects the players that change hands, not simulation noise.
     SCN.compare({ hold, trade, weeks, n, seed, s0, mode }) -> per-simulated-season mean weekly points for both rosters (same draws). */
  const hash = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  /* one player's availability in one simulated season: depends only on (seed, season index, player key) and his own rates, never on
     which team he is on, so a player who changes teams keeps identical draws in every roster and strategy */
  S.draws = (p, s, seed, weeks = 14, avail = true) => { const r = rng(hash(`${seed}|${s}|p|${p.k}`)); const out = r() < (avail ? p.exit || 0 : 0); const w = [];
    for (let i = 1; i <= weeks; i++) w.push(!out && r() < (avail ? Math.min(Math.max(p.share ?? 1, 0), 1) : 1)); return w; };
  /* weekly score: starters chosen by FORECAST, scored with each player's points. A pool member with `fc` (a future-pick scenario rookie
     whose `pts` is a realized historical result) is selected by `fc`, never by that result: no hindsight. Pools without `fc` are unchanged. */
  S.score = av => { if (!av.some(p => p.fc != null)) return DHQ.lineup(av).total;
    const lu = DHQ.lineup(av.map(p => p.fc != null ? { ...p, pts: p.fc, real: p.pts } : p)); return lu.out.reduce((t, x) => t + (x.p ? (x.p.real != null ? x.p.real : x.p.pts) : 0), 0); };
  S.compare = ({ hold, trade, weeks = 14, n = 400, seed = 2027, s0 = 0, avail = true }) => {
    const H = [], T = [];
    for (let s = s0; s < s0 + n; s++) {
      const avl = {}, byeOf = t => 5 + Math.floor(rng(hash(`${seed}|${s}|bye|${t}`))() * 10);
      const draws = p => avl[p.k] || (avl[p.k] = S.draws(p, s, seed, weeks, avail));
      const season = pool => { let t = 0; for (let wk = 1; wk <= weeks; wk++) { const av = pool.filter(p => (!avail || byeOf(p.team || p.k) !== wk) && draws(p)[wk - 1]); t += S.score(av); } return t / weeks; };
      H.push(season(hold)); T.push(season(trade));
    }
    return { hold: H, trade: T };
  };
  /* merge raw chunks (each run with its own seed) into one summary */
  S.merge = parts => { const tot = [].concat(...parts.map(p => p.tot)).sort((a, b) => a - b), fill = {}, empty = {};
    parts.forEach(p => { Object.entries(p.fill).forEach(([k, v]) => fill[k] = (fill[k] || 0) + v); Object.entries(p.empty).forEach(([k, v]) => empty[k] = (empty[k] || 0) + v); });
    const q = f => tot[Math.floor(f * (tot.length - 1))]; return { mean: tot.reduce((a, b) => a + b, 0) / tot.length, p10: q(.1), p90: q(.9), fill, empty, weeksSimulated: tot.length }; };
  S.season = ({ pool, weeks = 14, n = 1500, seed = 2027, mode = 'indep', spell = 2.7, starters0, raw = false }) => {
    const r = rng(seed); const tot = [], fill = {}, empty = {}; const teams = [...new Set(pool.map(p => p.team || p.k))];
    const st0 = starters0 || new Set(DHQ.lineup(pool.map(p => ({ ...p }))).out.filter(x => x.p).map(x => x.p.k));
    for (let s = 0; s < n; s++) {
      const bye = {}; teams.forEach(t => bye[t] = 5 + Math.floor(r() * 10));
      const live = pool.filter(p => r() >= (p.exit || 0)); const state = {};
      for (let w = 1; w <= weeks; w++) {
        const av = live.filter(p => {
          if (bye[p.team || p.k] === w) return false;
          const sh = Math.min(Math.max(p.share ?? 1, 0), 1);
          if (mode === 'indep') return r() < sh;
          let out = state[p.k] ?? (r() >= sh); const q = (1 - sh) / Math.max(sh * spell, 1e-6);
          out = out ? (r() >= 1 / spell) : (r() < q); state[p.k] = out; return !out; });
        const lu = DHQ.lineup(av); tot.push(lu.total);
        lu.out.forEach(x => { if (!x.p) empty[x.s] = (empty[x.s] || 0) + 1; else if (!st0.has(x.p.k)) fill[x.p.n] = (fill[x.p.n] || 0) + 1; });
      }
    }
    if (raw) return { tot, fill, empty };
    tot.sort((a, b) => a - b); const q = f => tot[Math.floor(f * (tot.length - 1))];
    return { mean: tot.reduce((a, b) => a + b, 0) / tot.length, p10: q(.1), p90: q(.9), fill, empty, weeksSimulated: tot.length };
  };
})();

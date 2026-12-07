/* Weekly Recap view (Dec 6, 2026): a section at the top of Weekly and a card on Home, from dashboard/recap.js (window.RECAP),
   built by tools/build_recap.js from Sleeper (read-only) with core.js market values frozen at recap time. Facts only.
   The GM write-up on top uses only numbers from the recap file (scripts/recap.py check). A recap Joe has not OK'd yet is
   marked "preview"; the live pages only ever get approved (or, after two OKs in a row, auto-published) recaps.
   Team names link to the team pages (#team/<name>). Loaded after teampage.js. */
(function () {
  const OPEN = {};
  document.addEventListener('toggle', ev => { const d = ev.target; if (d && d.dataset && d.dataset.rcd) OPEN[d.dataset.rcd] = d.open; }, true);
  const f1 = x => (x == null || isNaN(x)) ? '–' : (+x).toFixed(1), f2 = x => (x == null || isNaN(x)) ? '–' : (+x).toFixed(2);
  const sg = x => (x > 0 ? '+' : x < 0 ? '−' : '') + f1(Math.abs(x));
  const R = () => { const D = window.RECAP; return D && D.latest != null ? D.weeks[D.latest] : null; };
  const tl = (C, rid, name) => (window.HOME && C && C.byRid[rid]) ? HOME.tlink(C, rid) : esc(name);
  const statusPill = r => r.status === 'draft' ? '<span class="pill rc-draft" title="Not approved yet: only on this Mac\'s preview">preview: waiting for your OK</span>' : '';
  const when = r => new Date(r.built).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

  function tiles(C, r) {
    const g = (lab, x, extra) => `<div class="rc-t"><div class="hm-l">${lab}</div><div class="rc-n">${extra}</div><div class="hm-s">${x}</div></div>`;
    return `<div class="rc-ts">
      ${g('Game of the week', `${tl(C, r.closest.winner.rid, r.closest.winner.team)} ${f2(r.closest.winner.pts)} – ${f2(r.closest.loser.pts)} ${tl(C, r.closest.loser.rid, r.closest.loser.team)}`, `by ${f2(r.closest.margin)}`)}
      ${g('Blowout', `${tl(C, r.blowout.winner.rid, r.blowout.winner.team)} ${f2(r.blowout.winner.pts)} – ${f2(r.blowout.loser.pts)} ${tl(C, r.blowout.loser.rid, r.blowout.loser.team)}`, `by ${f2(r.blowout.margin)}`)}
      ${g('High score', tl(C, r.high.rid, r.high.team), f2(r.high.pts))}
      ${g('Low score', tl(C, r.low.rid, r.low.team), f2(r.low.pts))}</div>`;
  }
  function gmBlock(r) {
    return r.gm ? `<div class="rc-gm"><div class="rc-h">${esc(r.gm.headline)}</div><p>${esc(r.gm.text)}</p><div class="note">Written by the GM agent from the recap's own numbers (checked: every number in it is in the recap file).</div></div>`
      : '<p class="note">No GM write-up yet for this week.</p>';
  }

  function section(C) {
    const r = R(); if (!r) return '';
    const benchRows = r.bench.map(b => `<tr class="${b.rid == S.meRid ? 'me' : ''}"><td>${tl(C, b.rid, b.team)}</td><td class="n">${f2(b.started)}</td><td class="n">${f2(b.best)}</td><td class="n"><b>${f2(b.left)}</b></td></tr>`).join('');
    const race = r.race.slice(0, 6).map(x => `<tr class="${x.rid == S.meRid ? 'me' : ''}"><td class="n">${x.pick}</td><td>${tl(C, x.rid, x.team)}</td><td class="n">${x.w}-${x.l}</td><td class="n">${f2(x.pf)}</td><td class="n">${x.wins_above_worst ? '+' + x.wins_above_worst : '–'}</td></tr>`).join('');
    const P = r.playoffs, seeds = P.seeds.map(x => `<tr class="${x.rid == S.meRid ? 'me' : ''} ${x.seed ? '' : 'rc-out'}"><td class="n">${x.seed || '–'}</td><td>${tl(C, x.rid, x.team)}</td><td class="n">${x.w}-${x.l}</td><td class="n">${f2(x.pf)}</td><td class="n">${x.games_back ? x.games_back : '–'}</td><td class="note">${x.status || ''}</td></tr>`).join('');
    const trade = t => `<li><b>Trade:</b> ${t.sides.map(s => `${tl(C, s.rid, s.team)} got ${s.received.map(g => `${esc(g.asset)} <span class="note">${f1(g.value)}</span>`).join(', ') || 'nothing'} <span class="note">(${f1(s.received_value)} received vs ${f1(s.gave_value)} given: ${sg(s.net)})</span>`).join('; ')}</li>`;
    const add = a => `<li>${tl(C, a.rid, a.team)} ${a.type === 'waiver' ? 'claimed' : 'added'} <b>${esc(a.player)}</b> <span class="note">${esc(a.pos)} · ${f1(a.value)}${a.faab != null ? ' · $' + a.faab : ''}</span>${a.dropped.length ? ` <span class="note">for ${a.dropped.map(d => esc(d.player) + ' ' + f1(d.value)).join(', ')}</span>` : ''}</li>`;
    const mv = (x, up) => `<li><span>${esc(x.player)} <span class="note">${esc(x.pos)} · ${esc(x.owner)}</span></span><b class="${up ? 'up' : 'dn'}">${up ? '▲' : '▼'}${Math.abs(x.change_pct)}%</b></li>`;
    const det = (k, title, body) => `<details class="rc-d" data-rcd="${k}" ${OPEN[k] ? 'open' : ''}><summary><b>${title}</b></summary><div class="rc-db">${body}</div></details>`;
    return `<section class="hm-card rc" id="recap"><div class="rc-top"><h2>Week ${r.week} recap</h2>${statusPill(r)}<span class="note">built ${when(r)} from Sleeper · facts only</span></div>
      ${gmBlock(r)}${tiles(C, r)}
      ${det('bench', 'Points left on the bench', `<div class="rc-sc"><table class="rc-tb"><thead><tr><th>Team</th><th class="n">Started</th><th class="n">Best possible</th><th class="n">Left</th></tr></thead><tbody>${benchRows}</tbody></table></div><p class="note">Best possible = the highest legal lineup from that week's actual points.</p>`)}
      ${det('race', 'Race for the 1.01 and the playoff picture', `<h4>1.01 race (worst record picks first)</h4><div class="rc-sc"><table class="rc-tb"><thead><tr><th class="n">Pick</th><th>Team</th><th class="n">W-L</th><th class="n">PF</th><th class="n">Wins above worst</th></tr></thead><tbody>${race}</tbody></table></div>
        <h4>Playoff picture if the season ended now (${P.teams} teams, seeded by ${esc(P.seeding)}; ${P.regular_season_games_left} regular-season game${P.regular_season_games_left === 1 ? '' : 's'} left)</h4><div class="rc-sc"><table class="rc-tb"><thead><tr><th class="n">Seed</th><th>Team</th><th class="n">W-L</th><th class="n">PF</th><th class="n">Games back</th><th></th></tr></thead><tbody>${seeds}</tbody></table></div>
        <p class="note">"Clinched" and "eliminated" appear only when the math is certain; nothing here is a forecast.</p>`)}
      ${det('moves', `Trades and adds (${r.moves.trades.length} trade${r.moves.trades.length === 1 ? '' : 's'}, ${r.moves.adds.length} add${r.moves.adds.length === 1 ? '' : 's'})`, `${r.moves.trades.length + r.moves.adds.length ? `<ul class="rc-l">${r.moves.trades.map(trade).join('')}${r.moves.adds.map(add).join('')}</ul>` : '<p class="note">No moves this week.</p>'}<p class="note">Market values at recap time (core.js), not at the time of the move.</p>`)}
      ${det('movers', 'Top 5 value risers and fallers', `<div class="rc-mv"><div><h4 class="up">Rising</h4><ul>${r.movers.up.map(x => mv(x, true)).join('')}</ul></div><div><h4 class="dn">Falling</h4><ul>${r.movers.down.map(x => mv(x, false)).join('')}</ul></div></div><p class="note">${esc(r.movers.pool)}.</p>`)}
    </section>`;
  }

  function homeCard(C) {
    const r = R(); if (!r) return '';
    const mine = r.bench.find(b => b.rid == S.meRid);
    return `<section class="hm-card rc-home"><div class="rc-top"><h2>Week ${r.week} recap</h2>${statusPill(r)}</div>
      ${r.gm ? `<div class="rc-h">${esc(r.gm.headline)}</div>` : ''}
      <div class="rc-hl"><span>Game of the week: ${tl(C, r.closest.winner.rid, r.closest.winner.team)} by <b>${f2(r.closest.margin)}</b></span>
      <span>High score: ${tl(C, r.high.rid, r.high.team)} <b>${f2(r.high.pts)}</b></span>
      ${mine ? `<span>You left <b>${f2(mine.left)}</b> on the bench</span>` : ''}</div>
      <button class="g" data-go="wk">Full recap</button></section>`;
  }

  const st = document.createElement('style'); st.textContent = `
.rc{margin-bottom:16px}.rc-top{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:baseline;margin-bottom:8px}.rc-top h2{margin:0!important}
.rc-draft{background:rgba(255,181,71,.15);color:var(--warn);border:1px solid rgba(255,181,71,.4)}
.rc-gm{border-left:3px solid var(--fut);padding:4px 0 4px 14px;margin:6px 0 14px}.rc-gm p{margin:6px 0;line-height:1.55;max-width:78ch}
.rc-h{font:800 24px/1.15 var(--disp);color:var(--ink);text-shadow:0 0 22px rgba(168,139,255,.35)}
.rc-ts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:10px}
.rc-t{border-left:2px solid rgba(62,240,200,.45);padding-left:12px;min-width:0}.rc-t .hm-s{white-space:normal}
.rc-n{font:800 34px/1 var(--disp);color:var(--acc);text-shadow:0 0 18px rgba(62,240,200,.35);margin:4px 0;font-variant-numeric:tabular-nums}
.rc-d{border-top:1px solid var(--line);padding:8px 0}.rc-d summary{cursor:pointer;min-height:28px;display:flex;align-items:center}.rc-db{padding-top:8px}
.rc-d h4{margin:12px 0 6px;font:700 16px var(--disp)}
.rc-sc{overflow-x:auto;-webkit-overflow-scrolling:touch}.rc-tb td,.rc-tb th{padding:5px 6px}.rc-tb tr.rc-out td{opacity:.75}
.rc-l{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px;font-size:13px;line-height:1.5}
.rc-mv{display:grid;grid-template-columns:1fr 1fr;gap:12px}.rc-mv ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}
.rc-mv li{display:flex;justify-content:space-between;gap:8px;padding:6px 8px;border-radius:8px;background:rgba(22,33,58,.5);font-size:13px}
.rc-mv .up{color:var(--acc)}.rc-mv .dn{color:var(--bad)}
.rc-home{margin-bottom:18px}.rc-home .rc-h{font-size:21px;margin-bottom:8px}.rc-hl{display:flex;flex-wrap:wrap;gap:6px 18px;margin-bottom:10px;font-size:13.5px}
@media(max-width:760px){.rc-ts{grid-template-columns:1fr 1fr}.rc-n{font-size:28px}.rc-mv{grid-template-columns:1fr}.rc-h{font-size:21px}.rc-tb{font-size:12.5px}}
`; document.head.appendChild(st);

  /* top of Weekly (the Matchup view) and a card on Home under the snapshot */
  const V = window.HQ2V = window.HQ2V || {};
  const baseWk = V.wk, baseHome = V.home;
  if (baseWk) V.wk = C => { let s = ''; try { s = section(C); } catch (e) { console.log('recap', e); } return s + baseWk(C); };
  if (baseHome) V.home = C => { const h = baseHome(C); let c = ''; try { c = homeCard(C); } catch (e) { console.log('recap card', e); }
    const i = h.indexOf('</section>'); return c && i >= 0 ? h.slice(0, i + 10) + c + h.slice(i + 10) : h; };
  window.RECAPV = { section, homeCard };
  try { if (typeof render === 'function' && (tab === 'home' || tab === 'wk')) render(); } catch (e) { console.log('recap first render', e); }
})();

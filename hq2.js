/* Dynasty HQ v2 layer: grouped tabs, Home (since last sync), Team Outlook (tested 2027-2029 projections),
   Offseason planner (positional needs + trades within 10%), richer player pages with charts, phone bottom nav.
   Loaded after the main script; it hooks render() through window.HQ2nav / HQ2bnav / HQ2V / HQ2after. */
(function(){
const H=window.HQ2={focus:null,pkOK:false,needPos:null};
const GROUPS=[
 ['home','🏠','Home',[['home','Today']]],
 ['weekly','📅','Weekly',[['wk','Matchup'],['wkscore','Scoreboard'],['wkhist','Week by week']]],
 ['team','🧢','My Team',[['team','Roster'],['picks','Picks'],['prog','Progression'],['watch','Watchlist']]],
 ['outlook','📈','Team Outlook',[['outlook','2027–2029 outlook'],['y28','2027 lineup builder']]],
 ['trades','🤝','League & Trades',[['coach','🧠 Coach'],['plan','Offseason planner'],['trade','Trade Lab'],['league','League & Targets'],['teams','Team Rankings']]],
 ['draft','🎯','Draft',[['rookie','Rookie draft'],['prospects','Prospects']]],
 ['players','🔎','Players',[['values','All players']]],
 ['hood','⚙️','Under the hood',[['news','News & model'],['formulas','Formula sheet'],['setup','Connect league']]]];
const grpOf=k=>GROUPS.find(g=>g[3].some(s=>s[0]===k))||GROUPS[0];
const YRS=[2027,2028,2029];
const nm=id=>{const r=DATA.players[id];return r?r[0]:String(id);};
const pp=id=>{const r=DATA.players[id];return r?r[1]:'';};
const mp=id=>MODEL.players[id]||null;
/* MISSING vs ZERO (Checkpoint 8, Joe's option A, Dec 10 2026): a player has a forecast for season i only if the model has one (tr[i]).
   A real projected 0 stays 0. A player with NO forecast is left out of every lineup pool and listed as missing, so the total is marked
   incomplete ("#N or better": a missing player can only add points). Never filled in from market values. */
const hasF=(id,i)=>{const m=mp(id);return!!(m&&m.tr&&m.tr[i]);};
const unmodeled=(C,rid,i,ids)=>(ids||C.byRid[rid].players).filter(id=>POS.includes(pp(id))&&!hasF(id,i));
const pj=(id,i)=>{const m=mp(id);return m&&m.tr&&m.tr[i]?m.tr[i][0]:0;};
const tName=(C,rid)=>(C.byRid[rid]||{}).name||('Team '+rid);
const pcol=p=>`var(--${p},#999)`;
/* values come from core.js (DHQ): market = neutral price, identical in every tab */
const mval=id=>{const r=DATA.players[id];if(!r)return 0;return Math.max(0,mvB(r)||0);};
const npv=p=>DHQ.pick(p,'market');
function neutral(C){const v={};C.teams.forEach(t=>{v[t.rid]=DHQ.team(C,t.rid,'market');});return v;}
const fmtAgo=ms=>{const h=(Date.now()-ms)/36e5;return h<1?'under an hour ago':h<24?Math.round(h)+' h ago':Math.round(h/24)+' days ago';};

/* ---------- charts (plain SVG, theme colours) ---------- */
function lineChart(o){const W=o.w||560,Hh=o.h||200,L=40,R=o.series.some(s=>s.label)?96:12,T=12,B=26;const xs=o.x;const n=xs.length;
  const all=[];o.series.forEach(s=>{s.y.forEach(v=>v!=null&&all.push(v));(s.lo||[]).forEach(v=>v!=null&&all.push(v));(s.hi||[]).forEach(v=>v!=null&&all.push(v));});if(o.hline!=null)all.push(o.hline);
  if(!all.length)return'';let mn=o.min??Math.min(...all),mx=Math.max(...all);if(mx===mn){mx+=1;mn-=1;}const pad=(mx-mn)*.08;mn=o.min??Math.max(0,mn-pad);mx+=pad;
  const X=i=>L+(n===1?(W-L-R)/2:i*(W-L-R)/(n-1)),Y=v=>T+(Hh-T-B)*(1-(v-mn)/(mx-mn));
  const ticks=4,g=[];const tf=o.fmt&&(mx-mn)>=8?o.fmt:(v=>v.toFixed(mx-mn<3?1:0));for(let k=0;k<=ticks;k++){const v=mn+(mx-mn)*k/ticks;g.push(`<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${L-6}" y="${Y(v)+4}" text-anchor="end" font-size="10.5" fill="var(--mute)">${tf(v)}</text>`);}
  const xl=xs.map((t,i)=>(n<=10||i%Math.ceil(n/8)===0||i===n-1)?`<text x="${X(i)}" y="${Hh-8}" text-anchor="middle" font-size="10.5" fill="var(--mute)">${t}</text>`:'').join('');
  const ser=o.series.map(s=>{let band='';if(s.lo&&s.hi){const up=s.hi.map((v,i)=>v==null?null:[X(i),Y(v)]).filter(Boolean),dn=s.lo.map((v,i)=>v==null?null:[X(i),Y(v)]).filter(Boolean).reverse();
      if(up.length>1)band=`<polygon points="${[...up,...dn].map(p=>p.join(',')).join(' ')}" fill="${s.c}" opacity=".14"/>`;}
    const segs=[];for(let i=0;i<n-1;i++){if(s.y[i]==null||s.y[i+1]==null)continue;const d=s.dash&&s.dash[i+1];segs.push(`<line x1="${X(i)}" y1="${Y(s.y[i])}" x2="${X(i+1)}" y2="${Y(s.y[i+1])}" stroke="${s.c}" stroke-width="${s.wd||2.4}" ${d?'stroke-dasharray="5 4" opacity=".7"':''} stroke-linecap="round"/>`);}
    const dots=s.y.map((v,i)=>v==null?'':`<circle cx="${X(i)}" cy="${Y(v)}" r="${s.r??3.2}" fill="${s.c}"><title>${esc((s.name?s.name+' · ':'')+xs[i]+': '+(o.fmt||(v=>v.toFixed(1)))(v))}</title></circle>`).join('');
    return band+segs.join('')+dots;}).join('');
  const labs=o.series.filter(s=>s.label&&s.y[n-1]!=null).map(s=>({s,y:Y(s.y[n-1])+4})).sort((a,b)=>a.y-b.y);for(let i=1;i<labs.length;i++)if(labs[i].y-labs[i-1].y<12)labs[i].y=labs[i-1].y+12;
  const labTxt=labs.map(l=>`<text x="${X(n-1)+6}" y="${l.y}" font-size="10.5" fill="${l.s.c}">${esc(l.s.label)}</text>`).join('');
  const hl=o.hline!=null?`<line x1="${L}" x2="${W-R}" y1="${Y(o.hline)}" y2="${Y(o.hline)}" stroke="var(--warn)" stroke-dasharray="3 4"/><text x="${W-R}" y="${Y(o.hline)-4}" text-anchor="end" font-size="10.5" fill="var(--warn)">${esc(o.hlab||'')}</text>`:'';
  return`<svg viewBox="0 0 ${W} ${Hh}" style="width:100%;height:auto;max-height:${Hh+20}px" role="img">${g.join('')}${hl}${ser}${labTxt}${xl}</svg>`;}
function hbar(rows,o={}){const mx=Math.max(...rows.map(r=>Math.abs(r.v)),1e-9);
  return`<div class="hb">${rows.map(r=>`<div class="hb-r ${r.me?'me':''}"><span class="hb-l">${r.l}</span><span class="hb-t"><i style="width:${Math.max(2,Math.abs(r.v)/mx*100)}%;background:${r.c||(r.me?'var(--acc)':'var(--acc2)')}"></i></span><span class="hb-v">${(o.fmt||(v=>v.toFixed(1)))(r.v)}</span></div>`).join('')}</div>`;}

/* ---------- lineups by year (tested projections) ---------- */
const SL=['QB','RB','RB','WR','WR','TE','FLEX','FLEX'];const ok=(s,p)=>s==='FLEX'?['RB','WR','TE'].includes(p):s===p;
function lineup(pool){return DHQ.lineup(pool);}   /* one legal-lineup function for every tab (core.js), slots from the league's settings */
function rookiesOf(C,rid){return C.picks.filter(p=>p.own===rid&&p.y===C.years[0]&&p.rookie).map(p=>{const f=(MODEL.pros[p.rookie[0]]&&MODEL.pros[p.rookie[0]].avg)?(MODEL.pros[p.rookie[0]].avg[3]||0):null;
  const br=f==null?DHQ.rookieBase(p.code,p.rookie[1]):null;   /* no forecast of his own: base rate of his rookie round + position (labelled), Joe's choice Dec 7, 2026 */
  return{k:'r'+p.code,n:p.rookie[0],pos:p.rookie[1],rk:1,code:p.code,ppg:f!=null?f:br?br.ppg:null,br};});}   /* null = no forecast and no base rate: left out of totals, never 0 */
function pools(C,rid,i,ids){const ps=(ids||C.byRid[rid].players).filter(id=>POS.includes(pp(id))&&hasF(id,i)).map(id=>({k:id,id,n:nm(id),pos:pp(id),pts:pj(id,i)}));
  rookiesOf(C,rid).filter(r=>r.ppg!=null).forEach(r=>ps.push({k:r.k,n:r.n,pos:r.pos,pts:r.ppg,rk:1,code:r.code}));return ps;}
function outlook(C){if(H._ol&&H._ol.C===C)return H._ol.o;const o={};
  C.teams.forEach(t=>{const rk=rookiesOf(C,t.rid),miss=rk.filter(r=>r.ppg==null).map(r=>({n:r.n,code:r.code})),based=rk.filter(r=>r.br).map(r=>({n:r.n,code:r.code,br:r.br})),wf=rk.length-miss.length-based.length;o[t.rid]=YRS.map((y,i)=>Object.assign(lineup(pools(C,t.rid,i)),{missing:miss.concat(unmodeled(C,t.rid,i).map(id=>({n:nm(id),id,nf:1}))),based,with:wf}));});
  /* rank only complete totals; incomplete ones (a rookie with no forecast left out) are not comparable: rank=null, excluded from the median */
  o.nRanked=YRS.map((y,i)=>DHQ.rankComplete(C.teams,t=>o[t.rid][i],(t,r)=>o[t.rid][i].rank=r));
  YRS.forEach((y,i)=>DHQ.rankAll(C.teams,t=>o[t.rid][i]));   /* rk = rank among all 12 (incomplete = "#N or better") */
  const med=YRS.map((y,i)=>{const v=C.teams.filter(t=>o[t.rid][i].rank!=null).map(t=>o[t.rid][i].total).sort((a,b)=>a-b);return v[Math.floor(v.length/2)];});o.med=med;
  H._ol={C,o};return o;}
/* positional strength: best starters at each position (QB1, RB2, WR3, TE1), points per week */
const SN={QB:1,RB:2,WR:3,TE:1};
function posStr(C,rid,i,ids){const ps=pools(C,rid,i,ids),o={};POS.forEach(p=>{o[p]=ps.filter(x=>x.pos===p).sort((a,b)=>b.pts-a.pts).slice(0,SN[p]).reduce((s,x)=>s+x.pts,0);});return o;}

/* ---------- nav ---------- */
window.HQ2nav=function(nav){const g=grpOf(tab);
  nav.innerHTML=GROUPS.map(G=>`<button class="${G[0]===g[0]?'on':''} ${G[0]==='hood'?'hood':''}" data-g="${G[0]}">${G[0]==='hood'?G[1]+' ':''}${G[2]}</button>`).join('');
  nav.querySelectorAll('button').forEach(b=>b.onclick=()=>{const G=GROUPS.find(x=>x[0]===b.dataset.g);tab=G[3][0][0];render();scrollTo(0,0);});
  let sn=document.getElementById('subnav');if(!sn){sn=document.createElement('div');sn.id='subnav';nav.after(sn);}
  /* sub-tab chips in their own scroller + a phone-only "Jump to" button (phone: the row stays pinned at the top; Joe, Dec 7, 2026) */
  sn.innerHTML=`<div class="sn-chips">${g[3].length>1?g[3].map(([k,l])=>`<button class="chip ${tab===k?'on':''}" data-st="${k}">${l}</button>`).join(''):`<span class="sn-g">${g[1]} ${g[2]}</span>`}</div><button class="sn-j" type="button" aria-haspopup="true" hidden>☰ Jump to</button>`;
  sn.classList.toggle('one',g[3].length<2);sn.style.display='';
  sn.querySelectorAll('[data-st]').forEach(b=>b.onclick=()=>{tab=b.dataset.st;render();scrollTo(0,0);});
  const on=sn.querySelector('.chip.on'),sc=sn.querySelector('.sn-chips');if(on&&sc)sc.scrollLeft=Math.max(0,on.offsetLeft-sc.offsetLeft-(sc.clientWidth-on.offsetWidth)/2);};   /* keep the current sub-tab in view, never scrolls the page */
window.HQ2bnav=function(){const b=document.getElementById('bnav'),m=document.getElementById('bmore');if(!b)return;const g=grpOf(tab);
  const W=window.WEEK;const inSeason=!!(W&&+W.week>=1&&+W.scored<(+W.regEnd||14)+3);   /* Joe, Dec 8, 2026: during the season the lineup / Win-Tank switch is one tap away */
  const main=inSeason?['home','weekly','team','trades','draft']:['home','team','outlook','trades','draft'];const inMore=!main.includes(g[0]);const short={home:'Home',weekly:'Weekly',team:'Team',outlook:'Outlook',trades:'Trades',draft:'Draft'};
  b.innerHTML=main.map(k=>{const G=GROUPS.find(x=>x[0]===k);return`<button class="${g[0]===k?'on':''}" data-bg="${k}"><span class="i">${G[1]}</span>${short[k]}</button>`;}).join('')+`<button class="${inMore?'on':''}" data-bg="__more"><span class="i">☰</span>More</button>`;
  m.innerHTML=GROUPS.filter(G=>!main.includes(G[0])).map(G=>G[3].map(([k,l])=>`<button class="${tab===k?'on':''}" data-bt="${k}">${G[1]} ${G[2]}${G[3].length>1?' · '+l:''}</button>`).join('')).join('');
  b.querySelectorAll('button').forEach(x=>x.onclick=()=>{if(x.dataset.bg==='__more'){m.classList.toggle('open');return;}m.classList.remove('open');tab=GROUPS.find(G=>G[0]===x.dataset.bg)[3][0][0];render();scrollTo(0,0);});
  m.querySelectorAll('button').forEach(x=>x.onclick=()=>{m.classList.remove('open');tab=x.dataset.bt;render();scrollTo(0,0);});};

/* ---------- HOME ---------- */
function txLine(C,x){const me=x.rids.includes(S.meRid);const who=x.rids.map(r=>esc(tName(C,r))).join(' ↔ ');
  if(x.type==='trade'){const side=x.rids.map(r=>{const got=Object.entries(x.adds).filter(([,to])=>to==r).map(([id])=>`<a href="#" class="pl" data-pid="${esc(id)}">${esc(nm(id))}</a>`);
      const pk=x.picks.filter(p=>p.to==r).map(p=>`${p.y} ${ORD[p.rd]||('R'+p.rd)}${p.orig!=p.from?` (${esc(tName(C,p.orig))})`:''}`);return`<div><b>${esc(tName(C,r))}</b> gets ${[...got,...pk].join(', ')||'nothing'}</div>`;}).join('');
    return`<div class="tx ${me?'me':''}"><span class="tag t-HOLD">TRADE</span> <span class="note">${fmtDT(x.ts)}</span>${side}</div>`;}
  const a=Object.keys(x.adds).map(id=>`<span class="ok">+ <a href="#" class="pl" data-pid="${esc(id)}">${esc(nm(id))}</a></span>`),d=Object.keys(x.drops).map(id=>`<span style="color:var(--bad)">− ${esc(nm(id))}</span>`);
  return`<div class="tx ${me?'me':''}"><span class="tag t-DEPTH">${x.type==='waiver'?'WAIVER':'FREE AGENT'}</span> <b>${who}</b> ${[...a,...d].join(' · ')} <span class="note">${fmtDT(x.ts)}</span></div>`;}
/* League activity (was on Home until the Dec 6, 2026 Home redesign; now the top of League & Trades -> League & Targets):
   deadline, data ages, moves in the latest sync, value movers. Trade candidates live in the Offseason planner; team value bars in the table below. */
function vActivity(C){const LG=window.LEAGUE||{};const me=C.byRid[S.meRid];
  const since=LG.prevTs||((LG.ts||Date.now())-864e5);const tx=(LG.tx||[]).filter(x=>x.ts>since);const wk=(LG.tx||[]).filter(x=>x.ts>Date.now()-7*864e5&&x.ts<=since);
  const mine=me.players.filter(id=>POS.includes(pp(id)));
  const mov=mine.map(id=>({id,t:DATA.players[id]?DATA.players[id][8]:null,v:C.vals[id]||0})).filter(x=>x.t!=null&&x.v>=1).sort((a,b)=>b.t-a.t);
  const up=mov.filter(x=>x.t>0).slice(0,5),dn=mov.filter(x=>x.t<0).slice(-5).reverse();
  const lg=Object.entries(DATA.players).filter(([id,r])=>POS.includes(r[1])&&r[5]&&r[5]<=150&&r[8]!=null).map(([id,r])=>({id,t:r[8]}));
  const lup=[...lg].sort((a,b)=>b.t-a.t).slice(0,5),ldn=[...lg].sort((a,b)=>a.t-b.t).slice(0,5);
  const mvRow=x=>`<div class="li"><a href="#" class="pl" data-pid="${esc(x.id)}">${esc(nm(x.id))}</a> ${posTag(pp(x.id))} <span class="note">${C.owner[x.id]==S.meRid?'':esc(C.byRid[C.owner[x.id]]?.name||'free agent')}</span><span class="v">${trendTxt(x.t)}</span></div>`;
  return`<div class="card" id="actcard"><h3>League activity</h3>
   <div class="note">${esc(C.deadline.text)}</div>
   <div class="note" style="margin-top:4px">League synced ${LG.ts?fmtDT(LG.ts)+' ('+fmtAgo(LG.ts)+')':'never'} · player values as of ${fmtD(DATA.asof)} · KTC ${fmtD(DATA.ktcasof||'')} · FantasyCalc ${fmtD(DATA.fcasof||'')}${DATA.fcstale?' <span class="pill" style="color:var(--bad)" title="'+esc(DATA.fcnote||'')+'">FantasyCalc stale</span>':''}${DATA.ktcstale?` <span class="pill lbl lbl-missing" title="${esc(DATA.ktcnote||'KTC values are not from the latest pull')}">KTC stale</span>`:''}</div></div>
  <div class="two"><div class="card"><h3>New in the latest sync <span class="note">(${fmtDT(since)} → ${fmtDT(LG.ts||Date.now())})</span></h3>${tx.length?tx.map(x=>txLine(C,x)).join(''):'<p class="note">No trades, waivers or free-agent moves between those two syncs. Moves after the latest sync appear once the data is refreshed.</p>'}
    ${wk.length?`<details style="margin-top:8px"><summary class="note">Earlier this week (${wk.length})</summary>${wk.map(x=>txLine(C,x)).join('')}</details>`:''}</div>
   <div class="card"><h3>Your players: biggest value moves (4 weeks)</h3>${up.map(mvRow).join('')||'<p class="note">No risers.</p>'}${dn.map(mvRow).join('')}
    <p class="note">Values update weekly (FantasyPros/DynastyProcess), so this list changes once a week, not daily.</p></div></div>
  <div class="card"><h3>League-wide movers (top 150)</h3>${lup.map(mvRow).join('')}${ldn.map(mvRow).join('')}</div>`;}

/* ---------- OUTLOOK ---------- */
/* Team Outlook back-test (docs/OUTLOOK_BACKTEST_REPORT.md; numbers copied from build/outlook_backtest/report.json + extra_season_lineup.json,
   checked by tests/check_outlook_trust.js). Index 0/1/2 = 1/2/3 seasons ahead = YRS[0]/YRS[1]/YRS[2]. real = share of teams projected #k
   that finished top 4 in their REAL league (all trades and rookies included), target seasons 2024-25; realCI = 95% range resampling whole leagues. */
const OLBT={"built":"2026-12-05","chains":[85,47,34],"teams":[1472,886,572],"rho":[0.457,0.555,0.498],"rhoLast":[0.353,0.295,0.112],"rhoMkt":[0.431,0.537,0.515],"rhoReal":[0.431,0.394,0.331],"real":{"1":[0.715,0.649,0.542],"2":[0.554,0.623,0.583],"3":[0.485,0.468,0.396],"123":[0.585,0.58,0.507]},"realCI":{"1":[[0.635,0.792],[0.537,0.756],[0.38,0.688]],"2":[[0.469,0.64],[0.521,0.72],[0.429,0.729]],"3":[[0.394,0.578],[0.362,0.571],[0.255,0.553]],"123":[[0.532,0.64],[0.528,0.634],[0.424,0.587]]},"same":{"1":[0.754,0.696,0.725],"2":[0.562,0.772,0.686],"3":[0.423,0.658,0.451],"123":[0.579,0.709,0.621]},"leanWeekly":[-17.6,-9.6,1.0],"leanPPG":[-9.1,-6.1,-0.2]};
const pct0=x=>Math.round(x*100)+'%';
function olTrust(C,ol,mo){
  const rows=[['1','#1'],['2','#2'],['3','#3'],['123','#1–3 pooled']];
  /* your rank among all 12 totals (DHQ.rankAll): the same number the table, Home and team pages show; an incomplete total is a floor */
  const eff=YRS.map((y,i)=>({k:mo[i].rk,floor:!!mo[i].floor}));
  const mine=YRS.map((y,i)=>{const e=eff[i];
    const note=e.floor?` <span class="note">(#${e.k} or better: your total leaves out ${esc(DHQ.missText(mo[i].missing))}, who has no forecast yet; the #${e.k} row is the cautious read)</span>`:'';
    if(e.k>3)return`<li><b>${y}:</b> projected #${e.k}${note}. The test measured #1–3 only; a random team finishes top 4 about 1 time in 3.</li>`;
    const v=OLBT.real[String(e.k)][i],ci=OLBT.realCI[String(e.k)][i];
    return`<li><b>${y}</b> (${i+1} season${i?'s':''} ahead): projected #${e.k} → finished top 4 in their real league <b>about ${Math.round(v*10)} in 10</b> times (${pct0(v)}, range ${pct0(ci[0])}–${pct0(ci[1])})${note}.</li>`;}).join('');
  const cell=(k,i)=>{const v=OLBT.real[k][i],ci=OLBT.realCI[k][i],hit=eff[i]&&String(eff[i].k)===k;return`<td class="n"${hit?' style="background:#173326"':''}>${hit?'<b>':''}${pct0(v)}${hit?'</b>':''} <span class="note">${pct0(ci[0])}–${pct0(ci[1])}</span></td>`;};
  return`<div class="card" id="oltrust"><h3>How far to trust these ranks ${DHQ.tag('base rate','What happened to real teams in a back-test on public leagues: not fitted, not a promise')}</h3>
   <p class="note" style="margin-top:0">Back-tested ${OLBT.built} on real teams in public 1QB full-PPR dynasty leagues (${OLBT.chains.join(' / ')} leagues for 1 / 2 / 3 seasons ahead): each roster was projected with this page's method using only what was known at the start of a season, then compared with what happened (target seasons 2024–25, which no method choice looked at).</p>
   <p><b>What holds up is the ORDER of teams.</b> Within a league, teams projected higher did score higher: rank agreement ${OLBT.rho.map(x=>x.toFixed(2)).join(' / ')} for 1 / 2 / 3 seasons ahead (1 = perfect order, 0 = none). That is clearly better than ranking by last season's points (${OLBT.rhoLast.map(x=>x.toFixed(2)).join(' / ')}) and about the same as simply adding up each roster's market values (${OLBT.rhoMkt.map(x=>x.toFixed(2)).join(' / ')}): not better.</p>
   <p><b>Read the totals as a ranking, not a points forecast.</b> Their level depends on the yardstick: next-season (${YRS[0]}) totals ran <b>about ${Math.abs(OLBT.leanWeekly[0]).toFixed(0)} points a week low</b> against the best lineup each roster could have set week by week (about ${Math.abs(OLBT.leanPPG[0]).toFixed(0)} low against players' per-game averages), ${Math.abs(OLBT.leanWeekly[1]).toFixed(0)} low two seasons ahead and about right three seasons ahead. Counting missed games as zero they run high instead (note under the chart).</p>
   <div class="scroll"><table><tr><th>Projected rank in your league</th>${YRS.map((y,i)=>`<th class="n">${y} <span class="note">${i+1} ahead</span></th>`).join('')}</tr>${rows.map(([k,l])=>`<tr><td>${l} → finished top 4</td>${[0,1,2].map(i=>cell(k,i)).join('')}</tr>`).join('')}</table></div>
   <ul style="margin:8px 0 4px 18px;padding:0">${mine}</ul>
   <p class="note">Real league results include every team's later trades, rookies and waiver moves. If nobody had moved (same rosters, best lineup each week) the rates were higher, e.g. ${pct0(OLBT.same['2'][1])} for #2 two seasons ahead. A random team finishes top 4 about 1 time in 3. Ranges are 95% intervals from resampling whole leagues; there are only two clean seasons, and the same star players sit on many teams, so treat them as rough. Neighbouring ranks overlap a lot: the pooled #1–3 row is the steadier number. Details: docs/OUTLOOK_BACKTEST_REPORT.md.</p></div>`;}
function vOutlook(C){const ol=outlook(C),me=C.byRid[S.meRid],mo=ol[S.meRid];const hz=(MODEL.meta||{}).hz||{};
  /* complete teams by rank first; incomplete (not comparable) teams after them */
  const others=[...C.teams].sort((a,b)=>ol[a.rid][1].rk-ol[b.rid][1].rk||ol[b.rid][1].total-ol[a.rid][1].total);
  const top=others.filter(t=>t.rid!=S.meRid&&ol[t.rid][1].rank!=null).slice(0,3);const cols=['var(--acc2)','var(--warn)','var(--QB)'];
  const nar=innerWidth<760;const chart=lineChart({x:YRS.map(String),w:nar?380:560,h:nar?280:220,fmt:v=>v.toFixed(0),series:[{y:YRS.map((y,i)=>mo[i].total),c:'var(--acc)',wd:3.4,name:me.name,label:'You'},...top.map((t,k)=>({y:YRS.map((y,i)=>ol[t.rid][i].total),c:cols[k],wd:1.6,r:2.4,name:t.name,label:t.name.slice(0,12)})),{y:ol.med,c:'var(--mute)',wd:1.2,r:0,dash:[0,1,1],name:'League median',label:'median'}]});
  const ps=POS.map(p=>({p,v:YRS.map((y,i)=>posStr(C,S.meRid,i)[p]),m:YRS.map((y,i)=>{const v=C.teams.map(t=>posStr(C,t.rid,i)[p]).sort((a,b)=>a-b);return v[Math.floor(v.length/2)];})}));
  const cell=(v,m)=>{const d=v-m;return`<td class="n" style="background:${d>=1.5?'#173326':d<=-1.5?'#3a1f22':'transparent'}">${v.toFixed(1)} <span class="note">${d>=0?'+':''}${d.toFixed(1)}</span></td>`;};
  const rows=me.players.filter(id=>POS.includes(pp(id))&&mp(id)).map(id=>{const m=mp(id);return{id,m,age:m.age,v:C.vals[id]||0};}).sort((a,b)=>pj(b.id,1)-pj(a.id,1));
  const tt=(m,i)=>m.tt?m.tt[i]:0;
  const prow=r=>`<tr><td><a href="#" class="pl" data-pid="${esc(r.id)}">${esc(nm(r.id))}</a> ${posTag(pp(r.id))}</td><td class="n">${r.age??'–'}</td>${[0,1,2].map(i=>{const t=r.m.tr[i];return`<td class="n"><b>${f1(t[0])}</b> <span class="note">${f1(t[1])}–${f1(t[2])}${tt(r.m,i)?'':' *'}</span></td>`;}).join('')}<td class="n">${r.m.peak||'–'}</td><td class="n">${r.m.sell===0?'<span class="note">depth</span>':r.m.sell||'–'}</td><td class="n">${r.m.tr[1][3]!=null?r.m.tr[1][3]+'%':'–'}</td></tr>`;
  const window_=YRS.map((y,i)=>mo[i].rk<=4?y:null).filter(Boolean);const myRk=mo.map(x=>x.rk);const orb=i=>mo[i].floor?' or better':'';
  const EV=((MODEL.meta||{}).eval||{});const ER=EV.report||{};const MN={persistence:'last season',market:'market value',comps:'comps',blend_one:'comps+market blend',blend_h:'horizon blend'};
  const hzRow=p=>Object.values(ER[p]||{}).map(d=>{const f=d.rmse_final||{},c=d.chosen,ref=(d.final_chosen_vs||{});const x=k=>f[k]!=null?f[k].toFixed(2):'–';
    const vsM=c!=='market'&&ref.market?`${ref.market.diff>0?'+':''}${ref.market.diff.toFixed(2)} [${ref.market.ci95[0].toFixed(2)}, ${ref.market.ci95[1].toFixed(2)}]`:'–';
    return`<tr><td>${p}</td><td class="n">${YRS[0]+d.h-1}</td><td class="n">${d.n_dev} / ${d.n_final}</td><td>${MN[c]||c}${d.chosen_is_baseline?' <span class="note">(simple baseline kept)</span>':''}</td><td class="n"><b>${x(c==='persistence'?'persistence':c)}</b></td><td class="n">${x('market')}</td><td class="n">${x('persistence')}</td><td class="n">${x('blend_one')}</td><td class="n">${vsM}</td><td class="n">${d.final_band_cover_residual!=null?(d.band_widen>1&&d.final_band_cover_widened!=null?`${Math.round(d.final_band_cover_widened*100)}% <span class="note" title="Range widened ×${d.band_widen} (chosen on 2022-23 only; docs/RANGE_WIDEN_RULES.md). Before: ${Math.round(d.final_band_cover_residual*100)}%. Not blind: the Dec 4 audit had already seen this period.">(was ${Math.round(d.final_band_cover_residual*100)}%, ×${d.band_widen})</span>`:Math.round(d.final_band_cover_residual*100)+'%'):'–'}</td><td class="n">${d.final_starter_skill==null?'<span class="note">not tested</span>':d.final_starter_skill>0?Math.round(d.final_starter_skill*100)+'%':'<span style="color:var(--bad)">none</span>'}</td></tr>`;}).join('');
  return`<div class="hero"><b>Your window:</b> ${window_.length?`top-4 lineup projected in ${window_.join(', ')}`:(()=>{const b=Math.min(...myRk),i=mo.findIndex(x=>x.rk===b);return`no top-4 lineup projected through 2029 yet; best is #${b}${orb(i)} (${YRS[i]})`;})()}.
   <div class="note" style="margin-top:6px">Every number below is a weekly PPR average for the best legal lineup (QB, 2 RB, 2 WR, TE, 2 FLEX), using each player's tested projection and your 2027 mock-draft rookies. Ranges are the middle 50% of outcomes.</div></div>
  ${olTrust(C,ol,mo)}
  <div class="card"><h3>Projected starting lineup, points per week</h3>${chart}<p class="note">Green = you, three strongest 2028 teams, grey = league median. ${(()=>{const pe=((window.AVAIL&&AVAIL.meta.evidence)||{}).pipeline||{};const b=['1','2','3'].map(k=>pe[k]&&pe[k].final?pe[k].final.bias_full:null);return b.every(x=>x!=null)?`<b>Compare teams within a season, not one season with the next:</b> in testing these full-availability totals ran high, more so further ahead (about ${b.map(x=>'+'+x.toFixed(0)).join(', ')} pts/wk one, two and three seasons ahead), so a line that rises across seasons is partly that drift, not improvement. Teams 2–3 seasons ahead that are a few points apart are within the error.`:''})()}</p></div>
  <div class="two"><div class="card scroll"><h3>Your strength by position vs league median</h3><table><tr><th>Pos</th>${YRS.map(y=>`<th class="n">${y}</th>`).join('')}</tr>${ps.map(r=>`<tr><td>${posTag(r.p)} <span class="note">top ${SN[r.p]}</span></td>${r.v.map((v,i)=>cell(v,r.m[i])).join('')}</tr>`).join('')}</table>
    <p class="note">Red = you're 1.5+ points a week below the median team at that position: that's where to add.</p><button class="g" data-go="coach">Find trades that fix this →</button></div>
   <div class="card scroll" style="grid-column:1/-1"><h3>Every team's lineup by year</h3><table><tr><th>Team</th>${YRS.map(y=>`<th class="n">${y}</th>`).join('')}<th class="n" title="Total market value of every pick the team owns, ${YRS[0]}-${YRS[2]} (the same number as Picks on the team page)">Picks</th></tr>${(()=>{const pkv=r=>DHQ.team(C,r,'market').pk,pkr={};[...C.teams].sort((a,b)=>pkv(b.rid)-pkv(a.rid)).forEach((t,k)=>pkr[t.rid]=k+1);
     return others.map(t=>`<tr class="${t.rid==S.meRid?'me':''}"><td>${esc(t.name)}</td>${YRS.map((y,i)=>`<td class="n">${DHQ.rankText(ol[t.rid][i])} <span class="note">${ol[t.rid][i].total.toFixed(1)}</span>${DHQ.incomplete(ol[t.rid][i].missing)}${DHQ.baseTag(ol[t.rid][i])}</td>`).join('')}<td class="n pkcol">#${pkr[t.rid]} <span class="note">${pkv(t.rid).toFixed(1)}</span></td></tr>`).join('');})()}</table><p class="note">${esc(DHQ.coverage(C.teams.map(t=>ol[t.rid][0])).text)}${(()=>{const bs=C.teams.filter(t=>ol[t.rid][0].based.length);return bs.length?` <b>Base rate</b>: a rookie with no forecast of his own (no NFL big-board rank) counts at the typical year-1 average of past rookies taken in the same rookie round at his position (${bs.map(t=>`${esc(t.name)}: ${esc(DHQ.baseText(ol[t.rid][0].based))}`).join('; ')}). What happened historically, not a forecast of him.`:'';})()} Every team is ranked by its total. An incomplete total leaves out a rookie with no forecast yet; a rookie can only add points, so that team shows "#N or better".${(()=>{const inc=C.teams.filter(t=>ol[t.rid][0].floor);return inc.length?` Left out: ${inc.map(t=>`${esc(t.name)}: ${esc(DHQ.missText(ol[t.rid][0].missing))}`).join('; ')}.`:'';})()} League median uses complete teams only. <b>Picks</b> = market value of every pick a team owns (${YRS[0]}–${YRS[2]}), ranked separately: the lineup ranks count only today's roster plus the ${YRS[0]} rookies expected at its picks, so a big pick stash shows here, not in the points.</p></div></div>
  <div class="card scroll"><h3>Your players, year by year</h3><table><tr><th>Player</th><th class="n">Age</th>${YRS.map(y=>`<th class="n">${y} PPG</th>`).join('')}<th class="n">Peak</th><th class="n">Sell by</th><th class="n">Starter odds '28</th></tr>${rows.map(prow).join('')}</table>
   <p class="note">* = not tested at that horizon (carried forward on the aging curve). Each projection uses the method the rolling test chose for that position and season (table below); where no elaborate model reliably beat a simple baseline, the baseline is used. Starter odds show only where they beat the base rate in the test ("–" = not tested). Rookies count at their rookie-year estimate in all three years (only year 1 is tested).</p></div>
  <details class="card"><summary><b>How accurate is this? Rolling test, 2021–2025 forecast dates (rebuilt ${esc(EV.built||'')})</b></summary>
   <p class="note">At every September from 2021 to 2025, everything was rebuilt using only what was known then: comps, the market-value map, the aging curve, blend weights, bias corrections, starter lines and range widths. Multi-year rows only count for training once their outcome had finished. The method for each position and season was chosen on the <b>development period</b> (outcomes 2022–2023), with a Holm correction for the ${EV.n_tests||'–'} comparisons made. It was then scored once on the <b>final period</b> (outcomes 2024–2025), which no choice looked at. Numbers are typical miss in PPG (RMSE, lower is better) on the final period. "vs market" is the shipped method minus market, with a 95% interval that resamples whole players.</p>
   <div class="scroll"><table><tr><th>Pos</th><th class="n">Season</th><th class="n">Rows dev / final</th><th>Method used</th><th class="n">Its miss</th><th class="n">Market</th><th class="n">Last season</th><th class="n">Blend</th><th class="n">vs market</th><th class="n">Range held (target 50%)</th><th class="n">Starter-odds skill</th></tr>${POS.map(hzRow).join('')}</table></div>
   <p class="note"><b>Ranges widened Dec 7, 2026.</b> The Dec 4 audit found next-season RB ranges held the real result less than half the time. Rule (written down first, same for every position): widen a range by the smallest step that makes it hold at least 50% in 2022–23 only. Result: RB next season ×1.35 (held 40% in 2022–23), WR next season ×1.10 (44%); the rest had too few 2022–23 rows to choose and are unchanged. Forecasts themselves did not move. The 2024–25 figures in the table had already been seen by the audit, so that check is not blind.</p>
   <p class="note"><b>What changed after the Nov 29 audit.</b> The old table fit blend weights with leave-one-season-out, so later seasons helped grade earlier ones. It also compared against a "one-weight blend" fit on all seasons and sized ranges on the same rows it reported. Under the stricter rolling test, only the WR next-season blend showed a reliable gain over plain market value, so everywhere else the page now uses market value (TEs next season: last season's PPG). In the final period the blends were often slightly better than market (e.g. RB 2027, QB 2029, WR 2030) but not by a margin the development period could confirm. They get re-tested when the 2026 season is complete. Small samples: QB/TE cells have 20–55 rows.</p>
</details>`;}

/* ---------- OFFSEASON PLANNER ---------- */
function pkgV(vs){return vs.reduce((t,v)=>t+v,0);}   // simple add-up, same as Trade Lab: the 2-for-1 discount (x1/.85/.7/.6) fit 6,715 real 1QB dynasty trades worse (docs/STUD_PREMIUM_TEST.md, Dec 2026)
function gain(C,rid,ids,i){return lineup(pools(C,rid,i,ids)).total;}
function planTrades(C,opt={}){const meT=C.byRid[S.meRid];const ol=outlook(C);
  const myBase=[0,1,2].map(i=>gain(C,S.meRid,meT.players,i));
  const myPicks=C.picks.filter(p=>p.own===S.meRid&&(H.pkOK||!(p.y===C.years[0]&&p.rd===1)));
  const give=meT.players.filter(id=>POS.includes(pp(id))&&mval(id)>=1).sort((a,b)=>mval(b)-mval(a)).slice(0,16);
  const assets=[...give.map(id=>({k:id,v:mval(id),pl:true,lab:nm(id)})),...myPicks.filter(p=>npv(p)>=1).slice(0,6).map(p=>({k:'pk:'+p.y+'-'+p.rd+'-'+p.orig,v:npv(p),pk:p,lab:p.label}))];
  let tg=[];C.teams.filter(t=>t.rid!=S.meRid).forEach(t=>t.players.forEach(id=>{const p=pp(id);if(!POS.includes(p)||!mp(id))return;
    if(opt.focus&&id!==opt.focus)return;if(opt.pos&&p!==opt.pos)return;const v=mval(id);if(v<2)return;tg.push({id,rid:t.rid,v,pos:p});}));
  tg.sort((a,b)=>(pj(b.id,1)+pj(b.id,2))-(pj(a.id,1)+pj(a.id,2)));tg=tg.slice(0,opt.focus?1:45);
  const res=[];
  tg.forEach(T=>{const part=C.byRid[T.rid];const pBase=gain(C,T.rid,part.players,0);let best=null;
    const tryPkg=ps=>{const pv=pkgV(ps.map(x=>x.v));if(Math.abs(pv-T.v)/T.v>0.10)return;
      const outIds=ps.filter(x=>x.pl).map(x=>x.k);const mine=meT.players.filter(id=>!outIds.includes(id)).concat([T.id]);
      const d=[0,1,2].map(i=>gain(C,S.meRid,mine,i)-myBase[i]);const score=d[0]*.3+d[1]*.45+d[2]*.25;if(score<=0.3)return;
      const theirs=part.players.filter(id=>id!==T.id).concat(outIds);const pd=gain(C,T.rid,theirs,0)-pBase;
      const fit=pd>=-1;const s=score+(fit?1.5:-1.5)+(part.mode==='Contender'&&ps.some(x=>x.pl&&pj(x.k,0)>pj(x.k,2)+1)?0.3:0);
      if(!best||s>best.s)best={T,ps,pv,d,pd,s,score,part};};
    for(let i=0;i<assets.length;i++){tryPkg([assets[i]]);for(let j=i+1;j<assets.length;j++){tryPkg([assets[i],assets[j]]);
      if(opt.focus)for(let k=j+1;k<assets.length;k++)tryPkg([assets[i],assets[j],assets[k]]);}}
    if(best)res.push(best);});
  res.sort((a,b)=>b.s-a.s);return res;}
function sellVets(C,only){const meT=C.byRid[S.meRid];const myBase=[0,1,2].map(i=>gain(C,S.meRid,meT.players,i));
  const vets=only?[only]:meT.players.filter(id=>{const m=mp(id);const a=C.info[id]?.age||0;return m&&POS.includes(pp(id))&&mval(id)>=2&&m.tr&&((m.sell&&m.sell<=2028)||(m.sell===0&&a>=27)||(a>=26&&pj(id,2)<pj(id,0)-1.5));}).sort((a,b)=>mval(b)-mval(a)).slice(0,6);
  return vets.map(id=>{const v=mval(id);let best=null;
    C.teams.filter(t=>t.rid!=S.meRid).forEach(t=>{const pBase=gain(C,t.rid,t.players,0);
      const got=[...t.players.filter(x=>POS.includes(pp(x))&&mp(x)&&(C.info[x]?.age||30)<=25).map(x=>({k:x,v:mval(x),pl:true,lab:nm(x)})),
        ...C.picks.filter(p=>p.own===t.rid).map(p=>({k:'pk:'+p.key,pk:p,v:npv(p),lab:p.label}))].filter(x=>x.v>=v*.25&&x.v<=v*1.1);
      const tryG=g=>{const pv=pkgV(g.map(x=>x.v));if(Math.abs(pv-v)/v>.10)return;
        const theirs=t.players.filter(x=>!g.some(y=>y.k===x)).concat([id]);const pd=gain(C,t.rid,theirs,0)-pBase;if(pd<0.3)return;
        const mine=meT.players.filter(x=>x!==id).concat(g.filter(x=>x.pl).map(x=>x.k));const d2=gain(C,S.meRid,mine,1)-myBase[1]+(gain(C,S.meRid,mine,2)-myBase[2]);
        const s=d2+g.filter(x=>!x.pl).reduce((a,x)=>a+x.v/10,0)+pd*.2;if(!best||s>best.s)best={id,t,g,pv,pd,d2,s};};
      for(let i=0;i<got.length;i++){tryG([got[i]]);for(let j=i+1;j<got.length;j++)tryG([got[i],got[j]]);}});
    return best||{id,none:true};});}
function planCard(r,C,o){const lab=x=>x.pl?`<a href="#" class="pl" data-pid="${esc(x.k)}">${esc(x.lab)}</a>`:esc(x.lab);
  return`<div class="plan"><div class="plan-h"><span class="note">with</span> <b>${esc(r.part.name)}</b> <span class="pill">${r.part.mode}</span>${o&&o.check===false?' <span class="pill lbl lbl-missing">candidate · not checked</span>':''}</div>
   <div class="plan-g"><div><div class="note">You get</div><a href="#" class="pl" data-pid="${esc(r.T.id)}"><b>${esc(nm(r.T.id))}</b></a> ${posTag(r.T.pos)} <span class="note">${f1(r.T.v)}</span></div>
   <div><div class="note">You give</div>${r.ps.map(lab).join(' + ')} <span class="note">${f1(r.pv)}${r.ps.length>1?' package value (pieces simply added, like Trade Lab)':''}</span></div></div>
   <div class="note"><b>Quick screen</b> (ranking only: full availability, no roster limits): your lineup ${[0,1,2].map(i=>`${YRS[i]} ${sg1(r.d[i])}`).join(' · ')} pts/wk · their 2027 lineup ${sg1(r.pd)} ${r.pd>=0.05?'(up for them too)':r.pd>-0.05?'(unchanged for them)':r.pd>=-1?'(within 1 point for them)':'(down for them in 2027)'} · package value gap ${Math.round((r.pv/r.T.v-1)*100)}%</div>${C&&window.PSCN?PSCN.slot(C,S.meRid,r.part.rid,PSCN.buyKeys(r),Object.assign({},o||{},{qs:{d:r.d,pd:r.pd}})):''}</div>`;}
function vPlan(C){const ol=outlook(C);const need=POS.map(p=>{const v=[0,1].map(i=>posStr(C,S.meRid,i)[p]);const m=[0,1].map(i=>{const a=C.teams.map(t=>posStr(C,t.rid,i)[p]).sort((x,y)=>x-y);return a[Math.floor(a.length/2)];});
    return{p,gap:(v[0]-m[0])*.4+(v[1]-m[1])*.6,v,m};}).sort((a,b)=>a.gap-b.gap);
  const fMine=H.focus&&C.owner[H.focus]==S.meRid,fTheirs=H.focus&&!fMine;
  const t0=performance.now();let n=0;const run=o=>{const r=planTrades(C,o);n+=r.length;return r;};
  const real=r=>r.pd>=-1,pc=r=>planCard(r,C);let body='';
  const vetCard=r=>r.none?`<div class="li"><a href="#" class="pl" data-pid="${esc(r.id)}">${esc(nm(r.id))}</a><span class="note">no 10%-fair deal found that also helps the other team's 2027 lineup</span></div>`:
     `<div class="plan"><div class="plan-g"><div><div class="note">Sell</div><a href="#" class="pl" data-pid="${esc(r.id)}"><b>${esc(nm(r.id))}</b></a> ${posTag(pp(r.id))} <span class="note">${mp(r.id)&&mp(r.id).sell?'sell by '+mp(r.id).sell:''}</span></div>
      <div><div class="note">to ${esc(r.t.name)} for</div>${r.g.map(x=>x.pl?`<a href="#" class="pl" data-pid="${esc(x.k)}">${esc(x.lab)}</a>`:esc(x.lab)).join(' + ')}</div></div>
      <div class="note"><b>Quick screen:</b> their 2027 lineup ${sg1(r.pd)} · your 2028+29 lineup ${sg1(r.d2)} · package value gap ${Math.round((r.pv/(mval(r.id)||1)-1)*100)}%</div>${window.PSCN?PSCN.slot(C,S.meRid,r.t.rid,PSCN.sellKeys(r)):''}</div>`;
  if(fTheirs){const r=run({focus:H.focus});body=`<div class="card"><h3>Offer candidates for ${esc(nm(H.focus))}</h3>${r.length?r.slice(0,1).map(pc).join(''):'<p class="note">No package from your roster lands within 10% of his value and improves your lineup. Try allowing your 2027 1st.</p>'}</div>`;}
  else if(fMine){body=`<div class="card"><h3>Return candidates for ${esc(nm(H.focus))}</h3>${sellVets(C,H.focus).map(vetCard).join('')}<p class="note">Returns are players 25 or younger and picks, within 10% of his value, from teams whose 2027 lineup he improves.</p></div>`;}
  else if(H.needPos){const r=run({pos:H.needPos});body=`<div class="card"><h3>${H.needPos} trade candidates</h3>${r.filter(real).slice(0,8).map(pc).join('')||'<p class="note">No 10%-fair trade at this position improves your lineup without costing the other team more than 1 point in 2027.</p>'}
     ${r.filter(x=>!real(x)).length?`<details><summary class="note">Value-fair, but they'd lose lineup points (${r.filter(x=>!real(x)).length})</summary>${r.filter(x=>!real(x)).slice(0,6).map(pc).join('')}</details>`:''}</div>`;}
  else{const fix=need.filter(x=>x.gap<-0.3).slice(0,2);
    body=fix.map(x=>{const r=run({pos:x.p}).filter(real);return`<div class="card"><h3>${x.p} trade candidates (${x.gap.toFixed(1)} pts/wk vs median)</h3>${r.slice(0,4).map(pc).join('')||'<p class="note">No 10%-fair trade at '+x.p+' improves your lineup without costing the other team more than 1 point in 2027.</p>'}</div>`;}).join('');
    const all=run({});body+=`<div class="card"><h3>Overall trade candidates</h3>${all.filter(real).slice(0,8).map(pc).join('')||'<p class="note">None.</p>'}
     ${all.filter(x=>!real(x)).length?`<details><summary class="note">Value-fair, but they'd lose lineup points (${all.filter(x=>!real(x)).length})</summary>${all.filter(x=>!real(x)).slice(0,6).map(pc).join('')}</details>`:''}</div>`;}
  const vets=fMine||fTheirs?[]:sellVets(C);
  const fx=H.focus?`<div class="hero">Focused on <b>${esc(nm(H.focus))}</b>. <button class="g" id="clrfocus">Clear</button></div>`:'';
  return`${fx}<div class="hero"><b>${esc(C.deadline.text)}</b><br>This planner lines up deals: where your 2027–28 lineup is weakest, which players on other rosters fix it, and packages from your roster within <b>10%</b> of their <b>market value</b> ${DHQ.heurPill('10% band and the 1-point realism cut are judgment calls')}. Offers that would cost the other team more than 1 point a week in their 2027 lineup are listed separately. <b>Nothing here estimates whether a manager would accept</b>: there is no record of this league's accepted or declined offers to test that against.<br><span class="note">The quick screen generates and ranks offers. The strongest ${window.PSCN?PSCN.AUTO:0} are then checked with the <b>same hold-vs-trade engine as Trade Lab</b> (both rosters, roster limits and cuts, full availability and availability-adjusted, partial seasons); others on request. "Open in Trade Lab" loads the identical offer.</span></div>
  <div class="card"><h3>Your biggest needs (2027–28 starters vs league median)</h3>${hbar(need.map(n=>({l:posTag(n.p),v:n.gap,c:n.gap<0?'var(--bad)':'var(--acc)'})),{fmt:v=>(v>=0?'+':'')+v.toFixed(1)+' pts/wk'})}
   <div class="row" style="margin-top:10px"><span class="note">Show trades for:</span><button class="chip ${!H.needPos?'on':''}" data-np="">My needs + best overall</button>${need.map(n=>`<button class="chip ${H.needPos===n.p?'on':''}" data-np="${n.p}">${n.p}</button>`).join('')}
   <label class="note" style="margin-left:8px"><input type="checkbox" id="pkok" ${H.pkOK?'checked':''}> allow trading my 2027 1st</label></div></div>
  ${body}
  <p class="note" style="margin:-6px 0 16px">How it ranks: your projected lineup gain (2027 × 0.3, 2028 × 0.45, 2029 × 0.25), plus a bonus when the other team's 2027 lineup doesn't drop ${DHQ.heurPill('Judgment weights, not tested')}. <b>The shared check does not re-rank the list</b>: an offer can rank high on the quick screen and still check out negligible (each checked card says why). Values = market prices (FantasyPros + KTC blend for players, market pick prices), the same numbers the other manager sees, not your personal dials. Packages are simply added up, like Trade Lab: a test on 6,715 real 1QB dynasty trades found no extra premium for the single best player (market values already rise steeply at the top), and the old 85%/70% discount fit real trades worse. This is a ranking tool built on the tested projections, not a separate predictive model. ${n} deals in ${Math.round(performance.now()-t0)} ms.</p>
  ${vets.length?`<div class="card"><h3>Veteran sale candidates</h3>${vets.map(vetCard).join('')}<p class="note">Players whose projection says sell by 2028, or who are 26+ and drop 1.5+ PPG by 2029. Returns are players 25 or younger or picks.</p></div>`:''}`;}


/* ---------- 10,000-draft simulator (replaces the old 400-run mock odds) ----------
   Market view of each prospect = recency-weighted average of the outside sources (half-life 14 days, so a 2-week-old
   ranking counts half as much as today's). A full list that leaves a player off counts him at (list length + 1).
   Spread = how much the sources disagree (weighted SD, shrunk toward a small prior so 2 agreeing sources aren't "certain").
   Each simulated draft: every prospect gets a draft-day market rank = average + spread x random normal; each team takes
   the best of the top 6 left after a need bump (up to 2.5 spots for its weakest position, halved each time it drafts
   that position) and a small personal-taste wobble (0.5 spot). Your picks follow YOUR board (or the player you set).
   Seeded random numbers, so the odds don't jump around between page loads. */
function rng(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const hsh=s=>{let h=2166136261>>>0;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}return h.toString(36);};
const dayOf=()=>new Date(Date.now()).toISOString().slice(0,10);
/* consensus market rank per prospect. Cache key = every source rank + source dates + RSRC_FULL + today's date (recency weights change daily) */
function consensus(){const ck=hsh(JSON.stringify([ROOKIES.map(r=>[r[0],r[1],r[7]]),RSRC,window.RSRC_FULL||{},dayOf()]));if(H._cs&&H._cs.k===ck)return H._cs.v;const now=Date.now();
  const src=RSRC.filter(s=>s[0]!=='me');const full=window.RSRC_FULL||{};
  const w={};src.forEach(s=>{const d=Date.parse(s[2]);const age=isNaN(d)?30:Math.max(0,(now-d)/864e5);w[s[0]]=Math.pow(.5,age/14);});
  const v={};ROOKIES.forEach(r=>{let sw=0,sx=0;const xs=[];for(const s of src){const k=s[0];let x=r[7][k];if(x==null){if(full[k])x=full[k]+1;else continue;}sw+=w[k];sx+=w[k]*x;xs.push([k,x]);}
    if(!sw){v[r[0]]={mu:99,sd:10,w:{}};return;}const mu=sx/sw;let vr=0;xs.forEach(([k,x])=>vr+=w[k]*(x-mu)**2);
    const s0=.12*mu+.8,kk=1;const sd=Math.max(.5,Math.sqrt((kk*s0*s0+vr)/(kk+sw)));v[r[0]]={mu,sd,ranks:Object.fromEntries(xs),w};});
  H._cs={k:ck,v};return v;}
/* ---------- Draft advice is MARKET-FIRST (Joe's decision, Dec 2, 2026) ----------
   At each of Joe's picks the simulator takes the best player still available by 1QB market consensus (that draft's market ranks).
   S.plan holds OPTIONAL targets only (empty by default): S.plan = {v:3, picks:{'2027-2-1':['Name'], ...}, loose:{...}}, keyed by the pick
   he OWNS (year-round-original team), so a target stays with its pick if the slot moves. The old November default plan (v2) is cleared
   once on upgrade (copy kept in backups/2026-12-02_pre_prospect_info/). Plans Joe sets after that are kept. */
function activePlan(cur){const me=S.meRid;const mine=cur.filter(p=>p.own===me);
  if(!S.plan||S.plan.v!==3){S.plan={v:3,picks:{},loose:{},cleared:new Date(Date.now()).toISOString()};try{save();}catch(e){}}
  /* a pick traded away: its list moves to 'loose' (kept, not lost); a loose list re-attaches if he owns that slot code again */
  let ch=false;Object.keys(S.plan.picks).forEach(k=>{if(!mine.some(p=>p.key===k)){const pk=cur.find(p=>p.key===k);S.plan.loose[(pk&&pk.code)||k]=S.plan.picks[k];delete S.plan.picks[k];ch=true;}});
  Object.keys(S.plan.loose||{}).forEach(code=>{const pk=mine.find(p=>p.code===code||p.key===code);if(pk&&!S.plan.picks[pk.key]){S.plan.picks[pk.key]=S.plan.loose[code];delete S.plan.loose[code];ch=true;}});
  if(ch){try{save();}catch(e){}}
  return S.plan;}
H.simMode=H.simMode||'strategy';
/* ---------- 10,000-draft simulator, two modes ----------
   MARKET   : every manager, Joe included, drafts by market rank + team need + taste noise. Joe's saved picks and plan are ignored.
              Answers "where does the market take each player?" and "is he there at Joe's pick if Joe just drafted like the market?"
   STRATEGY : identical random draws (same seed), but at Joe's picks he takes his forced pick (draft-room menu), else the first
              player still left from that pick's plan list, else the best left on his own board.
              Availability at a LATER pick of Joe's is conditional on what Joe took earlier in the same simulated draft.
   Output per Joe pick: P(available when he's on the clock), P(he selects him there); per player: P(Joe acquires him at any pick).
   All probabilities are estimates under these simulator assumptions: there is no history of this league's rookie drafts to
   calibrate them against. */
window.HQ2sim=function(cur,needOf){const meRid=S.meRid;const cs=consensus();const plan=activePlan(cur);
  const needs=C_needs(cur,needOf);
  const NS=10000,SEED=2027;
  const key=hsh(JSON.stringify([plan.picks,S.mock,cur.map(p=>[p.key,p.own,p.code]),ROOKIES.map(r=>[r[0],r[1],r[7]]),RSRC,window.RSRC_FULL||{},needs,meRid,NS,SEED,dayOf()]));
  const P=ROOKIES.map((r,i)=>({r,i,n:r[0],pos:r[1],mu:cs[r[0]].mu,sd:cs[r[0]].sd}));const mktOrder=P.map((p,i)=>i).sort((a,b)=>P[a].mu-P[b].mu||a-b);const nP=P.length,nK=cur.length;const idx={};P.forEach((p,i)=>idx[p.n]=i);
  const run=(rand,ns,mode)=>{const pickOf=new Int16Array(ns*nP).fill(-1);const mineJ=[];cur.forEach((pk,j)=>{if(pk.own===meRid)mineJ.push(j);});
    const avail={},sel={};mineJ.forEach(j=>{avail[j]=new Int32Array(nP);sel[j]=new Int32Array(nP);});const acq=new Int32Array(nP);
    const gauss=()=>{let u=0,v=0;while(!u)u=rand();while(!v)v=rand();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);};
    for(let s=0;s<ns;s++){const d=new Float64Array(nP);for(let i=0;i<nP;i++)d[i]=ns>1?DHQ.rankDraw(P[i].mu,P[i].sd,gauss()):P[i].mu;
      const order=[...Array(nP).keys()].sort((a,b)=>d[a]-d[b]);const taken=new Uint8Array(nP);const tk={};
      for(let j=0;j<nK;j++){const pk=cur[j];const t=tk[pk.own]=tk[pk.own]||{};let pick=-1;const isMe=pk.own===meRid;
        if(isMe)for(let i=0;i<nP;i++)if(!taken[i])avail[j][i]++;
        /* the taste noise is drawn for every candidate in EVERY mode, so both modes use identical random numbers */
        let best=1e9,c=0,mk=-1;for(const i of order){if(taken[i])continue;const nd=Math.max(0,needOf(pk.own,P[i].pos)-.5*(t[P[i].pos]||0));
          const e=d[i]-2.5*nd+(ns>1?.5*gauss():0);if(e<best){best=e;mk=i;}if(++c>=6)break;}
        if(isMe&&mode==='strategy'){const want=S.mock[pk.key];if(want&&idx[want]!=null&&!taken[idx[want]])pick=idx[want];
          if(pick<0)for(const nm of (plan.picks[pk.key]||[])){const i=idx[nm];if(i!=null&&!taken[i]){pick=i;break;}}
          if(pick<0)for(const i of mktOrder)if(!taken[i]){pick=i;break;}}   /* best available by today's 1QB market consensus (what you can see), not a simulated draft-day wobble */
        else pick=mk;
        if(pick<0)break;taken[pick]=1;t[P[pick].pos]=(t[P[pick].pos]||0)+1;pickOf[s*nP+pick]=j;if(isMe){sel[j][pick]++;acq[pick]++;}}}
    return{pickOf,avail,sel,acq,mineJ};};
  const summarize=(A,ns)=>{const stats=P.map((p,i)=>{const xs=[];let und=0;for(let s=0;s<ns;s++){const j=A.pickOf[s*nP+i];if(j<0)und++;else xs.push(j);}xs.sort((a,b)=>a-b);
      const q=a=>xs.length?xs[Math.min(xs.length-1,Math.floor(a*xs.length))]:null;return{n:p.n,pos:p.pos,mu:p.mu,sd:p.sd,und:und/ns,p10:q(.1),p25:q(.25),p50:q(.5),p75:q(.75),p90:q(.9)};});
    const avail={},sel={};A.mineJ.forEach(j=>{avail[cur[j].key]=P.map((p,i)=>[p.n,A.avail[j][i]/ns]);sel[cur[j].key]=P.map((p,i)=>[p.n,A.sel[j][i]/ns]);});
    const acq=Object.fromEntries(P.map((p,i)=>[p.n,A.acq[i]/ns]));return{stats,avail,sel,acq};};
  let R=H._sim&&H._sim.key===key?H._sim:null;
  if(!R){const t0=performance.now();const mk=summarize(run(rng(SEED),NS,'market'),NS);const st=summarize(run(rng(SEED),NS,'strategy'),NS);
    const B=run(()=>.5,1,'strategy');R=H._sim={key,market:mk,strategy:st,det:B.pickOf,ns:NS,seed:SEED,ms:Math.round(performance.now()-t0),built:Date.now()};}
  R.stats=R[H.simMode].stats;R.avail=R[H.simMode].avail;
  /* most likely draft (no randomness, strategy mode): fills the draft room, the 2027 lineup builder and Team Outlook */
  cur.forEach((pk,j)=>{const i=P.findIndex((p,ii)=>R.det[ii]===j);const r=i>=0?P[i].r:null;const want=S.mock[pk.key];
    pk.rookie=r;pk.auto=r;pk.chosen=!!(want&&r&&r[0]===want);pk.lost=want&&!pk.chosen?want:undefined;
    pk.why=pk.own===meRid?(pk.chosen?'your pick':(r&&(plan.picks[pk.key]||[]).includes(r[0]))?'your target':'best available (market)'):(r&&Math.abs(cs[r[0]].mu-(j+1))<=2?'market value':r&&needOf(pk.own,r[1])>.25?`fills a ${r[1]} need`:'market value');});
  cur.filter(p=>p.own===meRid).forEach(pk=>{const a=R.strategy.avail[pk.key]||[];pk.sim=a.filter(x=>x[1]>=.05).sort((x,y)=>y[1]-x[1]).slice(0,6).map(([n,p])=>[n,Math.round(p*100)]);});
  H._P=P;H._cur=cur;window.HQ2draft={R,cur,cs,plan,needOf};};
function C_needs(cur,needOf){const own=[...new Set(cur.map(p=>p.own))];const o={};own.forEach(r=>o[r]=POS.map(p=>Math.round(needOf(r,p)*1000)/1000));return o;}
/* ---------- plan card: one plan, edited here, used everywhere ---------- */
window.HQ2plan=C=>planCardHTML(C||compute());
const pctS=x=>x==null?'–':(x>0&&x<.005?'<1%':x<1&&x>=.995?'>99%':Math.round(x*100)+'%');   /* only an exact 0 / 1 shows as 0% / 100% */
function planCardHTML(C){const D=window.HQ2draft;if(!D)return'';const {R,cur,cs,plan}=D;const me=S.meRid;const mine=cur.filter(p=>p.own===me);
  const opts=ROOKIES.slice(0,72).map(r=>`<option value="${esc(r[0])}">${esc(r[0])} · ${r[1]} · mkt #${Math.round(cs[r[0]].mu)}</option>`).join('');
  const row=pk=>{const list=plan.picks[pk.key]||[];const sel=R.strategy.sel[pk.key]||[];const av=R.strategy.avail[pk.key]||[];const g=n=>(sel.find(x=>x[0]===n)||[0,0])[1];const a=n=>(av.find(x=>x[0]===n)||[0,0])[1];
    const top=sel.filter(x=>x[1]>=.03).sort((x,y)=>y[1]-x[1]).slice(0,4);const forced=S.mock[pk.key];
    return`<div class="li" style="display:block"><div><b style="min-width:42px;display:inline-block">${pk.code}</b> <span class="note">${pk.orig===me?'own':'via '+esc((C.byRid[pk.orig]||{}).name||'')}</span>${forced?` <span class="pill">forced: ${esc(forced)} (draft-room menu)</span>`:''}</div>
      <div style="margin:4px 0">${list.length?list.map((n,k)=>`<span class="chip">${k+1}. ${esc(n)} <span class="note">there ${pctS(a(n))} · you take ${pctS(g(n))}</span> <a href="#" data-pdel="${esc(pk.key)}|${k}" title="remove">✕</a></span>`).join(' '):'<span class="note">No target: best available by market.</span>'}
       <select data-padd="${esc(pk.key)}"><option value="">+ add target…</option>${opts}</select></div>
      <div class="note">Simulated result at this pick: ${top.map(([n,p])=>`${esc(n)} ${pctS(p)}`).join(' · ')||'–'}</div></div>`;};
  const acq=Object.entries(R.strategy.acq).filter(x=>x[1]>=.05).sort((a,b)=>b[1]-a[1]).slice(0,10);
  const loose=Object.entries(plan.loose||{});
  return`<div class="card" id="plancard"><h3>Optional targets (off by default) <span class="note">${R.ns.toLocaleString()} simulated drafts</span></h3>
   <p class="note" style="margin-top:-4px">By default every one of your ${cur[0]?cur[0].y:''} picks takes the <b>best player available by 1QB market consensus</b>. Add a target only to override that at one pick: you'd take the first target still left, else the best available. A draft-room pick overrides both.</p>
   ${mine.map(row).join('')}
   ${loose.length?`<p class="note">Saved targets for picks you don't currently own (kept in case they come back): ${loose.map(([k,v])=>`<b>${esc(k)}</b>: ${v.map(esc).join(', ')}`).join(' · ')}</p>`:''}
   <p class="note"><b>Players you end up with (any pick):</b> ${acq.map(([n,p])=>`${esc(n)} ${pctS(p)}`).join(' · ')}</p>
   <details class="dk-det"><summary class="note" style="cursor:pointer">How to read this</summary><p class="note">"there" = chance he's still on the board when you're on the clock at that pick. For your later picks this already accounts for who you took earlier in the same draft. "you take" = chance you select him at that pick. A backup's "you take" is low when the first choice is usually there, even if he is often available. Estimates under the simulator's assumptions, not historically verified odds: no rookie draft in this league exists yet to calibrate against.</p></details>
   <div class="row" style="margin-top:8px"><button class="g" id="planreset">Clear all targets</button></div></div>`;}
const pcode=j=>j==null?'–':`${Math.floor(j/12)+1}.${String(j%12+1).padStart(2,'0')}`;
function draftTable(){const D=window.HQ2draft;if(!D)return'';const {R,cur,cs}=D;const md=H.simMode;const RS=R[md];const mine=cur.filter(p=>p.own===S.meRid).slice(0,4);const PS=window.PSTAT||{};
  const rows=RS.stats.slice().sort((a,b)=>a.mu-b.mu).slice(0,40);
  const meRank=n=>ROOKIES.findIndex(r=>r[0]===n)+1;
  const prod=n=>{const s=PS[n];if(!s)return'<span class="note">–</span>';const u=s.pos==='QB'?'pass yds':s.pos==='RB'?'scrim yds':'rec yds';
    const rows=s.log.map(g=>s.pos==='QB'?`<tr><td class="n">${g[0]}</td><td>${esc(g[1])}</td><td class="n">${g[7]}/${g[8]}</td><td class="n">${g[9]}</td><td class="n">${g[5]}</td></tr>`:s.pos==='RB'?`<tr><td class="n">${g[0]}</td><td>${esc(g[1])}</td><td class="n">${g[4]}-${g[5]}</td><td class="n">${g[2]}-${g[3]}</td><td class="n"><b>${g[3]+g[5]}</b></td></tr>`:`<tr><td class="n">${g[0]}</td><td>${esc(g[1])}</td><td class="n">${g[2]}</td><td class="n"><b>${g[3]}</b></td><td class="n">${g[4]?g[4]+'-'+g[5]:''}</td></tr>`).join('');
    const hd=s.pos==='QB'?'<th class="n">Wk</th><th>Opp</th><th class="n">Cmp/Att</th><th class="n">Pass yds</th><th class="n">Rush yds</th>':s.pos==='RB'?'<th class="n">Wk</th><th>Opp</th><th class="n">Rush</th><th class="n">Rec</th><th class="n">Scrim yds</th>':'<th class="n">Wk</th><th>Opp</th><th class="n">Rec</th><th class="n">Yds</th><th class="n">Rush</th>';
    return`<details class="pgl"><summary><b>${s.ypg}</b> <span class="note">${u}/g · ${s.over}/${s.g} games ${s.line}+ · last 3: ${s.last3} ▾</span></summary><table class="stt">${hd}${rows}</table></details>`;};
  const pv=(arr,n)=>{const a=(arr||[]).find(x=>x[0]===n);return a?a[1]:0;};
  const col=p=>`style="color:${p>=.7?'var(--acc)':p<=.2?'var(--mute)':'var(--ink)'}"`;
  const cell=(n,k)=>{const a=pv(RS.avail[k],n);return md==='strategy'?`<td class="n" ${col(a)}>${pctS(a)}<span class="note"> · ${pctS(pv(RS.sel[k],n))}</span></td>`:`<td class="n" ${col(a)}>${pctS(a)}</td>`;};
  const tog=`<div class="row" style="margin:2px 0 8px"><button class="chip ${md==='market'?'on':''}" data-simmode="market">Market simulation</button><button class="chip ${md==='strategy'?'on':''}" data-simmode="strategy">My picks: best available</button></div>`;
  return`<div class="card scroll" id="simcard"><h3>Where each prospect goes: ${R.ns.toLocaleString()} simulated drafts of your league</h3>${tog}
   <p class="note" style="margin-top:-4px">${md==='market'?'<b>Market simulation:</b> every team, you included, drafts by market rank and need.':'<b>My picks: best available</b> by market consensus at each of your picks (or a target you set); later "There at" numbers depend on who you took earlier.'} ${md==='strategy'?'Cells under your picks: <b>chance he\'s there</b> · chance you take him.':'Cells under your picks: chance he\'s there when you\'re on the clock.'}</p>
   <details class="dk-det"><summary class="note" style="cursor:pointer">Column definitions</summary><p class="note">${md==='market'?'<b>Market simulation:</b> every manager, you included, drafts by market rank, team need and taste. Your saved picks and plan are ignored, so this shows where the market takes each player.':'<b>My picks: best available:</b> same random draws, but at your picks you take the best player left by today\'s 1QB market consensus (or a target you set, or a player forced in the draft-room menu). Your later "There at" numbers account for who you took earlier.'}
   Market rank = recency-weighted average of the outside sources (a 2-week-old list counts half). Typical pick / ranges = where he went in the middle 50% / 80% of simulated drafts. ${md==='strategy'?'Cells under your picks: <b>chance he\'s there</b> · chance you take him.':'Cells under your picks: chance he\'s there when you\'re on the clock.'} Seed ${R.seed}; ${R.ms} ms.</p></details>
   <table><tr><th>Mkt</th><th>Player</th><th class="n">Your board</th><th class="n" title="Latest NFL big-board pull (market; not a draft forecast)">NFL board</th><th class="n" title="Selection range in the independent round-1 NFL mocks we collect (market)">NFL mock</th><th class="n" title="Highest minus lowest rank across the dynasty-side sources">Spread</th><th class="n">Typical pick</th><th class="n">Middle 50%</th><th class="n">80% range</th>${mine.map(pk=>`<th class="n">There at ${pk.code}</th>`).join('')}${md==='strategy'?'<th class="n">You end up with him</th>':''}<th>2026 production</th></tr>
   ${rows.map((s,i)=>{const mr=meRank(s.n),gap=mr-(i+1);return`<tr><td class="n">${i+1}</td><td>${esc(s.n)} ${posTag(s.pos)}</td><td class="n">#${mr}${Math.abs(gap)>=6?` <span class="pill" style="color:${gap>0?'var(--bad)':'var(--acc)'}">${gap>0?'you\'re lower':'you\'re higher'}</span>`:''}</td><td class="n">${window.PL?PL.boardCell(s.n):''}</td><td class="n">${window.PL?PL.mockCell(s.n):''}</td><td class="n">${window.PL?PL.spreadHTML(s.n):''}</td>
     <td class="n"><b>${pcode(s.p50)}</b></td><td class="n">${pcode(s.p25)}–${pcode(s.p75)}</td><td class="n">${pcode(s.p10)}–${s.und>.1?'undrafted':pcode(s.p90)}</td>${mine.map(pk=>cell(s.n,pk.key)).join('')}${md==='strategy'?`<td class="n"><b>${pctS(RS.acq[s.n])}</b></td>`:''}<td>${prod(s.n)}</td></tr>`;}).join('')}</table>
   <details style="margin-top:8px"><summary class="note">How the simulator works, and what it can't know</summary><p class="note">Each run, every prospect gets a draft-day market rank: his average across sources plus a random amount sized by how much the sources disagree. Players every source agrees on (Smith) barely move; players the sources split on swing a lot. Then the draft runs pick by pick in your league's real order: each team takes the best of the 6 highest players left, nudged up to 2.5 spots toward its weakest position (judged from market values, not your settings), with a small taste wobble ${DHQ.heurPill('Top-6 window, 2.5 need bump and 0.5 taste noise are judgment calls')}. Both modes use the same seed and the same random numbers, so differences between them come only from your choices. These are estimates under the simulator's assumptions: rookie drafts in this league haven't happened, so there's no past ADP to check them against. Results recompute automatically when rosters, pick ownership, any source ranking, your plan or forced picks, or the date changes.</p></details></div>`;}

/* ---------- player page: charts on top of the existing profile ---------- */
function playerParts(id){const r=DATA.players[id];if(!r)return null;const m=mp(id);const C=compute();const pos=r[1];
  const hx=(DATA.hist||[]).map(d=>d.slice(5).replace('-','/')),hy=(r[9]||[]).slice(-hx.length);
  const same=(DATA.hist||[]).slice(-1)[0]===DATA.asof;const vchart=hy.length>1?lineChart({x:same?hx:[...hx,DATA.asof.slice(5).replace('-','/')],w:380,h:190,fmt:v=>v.toFixed(0),series:[{y:same?[...hy.slice(0,-1),r[4]]:[...hy,r[4]],c:pcol(pos),name:'Market value'}]}):'<p class="note">No value history.</p>';
  let pchart='<p class="note">No projection (no NFL sample yet).</p>';
  if(m&&m.tr){const x=['2027','2028','2029','2030','2031'];const tt=m.tt||[0,0,0,0,0];const MN={persistence:'last season',market:'market value',comps:'comps',blend_one:'comps+market blend',blend_h:'horizon blend',carry:'not tested: aging curve','market-untested':'not tested'};
    pchart=lineChart({x,w:380,h:210,fmt:v=>v.toFixed(0),min:0,hline:(MODEL.meta.start||{})[pos],hlab:`${pos} starter line`,series:[{y:m.tr.map(t=>t[0]),lo:m.tr.map(t=>t[1]),hi:m.tr.map(t=>t[2]),c:pcol(pos),dash:tt.map(v=>!v),name:'Projected PPG'}]})+
    `<p class="note">Method by year: ${(m.tm||[]).map((t,i)=>`${x[i]} ${MN[String(t).split('|')[0]]||t}${DHQ.evTier(id,i)==='baseline'?' (kept: too little data to select)':''}`).join(' · ')}. Selected by the rolling test where it had enough development seasons; elsewhere the market baseline was kept and only its later error is known (scorecard). Shaded = middle 50% of that method's past misses at that horizon. Dashed = not tested. Weekly-starter odds: ${m.tr.map((t,i)=>`${x[i]} ${t[3]!=null?t[3]+'%':'–'}`).join(' · ')} <span class="note">("–" = not tested at that horizon${pos==='TE'?'; TE next-season odds are the position base rate because comps showed no skill':''})</span>.</p>`;}
  const own=C&&C.owner[id];const mine=own==S.meRid;const info=C&&C.info[id];const call=info?info.call:['',''];
  // verdict: the page's call + the projection's sell year + the 2-year market base rate for his position
  const VP=window.VP||{};const base=((VP.base||{})[pos]||{});const b1=base[1],b2=base[2];
  const sellTxt=m&&m.sell===0?'depth piece: not projected as a weekly starter':m&&m.sell?`sell by ${m.sell}`:m&&m.peak?`peak ${m.peak}`:'';
  const dpp=m&&m.tr?(m.tr[2][0]-m.tr[0][0]):null;
  const verdict=`<div class="vd"><div class="vd-top">${call[0]?callTag(call[0])+' '+DHQ.heurPill('Roster call and sell year are rules of thumb on top of tested projections'):''} <b>${esc(sellTxt)}</b>${dpp!=null?` <span class="note">· ${dpp>=0?'+':''}${dpp.toFixed(1)} PPG 2027→2029</span>`:''}</div><div class="note">${esc(call[1]||'')}</div></div>`;
  const src=[['FantasyPros',r[5]?`#${r[5]} · ${pos}${r[6]}`:'NR'],['KeepTradeCut',r[11]?`#${r[11]} · ${pos}${r[12]}`:'NR'],['Win-now',r[7]?`#${r[7]}`:'–'],['FantasyPros value',f1(r[4])],['KTC value',r[10]!=null?f1(r[10]):'–'],['Market value (blend)',C?f1(DHQ.player(C,id,'market')):'–'],['Your value',C?f1(DHQ.player(C,id,'personal')):'–']];
  const btn=C&&own?`<div class="row" style="margin:8px 0 0">${mine?`<button class="b" data-shop="${esc(id)}">Shop him: best returns →</button>`:`<button class="b" data-shop="${esc(id)}">Build an offer for him →</button>`}<span class="note">${mine?'Your player':'Owned by '+esc(tName(C,own))}</span></div>`:'';
  const baseTxt=b1&&r[4]>=15?`<div class="pf-box"><b>What usually happens to ${pos}s valued like him (15+):</b> one year later the median one was worth <b>${b1.med}%</b> ${b1.med<0?'less':'more'} (middle half ${b1.lo}% to ${b1.hi}%; only ${b1.up}% gained value)${b2?`; two years later <b>${b2.med}%</b>`:''}. <span class="note">Based on ${b1.n} player-seasons, ${b1.seasons}. We tested player-specific value forecasts (age, value level, production vs. price) on seasons they never saw: they didn't reliably beat this position average, so the page doesn't pretend to know his exact path.</span></div>`:'';
  return{over:`<div class="pp">${verdict}<div class="pp-src">${src.map(([k,v])=>`<div><span>${k}</span><b>${v}</b></div>`).join('')}</div><h3>Dynasty value, last 3 months</h3>${vchart}${btn}</div>`,
    fore:`<div class="pp"><h3>Projected points per game, 2027–2031</h3>${pchart}<h3>Value path</h3>${baseTxt||'<p class="note">Value base rates are shown for players valued 15+.</p>'}</div>`};}
/* season-by-season stats with a game-by-game dropdown (wlog.js = nflverse weekly box scores) */
function gameLog(id){const W=(window.WLOG||{})[id];if(!W)return'';const pos=pp(id);
  const cols=pos==='QB'?[['Cmp/Att',g=>`${g[3]}/${g[4]}`],['Pass yds',g=>g[5]],['TD',g=>g[6]],['INT',g=>g[7]],['Rush',g=>`${g[8]}-${g[9]}`],['Rush TD',g=>g[10]]]
   :pos==='RB'?[['Car',g=>g[8]],['Rush yds',g=>g[9]],['TD',g=>g[10]+g[14]],['Tgt',g=>g[11]],['Rec',g=>g[12]],['Rec yds',g=>g[13]]]
   :[['Tgt',g=>g[11]],['Rec',g=>g[12]],['Yds',g=>g[13]],['TD',g=>g[14]],['Rush',g=>`${g[8]}-${g[9]}`]];
  const sum=(gs,i)=>gs.reduce((a,g)=>a+(+g[i]||0),0);
  const tot=gs=>{const t=[0,'',sum(gs,2),sum(gs,3),sum(gs,4),sum(gs,5),sum(gs,6),sum(gs,7),sum(gs,8),sum(gs,9),sum(gs,10),sum(gs,11),sum(gs,12),sum(gs,13),sum(gs,14)];return t;};
  return`<div class="glog"><h3>Season by season (click a season for every game)</h3>${Object.keys(W).sort().reverse().map(y=>{const gs=W[y];const t=tot(gs);const ppg=t[2]/gs.length;const best=Math.max(...gs.map(g=>g[2]));
    return`<details class="gl-season" ${y==='2026'?'open':''}><summary><b>${y}</b> <span class="note">through week ${gs[gs.length-1][0]} · ${gs.length} games</span> <b style="margin-left:8px">${ppg.toFixed(1)} PPR/g</b> <span class="note">· ${cols.map(([l,f])=>`${l} ${f(t)}`).join(' · ')} · best ${best}</span></summary>
     <div class="scroll"><table class="stt"><tr><th class="n">Wk</th><th>Opp</th><th class="n">PPR</th>${cols.map(([l])=>`<th class="n">${l}</th>`).join('')}</tr>
     ${gs.map(g=>`<tr><td class="n">${g[0]}</td><td>${esc(g[1])}</td><td class="n" style="color:${g[2]>=20?'var(--acc)':g[2]<8?'var(--mute)':'var(--ink)'}"><b>${g[2]}</b></td>${cols.map(([l,f])=>`<td class="n">${f(g)}</td>`).join('')}</tr>`).join('')}
     <tr><td></td><td><b>Total</b></td><td class="n"><b>${t[2].toFixed(1)}</b></td>${cols.map(([l,f])=>`<td class="n"><b>${f(t)}</b></td>`).join('')}</tr></table></div></details>`;}).join('')}
   <p class="note">Box scores from nflverse, regular season. Games he didn't play aren't listed.</p></div>`;}
function tabFor(t){t=(t||'').toLowerCase();if(/dynasty stats/.test(t))return'model';if(/real-life|stat|college|season|game/.test(t)&&!/dynasty stats/.test(t))return'stats';if(/comp|similar|breakout|driver|projection|forecast|outlook|trajectory|aging|peak/.test(t))return'fore';
  if(/model|proof|opportunit|method|how we|why/.test(t))return'model';return'over';}
function tabify(pf,id){const parts=playerParts(id);if(!parts)return;const head=pf.querySelector('.pf-head');
  const kids=[...pf.children].filter(x=>x!==head&&!x.classList.contains('pf-x'));const B={over:[],fore:[],stats:[],model:[]};let curT='over';
  kids.forEach(k=>{const h=/^H[23]$/.test(k.tagName)?k:(k.firstElementChild&&/^H[23]$/.test(k.firstElementChild.tagName)?k.firstElementChild:null);if(h)curT=tabFor(h.textContent);B[curT].push(k);});
  const T=[['over','Overview'],['fore','Forecast'],['stats','Stats'],['model','More']];
  const bar=document.createElement('div');bar.className='ptabs';bar.innerHTML=T.map(([k,l],i)=>`<button class="${i?'':'on'}" data-pt="${k}">${l}</button>`).join('');
  const panes={};T.forEach(([k])=>{const d=document.createElement('div');d.className='ppane';d.dataset.pane=k;if(k!=='over')d.style.display='none';panes[k]=d;});
  panes.over.insertAdjacentHTML('beforeend',parts.over);panes.fore.insertAdjacentHTML('beforeend',parts.fore);
  B.over.forEach(k=>panes.over.appendChild(k));B.fore.forEach(k=>panes.fore.appendChild(k));B.stats.forEach(k=>panes.stats.appendChild(k));B.model.forEach(k=>panes.model.appendChild(k));
  const gl=gameLog(id);if(gl)panes.stats.insertAdjacentHTML('afterbegin',gl);if(!B.stats.length&&!gl)panes.stats.innerHTML='<p class="note">No stat lines for this player.</p>';if(!B.model.length)panes.model.innerHTML='<p class="note">Model details live under ⚙ Under the hood → News & model.</p>';
  (head||pf.firstChild).after(bar);let last=bar;T.forEach(([k])=>{last.after(panes[k]);last=panes[k];});
  bar.querySelectorAll('button').forEach(b=>b.onclick=()=>{bar.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));T.forEach(([k])=>panes[k].style.display=k===b.dataset.pt?'':'none');});}
function wrapPlayer(){if(window._hq2p||typeof openPlayer!=='function')return;window._hq2p=1;const orig=openPlayer;
  window.openPlayer=function(id){const r=orig.apply(this,arguments);try{const pf=document.querySelector('#modal .pf');if(pf&&!pf.querySelector('.ptabs')&&DATA.players[id])tabify(pf,id);}catch(e){console.log('hq2 player',e);}return r;};
  try{openPlayer=window.openPlayer;}catch(e){}}

/* ---------- hooks ---------- */
const safe=f=>C=>{try{return f(C);}catch(e){console.log('hq2',e);return`<div class="card"><h3>This section hit an error</h3><p class="note">${esc(String(e&&e.message||e))}</p></div>`;}};
window.HQ2V={home:()=>'<div class="note">Loading…</div>',outlook:safe(vOutlook),plan:safe(vPlan),coach:safe(C=>window.COACH?COACH.view(C):'<p class="note" data-coach-private>The coach is part of the private app. Use Trade Lab or the Trade Finder to compare any trade.</p>')};

/* ---------- backup of everything you saved (any device, phone included) ---------- */
function backupCard(){return`<div class="card" id="bkcard"><h3>Back up your settings</h3><p class="note">Saves your settings, adjustments, watchlist, lineup, draft plan and forced picks to a file. Use it on each device you use (phone included) before big changes. Signed in, these also sync to your Claude account automatically.</p>
  <div class="row"><button class="g" id="bkexp">Download backup</button><label class="g" style="cursor:pointer">Restore from file<input type="file" id="bkimp" accept=".json,application/json" style="display:none"></label><span class="note" id="bkmsg"></span></div></div>`;}
function bindBackup(){const e=document.getElementById('bkexp');if(e)e.onclick=()=>{const t=DHQ.exportState();const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:'application/json'}));a.download='dynasty-hq-backup-'+new Date(Date.now()).toISOString().slice(0,10)+'.json';a.click();};
  const i=document.getElementById('bkimp');if(i)i.onchange=async()=>{const f=i.files[0];if(!f)return;try{DHQ.importState(await f.text());save();document.getElementById('bkmsg').textContent='Restored.';render();}catch(err){document.getElementById('bkmsg').textContent='Not restored: '+err.message;}};}
function heurCard(){return`<div class="card" id="heurcard"><h3>What's tested and what's a rule of thumb</h3>
  <p class="note"><b>Tested</b> (rolling backtest, only past data at each forecast date): veteran PPG projections and their ranges, starter odds where they showed skill, value-path base rates. <b>Withdrawn after the Dec 2026 rolling re-test:</b> breakout odds (a WR ranking stays, labelled exploratory), opportunity scores and value-driver edges; their facts and base rates stay. <b>Rules of thumb</b> (marked ${DHQ.heurPill()} where they drive a number):</p>
  ${DHQ.HEURISTICS.map(([a,b])=>`<div class="li"><b>${esc(a)}</b><div class="why">${esc(b)}</div></div>`).join('')}
  <p class="note">Your current settings: age tilt ${M.tilt}, pick boost ×${M.pickBoost}, source weights FantasyPros ${M.wFP??.45} · KTC ${M.wKTC??.35} · FantasyCalc ${M.wFC??.2}, position weights QB ${M.QB} · RB ${M.RB} · WR ${M.WR} · TE ${M.TE}. These change <b>your value</b> only, never market value or team rankings.</p></div>`;}
window.HQ2ol={outlook:C=>outlook(C),pools:(C,rid,i,ids)=>pools(C,rid,i,ids),hasF,unmodeled:(C,rid,i,ids)=>unmodeled(C,rid,i,ids),YRS};   /* read-only access for the availability preview (outlook_avail.js) */
window.HQ2after=function(C){const g=grpOf(tab);document.body.dataset.grp=g[0];setTimeout(wayfind,0);setTimeout(faceLists,0);flowFix();
  if(tab==='rookie'&&!document.getElementById('simcard')){try{const s1=document.getElementById('hq2slot'),s2=document.getElementById('hq2slot2');
    /* Draft tab layout: key cards first; the evidence and source tables sit behind one Details toggle (nothing removed) */
    const evsrc=window.PL?`<details id="evsrc" style="margin:10px 0"><summary class="card" style="cursor:pointer;margin:0"><h3 style="display:inline">Evidence and sources</h3> <span class="note">do rookie rankings predict production? · how fresh each source list is (tap to show)</span></summary>${PL.sourcesCard()}</details>`:'';
    if(s1&&s2){s1.outerHTML=planCardHTML(C);s2.outerHTML=(window.PLN&&PLN.card?PLN.card():'')+draftTable()+evsrc;}
    else document.getElementById('main').insertAdjacentHTML('afterbegin',planCardHTML(C)+(window.PLN&&PLN.card?PLN.card():'')+(window.PL?PL.sourcesCard():'')+draftTable());
    if(window.PLN&&PLN.bind)PLN.bind();}catch(e){console.log('hq2 draft',e);}}
  document.querySelectorAll('[data-simmode]').forEach(b=>b.onclick=()=>{H.simMode=b.dataset.simmode;const y=scrollY;render();scrollTo(0,y);});
  document.querySelectorAll('[data-padd]').forEach(el=>el.onchange=()=>{const k=el.dataset.padd,n=el.value;if(!n)return;const L=S.plan.picks[k]=S.plan.picks[k]||[];if(!L.includes(n))L.push(n);save();const y=scrollY;render();scrollTo(0,y);});
  document.querySelectorAll('[data-pdel]').forEach(el=>el.onclick=e=>{e.preventDefault();const [k,i]=el.dataset.pdel.split('|');(S.plan.picks[k]||[]).splice(+i,1);save();const y=scrollY;render();scrollTo(0,y);});
  const pr=document.getElementById('planreset');if(pr)pr.onclick=()=>{S.plan=null;save();render();};
  if(tab==='setup'&&!document.getElementById('bkcard')){try{document.getElementById('main').insertAdjacentHTML('beforeend',backupCard());bindBackup();}catch(e){console.log('hq2 backup',e);}}
  if(tab==='league'&&C&&!document.getElementById('actcard')){try{document.getElementById('main').insertAdjacentHTML('afterbegin',vActivity(C));}catch(e){console.log('hq2 activity',e);}}
  if(tab==='league'&&window.RADAR&&RADAR.bind)RADAR.bind();
  if(tab==='trade'&&window.TSCN&&!document.getElementById('tscard')){try{const h=TSCN.card(C,trade.a,trade.b,trade.sel);if(h){const m=document.getElementById('main'),f=m.firstElementChild;(f||m).insertAdjacentHTML(f?'afterend':'afterbegin',h);}}catch(e){console.log('tscn',e);}}
  if(tab==='coach'&&window.COACH){try{COACH.bind();const n=document.querySelector('#main .co-neg');if(n)n.open=true;}catch(e){console.log('coach',e);}}
  if(window.TSCN){if((tab==='plan'||tab==='coach')&&window.PSCN){try{PSCN.bind(C);}catch(e){console.log('pscn',e);}}else TSCN.dropGroup('plan');}
  if(tab==='outlook'&&window.OAV&&!document.getElementById('oavcard')){try{const m=document.getElementById('main'),f=m.firstElementChild;(f||m).insertAdjacentHTML(f?'afterend':'afterbegin',OAV.card(C));}catch(e){console.log('oav',e);}}
  if(tab==='outlook'&&window.FPS&&!document.getElementById('fpocard')){try{const o=document.getElementById('oavcard');if(o)o.insertAdjacentHTML('afterend',FPS.outlookCard(C));}catch(e){console.log('fps outlook',e);}}
  if(tab==='news'&&!document.getElementById('heurcard')){try{document.getElementById('main').insertAdjacentHTML('afterbegin',heurCard());}catch(e){console.log('hq2 heur',e);}}
  document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{tab=b.dataset.go;render();scrollTo(0,0);});
  document.querySelectorAll('[data-np]').forEach(b=>b.onclick=()=>{H.needPos=b.dataset.np||null;H.focus=null;render();});
  const pk=document.getElementById('pkok');if(pk)pk.onchange=()=>{H.pkOK=pk.checked;render();};
  const cf=document.getElementById('clrfocus');if(cf)cf.onclick=()=>{H.focus=null;render();};};
document.addEventListener('click',e=>{const b=e.target.closest('[data-shop]');if(!b)return;e.preventDefault();H.coachFocus=b.dataset.shop;const m=document.getElementById('modal');if(m)m.classList.remove('on');tab=window.COACH?'coach':'plan';H.focus=b.dataset.shop;render();scrollTo(0,0);});   /* Dec 8, 2026: the player finder answers this */
/* refresh stale prospect notes with 2026 college box-score lines (pstat.js), so the draft cards show current production */
function freshProf(){if(H._pf||typeof PROF==='undefined'||!window.PSTAT)return;H._pf=1;
  const fix={"Cam Coleman":"Market still has him around 1.07–1.10 (KTC #6 and The Big Board #7 as of Nov 27–28). 2026 production: about 41 receiving yards a game, 60+ yards in 3 of 10 games, about 26 a game over his last three.",
   "Ahmad Hardy":"Back on the field since week 9 but in a small role (about 3 carries a game). The market (#6–#10) is still pricing his 2025 tape; his NFL draft capital is the risk."};
  Object.entries(PSTAT).forEach(([n,s])=>{const P=PROF[n]=PROF[n]||{stats:[],good:[],bad:[],take:''};const t=s.tot;
    const line=s.pos==='QB'?`2026 through week ${s.lastwk} (box scores): ${t.cmp}/${t.att}, ${t.pyd} pass yds in ${s.g} games; ${t.rush} rush yds`:
      s.pos==='RB'?`2026 through week ${s.lastwk} (box scores): ${t.car} car, ${t.rush} rush yds, ${t.rec} rec, ${t.ryd} rec yds in ${s.g} games; 100+ scrimmage yds in ${s.over} of ${s.g}`:
      `2026 through week ${s.lastwk} (box scores): ${t.rec} rec, ${t.ryd} yds in ${s.g} games (${s.ypg}/game); 60+ yds in ${s.over} of ${s.g}; last 3 games ${s.last3}/game`;
    P.stats=[line,...(P.stats||[]).filter(x=>!/^2026/.test(x))];if(fix[n])P.take=fix[n];const own=window.OWNER_RULES&&OWNER_RULES.rookies&&OWNER_RULES.rookies.box[n];if(own)P.take=own;});}
window.HQ2init=function(){wrapPlayer();freshProf();};
/* ---------- phone way-finding (Joe, Dec 7, 2026): pinned sub-tab row, "Jump to" list of this page's sections, back-to-top.
   Desktop is unchanged. A folded card is unfolded when you jump to it. ---------- */
const isPhone=()=>!!(window.matchMedia&&matchMedia('(max-width:760px)').matches);
function jumpTargets(){const SEL='.card,.hm-card,.rc-top,details > summary.card';const out=[];document.querySelectorAll('#main .card, #main .hm-card, #main .rc-top, #main details > summary.card').forEach(c=>{
  if(c.matches('details > summary.card')===false&&c.parentElement&&c.parentElement.closest&&c.parentElement.closest('#main .card,#main .hm-card'))return;   /* a card inside a card is not its own section */
  const h=[...c.querySelectorAll('h2,h3,h4')].find(x=>x.closest(SEL)===c);if(!h)return;
  const hc=h.cloneNode(true);hc.querySelectorAll('.pill,.tag,.dtag,.note').forEach(x=>x.remove());const t=(hc.textContent||'').replace(/[▾▸]/g,'').replace(/\s+/g,' ').trim();if(t&&t.length>1)out.push({c,t:t.length>48?t.slice(0,46)+'…':t});});return out;}
/* small flow fixes (Joe, Dec 8, 2026: "make sure everything flows through") */
/* fold a card on every screen size: its heading toggles it, a one-line summary shows while closed (Dec 8, 2026) */
function foldCard(card,sum,open){if(!card||card.dataset.xf||window.__noFold)return;   /* __noFold: set only by older text-reading checks */const h=[...card.querySelectorAll('h2,h3,h4')].find(x=>x.closest('.card')===card);if(!h)return;card.dataset.xf='1';card.classList.add('xf');if(!open)card.classList.add('xf-closed');
  if(sum)h.insertAdjacentHTML('afterend',`<p class="note xf-sum">${sum}</p>`);h.classList.add('xf-h');h.addEventListener('click',ev=>{if(ev.target.closest('a,button,select,input'))return;card.classList.toggle('xf-closed');});}
/* Team Outlook at a glance: ranks, points, gap to the median, biggest hole, one button to the moves that fix it */
function outlookGlance(C){const ol=outlook(C),me=S.meRid;const need=POS.map(p=>{const v=posStr(C,me,1)[p],m=C.teams.map(t=>posStr(C,t.rid,1)[p]).sort((a,b)=>a-b);return{p,gap:v-m[Math.floor(m.length/2)]};}).sort((a,b)=>a.gap-b.gap)[0];
  const t=YRS.map((y,i)=>{const o=ol[me][i];const r=o.rk||o.rank;const d=o.total-ol.med[i];return`<div class="tile"><div class="k">${y}</div><div class="v">#${r||'–'}${o.floor?'<span class="note" style="font-size:12px"> or better</span>':''}</div><div class="s">${f1(o.total)} pts/wk · ${d>=0?'+':''}${f1(d)} vs median</div></div>`;}).join('');
  const best=YRS.map((y,i)=>({y,r:ol[me][i].rk||ol[me][i].rank||99})).sort((a,b)=>a.r-b.r)[0];
  return`<div class="card ol-glance"><h3>📈 Outlook at a glance</h3><div class="tiles ol-t3" style="margin:8px 0">${t}</div>
   <p style="margin:6px 0"><b>Your window: ${best.y}</b> (projected #${best.r}). ${need.gap<=-1?`Biggest hole in 2028: <b>${need.p}</b> (${f1(need.gap)} pts/wk vs the median team).`:`No real hole in 2028: every position within 1 pt/wk of the median team.`}</p>
   <div class="row" style="gap:8px"><button class="g" data-go="coach">See the moves that fix it →</button><button class="g" data-go="y28">Build a 2027 lineup</button></div>
   <p class="note" style="margin:6px 0 0">Ranks are the trustworthy part: projected #1–3 two to three years out finished top 4 about 6 times in 10 in tested leagues ${DHQ.tag('base rate')}. Every section below folds open with a tap.</p></div>`;}
/* Trade Lab: one clean card on top (faces, both sides, price, your 2028-29 lineup change, verdict); the full analysis folds below */
function tradeGlance(C){if(!window.TSCN||!trade||!trade.sel||!trade.sel.size)return'';const a=trade.a,b=trade.b,sel=TSCN.norm(C,trade.sel);
  const side=rid=>[...sel].filter(k=>{const pk=C.picks.find(p=>p.key===k);return(pk?pk.own:C.owner[k])==rid;});
  const it=k=>{const pk=C.picks.find(p=>p.key===k);if(pk)return`<div class="co-a"><span class="co-pk">${esc(pk.y===C.years[0]&&pk.code?pk.code:pk.y+' R'+pk.rd)}</span><div><b>${esc(pk.label)}</b><div class="note">pick · ${f1(DHQ.pick(pk,'market'))}</div></div></div>`;
    return`<div class="co-a">${DHQ.nflFace(k,'m')}<div><a href="#" class="pl" data-pid="${esc(k)}"><b>${esc(nm(k))}</b></a><div class="note">${pp(k)} · ${esc((DATA.players[k]||[])[2]||'')} · ${f1(DHQ.player(C,k,'market'))}</div></div></div>`;};
  const pr=TSCN.price(C,a,b,sel);const sig=TSCN.sig(C,a,b,sel),r=TSCN._res[sig];const SM=r&&!r.err?TSCN.summary(C,a,b,sel,r.R):null;const me=a==S.meRid?'A':b==S.meRid?'B':'A';
  const give=me==='A'?side(a):side(b),get=me==='A'?side(b):side(a),gv=me==='A'?pr.bGives:pr.aGives,yv=me==='A'?pr.aGives:pr.bGives;
  const rowTxt=i=>{if(!SM)return'<span class="note">checking…</span>';const x=SM.rows[i];if(x.p)return'<span class="note">partial</span>';const f=x['full'+me],q=x['adj'+me].mean;return`<b>${f>=0?'+':''}${f1(f)}</b> <span class="note">(${q>=0?'+':''}${f1(q)} with injuries)</span>`;};
  const v=SM?SM['verdict'+me]:null;
  return`<div class="card co-top" id="tlglance" data-sig="${TSCN.hid(sig)}"><h3>⚖️ This trade</h3>
   <div class="co-sides" style="margin-top:8px"><div><div class="co-l">You give</div>${give.map(it).join('')||'<span class="note">nothing yet</span>'}</div><div class="co-arrow">⇄</div><div><div class="co-l">You get</div>${get.map(it).join('')||'<span class="note">nothing yet</span>'}</div></div>
   <div class="co-num"><span>Market value: give <b>${f1(yv)}</b> · get <b>${f1(gv)}</b> <span class="note">(${yv?((gv/yv-1)*100>=0?'+':'')+Math.round((gv/yv-1)*100)+'%':'–'})</span></span></div>${(()=>{const um=[...new Set([a,b].flatMap(r=>[1,2].flatMap(i=>unmodeled(C,r,i))))];return um.length?`<div class="note miss-note">Incomplete: ${esc(um.map(nm).join(', '))} ${um.length>1?'have':'has'} no forecast, so the lineup numbers leave ${um.length>1?'them':'him'} out${um.some(id=>sel.has(id))?' (including a player in this trade: his lineup value is not counted)':''}. Market values are complete.</div>`:'';})()}
   <div class="co-num"><span>Your lineup 2028 ${rowTxt(1)}</span><span>2029 ${rowTxt(2)}</span><span class="note">pts/wk</span></div>
   <div style="margin-top:6px">${v?`${TSCN.vpill(v)} <span class="note">${esc(v.text)}</span>`:'<span class="note">Running the hold-vs-trade check…</span>'}</div></div>`;}
function flowFix(){const m=document.getElementById('main');if(!m)return;
  if(tab==='outlook'&&!m.querySelector('.ol-glance')){const C=compute();const first=m.querySelector('.hero,.card');if(first){first.insertAdjacentHTML('beforebegin',outlookGlance(C));m.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{tab=b.dataset.go;render();scrollTo(0,0);});}
    const hero=m.querySelector('.hero');if(hero&&/Your window/.test(hero.textContent))hero.style.display='none';   /* the glance card says it */
    const SUM={'Availability-aware':'Same ranks with injuries and byes simulated.','Your 2028–29 picks':'Optional: count your future picks as typical rookies.','How far to trust':'Tested on 147 real leagues: trust the order, not the exact points.','Every team':'All 12 teams, 2027–2029, with pick value.','Every team\'s lineup':'All 12 teams, 2027–2029, with pick value.','Your players, year by year':'Each player\'s projected points, peak and sell-by year.','How accurate':'Rolling test of the projections, 2021–2025.'};
    const foldAll=()=>m.querySelectorAll('.card').forEach(c=>{if(c.classList.contains('ol-glance')||c.parentElement.closest('.card')||c.tagName==='DETAILS'||c.closest('details'))return;const h=(c.querySelector('h2,h3')||{}).textContent||'';if(!h||/Projected starting lineup|Your strength by position/.test(h))return;
      const k=Object.keys(SUM).find(x=>h.includes(x));foldCard(c,k?SUM[k]:'',false);});
    foldAll();[800,2500,6000].forEach(t=>setTimeout(()=>{if(tab==='outlook')foldAll();},t));}   /* the availability card fills in later */
  if(tab==='trade'&&window.TSCN&&trade&&trade.sel&&trade.sel.size){const C=compute();const old=document.getElementById('tlglance');const html=tradeGlance(C);if(old)old.outerHTML=html;else{const first=m.querySelector('.card');if(first)first.insertAdjacentHTML('beforebegin',html);}
    const wrap=()=>{const tc=document.getElementById('tscard');if(tc&&!tc.closest('details.tl-full')){const d=document.createElement('details');d.className='tl-full card';d.innerHTML='<summary style="cursor:pointer"><b>Full analysis</b> <span class="note">price, lineup impact under both assumptions, required cuts, uncertainty</span></summary>';d.open=!!window._tlOpen;d.addEventListener('toggle',()=>{window._tlOpen=d.open;});tc.parentNode.insertBefore(d,tc);d.appendChild(tc);tc.style.border='0';tc.style.padding='0';tc.style.margin='8px 0 0';}
      const g=document.getElementById('tlglance'),f=m.querySelector('.card:not(#tlglance)');if(g&&f&&g.compareDocumentPosition(f)&Node.DOCUMENT_POSITION_PRECEDING)f.before(g);};   /* glance stays on top */
    setTimeout(wrap,0);clearInterval(window._tlg);const sig0=(document.getElementById('tlglance')||{}).dataset?.sig;window._tlg=setInterval(()=>{if(tab!=='trade'){clearInterval(window._tlg);return;}const el=document.getElementById('tlglance');if(!el){clearInterval(window._tlg);return;}
      wrap();const nh=tradeGlance(compute());if(!/Running the hold-vs-trade check/.test(nh)){el.outerHTML=nh;wrap();clearInterval(window._tlg);}},700);}
  if(tab==='values'){const cs=[...m.querySelectorAll(':scope > .card')];const src=cs.find(c=>/Where these numbers come from/.test((c.querySelector('h2,h3')||{}).textContent||''));if(src&&src!==cs[cs.length-1])m.appendChild(src);}   /* list first */
  if(tab==='watch'){const e=[...m.querySelectorAll('.card')].find(c=>/watchlist is empty/i.test(c.textContent));if(e&&!e.querySelector('[data-go]')){e.insertAdjacentHTML('beforeend','<p style="margin-top:10px"><button class="g" data-go="prospects">Open 2027 Prospects →</button> <button class="g" data-go="values">Browse all players →</button></p>');e.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{tab=b.dataset.go;render();scrollTo(0,0);});}}
  if(tab==='prospects'){const intro=[...m.querySelectorAll('.card,.hero')].find(c=>/2027 rookie class/.test(c.textContent)&&/Tap a player for his card/.test(c.textContent));
    if(intro&&!intro.dataset.short){intro.dataset.short='1';const body=intro.innerHTML;intro.innerHTML=`<p style="margin:0">🎓 <b>2027 rookie class</b> · tap a player for his card · ⇄ Compare 2–4 players</p><details class="pf-more"><summary class="note" style="cursor:pointer">How this list works (order, ages, availability)</summary><div style="margin-top:6px">${body}</div></details>`;}}}
/* faces + team logos in the key lists (Joe, Dec 7, 2026): roster, Draft board, Prospects, Players list, Trade Lab. Long tables elsewhere stay text. */
const FACE_TABS=new Set(['team','rookie','prospects','values','trade','coach']);
function faceLists(){if(!FACE_TABS.has(tab)||!window.DHQ||!DHQ.face)return;const m=document.getElementById('main');if(!m)return;
  m.querySelectorAll('a.pl[data-pid]:not([data-fc]),a.pl[data-pl]:not([data-fc])').forEach(a=>{a.dataset.fc='1';if(a.closest('.pf,.co-a'))return;   /* trade cards draw their own faces */
    const h=a.dataset.pid?DHQ.nflFace(a.dataset.pid,'s'):DHQ.proFace(a.dataset.pl,'s');a.insertAdjacentHTML('beforebegin',h);});
  m.querySelectorAll('label input[data-key^="p"]:not([data-fc])').forEach(i=>{i.dataset.fc='1';const id=i.dataset.key.slice(1);const pos=i.parentElement.querySelector('.pos');
    (pos||i).insertAdjacentHTML('afterend',' '+DHQ.nflFace(id,'s'));});}
window.HQ2jump=()=>jumpTargets();   /* for tests */
function wayfind(){const sn=document.getElementById('subnav');if(!sn)return;const jb=sn.querySelector('.sn-j');let L=document.getElementById('jumpl');
  if(!L){L=document.createElement('div');L.id='jumpl';L.setAttribute('role','menu');document.body.appendChild(L);
    document.addEventListener('click',e=>{if(L.classList.contains('open')&&!e.target.closest('#jumpl,.sn-j'))L.classList.remove('open');});}
  L.classList.remove('open');const T=isPhone()?jumpTargets():[];if(jb){jb.hidden=T.length<3;jb.onclick=()=>{
    const T2=jumpTargets();L.innerHTML=T2.map((x,i)=>`<button type="button" data-jx="${i}">${esc(x.t)}</button>`).join('');
    L.querySelectorAll('[data-jx]').forEach(b=>b.onclick=()=>{const x=T2[+b.dataset.jx];L.classList.remove('open');const d=x.c.closest('details');if(d)d.open=true;x.c.classList.remove('folded');x.c.classList.remove('xf-closed');
      scrollTo({top:x.c.getBoundingClientRect().top+scrollY-(sn.offsetHeight+8),behavior:'smooth'});});
    L.style.top=(Math.max(0,sn.getBoundingClientRect().bottom)+6)+'px';L.classList.toggle('open');};}
  let up=document.getElementById('totop');if(!up){up=document.createElement('button');up.id='totop';up.type='button';up.setAttribute('aria-label','Back to top');up.textContent='↑';up.onclick=()=>scrollTo({top:0,behavior:'smooth'});document.body.appendChild(up);
    addEventListener('scroll',()=>up.classList.toggle('on',isPhone()&&scrollY>innerHeight*1.5),{passive:true});}}

const st=document.createElement('style');st.textContent=`
#nav button.hood{margin-left:auto;font-weight:600;color:var(--mute)}
#subnav{display:flex;gap:6px;padding:10px 22px 0;align-items:center}#subnav.one{display:none}#subnav .sn-chips{display:flex;gap:6px;overflow-x:auto;-webkit-overflow-scrolling:touch;flex:1;min-width:0;scrollbar-width:none}#subnav .sn-chips::-webkit-scrollbar{display:none}#subnav .chip{white-space:nowrap;padding:5px 12px;font-size:12.5px}
#subnav .sn-j,#subnav .sn-g,#totop,#jumpl{display:none}
.ol-t3{grid-template-columns:repeat(3,1fr)!important;gap:6px!important}.ol-t3 .tile{padding:8px!important}.ol-t3 .s{font-size:11.5px}
.xf-h{cursor:pointer;position:relative;padding-right:26px}.xf-h::after{content:'▾';position:absolute;right:2px;top:2px;color:var(--mute);font-size:16px}.xf-closed>.xf-h::after{content:'▸'}.xf-sum{margin:2px 0 0}.xf:not(.xf-closed)>.xf-sum{display:none}.xf-closed>*:not(.xf-h):not(.xf-sum){display:none!important}.xf-closed{padding-bottom:12px!important}
@media(max-width:760px){header.top{padding:10px 12px!important;display:flex!important;flex-wrap:wrap;align-items:center;gap:8px}header.top .brand{gap:8px;flex:1;min-width:0}
 header.top .mark{width:34px!important;height:34px!important;font-size:13px!important;border-radius:9px!important}header.top h1{font-size:19px!important;margin:0}#hsub,#sync,header label[for=meSel]{display:none!important}
 header .hdr-r{display:flex!important;flex-direction:row!important;align-items:center;gap:6px;margin:0!important;width:auto}header .hdr-r .row{margin:0!important}
 #upd{padding:5px 9px!important;border-radius:999px!important;margin:0!important}#upd span{display:none}#upd b{font-size:12px}#meSel{max-width:132px;min-height:34px;font-size:13px;padding:4px 6px}
 .x-lgs{flex-wrap:nowrap!important;overflow-x:auto;padding:6px 10px!important;gap:6px!important;scrollbar-width:none}.x-lgs::-webkit-scrollbar{display:none}.x-lg{flex:none;padding:6px 10px!important}.x-lg small{display:none!important}.x-lg .x-ic{width:26px!important;height:26px!important;font-size:10px!important}}
@media(max-width:760px){#subnav,#subnav.one{display:flex;position:sticky;top:0;z-index:40;background:var(--bg,#0b1020);padding:8px 10px!important;border-bottom:1px solid var(--line);box-shadow:0 6px 14px rgba(0,0,0,.25)}
 #subnav .chip{font-size:14px!important;padding:8px 14px!important;min-height:40px}
 #subnav .sn-g{display:inline;font:800 15px Inter,system-ui;color:var(--ink);white-space:nowrap;padding:8px 2px}
 #subnav .sn-j:not([hidden]){display:inline-block;flex:none;background:var(--panel2);border:1px solid var(--line);color:var(--ink);font:700 14px Inter,system-ui;border-radius:10px;padding:8px 12px;min-height:40px;cursor:pointer}
 #jumpl.open{display:block;position:fixed;left:10px;right:10px;max-height:62vh;overflow:auto;z-index:45;background:var(--panel);border:1px solid var(--line);border-radius:14px;box-shadow:0 12px 32px rgba(0,0,0,.55);padding:4px 6px}
 #jumpl button{display:block;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--line);color:var(--ink);font:600 15.5px Inter,system-ui;padding:13px 8px;cursor:pointer}#jumpl button:last-child{border-bottom:0}
 #totop.on{display:block;position:fixed;right:14px;bottom:calc(100px + env(safe-area-inset-bottom));z-index:45;width:46px;height:46px;border-radius:50%;border:1px solid var(--line);background:var(--panel);color:var(--ink);font-size:20px;box-shadow:0 4px 14px rgba(0,0,0,.45);cursor:pointer}
 .pf .ptabs{top:-16px;padding-right:50px}.pf .ptabs button{font-size:13.5px}}
.hb{display:flex;flex-direction:column;gap:6px}.hb-r{display:grid;grid-template-columns:minmax(90px,170px) 1fr 96px;gap:8px;align-items:center;font-size:13px}
.hb-l{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hb-r.me .hb-l{color:var(--acc);font-weight:700}.hb-t{background:var(--panel2);border-radius:4px;height:12px;overflow:hidden}.hb-t i{display:block;height:100%;border-radius:4px}.hb-v{text-align:right;font-variant-numeric:tabular-nums;color:var(--mute)}
.tx{padding:8px 0;border-bottom:1px solid var(--line);font-size:13px;line-height:1.6}.tx.me{background:rgba(61,220,151,.07)}
.plan{border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin-bottom:10px;background:var(--panel2)}.plan-h{margin-bottom:6px}
.plan-g{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:6px}
.pp{margin:10px 0 4px}.pp h3{margin:12px 0 4px}.pp-src{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:6px}.pp-src div{background:var(--panel2);border-radius:8px;padding:6px 10px}.pp-src span{display:block;font-size:11px;color:var(--mute)}.pp-src b{font-size:15px}
details.card summary{cursor:pointer}
/* phone tap targets: each small control's tappable box grows to at least 24 px without moving anything. Two techniques:
   a transparent ::after layer (links in rows and table cells, ⓘ profile icons, section headers, checkbox labels), or vertical
   padding for the ✕ on draft-plan chips (inside wrapping text, where anything wider shifts line breaks; spaced per WCAG 2.5.8). Not applied to the
   player card's comps table, whose rows are closer than 24 px (any enlargement there would overlap the next row).
   html.nohit switches them off (tests/check_tap_targets.js proves the layout is identical with and without). */
@media(max-width:760px){
 html:not(.nohit) :is(#main,#modal) :is(a.pl,td a,.li a,.note a,.pk-name a,p a,b a,.ok a):not(.ico):not(.chip a):not(#modal td a){position:relative}
 html:not(.nohit) :is(#main,#modal) :is(a.pl,td a,.li a,.note a,.pk-name a,p a,b a,.ok a):not(.ico):not(.chip a):not(#modal td a)::after{content:'';position:absolute;left:0;right:0;top:-4px;bottom:-4px}
 html:not(.nohit) #main .chip a{padding:5px 0 2px}
 html:not(.nohit) #main a.ico{position:relative}html:not(.nohit) #main a.ico::after{content:'';position:absolute;left:-3px;right:-7px;top:-4px;bottom:-4px}
 html:not(.nohit) #main summary{position:relative}html:not(.nohit) #main summary::after{content:'';position:absolute;left:0;right:0;top:-2px;bottom:-2px}
 html:not(.nohit) #main label:has(>input[type=checkbox]){position:relative}html:not(.nohit) #main label.note:has(>input[type=checkbox])::after{content:'';position:absolute;left:0;right:0;top:-6px;bottom:-6px}
 html:not(.nohit) #main .knob input[type=range]{height:28px;margin-top:-6px;margin-bottom:-6px}
 html:not(.nohit) #main button.big{position:relative}html:not(.nohit) #main button.big::after{content:'';position:absolute;left:0;right:0;top:-2px;bottom:-2px}
 /* bug fix: on a phone the dial grid (220 px label + value) left the slider about 15 px wide. Label on its own row; slider gets the width. */
 .knob{grid-template-columns:1fr 56px}.knob>div:first-child{grid-column:1/-1}
}
}
.ptabs{display:flex;gap:4px;margin:12px 0 4px;border-bottom:1px solid var(--line);position:sticky;top:-22px;background:var(--panel);z-index:2}
.ptabs button{background:none;border:0;color:var(--mute);font:700 14px Inter;padding:10px 14px;border-bottom:2px solid transparent;cursor:pointer}.ptabs button.on{color:var(--ink);border-color:var(--acc)}
.vd{background:var(--panel2);border-left:4px solid var(--acc);border-radius:0 10px 10px 0;padding:10px 12px;margin:6px 0 10px}.vd-top{font-size:16px;margin-bottom:3px}
#simcard td,#simcard th{padding:6px 7px}
.gl-season{border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin:6px 0;background:var(--panel2)}.gl-season summary{cursor:pointer;line-height:1.6}.gl-season table{margin-top:6px}
@media(max-width:760px){.ptabs{top:-16px}.ptabs button{flex:1;padding:12px 4px}#subnav{padding:8px 12px 0}.plan-g{grid-template-columns:1fr}.hb-r{grid-template-columns:90px 1fr 84px;font-size:13px}#nav{display:none}.hero{padding:14px}}
`;document.head.appendChild(st);
HQ2init();if(window.LEAGUE&&(tab==='setup'||tab==='team'))tab='home';render();
window.HQ2fn={planTrades,gain,pkgV,outlook,posStr,mval,npv,pj,nm,pp,mp,YRS,H};   /* for coach.js (Dec 8, 2026) */
})();

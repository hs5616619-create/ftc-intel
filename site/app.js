'use strict';
let EV = null, evErr = '', evCode = ls.get('ev', ''), me = ls.get('me', null), scout = ls.get('scout', ''), mode = ls.get('mode', 'season');
let sortK = 'oT', sortD = -1, filter = '', token = 0;
let weights = ls.get('w', { auto: 35, dc: 40, steady: 10, clean: 10, scout: 5 });
const main = $('#main'), route = () => (location.hash.slice(1) || 'home').split('/');
const HOME_TITLE = document.title, TITLES = { matches: 'Matches', match: 'Match', scout: 'Scout a match', picks: 'Alliance picks', teams: 'Teams', world: 'World rankings', compare: 'Compare teams', sources: 'Data sources', sync: 'Match videos' };
const NAV = [['home', 'Home'], ['matches', 'Matches'], ['scout', 'Scout'], ['picks', 'Picks'], ['teams', 'Teams']];
const tlink = (n, name) => `<a class="tm" href="#team/${n}"><span><b class="num">${n}</b><small>${esc(name ?? '')}</small></span></a>`;
const fdate = d => new Date(d + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const time = m => { const d = m.actualStartTime || m.scheduledStartTime; try { return d ? new Date(d).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZone: EV?.timezone }) : '' } catch { return '' } };
const place = l => l ? [l.city, l.state, l.country === 'USA' ? '' : l.country].filter(Boolean).join(', ') : '';
const btn = (act, label, o = {}) => `<button type="button" data-a="${act}" ${o.v != null ? `data-v="${esc(o.v)}"` : ''} ${o.on != null ? `aria-pressed="${!!o.on}"` : ''} class="${o.c || ''}" ${o.dis ? 'disabled' : ''}>${label}</button>`;
const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago' };
const byId = id => EV?.matches.find(m => m.id === +id);
const nameOf = n => EV?.teams.find(t => t.teamNumber === n)?.team.name ?? '';
const nextMatch = n => EV?.matches.find(m => !m.hasBeenPlayed && (!n || m.teams.some(t => t.teamNumber === n)));

function chrome() {
  const r = route()[0], at = evCode ? { team: 'teams', world: 'teams', compare: 'teams', match: 'matches', sync: 'matches' }[r] ?? r : { home: 'setup', team: '' }[r] ?? r;
  /* Event pages only exist once an event is open; until then one tab leads to the event picker. */
  $('#nav').innerHTML = (evCode ? NAV : [['setup', 'Pick your event'], ['compare', 'Compare'], ['world', 'World']]).map(([k, l]) => `<a href="#${k}" ${k === at ? 'aria-current="page"' : ''}>${icon(k)}${l}</a>`).join('');
  document.body.dataset.p = r; $('#about').hidden = !!evCode || !['home', 'setup'].includes(r); $('#evname').textContent = !evCode ? '' : EV ? EV.name : 'Change event'; netLine();
}
const netLine = () => { $('#net').textContent = offline ? 'Offline, saved data' : '' };

async function openEvent(code, age) {
  try { EV = await getEvent(code, age); evErr = EV ? '' : 'That event was not found.' } catch (e) { evErr = 'Could not load the event: ' + e.message }
  if (EV) { EV.matches.sort((a, b) => ORDER[a.tournamentLevel] - ORDER[b.tournamentLevel] || a.id - b.id) }
}
const ORDER = { Quals: 0, Semis: 1, DoubleElim: 1, Finals: 2 };

const loading = t => `<p class="load">${t}</p>`;
async function render() {
  const my = ++token, [r, a, b] = route(); chrome();
  const needs = r === 'home' && !!evCode || ['teams', 'matches', 'match', 'scout', 'picks', 'sync'].includes(r);
  if (needs && !evCode) { location.hash = 'setup'; return }
  if (needs && !EV && !evErr) { main.innerHTML = loading('Loading event…'); await openEvent(evCode); if (my !== token) return; chrome() }
  if (needs && !EV) { main.innerHTML = `<h1>No event data</h1><p>${esc(evErr)}</p><div class="row">${btn('retry', 'Try again', { c: 'pri' })}<a class="btn" href="#setup">Choose another event</a></div>`; return }
  if (!needs && evCode && !EV) openEvent(evCode).then(chrome);
  const V = { home: evCode ? vHome : vSetup, sources: vSources, setup: vSetup, teams: vTeams, team: vTeam, matches: vMatches, match: vMatch, scout: vScout, picks: vPicks, world: vWorld, sync: vSync, compare: vCompare }[r] || (evCode ? vHome : vSetup);
  try { await V(a, b, () => my === token); if (my === token) document.title = TITLES[r] ? `${TITLES[r]} | FTC Intel` : r === 'team' ? `Team ${+a} | FTC Intel` : HOME_TITLE } catch (e) { if (my === token) main.innerHTML = `<h1>That did not load</h1><p>${esc(e.message)}</p>${btn('retry', 'Try again', { c: 'pri' })}`; console.error(e) }
}

/* ---------- setup ---------- */
/* The event that matters now: one on today, else the closest in time that this team is in. */
const nearest = L => L.slice().sort((x, y) => { const d = e => { const n = Date.now(), a = Date.parse(e.start + 'T00:00'), b = Date.parse(e.end + 'T23:59'); return n >= a - 432e5 && n <= b ? 0 : Math.min(Math.abs(n - a), Math.abs(n - b)) }; return d(x) - d(y) })[0];
async function vSetup(_, __, ok) {
  main.innerHTML = `<section class="h ask"><form id="fme"><label for="me">What's your team number?</label><div class="row"><input id="me" inputmode="numeric" pattern="[0-9]*" autocomplete="off" value="${esc(me ?? '')}" placeholder="28919"><button>Go</button></div><p id="merr" role="status"></p></form></section>
  <div id="evs"></div><form id="fev" style="margin-top:44px"><h2>Looking for a different event?</h2><div class="row"><input id="evq" class="grow" placeholder="Event name, city or code" aria-label="Event name, city or code" autocomplete="off"><button>Search events</button>${btn('grab', 'Show me a random team')}</div></form>`;
  const list = (h, L) => L.length ? `<h2>${h}</h2><div class="grid">${L.map(e => `<div class="card"><h3>${esc(e.name)}</h3><p class="dim">${fdate(e.start)}${e.end !== e.start ? ' to ' + fdate(e.end) : ''}${e.location ? ' · ' + esc(place(e.location)) : ''} · ${esc(e.type.replace(/([a-z])([A-Z])/g, '$1 $2'))}</p>${btn('event', e.code === evCode ? 'Open again' : 'Open event', { v: e.code, c: 'pri' })}</div>`).join('')}</div>` : '';
  const EVF = 'code name type start end location{city state country}';
  const show = async q => {
    const box = $('#evs'); box.innerHTML = loading('Finding events…'); let h = '';
    try {
      if (q) { const d = await gql(`query($s:Int!,$q:String){eventsSearch(season:$s,searchText:$q,limit:24){${EVF}}}`, { s: SEASON, q }); h = list('Search results', d.eventsSearch) || '<p style="margin-top:20px">No events match that. Try the city or a shorter name.</p>' }
      else {
        const day = n => { const d = new Date(Date.now() + n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` };
        const d = await gql(`query($s:Int!,$a:Date,$b:Date,$n:Int!){eventsSearch(season:$s,start:$a,end:$b,hasMatches:true,limit:12){${EVF}} teamByNumber(number:$n){events(season:$s){event{${EVF}}}}}`, { s: SEASON, a: day(-5), b: day(1), n: me || 0 });
        h = list('Your events', (d.teamByNumber?.events || []).map(e => e.event).sort((x, y) => y.start.localeCompare(x.start))) + (me && !d.teamByNumber ? `<p style="margin-top:20px">Team ${me} was not found.</p>` : '') + list('Played this week', d.eventsSearch);
      }
    } catch (e) { h = `<p style="margin-top:20px">Could not reach the results service. ${esc(e.message)}</p>` }
    if (ok()) box.innerHTML = h;
  };
  $('#fme').onsubmit = async e => {
    e.preventDefault(); const n = parseInt($('#me').value), er = $('#merr'); if (!(n > 0 && n < 2e9)) { er.textContent = 'Type your team number, digits only.'; return }
    er.textContent = 'Finding your team…'; let t; try { t = await getTeam(n) } catch { er.textContent = 'Could not reach the results service. Check your internet and try again.'; return }
    if (!t) { er.textContent = `There is no team ${n}. Check the number.`; return }
    me = n; ls.set('me', n); const ev = nearest(t.events.map(x => ({ code: x.eventCode, ...x.event })));
    if (!ev) { toast('Saved'); render(); return } A.event(ev.code);
  };
  $('#fev').onsubmit = e => { e.preventDefault(); show($('#evq').value.trim()); $('#evs').scrollIntoView() };
  show();
}

/* ---------- home ---------- */
/* Red and blue panel: real scores once played, win chances before. The bigger number belongs to whoever is ahead. */
function versus(m, title) {
  const f = m.scores ? null : forecast(EV, m), P = f && Math.round(100 * f.p), red = m.scores ? m.scores.red.totalPoints : P, blue = m.scores ? m.scores.blue.totalPoints : 100 - P;
  const names = c => m.teams.filter(t => t.alliance === c && t.onField !== false).map(t => { const l = `${t.teamNumber} ${esc(t.team?.name || nameOf(t.teamNumber))}`; return `<a href="#team/${t.teamNumber}">${t.teamNumber === me ? `<mark>${l}</mark>` : l}</a>` }).join('');
  const big = (v, o) => `style="--s:${((v >= o ? 1 : .68) * (f || v > 99 ? .72 : 1)).toFixed(2)}"`, u = f ? '<small>%</small>' : '';
  return `<section class="h"><h1>${title}</h1><div class="n a">${names('Red')}</div><div class="v a" ${big(red, blue)}><span class="sr">Red ${f ? 'win chance' : 'score'} </span>${red}${u}</div><div class="v b" ${big(blue, red)}><span class="sr">Blue ${f ? 'win chance' : 'score'} </span>${blue}${u}</div><div class="n b">${names('Blue')}</div></section>`;
}
const pickRow = (r, val, unit, top) => `<a class="p ${top ? 'top' : ''}" href="#team/${r.num}"><b>${r.num}</b><div>${esc(r.name)}<small>${[r.auto != null && `${n1(r.auto)} auto`, r.dc != null && `${n1(r.dc)} teleop`].filter(Boolean).join(', ')}</small></div><b><span>${val}<small> ${unit}</small></span></b></a>`;
/* Plain-language advice for one match, built only from counted results. */
function gamePlan(m) {
  const my = m.teams.find(t => t.teamNumber === me); if (!my) return []; const on = m.teams.filter(t => t.onField !== false), p = on.find(t => t.alliance === my.alliance && t !== my), opp = on.filter(t => t.alliance !== my.alliance), st = strength(EV);
  const S = new Map(rowsFor(EV, 'season').map(r => [r.num, r])), E = new Map(rowsFor(EV, 'event').map(r => [r.num, r])), avg = n => E.get(n)?.n ? E.get(n) : S.get(n) || {}, mine = facts(EV, me), out = [];
  if (p) {
    const f = facts(EV, p.teamNumber), a = avg(p.teamNumber), who = `<b>${p.teamNumber}</b>`;
    out.push(a.n ? `Your partner ${who} averages ${n1(a.auto)} in auto and ${n1(a.dc)} in teleop.` : `Your partner ${who} has no results yet. Ask what their auto does.`);
    if (f.n) out.push(f.aPark / f.n >= .5 ? `${who} usually parks in auto (${f.aPark} of ${f.n}). Agree on who parks where.` : `${who} rarely parks in auto (${f.aPark} of ${f.n}). Leave them a simple job.`);
    if (f.n && mine.n) { const e = x => (3 * x.leave + 5 * x.aPark + 5 * x.ePark) / x.n, v = e(f) + e(mine); out.push(`Leaving and parking should bring you about ${n0(v)} points. The Swarm ranking point needs 16${v >= 16 ? ', so protect it.' : `, so find ${Math.ceil(16 - v)} more.`}`); const t = (f.tips + mine.tips) / 2, g = t < 4 ? 4 : 7; out.push(`Your alliances average ${n1(t)} hive tips. ${g} tips earns ${g === 4 ? 'a' : 'a second'} Pollinator ranking point.`) }
    if (a.pen >= 8) out.push(`Careful: ${who}'s alliances give away ${n1(a.pen)} penalty points a match.`);
  }
  const th = opp.slice().sort((x, y) => (st.get(y.teamNumber) || 0) - (st.get(x.teamNumber) || 0))[0]; if (th) { const a = avg(th.teamNumber); out.push(`Biggest threat: <b>${th.teamNumber}</b>${a.n ? `, worth about ${n0(st.get(th.teamNumber))} points by itself` : ', with no results yet'}.`) }
  return out;
}
const planHTML = m => `<ul class="facts plan">${gamePlan(m).map(x => `<li>${x}</li>`).join('')}</ul>`;
async function vHome(_, __, ok) {
  const mine = EV.teams.find(t => t.teamNumber === me), nm = mine && nextMatch(me), done = EV.matches.filter(m => m.hasBeenPlayed && m.teams.some(t => t.teamNumber === me && t.onField !== false)), last = done.at(-1), s = eventAvg(mine?.stats), q = mine?.team.quickStats, pj = mine && projected(EV, me), over = EV.finished || EV.matches.length && !nextMatch(), days = Math.ceil((Date.parse(EV.start + 'T08:00') - Date.now()) / 864e5);
  const evs = mine ? mine.team.events.slice().sort((a, b) => a.event.start.localeCompare(b.event.start)) : [];
  const hasEv = EV.teams.filter(t => t.stats).length > 3, D = draft(EV.teams.filter(t => t.stats).sort((a, b) => a.stats.rank - b.stats.rank).map(t => t.teamNumber), doc('draft:' + EV.code) || [], allianceCount(EV.teams.length)), picks = rankPicks(rowsFor(EV, hasEv ? 'event' : 'season'), weights).filter(r => r.n && r.num !== me && !D.used.has(r.num) && !D.declined.has(r.num) && doc(`tag:${EV.code}:${r.num}`) !== 'avoid').slice(0, 3);
  if (picks.length < 3 && D.used.size) { const x = new Set(picks.map(r => r.num)); for (const r of rankPicks(rowsFor(EV, hasEv ? 'event' : 'season'), weights)) if (picks.length < 3 && r.n && r.num !== me && !x.has(r.num) && D.cur?.lead !== me && D.cur?.lead === r.num) picks.push(r) }
  const st = strength(EV), own = mine && st.get(me), show = nm || last, n = EV.teams.length;
  const tick = done.filter(m => m !== show).reverse(), won = m => { const c = m.teams.find(t => t.teamNumber === me).alliance === 'Red' ? ['red', 'blue'] : ['blue', 'red'], a = m.scores?.[c[0]].totalPoints, b = m.scores?.[c[1]].totalPoints; return { a, b, r: a > b ? 'won' : a < b ? 'lost' : 'tied' } };
  main.innerHTML = `${show ? versus(show, `${nm ? 'Next' : 'Last'}: ${esc(short(show))}${time(show) ? ', ' + time(show) : ''}`) : `<section class="h wait"><h1>${over ? 'Event complete' : days > 0 ? `${days} day${days === 1 ? '' : 's'} to go` : 'Waiting for the schedule'}</h1><p>${esc(EV.name)}, ${fdate(EV.start)}. ${n} teams${me && !mine ? `. Team ${me} is not on this event's list` : ''}.</p></section>`}
  ${nm ? `<h2>Your game plan</h2>${planHTML(nm)}<div class="row" style="margin:16px 0 34px"><a class="btn pri" href="#match/${nm.id}">See the match</a><small>${(f => { const r = nm.teams.find(t => t.teamNumber === me).alliance === 'Red'; return `Expected about ${n0(r ? f.red : f.blue)} to ${n0(r ? f.blue : f.red)}. The percentages are our forecast.` })(forecast(EV, nm))}</small></div>` : ''}
  ${tick.length ? `<div class="tick" ${show && !nm ? '' : 'style="margin-bottom:10px"'}>${tick.map(m => { const w = won(m); return `<a class="${w.r === 'lost' ? 'x' : ''}" href="#match/${m.id}"><span>${esc(short(m))} ${w.r}</span><b>${w.a}–${w.b}</b></a>` }).join('')}</div>` : ''}
  ${mine ? `<div class="stats">${[[mine.stats?.rank ?? '–', pj ? `rank here, likely finish ${pj.lo === pj.hi ? pj.lo : `${pj.lo} to ${pj.hi}`}` : over ? 'final rank here' : 'rank here, not started'], [s ? `${s.wins}–${s.losses}${s.ties ? '–' + s.ties : ''}` : '–', s?.ties ? 'won, lost, tied' : 'won and lost'], [n1(s?.tot), s ? `points a match, ${n1(s.auto)} in auto` : 'points a match'], [q ? n0(q.tot.rank) : '–', q ? `in the world, of ${n0(q.count)}` : 'in the world']].filter(([v]) => v !== '–').map(([v, l]) => `<div class="stat"><span class="num">${v}</span>${l}</div>`).join('')}</div>${pj ? `<p>With ${pj.left} qualification matches left, you have about a <b>${Math.round(100 * pj.captain)}%</b> chance of leading an alliance.</p>` : ''}` : ''}
  ${picks.length ? `<h2>First pick: go get ${picks[0].num}</h2>${picks.map((r, i) => own != null && st.get(r.num) != null ? pickRow(r, n0(own + st.get(r.num)), 'points together', !i) : pickRow(r, Math.round(r.fit), 'fit', !i)).join('')}<p class="dim">${hasEv ? 'From results at this event.' : 'From season results so far.'} ${own != null ? 'The number is your estimated score together.' : ''}</p><p><a class="btn" href="#picks">See everyone, ranked</a></p>` : ''}
  ${evs.length > 1 ? `<h2>Your events</h2><div class="clips">${evs.map(e => btn('event', `${esc(e.event.name)}, ${fdate(e.event.start)}`, { v: e.eventCode, on: e.eventCode === EV.code })).join('')}</div>` : ''}
  <div class="row" style="margin-top:20px">${EV.matches.length ? '<a class="btn pri" href="#scout">Scout a match</a>' : ''}${me ? `<a class="btn" href="#team/${me}">My team</a>` : ''}<a class="btn" href="#compare">Compare teams</a><a class="btn" href="#setup">Change event</a></div>`;
}
/* ---------- sources ---------- */
function vSources() {
  const u = `https://ftc-events.firstinspires.org/${SEASON}`;
  main.innerHTML = `<h1>Data sources</h1>
  <ul class="facts" style="max-width:760px">${[['Match scores, schedules and teams', 'FTCScout\'s public API.'], ['Averages', 'Calculated from alliance scores, without penalties. Two robots share each score.'], ['Own points (OPR)', 'An estimate of what one robot adds, from FTCScout.'], ['World rank', 'FTCScout\'s ranking by best OPR this season. <i>FIRST</i> does not publish one.'], ['Win chances and likely finish', 'Our estimates, based on OPR and results so far.'], ['Match videos', 'YouTube event streams, or clips you add.'], ['Notes and scouting reports', 'Entered by you and saved only in this browser. Clearing its data deletes them.']].map(([a, b]) => `<li><b>${a}</b><br>${b}</li>`).join('')}</ul>
  <p style="margin-top:22px"><a href="${u}${evCode ? '/' + esc(evCode) + '/qualifications' : ''}" target="_blank" rel="noopener">Official results on <i>FIRST</i>'s site</a></p>`;
}

/* ---------- teams ---------- */
const COLS = [['rank', 'Event rank', 1], ['world', 'World rank', 1], ['auto', 'Auto avg', -1], ['dc', 'Teleop avg', -1], ['tot', 'Total avg', -1], ['pen', 'Penalties avg', 1], ['oT', 'Own points', -1], ['scout', 'Scouted', -1]];
const seg = (act, cur, opts) => `<div class="seg" style="margin:0">${opts.map(([v, l]) => btn(act, l, { v, on: v === cur })).join('')}</div>`;
function teamRows() {
  const q = filter.toLowerCase();
  return rowsFor(EV, mode).filter(r => !q || String(r.num).includes(q) || r.name.toLowerCase().includes(q)).sort((a, b) => (a[sortK] == null) - (b[sortK] == null) || (a[sortK] - b[sortK]) * sortD || a.num - b.num)
    .map(r => `<tr class="${r.num === me ? 'me' : ''}"><td class="l">${tlink(r.num, r.name)}</td><td>${r.rank ?? '–'}</td><td>${n0(r.world)}</td><td>${n1(r.auto)}</td><td>${n1(r.dc)}</td><td><b>${n1(r.tot)}</b></td><td>${n1(r.pen)}</td><td>${n1(r.oT)}</td><td>${r.scout ? n1(r.scout) + ' / 5' : '–'}</td></tr>`).join('') || '<tr><td class="l" colspan="9">No teams match.</td></tr>';
}
const sub = k => evCode ? `<div class="seg" style="margin-bottom:22px">${[['teams', 'At this event'], ['world', 'Whole world'], ['compare', 'Compare teams']].map(([h, l]) => `<a class="btn" ${h === k ? 'aria-current="page"' : ''} href="#${h}">${l}</a>`).join('')}</div>` : '';
const heads = () => `<tr><th class="l">Team</th>${COLS.map(([k, l]) => `<th ${sortK === k ? `aria-sort="${sortD > 0 ? 'ascending' : 'descending'}"` : ''}>${btn('sort', l, { v: k })}</th>`).join('')}</tr>`;
function vTeams() {
  const played = EV.matches.filter(m => m.hasBeenPlayed).length, nm = me && nextMatch(me);
  if (mode === 'event' && !EV.teams.some(t => t.stats)) mode = 'season';
  main.innerHTML = `${sub('teams')}<h1>Teams here</h1><p class="dim">${EV.teams.length} teams · ${played ? `${played} matches played` : `Starts ${fdate(EV.start)}`} · Results updated ${ago(EV.at)}</p>
  ${nm ? `<p><a class="btn pri" href="#match/${nm.id}">Your next match: ${esc(nm.description)} ${time(nm)}</a></p>` : ''}
  <div class="row sp" style="margin:18px 0 8px"><input id="tf" class="grow" style="max-width:320px" placeholder="Find a team" aria-label="Find a team" value="${esc(filter)}">${seg('mode', mode, [['season', 'Whole season'], ['event', 'This event']])}${btn('csv', 'Download CSV')}</div>
  <div class="scroll"><table><thead id="th">${heads()}</thead><tbody id="tb">${teamRows()}</tbody></table></div>
  <p class="dim" style="margin-top:14px">Averages are alliance scores without penalties, because official scoring records two robots together. <b>Own points</b> estimates what this robot adds by itself (OPR). World rank is FTCScout's, by best OPR this season.</p>`;
  $('#tf').oninput = e => { filter = e.target.value; $('#tb').innerHTML = teamRows() };
}

/* ---------- one team ---------- */
const playerHTML = c => c.yt ? `<iframe class="vid" title="Autonomous video" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" src="https://www.youtube-nocookie.com/embed/${c.yt}?start=${Math.max(0, c.t - 2)}&end=${c.t + 34}&autoplay=1&mute=1&rel=0"></iframe><p style="margin-top:8px"><a href="https://www.youtube.com/watch?v=${c.yt}&t=${c.t}s" target="_blank" rel="noopener">Open on YouTube</a></p>` : `<video class="vid" controls playsinline preload="metadata" data-vid="${esc(c.file)}"></video><p id="verr" role="status"></p>`;
let clips = [], clipI = 0, tMatches = [], curTeam = null;
async function fillVideo() {
  const v = $('video[data-vid]'); if (!v) return; URL.revokeObjectURL(fillVideo.url);
  const b = await videos.get(v.dataset.vid).catch(() => null); if (!v.isConnected) return;
  if (b) v.src = fillVideo.url = URL.createObjectURL(b); else $('#verr').textContent = 'This video is no longer in this browser.';
}
function clipBox() {
  const c = clips[clipI];
  return c ? `${playerHTML(c)}<div class="clips">${clips.map((x, i) => btn('clip', esc(x.label), { v: i, on: i === clipI })).join('')}</div>${c.k ? `<p>${btn('delclip', 'Remove this clip', { v: c.k })}</p>` : ''}` : '';
}
async function vTeam(num, _, ok) {
  num = +num; main.innerHTML = loading('Loading team…');
  const t = await getTeam(num); if (!ok()) return; if (!t) { main.innerHTML = `<h1>Team ${num} was not found</h1>`; return }
  curTeam = t; const s = seasonAvg(t), q = t.quickStats, pit = doc('pit:' + num) || {}, reps = reports(num).sort((a, b) => b.at - a.at);
  tMatches = t.matches.map(x => ({ ...x, m: x.match, r: robotLine(x.match, x.alliance, x.station) })).sort((a, b) => Date.parse(a.m.scheduledStartTime || 0) - Date.parse(b.m.scheduledStartTime || 0));
  const done = tMatches.filter(x => x.m.hasBeenPlayed && x.r), on = done.filter(x => !x.noShow);
  clips = autoClips(num, done.map(x => x.m)); clipI = 0;
  const streams = [...new Map(done.map(x => [x.m.eventCode, x.m.event])).entries()].reverse(), un = streams.filter(([c, e]) => ytId(e.liveStreamURL) && !docsAt(`sync:${c}:`).length);
  const frac = f => `${on.filter(x => x.r[f]).length} of ${on.length}`, tips = on.map(x => x.r.s.autoHiveTips), k = q?.count;
  const top = r => k ? `top ${Math.max(1, Math.ceil(100 * r / k))}%` : '';
  const pw = q ? [['Autonomous', q.auto], ['Teleop', q.dc], ['Overall', q.tot]].map(([l, x]) => `<span>${l}</span><i style="--v:${beats(x.rank, k)}%"></i><span>beats ${beats(x.rank, k)}%</span>`).join('') : '';
  main.innerHTML = `<section class="tcard"><div>${q ? `<span class="tier">${top(q.tot.rank)[0].toUpperCase() + top(q.tot.rank).slice(1)} in the world</span>` : ''}<h1><span class="bignum">${num}</span>${esc(t.name)}</h1><p class="dim">${esc(t.schoolName)} · ${esc(place(t.location))} · Since ${t.rookieYear}</p>${pw ? `<div class="pow">${pw}</div>` : ''}<div class="row" style="margin-top:20px">${btn('tag', doc(`tag:${evCode}:${num}`) === 'want' ? 'On your pick list' : 'Add to pick list', { v: 'want|' + num, on: doc(`tag:${evCode}:${num}`) === 'want', c: 'pri' })}${btn('cmp', cmp.includes(num) ? 'In your comparison' : 'Compare', { v: num })}<a class="btn" target="_blank" rel="noopener" href="https://ftc-events.firstinspires.org/${SEASON}/team/${num}">Check on FIRST's site</a></div></div></section>
  <div class="stats"><div class="stat"><small>World rank</small><span class="num">${q ? n0(q.tot.rank) : '–'}</span><small>${q ? `of ${n0(k)}, ${top(q.tot.rank)}` : 'No matches yet'}</small></div>
  ${[['Autonomous avg', s?.auto, q && `World ${n0(q.auto.rank)}`], ['Teleop avg', s?.dc, q && `World ${n0(q.dc.rank)}`], ['Total avg', s?.tot, 'Without penalties'], ['Penalties avg', s?.pen, 'Points given away'], ['Own points', s?.oT, 'Estimated, best event']].map(([l, v, n]) => `<div class="stat"><small>${l}</small><span class="num">${n1(v)}</span><small>${n || ''}</small></div>`).join('')}</div>
  <div class="two"><section><h2 style="margin-top:8px">Autonomous video</h2><div id="clips">${clipBox()}</div>
  ${clips.length ? '' : `<div class="card"><p>No autonomous video yet for this team.</p>${un.length ? '<p>Their events were streamed. Line up a stream once and every match in it gets a clip.</p>' : ''}</div>`}
  <div class="row">${un.slice(0, 3).map(([c, e]) => `<a class="btn ${clips.length ? '' : 'pri'}" href="#sync/${esc(c)}">Set up video: ${esc(e.name)}</a>`).join('')}${btn('addclip', 'Add a clip')}</div><div id="addclip"></div></section>
  <section><h2 style="margin-top:8px">What this robot does</h2>${on.length ? `<ul class="facts"><li>Leaves the wall in auto: <b>${frac('leave')}</b> matches</li><li>Parks in auto: <b>${frac('aPark')}</b></li><li>Parks at the end: <b>${frac('ePark')}</b></li><li>Its alliance tips the hive in auto: <b>${tips.filter(x => x > 0).length} of ${on.length}</b>, best ${Math.max(...tips)}</li><li>Average hive tips per match: <b>${n1(mean(on.map(x => x.r.s.tips)))}</b></li><li>Highest alliance score: <b>${Math.max(...on.map(x => x.r.s.totalPointsNp))}</b></li><li>Qualification record: <b>${s ? `${s.wins}-${s.losses}-${s.ties}` : '–'}</b></li><li>No-shows: <b>${done.length - on.length}</b>, disqualified: <b>${done.filter(x => x.dq).length}</b></li></ul>` : '<p>No matches played this season.</p>'}
  <h3 style="margin-top:22px">Pit notes</h3><form id="pit"><label>Drivetrain<input id="pd" value="${esc(pit.drive)}"></label><label style="margin-top:8px">Autonomous plan<textarea id="pa">${esc(pit.auto)}</textarea></label><label style="margin-top:8px">Strengths and problems<textarea id="pn">${esc(pit.notes)}</textarea></label><button style="margin-top:10px">Save pit notes</button> <small>Saved only in this browser.</small></form></section></div>
  ${on.length ? `<h2>Points by match</h2><div><span class="key" style="--c:var(--auto)">Autonomous</span><span class="key" style="--c:var(--dc)">Teleop</span></div><div class="cols">${(mx => on.map((x, i) => `<button data-a="bar" data-v="${i}" aria-label="${esc(x.m.description)}: auto ${x.r.s.autoPoints}, teleop ${x.r.s.dcPoints}"><i style="height:${88 * x.r.s.dcPoints / mx}%;background:var(--dc)"></i><i style="height:${88 * x.r.s.autoPoints / mx}%;background:var(--auto)"></i></button>`).join(''))(Math.max(1, ...on.map(x => x.r.s.totalPointsNp)))}</div><p id="barinfo" class="dim" style="min-height:24px;margin-top:8px">Alliance points, oldest to newest. Point at or tap a bar for its numbers.</p>` : ''}
  <h2>Every match</h2><div class="scroll"><table><thead><tr><th class="l">Match</th><th class="l">With</th><th>Auto</th><th>Teleop</th><th>Total</th><th>Fouls</th><th>Hive tips</th><th class="l">This robot</th></tr></thead><tbody>${done.slice().reverse().map(x => { const p = x.m.teams.find(y => y.alliance === x.alliance && y.teamNumber !== num), o = x.m.scores[x.alliance === 'Red' ? 'blue' : 'red'], w = x.r.s.totalPoints - o.totalPoints; return `<tr><td class="l"><b class="${x.alliance[0]}">${esc(x.m.description)}</b> <span class="${w > 0 ? 'good' : w < 0 ? 'bad' : ''}">${w > 0 ? 'Won' : w < 0 ? 'Lost' : 'Tied'}</span><br><small>${esc(x.m.event.name)}</small></td><td class="l">${p ? `<a href="#team/${p.teamNumber}">${p.teamNumber}</a>` : '–'}</td><td>${x.r.s.autoPoints}</td><td>${x.r.s.dcPoints}</td><td><b>${x.r.s.totalPointsNp}</b></td><td>${x.r.s.penaltyPointsCommitted}</td><td>${x.r.s.autoHiveTips} auto, ${x.r.s.dcHiveTips} teleop</td><td class="l">${x.noShow ? 'No show' : [x.r.leave && 'Left wall', x.r.aPark && 'Auto park', x.r.ePark && 'End park'].filter(Boolean).join(', ') || 'None recorded'}</td></tr>` }).join('') || '<tr><td class="l" colspan="8">No matches yet.</td></tr>'}</tbody></table></div>
  <h2>Your scouting reports</h2>${reps.length ? `<div class="grid">${reps.map(reportCard).join('')}</div>` : `<p>None yet. ${evCode ? '<a href="#scout">Scout a match</a>' : ''}</p>`}`;
  fillVideo();
  $('#pit').onsubmit = e => { e.preventDefault(); put('pit:' + num, { drive: $('#pd').value.trim(), auto: $('#pa').value.trim(), notes: $('#pn').value.trim() }); toast('Pit notes saved') };
  const info = e => { const b = e.target.closest?.('[data-a=bar]'); if (b) { const x = on[b.dataset.v]; $('#barinfo').textContent = `${x.m.description}, ${x.m.event.name}: ${x.r.s.autoPoints} auto + ${x.r.s.dcPoints} teleop = ${x.r.s.totalPointsNp}` } };
  const c = $('.cols'); if (c) { c.onpointerover = info; c.onfocusin = info; c.onclick = info; c.addEventListener('focusin', info) }
}
const acc = (h, m) => h + m ? `${Math.round(100 * h / (h + m))}% of ${h + m} shots` : 'no shots';
const reportCard = r => `<div class="card"><h3>${esc(r.mname)} <span class="tag">${esc(r.status)}</span></h3><p>Auto: ${[r.leave && 'left wall', r.apark && 'parked', `${r.atip} tips`, acc(r.ahit, r.amiss)].filter(Boolean).join(', ')}<br>Teleop: ${r.ttip} tips, ${acc(r.thit, r.tmiss)}, ${r.flower} in flowers, ${r.garden} in garden${r.epark ? ', parked' : ''}<br>Driving ${r.driver || '–'}/5 · Defense ${r.defense || '–'}/5 · Fouls ${r.minor} minor, ${r.major} major</p>${r.notes ? `<p>${esc(r.notes)}</p>` : ''}<small>${esc(r.by || 'Unnamed scout')} · ${esc(r.ev)}</small></div>`;
function addClipForm(num) {
  const ms = tMatches.filter(x => x.m.hasBeenPlayed).reverse();
  $('#addclip').innerHTML = `<form class="card" style="margin-top:12px" id="cf"><label>Match<select id="cm">${ms.map((x, i) => `<option value="${i}">${esc(x.m.description)} · ${esc(x.m.event.name)}</option>`).join('')}<option value="">Another time (practice, pit demo)</option></select></label><label style="margin-top:10px">Record or choose a video<input type="file" id="cfile" accept="video/*"></label><label style="margin-top:10px">Or paste a YouTube link that starts at the autonomous<input id="curl" placeholder="https://youtu.be/…?t=125"></label><button class="pri" style="margin-top:12px">Save clip</button> <span id="cp" role="status"></span></form>`;
  $('#cf').onsubmit = async e => {
    e.preventDefault(); const x = ms[$('#cm').value], f = $('#cfile').files[0], u = $('#curl').value.trim(), base = { team: num, ev: x?.m.eventCode || evCode || 'Practice', mname: x?.m.description || 'Practice', by: scout, at: Date.now() }; let v;
    if (f) {
      const b = $('#cf button'), id = Date.now().toString(36) + DEV; b.disabled = true; $('#cp').textContent = 'Saving…';
      try { if (!f.type.startsWith('video/')) throw Error('That file is not a video.'); await videos.save(id, f); v = { file: id } }
      catch (er) { b.disabled = false; $('#cp').textContent = er.message; return }
    } else if (ytId(u)) v = { yt: ytId(u), t: ytTime(u) }; else { $('#cp').textContent = u ? 'That is not a YouTube video link.' : 'Choose a video or paste a link.'; return }
    put(`clip:${base.ev}:${num}:${Date.now()}${DEV}`, { ...base, ...v }); toast('Clip saved'); if (route()[1] == num) render();
  };
}

/* ---------- matches ---------- */
function matchRow(m) {
  const s = m.scores, al = c => { const x = s?.[c.toLowerCase()], o = s?.[c === 'Red' ? 'blue' : 'red']; return `<span class="al ${c} ${x && x.totalPoints > o.totalPoints ? 'w' : ''}"><span>${m.teams.filter(t => t.alliance === c && t.onField !== false).map(t => t.teamNumber === me ? `<u>${t.teamNumber}</u>` : t.teamNumber).join(' ')}</span>${x ? `<span class="num">${x.totalPoints}</span>` : ''}</span>` };
  const f = s ? null : forecast(EV, m), n = docsAt(`report:${EV.code}:${m.id}:`).length;
  return `<a class="mrow ${s ? '' : 'up'}" href="#match/${m.id}"><span><b>${esc(short(m))}</b><br><small>${time(m)}</small></span>${al('Red')}${al('Blue')}<small>${f ? `<span class="${f.p >= .5 ? 'R' : 'B'}">${f.p >= .5 ? 'Red' : 'Blue'} ${Math.round(100 * Math.max(f.p, 1 - f.p))}%</span>` : n ? n + ' scouted' : ''}</small></a>`;
}
const short = m => m.tournamentLevel === 'Quals' ? 'Q' + m.id : m.description;
let mf = 'all';
function vMatches() {
  const up = EV.matches.filter(m => !m.hasBeenPlayed), L = EV.matches.filter(m => mf === 'all' || mf === 'mine' && m.teams.some(t => t.teamNumber === me) || mf === 'next' && !m.hasBeenPlayed);
  const synced = docsAt(`sync:${EV.code}:`).length;
  main.innerHTML = `<h1>Matches</h1><p class="dim">${EV.matches.length ? `${EV.matches.length - up.length} played, ${up.length} to come. Percentages forecast unplayed matches.` : 'The schedule is not out yet. It appears here once the event publishes it.'}</p>
  <div class="row sp" style="margin:16px 0">${seg('mf', mf, [['all', 'All'], ['next', 'Upcoming'], ...(me ? [['mine', 'My team']] : [])])}${EV.matches.length ? `<a class="btn" href="#sync/${EV.code}">${synced ? 'Match videos ready, adjust' : 'Set up match videos'}</a>` : ''}</div><div>${L.map(matchRow).join('') || (EV.matches.length ? '<p>No matches here.</p>' : '')}</div>`;
}
function vMatch(id) {
  const m = byId(id); if (!m) { main.innerHTML = '<h1>Match not found</h1>'; return }
  const rows = new Map(rowsFor(EV, 'event').map(r => [r.num, r])), sea = new Map(rowsFor(EV, 'season').map(r => [r.num, r])), f = forecast(EV, m), v = m.hasBeenPlayed && streamAt(m), P = Math.round(100 * f.p);
  const side = c => { const s = m.scores?.[c.toLowerCase()]; return `<div class="side ${c}"><h3 class="${c[0]}">${c} alliance${s ? `: ${s.totalPoints}` : ''}</h3>${m.teams.filter(t => t.alliance === c).map(t => { const r = rows.get(t.teamNumber)?.n ? rows.get(t.teamNumber) : sea.get(t.teamNumber) || {}, l = robotLine(m, c, t.station); return `<div style="padding:10px 0;border-top:1px solid var(--line)"><div class="row sp">${tlink(t.teamNumber, t.team?.name)}<a class="btn" href="#scout/${m.id}/${t.teamNumber}">Scout</a></div><small>Averages: ${n1(r.auto)} auto, ${n1(r.dc)} teleop, ${n1(r.pen)} penalties. World rank ${n0(r.world)}.</small>${l && t.onField !== false ? `<br><small>This match: ${t.noShow ? 'no show' : [l.leave && 'left the wall', l.aPark && 'parked in auto', l.ePark && 'parked at the end'].filter(Boolean).join(', ') || 'no leave or park points'}.</small>` : ''}</div>` }).join('')}</div>` };
  const L = [['Autonomous', 'autoPoints'], ['Hive in auto', 'autoHivePoints'], ['Teleop', 'dcPoints'], ['Hive in teleop', 'dcHivePoints'], ['Flowers', 'dcFlowerPoints'], ['Garden', 'dcGardenPoints'], ['Hive tips', 'tips'], ['Penalty points given away', 'penaltyPointsCommitted'], ['Total without penalties', 'totalPointsNp']];
  main.innerHTML = `${versus(m, `${esc(short(m))}${time(m) ? ', ' + time(m) : ''}`)}<p class="dim" style="margin-top:18px">${esc(EV.name)}${m.scores ? '' : '. The percentages are our forecast.'}</p>
  ${m.scores ? '' : `${me && m.teams.some(t => t.teamNumber === me) ? `<h2>Your game plan</h2>${planHTML(m)}` : ''}<p>Expected about ${n0(f.red)} to ${n0(f.blue)}, adding up each robot's own points. Treat it as a guide, not a promise.</p>`}
  <div class="grid">${side('Red')}${side('Blue')}</div>
  ${m.scores?.red ? `<div class="scroll"><table style="margin-top:18px"><thead><tr><th class="l">Points</th><th>Red</th><th>Blue</th></tr></thead><tbody>${L.map(([l, k]) => `<tr><td class="l">${l}</td><td>${m.scores.red[k]}</td><td>${m.scores.blue[k]}</td></tr>`).join('')}</tbody></table></div><h2>Autonomous video</h2>${v ? playerHTML(v) : `<p>${m.actualStartTime ? `<a class="btn" href="#sync/${EV.code}">Set up match videos</a>` : 'This match has no recorded start time, so it cannot be placed in a stream.'}</p>`}` : ''}`;
}

/* ---------- stream sync ---------- */
let yt = null, ytApi = null;
const loadYT = () => ytApi ??= new Promise((r, j) => { window.onYouTubeIframeAPIReady = () => r(window.YT); const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { ytApi = null; j(Error('YouTube could not be reached.')) }; document.head.append(s) });
async function vSync(code, _, ok) {
  const e = code && code !== EV.code ? await getEvent(code, 36e5) : EV; if (!ok() || !e) return;
  const ms = e.matches.filter(m => m.actualStartTime).sort((a, b) => Date.parse(a.actualStartTime) - Date.parse(b.actualStartTime)), have = docsAt(`sync:${e.code}:`);
  if (!ms.length) { main.innerHTML = '<h1>Nothing to sync yet</h1><p>Come back once matches have been played.</p>'; return }
  main.innerHTML = `<h1>Set up match videos</h1><p>Do this once per stream. Find the moment any match's autonomous starts, pick that match, and press the button. Every other match that day is placed from its official start time.</p>
  <form id="sf" class="row"><label class="grow">YouTube link for ${esc(e.name)}<input id="su" value="${esc(have[0]?.yt ? 'https://youtu.be/' + have[0].yt : e.liveStreamURL || '')}" placeholder="https://www.youtube.com/live/…"></label><button style="align-self:end">Load video</button></form><p id="se" role="status" class="bad"></p>
  <div class="two"><div id="pw"></div><div><label>Match shown starting<select id="sm">${ms.map(m => `<option value="${m.id}">${esc(m.description)} · ${m.teams.filter(t => t.onField !== false).map(t => t.teamNumber).join(', ')}</option>`).join('')}</select></label>
  <div class="seg" style="margin-top:12px">${[-60, -10, -1, 1, 10, 60].map(s => btn('seek', (s > 0 ? '+' : '') + s + 's', { v: s })).join('')}</div>${btn('setsync', 'This match starts now', { c: 'pri' })}
  <div style="margin-top:20px"><h3>Saved start points</h3>${have.map(s => `<div class="row sp" style="border-bottom:1px solid var(--line);padding:6px 0"><span>${esc(s.mname)} at ${Math.floor(s.sec / 60)}:${String(Math.floor(s.sec % 60)).padStart(2, '0')}</span>${btn('delsync', 'Remove', { v: s.k })}</div>`).join('') || '<p>None yet.</p>'}</div>
  <label style="margin-top:16px">Check a match<select id="sj"><option value="">Jump to…</option>${ms.filter(streamAt).map(m => `<option value="${m.id}">${esc(m.description)}</option>`).join('')}</select></label></div></div>`;
  let vid = null;
  const go = async () => {
    vid = ytId($('#su').value.trim()); if (!vid) { $('#se').textContent = $('#su').value ? 'Only links to a single YouTube video can be used.' : ''; $('#pw').innerHTML = '<div class="card">Paste the event\'s YouTube link to begin.</div>'; return }
    $('#se').textContent = ''; $('#pw').innerHTML = '<div id="yp"></div>';
    try { const YT = await loadYT(); if (!ok()) return; yt = new YT.Player('yp', { videoId: vid, playerVars: { rel: 0, playsinline: 1 }, events: { onReady: x => x.target.getIframe().classList.add('vid'), onError: () => { const s = $('#se'); if (s) s.textContent = 'YouTube will not play this video here. The owner may have turned off embedding.' } } }) } catch (er) { if (ok()) $('#se').textContent = er.message }
  };
  $('#sf').onsubmit = x => { x.preventDefault(); go() }; go();
  $('#sj').onchange = x => { const m = ms.find(y => y.id === +x.target.value), s = m && streamAt(m); if (s && s.yt === vid) { yt?.seekTo?.(s.t, true); yt?.playVideo?.() } };
  vSync.save = () => { const sec = yt?.getCurrentTime?.(); if (sec == null || !vid) return toast('Load the video first'); const m = ms.find(y => y.id === +$('#sm').value); put(`sync:${e.code}:${m.id}`, { yt: vid, sec, at: Date.parse(m.actualStartTime), mname: m.description }); toast('Done. Clips are ready on team pages.'); const pos = scrollY; render().then(() => scrollTo(0, pos)) };
}

/* ---------- match scouting ---------- */
const BLANK = { leave: false, apark: false, atip: 0, ahit: 0, amiss: 0, ttip: 0, thit: 0, tmiss: 0, flower: 0, garden: 0, epark: false, minor: 0, major: 0, driver: 0, defense: 0, status: 'Worked', notes: '' };
let R = null;
function vScout(mid, team) {
  const m = byId(mid) || nextMatch() || EV.matches.at(-1);
  if (!m) { main.innerHTML = '<h1>Scout a match</h1><p>There is no match schedule yet. Until then, open a team to write pit notes.</p><a class="btn pri" href="#teams">See teams</a>'; return }
  const T = m.teams.filter(t => t.onField !== false), t = T.find(x => x.teamNumber === +team), key = t && `report:${EV.code}:${m.id}:${t.teamNumber}:${DEV}`, dk = t && `draft:${EV.code}:${m.id}:${t.teamNumber}`;
  R = t ? { ...BLANK, ...(doc(key) || {}), ...ls.get(dk, {}) } : null;
  vScout.ctx = { m, t, key, dk };
  const C = (k, l) => `<div class="count"><span>${l}</span><div>${btn('dec', '−', { v: k })}<output id="o-${k}">${R[k]}</output>${btn('inc', '+', { v: k })}</div></div>`;
  const Y = (k, l) => btn('tog', l, { v: k, on: R[k] });
  const S = (k, l, o) => `<fieldset><legend>${l}</legend><div class="seg">${o.map(v => btn('set', v, { v: k + '|' + v, on: R[k] == v })).join('')}</div></fieldset>`;
  main.innerHTML = `<h1>Scout a match</h1><div class="row"><label class="grow">Match<select id="sc">${EV.matches.map(x => `<option value="${x.id}" ${x === m ? 'selected' : ''}>${esc(x.description)}${x.hasBeenPlayed ? ' (played)' : ''}</option>`).join('')}</select></label></div>
  <h3 style="margin-top:16px">Which robot are you watching?</h3><div class="grid">${['Red', 'Blue'].map(c => `<div class="side ${c}">${T.filter(x => x.alliance === c).map(x => `<a class="btn" style="width:100%;margin:4px 0;${x === t ? 'background:var(--ink);color:var(--bg)' : ''}" href="#scout/${m.id}/${x.teamNumber}">${x.teamNumber} ${esc(x.team?.name)}${docsAt(`report:${EV.code}:${m.id}:${x.teamNumber}:`).length ? ' (scouted)' : ''}</a>`).join('')}</div>`).join('')}</div>
  ${t ? `<div class="grid" style="margin-top:20px;align-items:start"><section class="card"><h3>Autonomous</h3><div class="seg">${Y('leave', 'Left the wall')}${Y('apark', 'Parked')}</div>${C('ahit', 'Shots in the hive')}${C('amiss', 'Shots missed')}${C('atip', 'Hive tips it caused')}</section>
  <section class="card"><h3>Teleop</h3>${C('thit', 'Shots in the hive')}${C('tmiss', 'Shots missed')}${C('ttip', 'Hive tips it caused')}${C('flower', 'Placed in flowers')}${C('garden', 'Placed in garden')}<div class="seg" style="margin-top:12px">${Y('epark', 'Parked at the end')}</div></section>
  <section class="card"><h3>Overall</h3>${S('driver', 'Driving, 5 is best', [1, 2, 3, 4, 5])}${S('defense', 'Defense, 5 is best', [1, 2, 3, 4, 5])}${S('status', 'Robot', ['Worked', 'Partly broke', 'Died', 'No show'])}${C('minor', 'Minor fouls')}${C('major', 'Major fouls')}<label style="margin-top:12px">Your name<input id="sname" value="${esc(scout)}" autocomplete="off"></label><label style="margin-top:12px">Notes<textarea id="sn">${esc(R.notes)}</textarea></label></section></div>
  <div class="row" style="margin-top:16px">${btn('save', doc(key) ? 'Update report' : 'Save report', { c: 'pri' })}${btn('clear', 'Clear')}<small>Saved only in this browser.</small></div>` : ''}`;
  $('#sc').onchange = e => location.hash = 'scout/' + e.target.value;
  const sn = $('#sname'); if (sn) sn.oninput = () => { scout = sn.value.trim(); ls.set('scout', scout) };
  const n = $('#sn'); if (n) n.oninput = () => { R.notes = n.value; ls.set(dk, R) };
}

/* ---------- picks ---------- */
const WL = { auto: 'Autonomous', dc: 'Teleop', steady: 'Consistency', clean: 'Few penalties', scout: 'Your scouts' };
let showGone = false;
function vPicks() {
  if (!EV.teams.length) { main.innerHTML = '<h1>Alliance picks</h1><p>The team list is not out yet.</p>'; return }
  const hasEv = EV.teams.filter(t => t.stats).length > 3, rows = rowsFor(EV, hasEv ? 'event' : 'season'), order = rows.filter(r => r.rank).sort((a, b) => a.rank - b.rank).map(r => r.num), total = allianceCount(order.length || rows.length);
  const acts = doc('draft:' + EV.code) || [], D = draft(order, acts, total), st = strength(EV), mine = me && st.get(me);
  const picks = rankPicks(rows, weights).filter(r => r.num !== me), tag = n => doc(`tag:${EV.code}:${n}`), on = D.cur;
  const canPick = n => on && !D.used.has(n) && !D.declined.has(n), best = picks.filter(r => !D.used.has(r.num) && !D.declined.has(r.num) && tag(r.num) !== 'avoid');
  const why = r => { const e = Object.entries(r.p).filter(([k]) => k !== 'scout' || r.scout), hi = e.filter(([, v]) => v >= 80).map(([k]) => WL[k].toLowerCase()), lo = e.filter(([, v]) => v <= 20).map(([k]) => WL[k].toLowerCase()); return [hi.length && `<span class="good">Strong: ${hi.join(', ')}</span>`, lo.length && `<span class="bad">Weak: ${lo.join(', ')}</span>`].filter(Boolean).join('<br>') || '<span class="dim">Middle of the field</span>' };
  main.innerHTML = `<h1>${best[0]?.n ? 'Go get ' + best[0].num : 'Who to pick'}</h1>${best[0]?.n ? (mine != null ? pickRow(best[0], n0(mine + (st.get(best[0].num) || 0)), 'points together', 1) : pickRow(best[0], Math.round(best[0].fit), 'fit', 1)) : '<p>No scores to compare yet.</p>'}${hasEv ? '' : '<p>Using season averages until this event has results.</p>'}
  <div class="two"><section><details class="card" ${vPicks.open ? 'open' : ''} id="tune"><summary>Change what matters to you</summary><div class="grid" style="gap:4px 20px;grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">${Object.keys(WL).map(k => `<label>${WL[k]} <output id="w-${k}">${weights[k]}</output><input type="range" min="0" max="50" step="5" data-w="${k}" value="${weights[k]}"></label>`).join('')}</div></details>
  <div class="row" style="margin:12px 0">${btn('gone', 'Show taken teams', { on: showGone })}</div>
  <div class="scroll"><table><thead><tr><th class="l">Team</th><th class="l">Fit</th>${mine != null ? '<th>With you</th>' : ''}<th class="l">Why</th><th class="l">Your call</th></tr></thead><tbody>${picks.filter(r => tag(r.num) !== 'avoid' || showGone).filter(r => showGone || !D.used.has(r.num)).sort((a, b) => (tag(b.num) === 'want') - (tag(a.num) === 'want')).map(r => `<tr class="${D.used.has(r.num) || D.declined.has(r.num) || tag(r.num) === 'avoid' ? 'gone' : ''}"><td class="l">${tlink(r.num, r.name)}${r.rank ? `<br><small>Ranked ${r.rank}</small>` : ''}</td><td class="l"><span class="fit"><i style="width:${r.fit}%"></i></span><b>${Math.round(r.fit)}</b></td>${mine != null ? `<td>${n0(mine + (st.get(r.num) || 0))}</td>` : ''}<td class="l"><small>${why(r)}</small></td><td class="l"><div class="row" style="flex-wrap:nowrap;gap:6px">${btn('tag', 'Want', { v: 'want|' + r.num, on: tag(r.num) === 'want' })}${btn('tag', 'Avoid', { v: 'avoid|' + r.num, on: tag(r.num) === 'avoid' })}</div></td></tr>`).join('')}</tbody></table></div></section>
  <section class="card"><h3>Alliance selection</h3>${order.length ? `<p class="dim">${total} alliances for ${order.length} teams. Track invitations as they are announced.</p><ol class="al">${D.A.map((a, i) => `<li class="${a === on ? 'now' : ''}"><b>${i + 1}</b><span>${a.lead}${a.lead === me ? ' (you)' : ''} ${a.pick ? '+ ' + a.pick + (a.pick === me ? ' (you)' : '') : a === on ? 'is choosing' : ''}</span></li>`).join('')}${D.upcoming.map((n, i) => `<li class="dim"><b>${D.A.length + i + 1}</b><span>${n}${n === me ? ' (you)' : ''}, for now</span></li>`).join('')}</ol>
  ${on ? `<label style="margin-top:14px">${on.lead} invites<select id="dp">${rows.filter(r => canPick(r.num)).sort((a, b) => a.num - b.num).map(r => `<option value="${r.num}" ${r.num === best[0]?.num ? 'selected' : ''}>${r.num} ${esc(r.name)}</option>`).join('')}</select></label><div class="row" style="margin-top:10px">${btn('accept', 'Accepted', { c: 'pri' })}${btn('decline', 'Declined')}</div>` : '<p style="margin-top:12px"><b>Selection is complete.</b></p>'}
  <div class="row" style="margin-top:10px">${btn('undo', 'Undo', { dis: !acts.length })}${btn('redraft', 'Start over', { dis: !acts.length })}</div>${D.declined.size ? `<p style="margin-top:10px"><small>Declined, cannot be picked: ${[...D.declined].join(', ')}</small></p>` : ''}` : '<p>This opens once qualification rankings exist.</p>'}</section></div>`;
  $('#tune').ontoggle = e => vPicks.open = e.target.open;
  $$('[data-w]').forEach(i => { i.oninput = () => { weights[i.dataset.w] = +i.value; $('#w-' + i.dataset.w).textContent = i.value; ls.set('w', weights) }; i.onchange = () => { const k = i.dataset.w; vPicks(); $(`[data-w=${k}]`).focus({ preventScroll: true }) } });
}

/* ---------- world ---------- */
let wSort = 'oprTotalPointsNp';
async function vWorld(_, __, ok) {
  main.innerHTML = `${sub('world')}<h1>World rankings</h1><form id="wf" class="row" style="margin:14px 0"><input id="wq" class="grow" placeholder="Team number or name" aria-label="Find any team"><button class="pri">Find team</button></form><div id="wr"></div>
  <div class="row" style="margin:20px 0 10px">${seg('wsort', wSort, [['oprTotalPointsNp', 'Total'], ['oprAutoPoints', 'Autonomous'], ['oprDcPoints', 'Teleop']])}</div><div id="wt">${loading('Loading rankings…')}</div>`;
  $('#wf').onsubmit = async e => {
    e.preventDefault(); const q = $('#wq').value.trim(); if (!q) return; if (/^\d+$/.test(q)) { location.hash = 'team/' + q; return }
    try { const d = await gql(`query($q:String,$s:Int!){teamsSearch(searchText:$q,limit:12){number name location{city state country} ${QS}}}`, { q, s: SEASON }); if (ok()) $('#wr').innerHTML = d.teamsSearch.map(t => `<p>${tlink(t.number, t.name)} <small>${esc(place(t.location))} · ${t.quickStats ? 'World rank ' + n0(t.quickStats.tot.rank) : 'No matches this season'}</small></p>`).join('') || '<p>No team found.</p>' } catch (er) { $('#wr').textContent = er.message }
  };
  const r = await load('world:' + wSort, `query($s:Int!,$by:String){tepRecords(season:$s,sortBy:$by,sortDir:Desc,skip:0,take:50){data{data{teamNumber eventCode event{name} team{name location{city state country} ${QS} events(season:$s){eventCode stats{${STATS}}}}}}}}`, { s: SEASON, by: wSort }, 6e5);
  if (!ok()) return; const k = { oprTotalPointsNp: 'tot', oprAutoPoints: 'auto', oprDcPoints: 'dc' }[wSort], seen = new Map(); r.d.tepRecords.data.forEach(({ data: d }) => { if (!seen.has(d.teamNumber) && d.team.quickStats) seen.set(d.teamNumber, d) });
  const L = [...seen.values()].sort((a, b) => a.team.quickStats[k].rank - b.team.quickStats[k].rank);
  const pod = [L[1], L[0], L[2]].filter(Boolean);
  $('#wt').innerHTML = `<div class="pod">${pod.map(d => `<a href="#team/${d.teamNumber}"><div><strong>${d.team.quickStats[k].rank}</strong><span class="num" style="font-size:24px">${d.teamNumber}</span><span>${esc(d.team.name)}</span></div></a>`).join('')}</div><div class="scroll"><table><thead><tr><th>World rank</th><th class="l">Team</th><th class="l">From</th><th>Own points</th><th>Auto avg</th><th>Teleop avg</th><th>Total avg</th><th>Penalties avg</th></tr></thead><tbody>${L.map(d => { const s = seasonAvg(d.team) || {}, q = d.team.quickStats[k]; return `<tr class="${d.teamNumber === me ? 'me' : ''}"><td class="num" style="font-size:20px">${n0(q.rank)}</td><td class="l">${tlink(d.teamNumber, d.team.name)}</td><td class="l">${esc(place(d.team.location))}</td><td><b>${n1(q.value)}</b></td><td>${n1(s.auto)}</td><td>${n1(s.dc)}</td><td>${n1(s.tot)}</td><td>${n1(s.pen)}</td></tr>` }).join('')}</tbody></table></div><p class="dim" style="margin-top:12px">Ranked by FTCScout from each team's best event, using OPR, which estimates one robot's share of its alliance's points. FIRST does not publish an official world ranking.</p>`;
}

/* ---------- compare ---------- */
let cmp = ls.get('cmp', []);
const setCmp = L => { cmp = L; ls.set('cmp', L) };
async function vCompare(_, __, ok) {
  main.innerHTML = `${sub('compare')}<h1>Compare teams</h1><p>Put up to four teams side by side. Works for any team in the world, with or without an event.</p>
  <form id="cq" class="row" style="margin:14px 0"><input id="cn" class="grow" style="max-width:320px" inputmode="numeric" list="cl" placeholder="Team number" aria-label="Team number to add"><datalist id="cl">${(EV?.teams || []).map(t => `<option value="${t.teamNumber}">${esc(t.team.name)}</option>`).join('')}</datalist><button class="pri" ${cmp.length >= 4 ? 'disabled' : ''}>Add team</button>${me && !cmp.includes(me) && cmp.length < 4 ? btn('cmp', `Add my team, ${me}`, { v: me }) : ''}</form><p id="cerr" class="bad" role="status"></p><div id="cb">${cmp.length ? loading('Loading teams…') : '<div class="card">Add two teams to see who is stronger in each part of the match.</div>'}</div>`;
  $('#cq').onsubmit = async e => {
    e.preventDefault(); const n = +$('#cn').value.trim(), er = $('#cerr'); if (!Number.isInteger(n) || n < 1 || n > 2e9) { er.textContent = 'Enter a team number.'; return }
    if (cmp.includes(n)) { er.textContent = `Team ${n} is already here.`; return }
    er.textContent = ''; try { if (!await getTeam(n)) { er.textContent = `Team ${n} was not found.`; return } } catch { er.textContent = 'Could not reach the results service.'; return }
    if (cmp.length < 4 && !cmp.includes(n)) setCmp([...cmp, n]); if (ok()) render();
  };
  if (!cmp.length) return;
  const T = (await Promise.all(cmp.map(getTeam))).filter(Boolean); if (!ok()) return;
  const D = T.map(t => { const s = seasonAvg(t) || {}, on = t.matches.filter(x => x.match.hasBeenPlayed && !x.noShow).map(x => robotLine(x.match, x.alliance, x.station)).filter(Boolean), pc = f => on.length ? 100 * on.filter(x => x[f]).length / on.length : null; return { t, s, n: on.length, world: t.quickStats?.tot.rank, leave: pc('leave'), aPark: pc('aPark'), ePark: pc('ePark'), high: on.length ? Math.max(...on.map(x => x.s.totalPointsNp)) : null, scout: scoutAvg(t.number) } });
  const P = x => x == null ? '–' : Math.round(x) + '%';
  const M = [['World rank', d => d.world, n0, -1], ['Autonomous avg', d => d.s.auto, n1, 1], ['Teleop avg', d => d.s.dc, n1, 1], ['Total avg', d => d.s.tot, n1, 1], ['Penalties avg', d => d.s.pen, n1, -1], ['Own points', d => d.s.oT, n1, 1], ['Hive tips per match', d => d.s.tips, n1, 1], ['Highest alliance score', d => d.high, n0, 1], ['Leaves the wall in auto', d => d.leave, P, 1], ['Parks in auto', d => d.aPark, P, 1], ['Parks at the end', d => d.ePark, P, 1], ['Your scouts, out of 5', d => d.scout, n1, 1], ['Matches played', d => d.n, n0, 0]];
  $('#cb').innerHTML = `<div class="scroll"><table class="cmp"><thead><tr><th class="l">Season so far</th>${D.map(d => `<th>${tlink(d.t.number, d.t.name)}<br>${btn('uncmp', 'Remove', { v: d.t.number })}</th>`).join('')}</tr></thead><tbody>${M.map(([l, g, f, dir]) => { const v = D.map(g), k = v.filter(x => x != null).map(f), best = dir && k.length > 1 && new Set(k).size > 1 ? f((dir > 0 ? Math.max : Math.min)(...v.filter(x => x != null))) : null; return `<tr><td class="l">${l}</td>${v.map(x => `<td>${x != null && f(x) === best ? `<b class="best">${f(x)}<span class="sr"> best</span></b>` : f(x)}</td>`).join('')}</tr>` }).join('')}</tbody></table></div>
  <p class="dim" style="margin-top:12px">Yellow marks the best in each row. Averages are alliance scores without penalties. Own points estimates one robot's share.</p>${D.length === 2 && D.every(d => d.s.oT != null) ? `<p>As partners, ${D[0].t.number} and ${D[1].t.number} would score about <b>${n0(Math.max(0, D[0].s.oT) + Math.max(0, D[1].s.oT))}</b> points together, based on each team's best event.</p>` : ''}`;
}

/* ---------- actions ---------- */
const csvCell = v => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s) && isNaN(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"` };
const A = {
  retry() { evErr = ''; render() },
  async event(v) { evCode = v; ls.set('ev', v); EV = null; evErr = ''; filter = ''; if (route()[0] === 'home') { scrollTo(0, 0); render() } else location.hash = 'home' },
  async grab() { if (A.grab.on) return; A.grab.on = 1; try { const d = await gql('query($s:Int!,$k:Int!){tepRecords(season:$s,sortBy:"oprTotalPointsNp",sortDir:Desc,skip:$k,take:1){data{data{teamNumber}}}}', { s: SEASON, k: Math.floor(Math.random() * 6000) }); location.hash = 'team/' + d.tepRecords.data[0].data.teamNumber } catch { toast('Could not load a team. Check your internet.') } A.grab.on = 0 },
  cmp(v) { v = +v; if (!cmp.includes(v)) { if (cmp.length >= 4) return toast('Four teams at most. Remove one first.'); setCmp([...cmp, v]) } route()[0] === 'compare' ? render() : location.hash = 'compare' },
  uncmp(v) { setCmp(cmp.filter(n => n !== +v)); render() },
  mode(v) { mode = v; ls.set('mode', v); vTeams() },
  sort(k) { if (sortK === k) sortD = -sortD; else { sortK = k; sortD = COLS.find(c => c[0] === k)[2] } $('#th').innerHTML = heads(); $('#tb').innerHTML = teamRows(); $(`[data-a=sort][data-v=${k}]`).focus() },
  csv() { const L = [['Team', 'Name', ...COLS.map(c => c[1])], ...rowsFor(EV, mode).map(r => [r.num, r.name, ...COLS.map(c => typeof r[c[0]] === 'number' ? Math.round(r[c[0]] * 100) / 100 : '')])], a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([L.map(r => r.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = `${EV.code}-${mode}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) },
  clip(v) { const x = $('.clips').scrollLeft; clipI = +v; $('#clips').innerHTML = clipBox(); fillVideo(); $('.clips').scrollLeft = x; $(`[data-a=clip][data-v="${v}"]`).focus({ preventScroll: true }) },
  delclip(k) { const f = doc(k)?.file; put(k, null); if (f) videos.drop(f).catch(() => { }); toast('Clip removed'); render() },
  addclip() { const b = $('#addclip'); b.innerHTML ? b.innerHTML = '' : addClipForm(curTeam.number) },
  mf(v) { mf = v; vMatches() },
  seek(v) { if (yt?.getCurrentTime) yt.seekTo(Math.max(0, yt.getCurrentTime() + +v), true) },
  setsync() { vSync.save?.() }, delsync(k) { put(k, null); render() },
  bump(k, d) { R[k] = Math.max(0, (R[k] || 0) + d); $('#o-' + k).textContent = R[k]; ls.set(vScout.ctx.dk, R) }, inc(k) { A.bump(k, 1) }, dec(k) { A.bump(k, -1) },
  tog(k, b) { R[k] = !R[k]; b.setAttribute('aria-pressed', R[k]); ls.set(vScout.ctx.dk, R) },
  set(v, b) { const [k, x] = v.split('|'); R[k] = k === 'status' ? x : R[k] === +x ? 0 : +x; $$('button', b.parentNode).forEach(o => o.setAttribute('aria-pressed', o.dataset.v === k + '|' + R[k])); ls.set(vScout.ctx.dk, R) },
  save(_, b) { const { m, t, key, dk } = vScout.ctx; put(key, { ...R, ev: EV.code, match: m.id, mname: m.description, team: t.teamNumber, by: scout, at: Date.now() }); localStorage.removeItem('ftc.' + dk); toast(`Saved ${t.teamNumber} in ${m.description}`); const i = EV.matches.indexOf(m), n = EV.matches[i + 1]; location.hash = 'scout/' + (n || m).id; scrollTo(0, 0) },
  clear() { const { dk, m, t } = vScout.ctx; ls.set(dk, BLANK); vScout(m.id, t.teamNumber) },
  tag(v, b) { const [k, n] = v.split('|'), key = `tag:${evCode}:${n}`; if (!evCode) return toast('Choose an event first'); put(key, doc(key) === k ? null : k); route()[0] === 'picks' ? vPicks() : render() },
  gone() { showGone = !showGone; vPicks() },
  act(t) { const n = +$('#dp').value, k = 'draft:' + EV.code; if (n) put(k, [...(doc(k) || []), { t, n }]); vPicks() }, accept(_, b) { A.act('pick') }, decline() { A.act('decline') },
  undo() { const k = 'draft:' + EV.code; put(k, (doc(k) || []).slice(0, -1)); vPicks() },
  redraft(_, b) { if (b.dataset.sure) { put('draft:' + EV.code, []); vPicks() } else { b.dataset.sure = 1; b.textContent = 'Tap again to clear' } },
  wsort(v) { wSort = v; render() }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && A[b.dataset.a]) A[b.dataset.a](b.dataset.v, b) });
addEventListener('hashchange', () => { scrollTo(0, 0); main.classList.remove('enter'); void main.offsetWidth; main.classList.add('enter'); clearTimeout(main.t); main.t = setTimeout(() => main.classList.remove('enter'), 2500); render() });
/* Refresh quietly, and never under someone's fingers. */
const calm = () => ['home', 'teams', 'matches', 'match', 'picks'].includes(route()[0]) && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName) && !$('iframe,video', main);
/* Another tab saved something. */
addEventListener('storage', e => { if (e.key === 'ftc.docs') { docs = new Map(Object.entries(ls.get('docs', {}))); if (calm()) render() } });
setInterval(async () => { if (!EV || document.hidden) return; const near = Math.abs(Date.now() - Date.parse(EV.start + 'T12:00')) < 4 * 864e5, was = EV.at; if (!near && Date.now() - was < 9e5) return; await openEvent(EV.code); netLine(); if (EV && EV.at !== was && calm()) render() }, 60000);
render();

'use strict';
/* Data layer: official results from FTCScout, shared scouting notes from our server, and the maths. */
const SEASON = 2026, API = 'https://api.ftcscout.org/graphql';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = { get(k, d) { try { return JSON.parse(localStorage.getItem('ftc.' + k)) ?? d } catch { return d } }, set(k, v) { try { localStorage.setItem('ftc.' + k, JSON.stringify(v)) } catch { toast('This browser is out of storage') } } };
const sum = a => a.reduce((x, y) => x + y, 0), mean = a => a.length ? sum(a) / a.length : null;
const sd = a => { if (a.length < 2) return null; const m = mean(a); return Math.sqrt(sum(a.map(x => (x - m) ** 2)) / (a.length - 1)) };
const n1 = x => x == null || isNaN(x) ? '–' : (Math.round(x * 10) / 10).toFixed(1);
const n0 = x => x == null ? '–' : Math.round(x).toLocaleString('en-US');
function toast(t) { const e = $('#toast'); e.textContent = t; clearTimeout(toast.t); toast.t = setTimeout(() => e.textContent = '', 3200) }

/* ---------- offline cache of official data ---------- */
const idb = new Promise(r => { try { const q = indexedDB.open('ftc', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => r(q.result); q.onerror = () => r(null) } catch { r(null) } });
const cache = {
  async get(k) { const d = await idb; return d && new Promise(r => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => r(q.result); q.onerror = () => r(null) }) },
  async set(k, v) { const d = await idb; if (d) try { d.transaction('kv', 'readwrite').objectStore('kv').put(v, k) } catch { } }
};
let offline = false;
async function gql(query, variables) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 25000);
  try {
    const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }), signal: c.signal });
    const j = await r.json(); if (j.errors) throw Error(j.errors[0].message); offline = false; return j.data;
  } catch (e) { offline = true; throw e } finally { clearTimeout(t) }
}
/* Fresh when possible, otherwise the last copy this device saw. */
async function load(key, q, v, maxAge = 45000) {
  const old = await cache.get(key);
  if (old && Date.now() - old.at < maxAge) return old;
  try { const f = { at: Date.now(), d: await gql(q, v) }; cache.set(key, f); return f } catch (e) { if (old) return old; throw e }
}
const G = 'autoPoints dcPoints totalPointsNp penaltyPointsCommitted tips dcFlowerPoints autoHivePoints dcHivePoints dcGardenPoints';
const STATS = `... on TeamEventStats2026{rank rp tb1 wins losses ties dqs qualMatchesPlayed avg{${G}} opr{autoPoints dcPoints totalPointsNp} dev{autoPoints dcPoints totalPointsNp} max{totalPointsNp}}`;
const QS = `quickStats(season:$s){count tot{value rank} auto{value rank} dc{value rank}}`;
const SIDE = 'autoLeave1 autoLeave2 autoParkPoints1 autoParkPoints2 autoHiveTips autoHivePoints dcHiveTips dcHivePoints dcFlowerPoints dcGardenPoints dcParkPoints1 dcParkPoints2 autoPoints dcPoints tips minorsCommitted majorsCommitted penaltyPointsCommitted totalPointsNp totalPoints swarmRp pollinator1Rp pollinator2Rp';
const MATCH = `season eventCode id hasBeenPlayed scheduledStartTime actualStartTime tournamentLevel series description scores{... on MatchScores2026{red{${SIDE}} blue{${SIDE}}}} teams{alliance station teamNumber noShow dq onField surrogate team{name}}`;
const EVENT_Q = `query($s:Int!,$c:String!){eventByCode(season:$s,code:$c){code name type start end timezone started ongoing finished liveStreamURL location{city state country} teams{teamNumber team{name location{city state country} ${QS} events(season:$s){eventCode event{name start type} stats{${STATS}}}} stats{${STATS}}} matches{${MATCH}}}}`;
const TEAM_Q = `query($s:Int!,$n:Int!){teamByNumber(number:$n){number name schoolName rookieYear website location{city state country} ${QS} events(season:$s){eventCode event{name start end type liveStreamURL} stats{${STATS}}} matches(season:$s){alliance station noShow dq match{${MATCH} event{name timezone liveStreamURL}}}}}`;
const getEvent = async (code, age) => { const r = await load('ev2:' + code, EVENT_Q, { s: SEASON, c: code }, age); return r.d.eventByCode && Object.assign(r.d.eventByCode, { at: r.at }) };
const getTeam = async n => { const r = await load('tm:' + n, TEAM_Q, { s: SEASON, n }); return r.d.teamByNumber };

/* ---------- your notes: kept only in this browser ---------- */
const DEV = ls.get('dev') || (() => { const d = Math.random().toString(36).slice(2, 10); ls.set('dev', d); return d })();
let docs = new Map(Object.entries(ls.get('docs', {})));
/* Read before writing, so a second open tab never erases what the first one saved. Throws if nothing was saved. */
function put(k, v) {
  docs = new Map(Object.entries(ls.get('docs', {}))); v === null ? docs.delete(k) : docs.set(k, { v, t: Date.now() });
  try { localStorage.setItem('ftc.docs', JSON.stringify(Object.fromEntries(docs))) } catch (e) { docs = new Map(Object.entries(ls.get('docs', {}))); toast('Not saved. This browser is out of storage.'); throw e }
  navigator.storage?.persist?.().catch(() => { });
}
const doc = k => docs.get(k)?.v ?? null;
const docsAt = p => [...docs].filter(([k, d]) => k.startsWith(p) && d.v).map(([k, d]) => ({ k, ...d.v }));
/* Videos are too big for local storage, so they go in this browser's database. */
const videos = {
  async run(mode, f) { const d = await idb; if (!d) throw Error('This browser is blocking storage.'); return new Promise((ok, no) => { const t = d.transaction('kv', mode), q = f(t.objectStore('kv')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(Error('Not saved. This browser is out of space.')) }) },
  save: (id, blob) => videos.run('readwrite', s => s.put(blob, 'vid:' + id)), get: id => videos.run('readonly', s => s.get('vid:' + id)), drop: id => videos.run('readwrite', s => s.delete('vid:' + id))
};

/* ---------- maths ---------- */
/* Season averages weight each event by qualification matches played. */
function seasonAvg(t) {
  const ev = (t.events || []).filter(e => e.stats?.qualMatchesPlayed), n = sum(ev.map(e => e.stats.qualMatchesPlayed));
  if (!n) return null; const w = f => sum(ev.map(e => f(e.stats) * e.stats.qualMatchesPlayed)) / n, q = t.quickStats;
  return { n, auto: w(s => s.avg.autoPoints), dc: w(s => s.avg.dcPoints), tot: w(s => s.avg.totalPointsNp), pen: w(s => s.avg.penaltyPointsCommitted), tips: w(s => s.avg.tips), dev: w(s => s.dev.totalPointsNp), oA: q?.auto.value, oD: q?.dc.value, oT: q?.tot.value, wins: sum(ev.map(e => e.stats.wins)), losses: sum(ev.map(e => e.stats.losses)), ties: sum(ev.map(e => e.stats.ties)) };
}
const eventAvg = s => s?.qualMatchesPlayed ? { n: s.qualMatchesPlayed, auto: s.avg.autoPoints, dc: s.avg.dcPoints, tot: s.avg.totalPointsNp, pen: s.avg.penaltyPointsCommitted, tips: s.avg.tips, dev: s.dev.totalPointsNp, oA: s.opr.autoPoints, oD: s.opr.dcPoints, oT: s.opr.totalPointsNp, wins: s.wins, losses: s.losses, ties: s.ties } : null;
function rowsFor(ev, mode) {
  return ev.teams.map(p => { const e = eventAvg(p.stats), s = seasonAvg(p.team), a = mode === 'event' ? e : s; return { num: p.teamNumber, name: p.team.name, rank: p.stats?.rank ?? null, world: p.team.quickStats?.tot.rank ?? null, scout: scoutAvg(p.teamNumber), ...(a || { n: 0 }) } });
}
/* What one robot did itself, from the per-robot fields in official scores. Station One is robot 1. */
function robotLine(m, side, station) {
  const s = m.scores?.[side.toLowerCase()]; if (!s) return null; const i = station === 'Two' ? 2 : 1;
  return { leave: s['autoLeave' + i] > 0, aPark: s['autoParkPoints' + i] > 0, ePark: s['dcParkPoints' + i] > 0, s };
}
const reports = (n, ev) => docsAt('report:' + (ev ? ev + ':' : '')).filter(r => r.team === n);
function scoutAvg(n) { const r = reports(n).filter(x => x.driver); return r.length ? mean(r.map(x => (x.driver + (x.status === 'Worked' ? 5 : x.status === 'Partly broke' ? 2.5 : 1)) / 2)) : null }
/* Match forecast: sum of each robot's estimated contribution, spread from how far real scores land from those sums. */
const phi = z => { const t = 1 / (1 + .2316419 * Math.abs(z)), d = .3989423 * Math.exp(-z * z / 2), p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p };
function strength(ev) { const m = new Map(); for (const p of ev.teams) { const e = eventAvg(p.stats); m.set(p.teamNumber, Math.max(0, (e && e.n >= 3 ? e.oT : p.team.quickStats?.tot.value) ?? 0)) } return m }
function forecast(ev, m) {
  const st = strength(ev), by = c => sum(m.teams.filter(t => t.alliance === c && t.onField !== false).map(t => st.get(t.teamNumber) ?? 0)), red = by('Red'), blue = by('Blue');
  const res = ev.matches.filter(x => x.scores?.red && x.tournamentLevel === 'Quals').flatMap(x => ['Red', 'Blue'].map(c => x.scores[c.toLowerCase()].totalPointsNp - sum(x.teams.filter(t => t.alliance === c).map(t => st.get(t.teamNumber) ?? 0))));
  const n = res.length, k = ev.teams.filter(t => t.stats).length;
  /* Contributions were fitted to these same scores, so widen for the fitted teams, and never claim certainty. */
  const s = Math.max(18, n > 8 ? Math.sqrt(sum(res.map(x => x * x)) / Math.max(n - k, n / 4) * (1 + k / n)) : 35); return { red, blue, p: Math.min(.95, Math.max(.05, phi((red - blue) / (s * Math.SQRT2)))) };
}
/* Pick score: percentile within the event on each measure, blended by the sliders. */
function rankPicks(rows, w) {
  const pct = (key, hi = true) => { const v = rows.map(r => r[key]).filter(x => x != null); return r => { const x = r[key]; if (x == null || v.length < 2) return 50; const b = v.filter(y => hi ? y < x : y > x).length, e = v.filter(y => y === x).length - 1; return 100 * (b + e / 2) / (v.length - 1) } };
  const f = { auto: pct('oA'), dc: pct('oD'), steady: pct('dev', false), clean: pct('pen', false), scout: pct('scout') }, W = sum(Object.values(w)) || 1;
  return rows.map(r => { const p = Object.fromEntries(Object.entries(f).map(([k, g]) => [k, g(r)])); return { ...r, p, fit: r.n ? sum(Object.keys(f).map(k => p[k] * w[k])) / W : 0 } }).sort((a, b) => b.fit - a.fit);
}
/* Alliance selection, manual section 13.7.1: each lead in turn invites one team; leads who accept move everyone below up. */
const allianceCount = n => n <= 10 ? 2 : n <= 20 ? 4 : n <= 40 ? 6 : 8;
function draft(order, acts, total) {
  const A = [], used = new Set(), declined = new Set(), next = () => { const c = order.find(n => !used.has(n)); if (c == null || A.length >= total) return null; used.add(c); A.push({ lead: c, pick: null }); return A.at(-1) };
  let cur = next();
  for (const a of acts) { if (!cur) break; if (a.t === 'decline') declined.add(a.n); else if (!used.has(a.n)) { cur.pick = a.n; used.add(a.n); cur = next() } }
  const upcoming = []; { const rest = order.filter(n => !used.has(n)); for (let i = A.length; i < total && rest.length; i++) upcoming.push(rest.shift()) }
  return { A, cur, used, declined, upcoming };
}
/* What a robot did itself at this event, counted from per-robot official fields. */
function facts(ev, n) {
  const L = ev.matches.filter(m => m.hasBeenPlayed && m.scores?.red).flatMap(m => m.teams.filter(t => t.teamNumber === n && !t.noShow && t.onField !== false).map(t => robotLine(m, t.alliance, t.station)));
  const r = f => L.length ? L.filter(x => x[f]).length : 0; return { n: L.length, leave: r('leave'), aPark: r('aPark'), ePark: r('ePark'), tips: L.length ? mean(L.map(x => x.s.tips)) : null };
}
/* Plays out the remaining qualification matches 500 times. Bonus points follow each team's own average so far. */
function projected(ev, n) {
  const left = ev.matches.filter(m => m.tournamentLevel === 'Quals' && !m.hasBeenPlayed), T = ev.teams.filter(t => t.stats?.qualMatchesPlayed);
  if (!left.length || !T.some(t => t.teamNumber === n)) return null;
  const st = new Map(T.map(t => { const s = t.stats, q = s.qualMatchesPlayed; return [t.teamNumber, { q, sum: s.rp * q, bonus: Math.max(0, s.rp - (3 * s.wins + s.ties) / q), tb: s.tb1 ?? s.avg.totalPointsNp }] })), P = left.map(m => [m, forecast(ev, m).p]);
  let z = 12345; const rnd = () => (z = (z * 1103515245 + 12345) % 2147483648) / 2147483648, places = [];
  for (let i = 0; i < 500; i++) {
    const add = new Map(); for (const [m, p] of P) { const w = rnd() < p ? 'Red' : 'Blue'; for (const t of m.teams) { const s = st.get(t.teamNumber); if (s && !t.surrogate) { const a = add.get(t.teamNumber) || [0, 0]; a[0] += s.bonus + (t.alliance === w ? 3 : 0); a[1]++; add.set(t.teamNumber, a) } } }
    const f = [...st].map(([k, s]) => { const a = add.get(k) || [0, 0]; return [k, (s.sum + a[0]) / (s.q + a[1]), s.tb] }).sort((a, b) => b[1] - a[1] || b[2] - a[2]); places.push(f.findIndex(x => x[0] === n) + 1);
  }
  places.sort((a, b) => a - b); const lead = allianceCount(T.length); return { lo: places[50], hi: places[449], captain: places.filter(p => p <= lead).length / 500, left: left.length };
}
/* ---------- video ---------- */
const ytId = u => { try { const x = new URL(u), h = x.hostname.replace(/^(www|m)\./, ''); const id = h === 'youtu.be' ? x.pathname.slice(1) : h.endsWith('youtube.com') ? x.searchParams.get('v') || x.pathname.match(/^\/(?:live|embed|shorts)\/([^/]+)/)?.[1] : null; return /^[\w-]{11}$/.test(id || '') ? id : null } catch { return null } };
const ytTime = u => { try { const t = new URL(u).searchParams.get('t') || new URL(u).searchParams.get('start') || '0', m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0 } catch { return 0 } };
/* One sync point (this match starts at this second of the stream) places every match that day. */
function streamAt(m) {
  const at = Date.parse(m.actualStartTime); if (!at) return null;
  const s = docsAt(`sync:${m.eventCode}:`).filter(x => Math.abs(x.at - at) < 14 * 36e5).sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0];
  if (!s) return null; const t = Math.round(s.sec + (at - s.at) / 1000); return t >= 0 ? { yt: s.yt, t } : null;
}
function autoClips(n, matches) {
  const own = docsAt('clip:').filter(c => c.team === n).map(c => ({ ...c, label: `${c.mname || 'Clip'} · ${c.ev}` }));
  const st = matches.filter(m => m.hasBeenPlayed).map(m => ({ m, s: streamAt(m) })).filter(x => x.s).map(({ m, s }) => ({ ...s, label: `${m.description} · ${m.eventCode}`, stream: true }));
  return [...own, ...st.reverse()];
}

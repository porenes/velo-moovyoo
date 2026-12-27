import { Bike, connectHeart } from './ble.js';
import { Ride } from './ride.js';
import { Store } from './store.js';
import { ZONES, zoneOf, maxHeart, summarize, fitness, weeks, monday, dayKey, span, compare } from './metrics.js';
import { WORKOUTS, byId, stepAt, target, suggest, adapt } from './workouts.js';
import { tcx, csv, readBackup } from './export.js';
import { Vault, sync, readKey } from './sync.js';
import { Scene, SCENES, sceneAt } from './scene.js';
import { Route3D } from './route3d.js';

const $ = s => document.querySelector(s), view = $('#view'), live = $('#live'), dlg = $('#dlg');
const DEMO = new URLSearchParams(location.search).has('demo');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const nf = (x, d = 0) => x == null ? '–' : x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const clock = s => { s = Math.max(0, Math.round(s)); const h = s / 3600 | 0, m = s / 60 % 60 | 0; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
const date = (t, o = { weekday: 'long', day: 'numeric', month: 'long' }) => new Date(t).toLocaleDateString('fr-FR', o);
const FEEL = ['', 'Très facile', 'Facile', 'Juste bien', 'Dur', 'Très dur'];
const store = new Store(DEMO ? 'mon-velo-demo' : 'mon-velo');
let rides = [], profile = { ftp: 110, adj: 1, goal: 150, voice: true, scene: 'voyage' }, bike = null, bikeState = 'off', heartName = null, ride = null, install = null, wake = null, timer = null, speed = 1, stopDemo = null, lastLog = [];

const toast = (m, ms = 5000, act) => { $('#toast').textContent = m; if (act) { const b = document.createElement('button'); b.textContent = act[0]; b.onclick = () => { $('#toast').textContent = ''; act[1](); }; $('#toast').append(b); } clearTimeout(toast.t); toast.t = setTimeout(() => $('#toast').textContent = '', ms); };
const saveProfile = async p => { profile = { ...profile, ...p, at: Date.now() }; await store.set('profile', profile); backup(); };
// Copie en ligne : après chaque séance, à l'ouverture et au retour du réseau. Un échec ne bloque jamais l'appli.
let vault = null, copy = { state: 'off' }, copying = false, again = false;
const copyText = () => ({ off: 'La copie en ligne n’est pas activée : tout est seulement sur cet appareil. Fais une sauvegarde de temps en temps.', run: 'Copie en ligne en cours…', ok: `Copie en ligne à jour : ${copy.total} séance${copy.total > 1 ? 's' : ''}, ${copy.at ? new Date(copy.at).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : ''}. Elle se fait toute seule après chaque séance.`, wait: 'Copie en ligne en attente d’internet. Tes séances sont bien sur cet appareil, l’appli réessaiera toute seule.', bad: 'La copie en ligne est refusée. Tes séances sont bien sur cet appareil : fais une sauvegarde et préviens la personne qui a installé l’appli.' })[copy.state];
const setCopy = c => { copy = { ...copy, ...c }; const e = $('#copystate'); if (e) e.textContent = copyText(); document.querySelectorAll('.copyline').forEach(e => e.innerHTML = copyLine()); };
const copyLine = () => ({ ok: 'Copie en ligne à jour.', run: 'Copie en ligne en cours…', wait: 'Copie en ligne dès le retour d’internet.', off: 'Seulement sur cet appareil, sans copie en ligne. <a href="#reglages">En savoir plus</a>', bad: '<b>La copie en ligne ne marche plus.</b> <a href="#reglages">Voir pourquoi</a>' })[copy.state];
async function backup() {
  if (!vault) return; if (copying) { again = true; return; }
  copying = true; setCopy({ state: 'run' });
  try {
    const first = !await store.get('synced'), at = profile.at || 0, deleted = await store.get('deleted') || [], restored = await store.get('restored') || [], feels = await store.get('feels') || {};
    const r = await sync(vault, { rides, deleted, restored, first, profile, feels });
    if (r.profile && (profile.at || 0) === at) { profile = { ...profile, ...r.profile }; await store.set('profile', profile); }
    const got = readBackup(JSON.stringify({ app: 'mon-velo', rides: r.got }), profile), gone = rides.filter(x => r.deleted.includes(x.id));
    for (const x of got) if (r.feels[x.id]) felt(x, r.feels[x.id]);
    const rated = rides.filter(x => r.feels[x.id] && !feels[x.id] && x.feel !== r.feels[x.id] && !r.deleted.includes(x.id)); rated.forEach(x => felt(x, r.feels[x.id]));
    await store.set('feels', { ...r.feels, ...await store.get('feels') });
    if (got.length || rated.length) await store.putRides([...got, ...rated]); for (const x of gone) await store.delRide(x.id);
    await store.set('deleted', [...new Set([...r.deleted, ...(await store.get('deleted') || []).filter(id => !deleted.includes(id))])]);
    await store.set('restored', (await store.get('restored') || []).filter(id => !restored.includes(id)));
    const ok = { total: r.total, at: Date.now() }; await store.set('synced', ok); setCopy({ state: 'ok', ...ok });
    if (got.length || gone.length || rated.length || r.profile) { await reload(); if (!ride && !dlg.open) route(); }
    if (got.length) toast(`${got.length} séance${got.length > 1 ? 's' : ''} récupérée${got.length > 1 ? 's' : ''} depuis la copie en ligne`);
  } catch (e) { console.warn('copie', e); setCopy({ state: e.status === 401 ? 'bad' : 'wait' }); }
  copying = false; if (again) { again = false; backup(); }
}
const felt = (x, feel) => { x.feel = feel; x.sum = summarize(x.samples, { ...profile, ftp: x.ftp || profile.ftp }, feel); };
async function openVault() {
  if (DEMO) return; const m = location.hash.startsWith('#copie-') && readKey(location.hash); let key = await store.get('key');
  if (location.hash.startsWith('#copie-')) history.replaceState(null, '', location.pathname);
  if (m && m !== key && (!key || await ask('<div class="stack"><h2>Changer de copie en ligne ?</h2><p>Cet appareil en utilise déjà une autre.</p><div class="row"><button class="go" data-v="">Garder l’actuelle</button><button data-v="oui">Changer</button></div></div>') === 'oui')) { key = m; await store.set('key', key); await store.set('synced', null); }
  if (key) { vault = await new Vault(key).open(); copy = { ...copy, ...await store.get('synced') }; if (!m) backup(); else { await backup(); toast(copy.state === 'ok' ? 'La copie en ligne est activée.' : copyText(), 8000); } }
}
addEventListener('online', () => backup());
const ask = html => new Promise(ok => { dlg.innerHTML = html; dlg.returnValue = ''; dlg.showModal(); dlg.onclose = () => ok(dlg.returnValue); const t0 = performance.now(); dlg.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { if (performance.now() - t0 > 600) dlg.close(b.dataset.v); }); }); // le délai évite qu'un double appui valide sans le vouloir
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

// ---- Dessins
function profileSvg(w, done = null) {
  let x = 0; const bars = w.steps.map(s => { const W = s[0] / w.secs * 1000, a = s[1] / 1.2 * 100, b = s[2] / 1.2 * 100, p = `<path d="M${x + 1} 100V${100 - a}L${x + W - 1} ${100 - b}V100Z" fill="var(--z${zoneOf((s[1] + s[2]) / 2)})"/>`; x += W; return p; }).join('');
  const c = done == null ? '' : `<rect width="${Math.min(1, done / w.secs) * 1000}" height="100" fill="var(--bg)" opacity=".6"/><rect x="${Math.min(.996, done / w.secs) * 1000}" width="4" height="100" fill="var(--red)"/>`;
  return `<svg class="prof" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">${bars}${c}</svg>`;
}
const borne = (min, goal) => `<svg viewBox="0 0 320 330" role="img" aria-label="${min} minutes sur ${goal} cette semaine">
<path d="M-900 268H1200V330H-900Z" fill="#3d4448"/><path d="M-900 262H1200V272H-900Z" fill="#fff"/><path d="M236 272l84 0 0-16-60-10z" fill="#1b2125" opacity=".22"/>
<path d="M60 272V120a100 100 0 0 1 200 0V272Z" fill="#fff"/><path d="M60 122V120a100 100 0 0 1 200 0v2Z" fill="#c8202a"/><path d="M226 45a100 100 0 0 1 34 75V272H234V120a100 100 0 0 0-8-75Z" fill="#1b2125" opacity=".14"/>
<g text-anchor="middle" font-family="Overpass,sans-serif" font-weight="900"><text x="156" y="88" font-size="30" fill="#fff">Semaine</text><text x="152" y="194" font-size="70" fill="#1b2125">${min}</text><text x="152" y="232" font-size="24" font-weight="700" fill="#1b2125">sur ${goal} min</text></g>
<rect x="60" y="260" width="${200 * Math.min(1, min / goal)}" height="12" fill="#c8202a"/></svg>`;

const charts = new ResizeObserver(es => es.forEach(e => e.target.draw?.()));
function lineChart(el, { title, values, xs, color = 'var(--data)', unit = '', zero = false, x = clock, lines, digits = 0 }) {
  const series = lines || [{ values, color }], n = series[0].values.length;
  el.className = 'chart'; el.innerHTML = `<figcaption>${title}</figcaption><svg role="img" aria-label="${esc(title)}"></svg><div class="tip" hidden></div>`;
  const svg = el.querySelector('svg'), tip = el.querySelector('.tip'), all = series.flatMap(s => s.values).filter(v => v != null);
  let lo = zero ? 0 : all.reduce((a, b) => Math.min(a, b), Infinity), hi = all.reduce((a, b) => Math.max(a, b), 0); if (!zero) { lo = Math.floor(lo / 10) * 10; } hi = Math.max(lo + 10, Math.ceil(hi / 10) * 10);
  const L = 40, B = 24; let X;
  svg.draw = () => {
    const W = svg.clientWidth, H = 170; if (!W) return; X = i => L + (W - L - 8) * i / Math.max(1, n - 1); const Y = v => 8 + (H - B - 8) * (1 - (v - lo) / (hi - lo));
    const step = Math.max(1, Math.floor(n / W));
    svg.innerHTML = [lo, (lo + hi) / 2, hi].map(v => `<line x1="${L}" x2="${W - 8}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${Y(v) + 5}" text-anchor="end">${nf(v)}</text>`).join('')
      + series.map(s => { let d = '', pen = 'M'; for (let i = 0; i < n; i += step) { const v = s.values[i]; if (v == null) { pen = 'M'; continue; } d += `${pen}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`; pen = 'L'; } return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" ${s.dash ? 'stroke-dasharray="6 5"' : ''} stroke-linejoin="round"/>`; }).join('')
      + [0, .5, 1].map((f, k) => `<text x="${X((n - 1) * f)}" y="${H - 4}" text-anchor="${['start', 'middle', 'end'][k]}">${x(xs ? xs[Math.round((n - 1) * f)] : (n - 1) * f)}</text>`).join('') + '<line class="cur" y1="8" y2="146" stroke="var(--ink)" visibility="hidden"/>';
  };
  svg.onpointermove = svg.onpointerdown = e => { const r = svg.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.round((e.clientX - r.left - L) / (r.width - L - 8) * (n - 1)))), c = svg.querySelector('.cur'); c.setAttribute('x1', X(i)); c.setAttribute('x2', X(i)); c.setAttribute('visibility', 'visible');
    tip.hidden = false; tip.textContent = `${x(xs ? xs[i] : i)} · ${series.map(s => `${s.name ? s.name + ' ' : ''}${nf(s.values[i], digits)}${unit}`).join(' · ')}`; const half = tip.offsetWidth / 2; tip.style.left = Math.max(half, Math.min(r.width - half, X(i))) + 'px'; };
  svg.onpointerleave = () => { tip.hidden = true; svg.querySelector('.cur')?.setAttribute('visibility', 'hidden'); };
  charts.observe(svg);
}
function weekChart(el, ws, goal) {
  el.className = 'chart'; el.innerHTML = '<figcaption>Minutes par semaine</figcaption><svg role="img" aria-label="Minutes par semaine"></svg><div class="tip" hidden></div>';
  const svg = el.querySelector('svg'), tip = el.querySelector('.tip'), hi = Math.max(goal * 1.15, ...ws.map(w => w.min));
  svg.draw = () => { const W = svg.clientWidth; if (!W) return; const H = 170, bw = (W - 40) / ws.length, Y = v => 8 + 138 * (1 - v / hi), b = Math.min(34, bw - 6);
    svg.innerHTML = `<line x1="40" x2="${W}" y1="146" y2="146" stroke="var(--line)"/>` + ws.map((w, i) => { const x = 40 + bw * i + (bw - b) / 2, h = 146 - Y(w.min), r = Math.min(4, h); return (w.min ? `<path d="M${x} 146V${146 - h + r}q0-${r} ${r}-${r}h${b - 2 * r}q${r} 0 ${r} ${r}V146Z" fill="var(--data)"/>` : '') + `<rect data-i="${i}" x="${40 + bw * i}" width="${bw}" height="146" fill="transparent"/>` + (i % 3 === ws.length % 3 - 1 || i === ws.length - 1 ? `<text x="${i === ws.length - 1 ? W : x + b / 2}" y="166" text-anchor="${i === ws.length - 1 ? 'end' : 'middle'}">${i === ws.length - 1 ? 'cette sem.' : date(w.start, { day: 'numeric', month: 'short' })}</text>` : ''); }).join('') + `<line x1="40" x2="${W}" y1="${Y(goal)}" y2="${Y(goal)}" stroke="var(--red)" stroke-width="2" stroke-dasharray="6 5"/><text x="34" y="${Y(goal) + 5}" text-anchor="end">${goal}</text>`; };
  svg.onpointermove = svg.onpointerdown = e => { const i = e.target.dataset?.i; if (i == null) return; const w = ws[i], r = svg.getBoundingClientRect(); tip.hidden = false; tip.textContent = `Semaine du ${date(w.start, { day: 'numeric', month: 'short' })} : ${w.min} min, ${w.n} séance${w.n > 1 ? 's' : ''}`; const h = tip.offsetWidth / 2; tip.style.left = Math.max(h, Math.min(r.width - h, e.clientX - r.left)) + 'px'; };
  svg.onpointerleave = () => tip.hidden = true; charts.observe(svg);
}

// ---- Pages
const connected = () => ['connected', 'live', 'silent'].includes(bikeState);
const stateText = () => ({ off: '', connecting: 'Connexion au vélo…', connected: `${bike?.name} est connecté. Donne quelques coups de pédale.`, live: `${bike?.name} est connecté et envoie ses données.`, silent: `${bike?.name} est connecté mais n’envoie rien. Pédale un peu ; si rien ne vient, ouvre Réglages puis « Copier le rapport ».`, lost: 'Connexion perdue, nouvelle tentative…' })[bikeState];
const statCells = a => `<div class="stats">${a.filter(x => x[1] != null).map(([l, v, u = '', d = 0]) => `<div><b>${typeof v === 'number' ? nf(v, d) : esc(v)}<small> ${u}</small></b><span>${l}</span></div>`).join('')}</div>`;
const rideName = r => byId(r.workout)?.name || 'Sortie libre';
const rideItems = rs => `<ul class="list">${rs.map(r => `<li><a class="item" href="#bilan-${r.id}"><b>${esc(rideName(r))}</b><b>${clock(r.sum.secs)}</b><span>${date(r.start)}</span><span>${nf(r.sum.km, 1)} km${r.sum.avgW ? ` · ${r.sum.avgW} W` : ''}</span></a></li>`).join('')}</ul>`;

// Tableau de bord hors séance : beaucoup de consoles s'éteignent dès qu'une appli s'y connecte.
let seen = new Ride(null);
const nowHtml = () => { const l = Date.now() - seen.last < 5000 ? seen.live : {}, v = (n, x, d = 0) => `<div><b>${nf(x, d)}</b><span>${n}</span></div>`; return v('watts', l.watts == null ? null : Math.round(l.watts)) + v('tours par minute', l.cadence == null ? null : Math.round(l.cadence)) + v('km/h', l.watts == null && l.cadence == null && l.speed == null ? null : seen.speed, 1) + (l.resistance != null ? v('résistance', l.resistance) : '') + (l.heart ? v('pouls', l.heart) : ''); };
const showNow = () => { const e = $('#now'); if (e && !ride) e.innerHTML = nowHtml(); };
setInterval(showNow, 1000);
// Historique : un mois à la fois, le calendrier puis les séances.
let month = null;
function monthHtml() {
  const a = new Date(month), b = new Date(a.getFullYear(), a.getMonth() + 1, 1), t = span(rides, a.getTime(), b.getTime()), days = new Date(b - 1).getDate(), today = dayKey(Date.now()), by = Map.groupBy ? Map.groupBy(t.rides, x => new Date(x.start).getDate()) : t.rides.reduce((m, x) => { const d = new Date(x.start).getDate(); m.has(d) ? m.get(d).push(x) : m.set(d, [x]); return m; }, new Map());
  const cells = Array.from({ length: days }, (_, i) => { const d = i + 1, rs = by.get(d), day = new Date(a.getFullYear(), a.getMonth(), d), now = dayKey(day) === today ? ' class="today"' : ''; if (!rs) return `<span${now}>${d}</span>`; const min = Math.max(1, Math.round(rs.reduce((x, q) => x + q.sum.secs, 0) / 60)); return `<a href="#bilan-${rs.at(-1).id}"${now} aria-label="${date(day, { day: 'numeric', month: 'long' })}, ${min} minutes"><b>${d}</b><small>${min < 60 ? `${min} min` : `${min / 60 | 0} h ${String(min % 60).padStart(2, '0')}`}</small></a>`; });
  const list = [...t.rides].reverse(), name = date(a, { month: 'long', year: 'numeric' }), first = new Date(rides[0].start), n = new Date();
  return `<div class="month"><button id="prev" aria-label="Mois précédent" ${a <= first ? 'disabled' : ''}>‹</button><h2 aria-live="polite">${name[0].toUpperCase() + name.slice(1)}</h2><button id="next" aria-label="Mois suivant" ${b > n ? 'disabled' : ''}>›</button></div>
    <p class="sum">${t.n ? `<b>${t.n} séance${t.n > 1 ? 's' : ''}</b>, ${nf(t.min)} minutes, ${nf(t.km)} km` : 'Pas de séance ce mois-là.'}</p>
    <div class="cal" style="--first:${(a.getDay() + 6) % 7 + 1}">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<i aria-hidden="true">${x}</i>`).join('')}${cells.join('')}</div>
    ${rideItems(list.slice(0, 5))}${list.length > 5 ? `<details><summary>Voir les ${list.length - 5} autres séances du mois</summary>${rideItems(list.slice(5))}</details>` : ''}`;
}
function showMonth(by = 0) {
  if (!month) { const d = new Date(rides.at(-1).start); month = new Date(d.getFullYear(), d.getMonth(), 1).getTime(); }
  if (by) { const d = new Date(month); d.setMonth(d.getMonth() + by); month = d.getTime(); }
  $('#month').innerHTML = monthHtml(); $('#prev').onclick = () => { showMonth(-1); ($('#prev').disabled ? $('#next') : $('#prev')).focus(); }; $('#next').onclick = () => { showMonth(1); ($('#next').disabled ? $('#prev') : $('#next')).focus(); };
}
function compareHtml() {
  const { now, before } = compare(rides); if (!before.n) return '<p>La comparaison avec les semaines d’avant arrivera après un mois de séances.</p>';
  const row = (label, a, b, u) => { if (a == null || b == null) return ''; const d = Math.round(a) - Math.round(b); return `<div><span>${label}</span><b>${nf(a)} ${u}</b><em class="${d > 0 ? 'up' : ''}">${d > 0 ? `▲ ${nf(d)} de plus` : d < 0 ? `▼ ${nf(-d)} de moins` : 'pareil'}</em></div>`; };
  return `<p class="soft">Tes quatre dernières semaines, face aux quatre d’avant.</p><div class="cmp">${row('Séances', now.n, before.n, '')}${row('Temps', now.min, before.min, 'min')}${row('Distance', now.km, before.km, 'km')}${row('Puissance moyenne', now.watts, before.watts, 'W')}</div>`;
}
const pages = {
  accueil() {
    const s = suggest(rides), wk = weeks(rides, 1)[0], free = connected() || bikeState === 'lost';
    view.innerHTML = `${free ? `<section class="band now"><h2>En direct du vélo</h2><div class="stats" id="now">${nowHtml()}</div><div class="launch"><button class="go" id="start"><span>Commencer<small>${esc(s.workout.name)}, ${Math.round(s.workout.secs / 60)} min</small></span></button><button id="free">Rouler librement</button></div><p class="soft">${bikeState === 'silent' ? 'Le vélo est connecté mais n’envoie rien. Pédale quelques secondes ; si rien ne vient, va dans Réglages et copie le rapport.' : 'L’écran du vélo s’éteint, c’est normal : tout s’affiche ici.'}</p></section>` : ''}<section class="band hero"><div><div class="txt"><h1>${esc(s.workout.name)}, ${Math.round(s.workout.secs / 60)} minutes</h1><p>${s.why}</p>${profileSvg(s.workout)}
      <div class="row">${free ? '' : `<button class="go" id="connect" ${bikeState === 'connecting' ? 'disabled' : ''}>Connecter le vélo</button>${DEMO ? '' : '<a class="btn" href="?demo">Voir la démo</a>'}`}</div><p class="state" id="state" role="status">${esc(stateText())}</p></div><div class="art">${borne(wk.min, profile.goal)}</div></div></section>
      ${!navigator.bluetooth && !DEMO ? `<section class="band" style="padding-bottom:0"><div class="note"><h3>Ce navigateur ne sait pas se connecter au vélo</h3><p>${/iPhone|iPad/.test(navigator.userAgent) ? 'Sur iPhone et iPad, installe l’appli gratuite Bluefy depuis l’App Store, puis ouvre cette même adresse dedans.' : 'Ouvre cette page avec Google Chrome ou Microsoft Edge, sur un téléphone Android ou un ordinateur.'}</p></div></section>` : ''}
      <section class="band"><h2>${rides.length ? 'Dernières séances' : 'Comment ça marche'}</h2>${rides.length ? `<p class="soft saved">${rides.length} séance${rides.length > 1 ? 's' : ''} gardée${rides.length > 1 ? 's' : ''}. <span class="copyline">${copyLine()}</span></p>${rideItems([...rides].reverse().slice(0, 4))}<p style="margin-top:18px"><a class="btn" href="#progres">Voir tout l’historique</a></p>` : `<div class="two"><p><b>Avant de commencer.</b> Ferme Kinomap ou toute autre appli de vélo : la console ne parle qu’à une appli à la fois. Donne quelques coups de pédale pour l’allumer.</p><p><b>Ensuite.</b> Appuie sur « Connecter le vélo », choisis-le dans la liste, puis roule. L’appli enregistre tout et se met en pause quand tu ne pédales plus. Après cinq minutes d’arrêt, elle enregistre la séance toute seule.</p></div>`}</section>`;
    $('#connect')?.addEventListener('click', connect); $('#start')?.addEventListener('click', () => begin(s.workout)); $('#free')?.addEventListener('click', () => begin(null));
  },
  seances() {
    const kinds = { facile: 'Facile', endurance: 'Endurance', soutenu: 'Soutenu', intense: 'Intense' }, s = suggest(rides);
    view.innerHTML = `<section class="band"><h1>Séances</h1><p class="soft" style="margin-top:10px">Les cibles sont calculées pour toi et bougent selon ton ressenti. Plus la barre est haute et foncée, plus c’est dur.</p></section><section class="band" style="padding-top:0">${Object.entries(kinds).map(([k, n]) => `<h2 style="margin-top:28px">${n}</h2>${WORKOUTS.filter(w => w.kind === k).map(w => `<article class="wk"><div><h3>${w.name}${w === s.workout ? ' (conseillée aujourd’hui)' : ''}</h3><p>${w.why}</p><p class="soft">${Math.round(w.secs / 60)} minutes, jusqu’à ${target(Math.max(...w.steps.map(x => x[1])), profile)[1]} W</p></div>${profileSvg(w)}<button data-w="${w.id}">Choisir</button></article>`).join('')}`).join('')}</section>`;
    view.querySelectorAll('[data-w]').forEach(b => b.onclick = () => detail(byId(b.dataset.w)));
  },
  progres() {
    if (!rides.length) { view.innerHTML = '<section class="band"><h1>Historique</h1><p style="margin-top:12px">Tes séances et tes progrès apparaîtront ici après ta première sortie.</p></section>'; return; }
    const ws = weeks(rides), f = fitness(rides), now = f.at(-1), young = f.length < 28, top = s => rides.reduce((m, r) => Math.max(m, r.sum.best?.[s] || 0), 0) || null, c = f.slice(-90);
    const ago = f.at(-29)?.base, up = now.base - (ago ?? 0);
    view.innerHTML = `<section class="band"><h1>Historique</h1><p class="soft saved" style="margin-block:8px 22px">${rides.length} séance${rides.length > 1 ? 's' : ''} gardée${rides.length > 1 ? 's' : ''}. <span class="copyline">${copyLine()}</span></p><div class="two hist"><div id="month"></div>
      <div><h2>${young ? 'Tes premières semaines' : up > 1 ? 'Ta forme monte' : up < -1 ? 'Ta forme baisse un peu' : 'Ta forme est stable'}</h2><p style="margin-bottom:18px">${young ? 'Il faut environ quatre semaines de séances pour que la forme de fond devienne parlante.' : `${up > 1 ? 'Tu tiens mieux l’effort qu’il y a quatre semaines.' : up < -1 ? 'Tu as un peu moins roulé ces dernières semaines. Ça revient vite.' : 'Tu gardes ton niveau d’il y a quatre semaines.'} ${now.fresh < -8 ? 'Tu es fatigué en ce moment, pense à récupérer.' : now.fresh > 5 ? 'Tu es bien reposé.' : 'Fatigue et repos s’équilibrent.'}`}</p>${compareHtml()}<figure id="cw" style="margin-top:28px"></figure><details><summary>Voir les semaines en tableau</summary><div class="scroll"><table><tr><th>Semaine du</th><th>Séances</th><th>Minutes</th><th>Km</th></tr>${[...ws].reverse().map(w => `<tr><td>${date(w.start, { day: 'numeric', month: 'short' })}</td><td>${w.n}</td><td>${w.min}</td><td>${nf(w.km, 1)}</td></tr>`).join('')}</table></div></details></div></div></section>
      <section class="band" style="padding-top:0"><h2>Depuis le début</h2>${statCells([['Séances', rides.length], ['Kilomètres', rides.reduce((s, r) => s + r.sum.km, 0), 'km'], ['Heures', rides.reduce((s, r) => s + r.sum.secs, 0) / 3600, 'h', 1], ['Meilleure minute', top(60), 'W'], ['Meilleures 5 minutes', top(300), 'W'], ['Meilleures 20 minutes', top(1200), 'W']])}</section>
      <section class="band" style="padding-top:0"><details id="fit"><summary>Voir la courbe de forme</summary><figure id="cf"></figure><p class="soft"><small>Trait plein : ce que tu as construit en six semaines. Pointillé : la fatigue des sept derniers jours.</small></p></details></section>`;
    showMonth();
    weekChart($('#cw'), ws, profile.goal);
    lineChart($('#cf'), { title: 'Forme de fond et fatigue', zero: true, xs: c.map(d => d.day), x: t => date(t, { day: 'numeric', month: 'short' }), lines: [{ name: 'Fatigue', values: c.map(d => d.tired), color: 'var(--soft)', dash: 1 }, { name: 'Forme', values: c.map(d => d.base), color: 'var(--data)' }] });
  },
  reglages() {
    view.innerHTML = `<section class="band"><h1>Réglages</h1></section><section class="band" style="padding-top:0"><div class="two"><div><h2>Vélo</h2><p>${esc(stateText() || 'Aucun vélo connecté.')}</p><p class="soft">${heartName ? `Cardio : ${esc(heartName)}` : 'Une ceinture cardio Bluetooth peut être ajoutée au vélo.'}</p><div class="row" style="margin-top:14px">${bike ? '<button id="off">Déconnecter le vélo</button>' : '<button class="go" id="connect">Connecter le vélo</button>'}<button id="hr" ${navigator.bluetooth ? '' : 'disabled'}>Ajouter une ceinture cardio</button></div></div>
      <div><h2>Mes séances</h2><p id="copystate">${esc(copyText())}</p><div class="row" style="margin-top:14px"><button id="save">Enregistrer une copie sur cet appareil</button><button id="load">Reprendre une copie</button><input id="file" type="file" accept=".json,application/json" hidden>${vault ? '<button id="link">Copier le lien de récupération</button>' : ''}</div>${vault ? '<p class="soft" style="margin-top:10px"><small>Ce lien redonne toutes les séances sur un autre appareil. Il ouvre tes données : garde-le pour toi.</small></p>' : ''}${install ? '<div class="row" style="margin-top:12px"><button class="go" id="inst">Installer l’appli</button></div>' : ''}</div></div></section>
      <section class="band" style="padding-top:0"><h2>Toi</h2><form id="pf"><div class="form">
      <label>Année de naissance<input id="birth" type="number" inputmode="numeric" min="1920" max="2015" value="${profile.birth || ''}"><small>Sert à estimer le pouls maximal.</small></label>
      <label>Objectif de la semaine, en minutes<input id="goal" type="number" inputmode="numeric" min="20" max="1500" required value="${profile.goal}"><small>L’OMS conseille au moins 150 minutes d’effort modéré.</small></label>
      <label>Alerte de pouls<input id="hrAlert" type="number" inputmode="numeric" min="80" max="220" value="${profile.hrAlert || ''}"><small>L’appli prévient au-dessus. À fixer avec le médecin.</small></label>
      <label class="check"><input id="voice" type="checkbox" ${profile.voice ? 'checked' : ''}>Annoncer les étapes à voix haute</label>
      <label>Paysage pendant la séance<select id="scene">${[['voyage', 'Voyage : change toutes les 5 minutes'], ...SCENES, ['aucun', 'Aucun, chiffres seulement']].map(([v, n]) => `<option value="${v}" ${profile.scene === v ? 'selected' : ''}>${n}</option>`).join('')}</select><small>Pendant la séance, touche le paysage pour en changer.</small></label></div>
      <details><summary>Réglages avancés</summary><div class="form">
      <label>Puissance de référence, en watts<input id="ftp" type="number" inputmode="numeric" min="40" max="500" required value="${profile.ftp}"><small>Ce que tu pourrais tenir environ une heure. Toutes les cibles en dépendent.</small></label>
      <label>Pouls maximal<input id="hrMax" type="number" inputmode="numeric" min="90" max="220" value="${profile.hrMax || ''}" placeholder="${maxHeart(profile) || ''}"><small>Laisse vide pour l’estimation selon l’âge.</small></label></div></details></form></section>
      <section class="band" style="padding-top:0"><h2>Le vélo ne marche pas ?</h2><p>Ferme les autres applis de vélo, coupe puis rallume le Bluetooth, et approche-toi. Si rien ne change, copie ce rapport et envoie-le : il montre ce que dit la console.</p><div class="row" style="margin:14px 0"><button id="copy">Copier le rapport</button></div><details><summary>Voir le rapport</summary><pre>${esc(report())}</pre></details></section>`;
    $('#pf').onsubmit = e => e.preventDefault();
    $('#pf').onchange = async e => { const i = e.target; if (!i.checkValidity()) { i.reportValidity(); return; } await saveProfile({ [i.id]: i.type === 'checkbox' ? i.checked : i.id === 'scene' ? i.value : +i.value || null, ...(i.id === 'ftp' ? { adj: 1 } : {}) }); toast('Enregistré', 1500); };
    $('#connect')?.addEventListener('click', connect); $('#off')?.addEventListener('click', () => { bike.close(); lastLog = bike.log; bike = null; route(); });
    $('#hr').onclick = async () => { try { heartName = await connectHeart(h => { seen.data({ heart: h }); ride?.data({ heart: h }); }); route(); } catch (e) { if (e.name !== 'NotFoundError') toast('Ceinture introuvable. Mets-la sur toi, puis réessaie.'); } };
    $('#save').onclick = () => download(`mon-velo-${new Date().toLocaleDateString('sv')}.json`, JSON.stringify({ app: 'mon-velo', version: 1, profile, rides: rides.map(({ sum, ...r }) => r) }), 'application/json');
    $('#link')?.addEventListener('click', async () => { const l = `${location.origin}${location.pathname}#copie-${vault.key}`; try { await navigator.clipboard.writeText(l); toast('Lien copié. Garde-le dans un endroit sûr.'); } catch { ask(`<div class="stack"><h2>Lien de récupération</h2><p style="overflow-wrap:anywhere">${esc(l)}</p><button data-v="">Fermer</button></div>`); } });
    $('#load').onclick = () => $('#file').click();
    $('#file').onchange = async e => { try { const rs = readBackup(await e.target.files[0].text(), profile); await store.putRides(rs); await store.set('restored', [...(await store.get('restored') || []), ...rs.map(r => r.id)]); await reload(); backup(); toast(`${rs.length} séances restaurées`); route(); } catch (x) { toast(x instanceof SyntaxError ? 'Ce fichier est illisible.' : x.message); } };
    $('#inst')?.addEventListener('click', async () => { install.prompt(); await install.userChoice; install = null; route(); });
    $('#copy').onclick = async () => { try { await navigator.clipboard.writeText(report()); toast('Rapport copié. Colle-le dans un message.'); } catch { toast('Copie refusée : ouvre « Voir le rapport » et sélectionne le texte.'); } };
  },
  bilan(id) {
    const r = rides.find(r => r.id === id); if (!r) return pages.accueil();
    const s = r.sum, col = i => r.samples.map(x => x[i]), sm = a => a.map((_, i) => { const p = a.slice(Math.max(0, i - 4), i + 5).filter(v => v != null); return p.length ? p.reduce((x, y) => x + y, 0) / p.length : null; });
    const before = rides.filter(x => x.start < r.start), rec = [[60, 'sur une minute'], [300, 'sur 5 minutes'], [1200, 'sur 20 minutes']].filter(([k]) => before.length >= 3 && s.best?.[k] > Math.max(0, ...before.map(x => x.sum.best?.[k] || 0)));
    const wk = weeks(rides, 1)[0], est = s.best?.[1200] ? Math.round(s.best[1200] * .95) : 0;
    view.innerHTML = `<section class="band"><h1>${esc(rideName(r))}</h1><p class="soft" style="margin:8px 0 26px">${date(r.start, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} à ${new Date(r.start).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}${r.feel ? `. Ressenti : ${FEEL[r.feel].toLowerCase()}` : ''}</p>
      ${saved?.id === r.id ? `<div class="note done"><h2>${saved.auto ? 'Séance enregistrée automatiquement' : 'Bravo, séance enregistrée'}</h2><p class="copyline">${copyLine()}</p></div>` : ''}
      ${statCells([['Durée', clock(s.secs)], ['Distance', s.km, 'km', 1], s.avgW ? ['Puissance moyenne', s.avgW, 'W'] : ['Cadence moyenne', s.avgCad, 'tr/min']])}
      ${r.start >= monday(Date.now()) ? `<p class="goal">${wk.min >= profile.goal ? 'Objectif de la semaine atteint, bravo !' : `Encore ${profile.goal - wk.min} minutes pour ton objectif de la semaine.`}</p>` : ''}
      ${r.feel ? '' : `<div class="rate"><h2>C’était comment ?</h2><p>Ta réponse règle les prochaines séances.</p><div class="feel">${FEEL.slice(1).map((f, i) => `<button data-f="${i + 1}">${f}</button>`).join('')}</div></div>`}
      <details><summary>Voir les détails</summary>${statCells([s.avgW ? ['Cadence moyenne', s.avgCad, 'tr/min'] : ['', null], ['Pouls moyen', s.avgHr, 'bpm'], ['Pouls le plus haut', s.maxHr, 'bpm'], ['Calories, environ', s.kcal, 'kcal'], ['Effort total, en points', s.load]])}</details></section>
      <section class="band" style="padding-top:0"><div class="note">${rec.length ? `<p><b>Nouveau record</b> ${rec.map(x => x[1]).join(', ')}.</p>` : ''}<p>${s.load < 25 ? 'Séance légère : tu peux rouler demain sans souci.' : s.load < 60 ? 'Séance utile : une nuit de repos suffit en général.' : 'Grosse séance : garde un jour facile ou de repos derrière.'}</p>${s.drift != null ? `<p>${s.drift < 5 ? `Ton pouls est resté stable à effort égal (${nf(s.drift, 1)} % de dérive) : bonne endurance.` : `Ton pouls a monté de ${nf(s.drift, 1)} % à effort égal. C’est courant s’il fait chaud ou si tu bois peu ; sinon, l’endurance le fera baisser.`}</p>` : ''}${r.change ? `<p>${esc(r.change)}</p>` : ''}${est > profile.ftp ? `<p>Tes 20 meilleures minutes montrent que ta puissance de référence est plutôt de ${est} W (${profile.ftp} W aujourd’hui).</p><div class="row"><button class="go" id="ftpup">Passer à ${est} W</button></div>` : ''}</div></section>
      <section class="band" style="padding-top:0"><div class="two"><div>${s.avgW ? '<figure id="c1"></figure>' : ''}${s.avgHr ? '<figure id="c4"></figure>' : ''}</div><div>${s.avgCad ? '<figure id="c2"></figure>' : ''}${s.zones ? `<h3 style="margin-bottom:12px">Temps par effort, selon ${s.zoneBy === 'pouls' ? 'le pouls' : 'la puissance'}</h3><div class="zones">${ZONES.map((z, i) => `<div><span>${z.name}</span><i style="width:${s.zones[i] / Math.max(...s.zones) * 100}%;background:var(--z${i})"></i><span>${clock(s.zones[i])}</span></div>`).join('')}</div>` : ''}</div></div></section>
      <section class="band" style="padding-top:0"><h2>Emporter cette séance</h2><p>Le fichier TCX s’importe dans Strava, Garmin Connect ou Intervals.icu. Le CSV s’ouvre dans Excel.</p><div class="row" style="margin-top:14px"><button id="tcx">Fichier TCX</button><button id="csv">Fichier CSV</button></div></section>
      <section class="band" style="padding-top:0"><button class="danger" id="del">Supprimer cette séance</button></section>`;
    view.querySelectorAll('[data-f]').forEach(b => b.onclick = () => rate(r, +b.dataset.f));
    if (s.avgW) lineChart($('#c1'), { title: 'Puissance, en watts', values: sm(col(1)), unit: ' W', zero: true });
    if (s.avgCad) lineChart($('#c2'), { title: 'Cadence, en tours par minute', values: sm(col(2)), zero: true });
    if (s.avgHr) lineChart($('#c4'), { title: 'Pouls, en battements par minute', values: sm(col(4)), color: 'var(--red)' });
    const name = `velo-${new Date(r.start).toLocaleDateString('sv')}`;
    $('#tcx').onclick = () => download(name + '.tcx', tcx(r), 'application/vnd.garmin.tcx+xml'); $('#csv').onclick = () => download(name + '.csv', '\ufeff' + csv(r), 'text/csv');
    $('#ftpup')?.addEventListener('click', async () => { await saveProfile({ ftp: est, adj: 1 }); toast('Les prochaines cibles sont à jour.'); route(); });
    $('#del').onclick = async () => { if (await ask('<div class="stack"><h2>Supprimer cette séance ?</h2><p>Elle ne pourra pas être récupérée.</p><div class="row"><button class="go" data-v="">Garder</button><button class="danger" data-v="oui">Supprimer définitivement</button></div></div>') === 'oui') { await store.delRide(r.id); await store.set('deleted', [...(await store.get('deleted') || []), r.id]); await reload(); backup(); location.hash = 'progres'; } };
  },
};
const report = () => [`Navigateur : ${navigator.userAgent}`, `Bluetooth web : ${navigator.bluetooth ? 'oui' : 'non'}`, `État : ${bikeState}`, `Protocole : ${bike?.protocol || 'aucun'}`, ...(bike?.log || lastLog)].join('\n');
function route() {
  const h = decodeURIComponent(location.hash.slice(1)) || 'accueil', b = h.match(/^bilan-(\d+)$/); charts.disconnect();
  b ? pages.bilan(+b[1]) : (Object.hasOwn(pages, h) && h !== 'bilan' ? pages[h] : pages.accueil)();
  document.querySelectorAll('#nav a').forEach(a => a.hash === '#' + (b ? 'progres' : h) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}
addEventListener('hashchange', async () => { if (!ride && location.hash.startsWith('#copie-')) await openVault(); route(); scrollTo(0, 0); view.focus({ preventScroll: true }); });
const reload = async () => { rides = (await store.rides()).sort((a, b) => a.start - b.start); };

async function detail(w) {
  let t = 0; const v = await ask(`<div class="stack"><h2>${w.name}</h2><p>${w.why}</p>${profileSvg(w).replace('class="prof"', 'class="prof" style="width:100%;height:90px"')}<div class="scroll"><table>${w.steps.map(s => { const [a, b] = target((s[1] + s[2]) / 2, profile); t += s[0]; return `<tr><td>${s[4]}</td><td>${clock(s[0])}</td><td>${a} à ${b} W</td></tr>`; }).join('')}</table></div><div class="row">${connected() ? '<button class="go" data-v="go">Commencer</button>' : '<button class="go" data-v="co">Connecter le vélo</button>'}<button data-v="">Fermer</button></div></div>`);
  if (v === 'go') begin(w); if (v === 'co' && await connect()) begin(w);
}

// ---- Connexion
async function connect() {
  if (!DEMO && !navigator.bluetooth) { toast('Ce navigateur ne gère pas le Bluetooth. Utilise Chrome ou Edge ; sur iPhone, Bluefy.'); return false; }
  bike?.close(); seen = new Ride(null); let sim, dev;
  if (DEMO) { sim = await import('./sim.js'); dev = sim.fakeFtms({ name: 'Vélo de démonstration' }); }
  const b = bike = new Bike({ bluetooth: DEMO ? sim.chooser(dev) : navigator.bluetooth, onData: d => { seen.data(d); ride ? ride.data(d) : showNow(); }, onState: s => { if (bike !== b || s === bikeState) return; bikeState = s; if (s === 'live') lock(); if (!ride && !dlg.open) route(); } });
  try {
    await b.choose();
    if (DEMO) { stopDemo?.(); const run = () => { stopDemo?.(); stopDemo = sim.demoRider(dev, () => ride?.step ? ride.step.level * profile.ftp * profile.adj : null, speed); }; run(); connect.rerun = run; }
    return true;
  } catch (e) {
    lastLog = b.log; b.note(`Échec : ${e.name} ${e.message}`); b.onState = () => {}; b.close(); bike = null; bikeState = 'off'; route();
    if (e.name !== 'NotFoundError') toast(e.code === 'unknown' ? 'Cet appareil n’est pas reconnu comme un vélo. Vérifie que tu as choisi le bon dans la liste.' : 'Connexion impossible. Ferme les autres applis de vélo, pédale un peu, puis réessaie.', 9000);
    return false;
  }
}

// ---- En selle
let scene = null, audio; const beep = (f = 880, d = .12) => { if (!audio) return; const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = f; g.gain.value = .15; o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); };
const speak = t => { if (!profile.voice || !globalThis.speechSynthesis || speed > 1) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'fr-FR'; speechSynthesis.speak(u); };
const lock = async () => { if (wake && !wake.released) return; try { wake = await navigator.wakeLock?.request('screen'); } catch { wake = null; } };
document.addEventListener('visibilitychange', () => { if ((ride || bikeState === 'live') && !document.hidden) lock(); if (document.hidden) draft(); });
const draft = () => { if (ride?.secs) store.set('draft', { start: ride.start, samples: ride.samples, workout: ride.workout?.id || null }); };
addEventListener('beforeunload', e => { if (ride?.secs > 60) e.preventDefault(); });

function begin(workout, resumed) {
  ride = resumed || new Ride(workout); audio ||= globalThis.AudioContext ? new AudioContext() : null; audio?.resume(); lock(); speed = 1; connect.rerun?.();
  live.hidden = false; document.body.style.overflow = 'hidden';
  live.innerHTML = `<div class="cue" id="cue"></div>${profile.scene === 'aucun' ? '' : '<button class="scene" id="scene"><canvas aria-hidden="true"></canvas><span id="place"></span></button>'}<div class="big"><div class="watt"><b id="w"></b><p id="hint"></p><p id="aim"></p></div><div class="gauge" id="gauge"><i></i><u></u></div><div class="six" id="six"></div></div><div class="strip" id="strip"></div><footer><button id="again" hidden>Reconnecter</button>${ride.workout ? '<button id="skip">Étape suivante</button>' : ''}${DEMO ? '<button id="fast">Accélérer</button>' : ''}<button class="go" id="stop">Terminer</button></footer>`;
  live.classList.toggle('plain', profile.scene === 'aucun'); scene?.stop(); scene = null;
  if (profile.scene !== 'aucun') {
    const state = () => ({ choice: profile.scene, secs: ride?.secs || 0, speed: ride?.moving && !['lost', 'off', 'connecting'].includes(bikeState) ? ride.speed / 3.6 * Math.min(speed, 4) : 0, level: ride?.step?.level }), name = n => { if ($('#place')) $('#place').textContent = n; };
    const simple = () => { scene?.stop(); const old = $('#scene canvas'); if (!old || !ride) return; const c = document.createElement('canvas'); c.ariaHidden = 'true'; old.replaceWith(c); scene = new Scene(c, state, name); }; // secours si la 3D manque ou peine
    try { scene = new Route3D($('#scene canvas'), state, name, simple); } catch (e) { console.warn('Décor 3D indisponible', e.message); scene = null; simple(); }
    $('#scene').onclick = () => { const ids = SCENES.map(x => x[0]), i = ids.indexOf(sceneAt(profile.scene, ride.secs)); saveProfile({ scene: ids[(i + 1) % ids.length] }); };
  }
  $('#stop').onclick = finish; $('#again').onclick = connect; let prev = null, alertAt = 0, low = 0, lastT = performance.now(), acc = 0, praised = false;
  $('#skip')?.addEventListener('click', () => {
    const s = ride.step, was = ride.workout, mine = ride; if (!s) return;
    const steps = was.steps.map((x, i) => i === s.i ? [x[0] - Math.ceil(s.left), x[1], s.level, x[3], x[4]] : x); ride.workout = { ...was, steps, skipped: true, secs: steps.reduce((a, x) => a + x[0], 0) }; paint();
    toast('Étape passée.', 6000, ['Annuler', () => { if (ride === mine) { ride.workout = was; paint(); } }]);
  });
  $('#fast')?.addEventListener('click', e => { speed = speed > 1 ? 1 : 30; e.target.textContent = speed > 1 ? 'Vitesse normale' : 'Accélérer'; connect.rerun?.(); loop(); });
  const paint = () => {
    const s = ride.step, cue = $('#cue'), lost = ['lost', 'off', 'connecting'].includes(bikeState), fresh = !lost && Date.now() - ride.last < 5000, l = fresh ? ride.live : {}, w = l.watts, off = bikeState === 'off';
    const paused = !ride.moving; cue.classList.toggle('bad', lost); $('#again').hidden = !off; $('#again').className = off ? 'go' : ''; $('#stop').className = off ? '' : 'go'; if ($('#skip')) $('#skip').hidden = lost || !s;
    cue.innerHTML = lost ? `<b>Connexion perdue</b><span>Ta séance est gardée. ${off ? 'Appuie sur Reconnecter.' : 'Je cherche le vélo, continue à pédaler.'}</span>` : paused ? `<b>${ride.secs ? 'En pause' : 'Pédale pour démarrer'}</b><strong>${clock(ride.secs)}</strong><span>${ride.secs ? 'Pédale pour reprendre.' : 'Le chrono part tout seul.'}</span>`
      : s ? `<b>${s.step[4]}</b><strong>${clock(s.left)}</strong><span>${s.next ? `Ensuite : ${s.next[4]}` : 'Dernière étape'}</span>` : `<b>${ride.workout ? 'Séance terminée, bravo' : 'Sortie libre'}</b><strong>${clock(ride.secs)}</strong><span>${ride.workout ? 'Tu peux continuer ou terminer.' : ''}</span>`;
    const main = w != null ? [Math.round(w), 'watts'] : l.cadence != null ? [Math.round(l.cadence), 'tr/min'] : ['–', '']; $('#w').innerHTML = `${main[0]}<small>${main[1]}</small>`;
    const lvl = s?.level, z = ZONES[zoneOf(s ? lvl : (w || 0) / profile.ftp)], g = $('#gauge'), show = w != null; g.hidden = !show; let hint = '', aim = '', ok = false;
    if (s) {
      const [a, b] = target(lvl, profile), pc = v => Math.min(100, v / (a + b) * 100); // la cible est toujours au milieu
      if (paused) low = 0; else if (show) low = w < a ? low + 1 / speed : 0;
      ok = show && !paused && w >= a && w <= b;
      hint = !show || paused ? '' : low >= 10 ? (l.cadence < s.step[3] - 5 ? 'Pédale un peu plus vite' : 'Augmente un peu la résistance') : w < a ? 'Un peu plus fort' : w > b ? 'Doucement' : 'C’est parfait';
      aim = show ? `Vise ${a} à ${b} watts` : lost ? '' : `Effort ${z.effort}. ${z.say}.`;
      g.firstChild.style.left = pc(a) + '%'; g.firstChild.style.width = pc(b) - pc(a) + '%'; g.firstChild.style.background = 'var(--z3)'; g.lastChild.style.left = pc(w || 0) + '%';
    } else { hint = show ? z.name : ''; aim = show ? `${z.say}.` : ''; const pc = Math.min(100, (w || 0) / profile.ftp / 1.5 * 100); g.firstChild.style.left = 0; g.firstChild.style.width = pc + '%'; g.firstChild.style.background = `var(--z${zoneOf((w || 0) / profile.ftp)})`; g.lastChild.style.left = pc + '%'; }
    const hot = profile.hrAlert && l.heart > profile.hrAlert; if (hot) { hint = `Pouls à ${l.heart} : lève le pied`; if (Date.now() - alertAt > 30000) { alertAt = Date.now(); beep(440, .5); speak('Pouls élevé, lève le pied'); } }
    $('#hint').textContent = hint; $('#aim').textContent = aim; $('.big').classList.toggle('ok', ok && !hot);
    const dash = v => fresh ? v : '–';
    $('#six').innerHTML = [[w != null || !fresh ? 'tours/min' : null, dash(l.cadence)], ['pouls', l.heart], [ride.workout ? 'durée' : null, clock(ride.secs)], ['km/h', dash(ride.speed), 1], ['résistance', l.resistance], ['km', ride.km, 2]].filter(x => x[0] && x[1] != null).slice(0, 4).map(([n, v, d]) => `<div><b>${typeof v === 'number' ? nf(v, d || 0) : v}</b><span>${n}</span></div>`).join('');
    if (ride.workout) $('#strip').innerHTML = profileSvg(ride.workout, ride.secs);
  };
  const loop = () => {
    clearInterval(timer); lastT = performance.now(); acc = 0;
    timer = setInterval(() => {
      let n = 1; if (speed === 1) { const t = performance.now(); acc += (t - lastT) / 1000; lastT = t; n = Math.floor(acc + .05); acc -= n; if (n < 1) return; }
      const moved = ride.tick(n, Date.now(), speed > 1 ? ride.secs + 1 : undefined), s = ride.step;
      if (moved && s && s.i !== prev) { prev = s.i; beep(1100, .25); speak(`${s.step[4]}. ${clockSay(s.step[0])}.${ride.live.watts != null ? ` Vise ${target((s.step[1] + s.step[2]) / 2, profile).join(' à ')} watts.` : ''}`); }
      else if (moved && s?.next && s.left <= 3 && speed === 1) beep();
      if (ride.finished && !praised) { praised = true; speak('Séance terminée, bravo.'); }
      if (ride.secs % 10 === 0 && moved) draft();
      if (ride.idle >= 300) { if (dlg.open) dlg.close(''); if (ride.secs < 60) { leave().then(route); toast('Séance fermée après cinq minutes d’arrêt.'); } else save(true); return; }
      paint();
    }, 1000 / speed);
  };
  loop(); paint();
}
const clockSay = s => s % 60 ? `${s} secondes` : s === 60 ? 'une minute' : `${s / 60} minutes`;

let saved = null;
async function finish() {
  if (ride.secs < 60) { if (await ask('<div class="stack"><h2>Arrêter là ?</h2><p>Moins d’une minute : la séance ne sera pas gardée.</p><div class="feel"><button class="go" data-v="">Continuer à rouler</button><button data-v="oui">Arrêter</button></div></div>') === 'oui' && ride) { await leave(); route(); } return; }
  if (await ask(`<div class="stack"><h2>Terminer la séance ?</h2><p>Tu as roulé ${clock(ride.secs)}.</p><div class="feel"><button class="go" data-v="">Continuer à rouler</button><button data-v="oui">Terminer et enregistrer</button></div></div>`) === 'oui' && ride) save();
}
async function save(auto = false) {
  const r = ride, w = r.workout; clearInterval(timer);
  await store.putRides([{ id: r.start, start: r.start, workout: w?.id || null, feel: 0, done: w ? w.skipped ? .8 : Math.min(1, r.secs / w.secs) : null, ftp: profile.ftp, samples: r.samples, sum: summarize(r.samples, profile, 0) }]);
  saved = { id: r.start, auto }; await leave(); await reload(); backup(); location.hash = `bilan-${r.start}`;
}
// Le ressenti est donné sur le bilan ; il part dans la copie à part, car une séance copiée n'est jamais modifiée.
async function rate(r, feel) {
  felt(r, feel); const w = byId(r.workout);
  if (w && r.sum.avgW && r === rides.at(-1)) { const adj = adapt(profile.adj, feel, r.done ?? Math.min(1, r.sum.secs / w.secs)); if (adj !== profile.adj) { r.change = `Prochaines cibles ${adj > profile.adj ? 'un peu plus hautes' : 'un peu plus basses'}, car tu as trouvé la séance ${FEEL[feel].toLowerCase()}.`; await saveProfile({ adj }); } }
  await store.putRides([r]); await store.set('feels', { ...await store.get('feels'), [r.id]: feel }); backup(); route(); toast(r.change || 'Merci, c’est noté.');
}
async function leave() { clearInterval(timer); scene?.stop(); scene = null; ride = null; speed = 1; connect.rerun?.(); live.hidden = true; live.innerHTML = ''; document.body.style.overflow = ''; wake?.release?.().catch(() => {}); globalThis.speechSynthesis?.cancel(); await store.set('draft', null); }

async function welcome() {
  const v = await ask(`<form class="stack" method="dialog"><h2>Pour régler l’appli</h2><label>Année de naissance<input id="b0" type="number" inputmode="numeric" min="1920" max="2015"><small>Facultatif, sert à estimer le pouls maximal.</small></label><h3>Tu fais du vélo ou du sport…</h3><div class="feel"><button type="button" data-l="80">Je reprends en douceur</button><button type="button" data-l="110">De temps en temps</button><button type="button" data-l="150">Chaque semaine, je suis en forme</button></div><p class="soft"><small>En cas de problème cardiaque, de douleur ou de long arrêt, demande l’avis du médecin avant les séances soutenues. Arrête-toi si tu as mal à la poitrine ou la tête qui tourne.</small></p></form>`.replace(/data-l/g, 'data-v'));
  const b = +dlg.querySelector('#b0').value; await saveProfile({ ftp: +v || 110, birth: b >= 1920 && b <= 2015 ? b : null, ready: true });
}
async function seedDemo() {
  let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, out = [], P = { ...profile, ftp: 135, birth: 1956 }, plan = ['endurance30', 'cadence', 'endurance45', 'tempo', 'cotes', 'recup'];
  for (let d = 68, k = 0; d > 1; d -= 2 + (rnd() > .45), k++) {
    const w = byId(k < 4 ? plan[k % 2] : plan[k % 6]), at = new Date(); at.setDate(at.getDate() - d); at.setHours(9 + k % 2, 12, 0, 0); let p = 40, h = 80; const gain = 1 + k * .004, samples = [];
    for (let t = 0; t < w.secs; t++) { const g = stepAt(w, t); p += (g.level * 128 * gain - p) * .15 + (rnd() - .5) * 9; h += (66 + p * (.55 - k * .002) + t * .002 - h) * .02; samples.push([t, Math.round(p), Math.round(g.step[3] + (rnd() - .5) * 5), Math.round((8 + p * .16) * 10) / 10, Math.round(h)]); }
    const feel = 2 + Math.round(rnd() * 1.4); out.push({ id: at.getTime(), start: at.getTime(), workout: w.id, feel, ftp: P.ftp, samples, sum: summarize(samples, P, feel) });
  }
  await store.putRides(out); await saveProfile({ ...P, ready: true, voice: false });
}

addEventListener('beforeinstallprompt', e => { e.preventDefault(); install = e; if (location.hash === '#reglages') route(); });
(async () => {
  $('#demo').hidden = !DEMO;
  try { await store.open(); } catch { view.innerHTML = '<section class="band"><h1>Stockage bloqué</h1><p>Sors de la navigation privée pour que l’appli puisse garder tes séances.</p></section>'; return; }
  navigator.storage?.persist?.(); Object.assign(profile, await store.get('profile')); await reload();
  if (DEMO && !rides.length) { await seedDemo(); await reload(); }
  route(); await openVault(); route(); if (!profile.ready) { await welcome(); route(); }
  const d = await store.get('draft');
  if (d?.samples?.length >= 60 && !rides.some(r => r.id === d.start)) {
    const w = byId(d.workout); await store.putRides([{ id: d.start, start: d.start, workout: d.workout, feel: 0, ftp: profile.ftp, samples: d.samples, sum: summarize(d.samples, profile, 0) }]); await store.set('draft', null); await reload(); backup(); route(); toast(`Séance interrompue retrouvée et enregistrée${w ? ` : ${w.name}` : ''}.`, 8000);
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();

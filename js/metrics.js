// Échantillon : [secondes depuis le départ, watts, cadence, km/h, pouls] ; null si la mesure manque.
export const ZONES = [
  { name: 'Très facile', to: .55, say: 'Tu peux chanter', effort: '2/10' },
  { name: 'Endurance', to: .75, say: 'Tu parles sans gêne', effort: '3 à 4/10' },
  { name: 'Soutenu', to: .9, say: 'Phrases courtes', effort: '5 à 6/10' },
  { name: 'Difficile', to: 1.05, say: 'Quelques mots', effort: '7 à 8/10' },
  { name: 'Très difficile', to: 9, say: 'Impossible de parler', effort: '9/10' },
];
const HR_LIMITS = [.68, .78, .86, .93, 9]; // part du pouls maximal
export const zoneOf = r => ZONES.findIndex(z => r <= z.to);
export const maxHeart = p => p.hrMax || (p.birth ? Math.round(208 - .7 * (new Date().getFullYear() - p.birth)) : null);
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
const col = (s, i) => s.map(x => x[i]).filter(x => x != null);

export function best(watts, secs) {
  if (watts.length < secs) return null;
  let sum = 0, top = 0;
  for (let i = 0; i < watts.length; i++) { sum += watts[i] || 0; if (i >= secs) sum -= watts[i - secs] || 0; if (i >= secs - 1) top = Math.max(top, sum); }
  return Math.round(top / secs);
}
export function normalized(watts) {
  if (watts.length < 60) return mean(watts.map(w => w || 0));
  let sum = 0, acc = 0, n = 0;
  for (let i = 0; i < watts.length; i++) { sum += watts[i] || 0; if (i >= 30) sum -= watts[i - 30] || 0; if (i >= 29) { acc += (sum / 30) ** 4; n++; } }
  return (acc / n) ** .25;
}
// Vitesse sur le plat pour une puissance donnée, quand le vélo n'en fournit pas.
export function speedFromWatts(w) {
  if (!(w > 0)) return 0;
  let lo = 0, hi = 25;
  for (let i = 0; i < 30; i++) { const v = (lo + hi) / 2; (.2 * v ** 3 + 4 * v < w * .97) ? lo = v : hi = v; }
  return lo * 3.6;
}
export function summarize(samples, profile, feel = 0) {
  const secs = samples.length, W = samples.map(s => s[1]), hasW = W.some(w => w > 0), H = col(samples, 4), C = col(samples, 2).filter(c => c > 0);
  const r = { secs, km: samples.reduce((s, x) => s + (x[3] || 0) / 3600, 0), avgCad: Math.round(mean(C) || 0) || null,
    avgHr: H.length ? Math.round(mean(H)) : null, maxHr: H.length ? H.reduce((a, b) => Math.max(a, b)) : null, zones: null, zoneBy: null };
  const hm = maxHeart(profile), h = secs / 3600;
  if (hasW) {
    const np = normalized(W), i = np / profile.ftp;
    Object.assign(r, { avgW: Math.round(mean(W.map(w => w || 0))), maxW: Math.round(W.reduce((a, b) => Math.max(a, b || 0), 0)), np: Math.round(np), intensity: i, load: Math.round(h * i * i * 100),
      kcal: Math.round(W.reduce((a, b) => a + (b || 0), 0) / 1000), best: { 60: best(W, 60), 300: best(W, 300), 1200: best(W, 1200) }, zoneBy: 'puissance' });
    r.zones = [0, 0, 0, 0, 0]; for (const w of W) r.zones[zoneOf((w || 0) / profile.ftp)]++;
  } else if (H.length > secs / 2 && hm) {
    r.zones = [0, 0, 0, 0, 0]; r.zoneBy = 'pouls'; for (const x of H) r.zones[HR_LIMITS.findIndex(l => x / hm <= l)]++;
    r.load = Math.round(h * (r.avgHr / (hm * .87)) ** 2 * 100);
  } else r.load = Math.round(h * [45, 25, 40, 55, 75, 95][feel]);
  // Dérive cardiaque : le pouls monte-t-il à puissance égale entre la 1re et la 2e moitié ?
  // Le calcul n'a de sens que sur un effort régulier, pas sur des intervalles.
  if (hasW && r.np / r.avgW < 1.05 && secs >= 1200 && H.length > secs * .9) {
    const cut = samples.slice(300), m = cut.length >> 1, ef = s => mean(s.map(x => x[1] || 0)) / mean(col(s, 4));
    r.drift = Math.round((ef(cut.slice(0, m)) / ef(cut.slice(m)) - 1) * 1000) / 10;
  }
  return r;
}
const DAY = 864e5;
export const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const noon = t => { const d = new Date(t); d.setHours(12, 0, 0, 0); return d.getTime(); };
export const daysBetween = (a, b) => Math.round((noon(b) - noon(a)) / DAY);
export const monday = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getTime(); };

// Forme de fond (moyenne 42 jours), fatigue (7 jours), fraîcheur = différence.
export function fitness(rides, now = Date.now()) {
  if (!rides.length) return [];
  const by = {}; for (const r of rides) by[dayKey(r.start)] = (by[dayKey(r.start)] || 0) + (r.sum.load || 0);
  const out = []; let f = 0, t = 0; const d = new Date(noon(rides.reduce((m, r) => Math.min(m, r.start), now)));
  for (const end = noon(now); d.getTime() <= end + 36e5; d.setDate(d.getDate() + 1)) {
    const l = by[dayKey(d)] || 0; f += (l - f) / 42; t += (l - t) / 7; out.push({ day: d.getTime(), base: f, tired: t, fresh: f - t });
  }
  return out;
}
export function weeks(rides, n = 10, now = Date.now()) {
  const out = []; const d = new Date(monday(now)); d.setDate(d.getDate() - 7 * (n - 1));
  for (let i = 0; i < n; i++) { const a = d.getTime(); d.setDate(d.getDate() + 7); const rs = rides.filter(r => r.start >= a && r.start < d.getTime());
    out.push({ start: a, min: Math.round(rs.reduce((s, r) => s + r.sum.secs, 0) / 60), km: rs.reduce((s, r) => s + r.sum.km, 0), n: rs.length }); }
  return out;
}
// Totaux entre deux dates, puissance moyenne pondérée par la durée.
export function span(rides, from, to) {
  const rs = rides.filter(r => r.start >= from && r.start < to), secs = rs.reduce((a, r) => a + r.sum.secs, 0), pw = rs.filter(r => r.sum.avgW), ps = pw.reduce((a, r) => a + r.sum.secs, 0);
  return { rides: rs, n: rs.length, min: Math.round(secs / 60), km: rs.reduce((a, r) => a + r.sum.km, 0), watts: ps ? Math.round(pw.reduce((a, r) => a + r.sum.avgW * r.sum.secs, 0) / ps) : null };
}
// Les quatre dernières semaines, aujourd'hui compris, face aux quatre d'avant.
export function compare(rides, now = Date.now()) {
  const at = n => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d.getTime(); };
  return { now: span(rides, at(-27), at(1)), before: span(rides, at(-55), at(-27)) };
}

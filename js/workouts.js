import { fitness, daysBetween } from './metrics.js';
// Étape : [secondes, intensité de départ, intensité de fin, cadence, consigne]. L'intensité est une part de la puissance de référence.
const m = 60, up = (n = 6) => [n * m, .4, .62, 80, 'Échauffement'], down = (n = 5) => [n * m, .55, .38, 75, 'Retour au calme'];
const rep = (n, ...steps) => Array.from({ length: n }, (_, i) => steps.map(s => [...s.slice(0, 4), s[4].replace('#', `${i + 1} sur ${n}`)])).flat();
export const WORKOUTS = [
  { id: 'decouverte', name: 'Premier tour', kind: 'facile', why: 'Faire connaissance avec le vélo et trouver ta cadence.', steps: [up(5), [4 * m, .6, .6, 75, 'Rythme tranquille'], [3 * m, .6, .6, 85, 'Même effort, jambes plus rapides'], [3 * m, .68, .68, 80, 'Un cran au-dessus'], down()] },
  { id: 'recup', name: 'Jambes légères', kind: 'facile', why: 'Faire circuler le sang sans ajouter de fatigue.', steps: [up(5), [15 * m, .5, .5, 85, 'Très facile, sans forcer'], down()] },
  { id: 'endurance30', name: 'Endurance courte', kind: 'endurance', why: 'La base : le cœur travaille, tu peux encore discuter.', steps: [up(), [19 * m, .66, .66, 80, 'Allure de conversation'], down()] },
  { id: 'endurance45', name: 'Endurance longue', kind: 'endurance', why: 'Tenir plus longtemps au même rythme.', steps: [up(), [16 * m, .65, .65, 80, 'Allure de conversation'], [2 * m, .55, .55, 90, 'Jambes rapides et légères'], [16 * m, .68, .68, 80, 'Allure de conversation'], down()] },
  { id: 'cadence', name: 'Jambes rapides', kind: 'endurance', why: 'Pédaler plus rond, avec moins de pression sur les genoux.', steps: [up(), ...rep(5, [m, .62, .62, 95, 'Vite et léger, #'], [2 * m, .58, .58, 75, 'Cadence normale']), down()] },
  { id: 'cotes', name: 'Petites côtes', kind: 'soutenu', why: 'Renforcer les cuisses, à cadence basse et sans à-coups.', steps: [up(8), ...rep(4, [3 * m, .82, .82, 65, 'Côte #, reste assis'], [2 * m, .55, .55, 80, 'Descente, souffle']), down()] },
  { id: 'tempo', name: 'Allure soutenue', kind: 'soutenu', why: 'Apprendre à tenir un effort régulier.', steps: [up(8), ...rep(2, [8 * m, .82, .82, 80, 'Bloc soutenu #'], [3 * m, .52, .52, 80, 'Récupération']), down()] },
  { id: 'pyramide', name: 'Pyramide', kind: 'soutenu', why: 'Un effort varié : ça monte, puis ça redescend.', steps: [up(8), [m, .85, .85, 85, 'Une minute'], [m, .55, .55, 80, 'Récupération'], [2 * m, .85, .85, 85, 'Deux minutes'], [2 * m, .55, .55, 80, 'Récupération'], [3 * m, .85, .85, 85, 'Trois minutes, le sommet'], [3 * m, .55, .55, 80, 'Récupération'], [2 * m, .88, .88, 85, 'Deux minutes'], [2 * m, .55, .55, 80, 'Récupération'], [m, .92, .92, 90, 'Dernière minute'], down()] },
  { id: 'seuil', name: 'Trois fois cinq', kind: 'intense', why: 'Repousser le moment où les jambes brûlent.', steps: [up(10), ...rep(3, [5 * m, .95, .95, 85, 'Effort #, régulier'], [3 * m, .5, .5, 80, 'Récupération']), down()] },
  { id: 'intervalles', name: 'Une minute vive', kind: 'intense', why: 'Du souffle en peu de temps, avec de vraies pauses.', steps: [up(10), ...rep(6, [m, 1.1, 1.1, 90, 'Vif, #'], [2 * m, .5, .5, 80, 'Récupération']), down()] },
].map(w => ({ ...w, secs: w.steps.reduce((s, x) => s + x[0], 0) }));
export const byId = id => WORKOUTS.find(w => w.id === id);

export function stepAt(w, t) {
  let a = 0;
  for (let i = 0; i < w.steps.length; i++) { const s = w.steps[i]; if (t < a + s[0]) return { i, step: s, left: a + s[0] - t, level: s[1] + (s[2] - s[1]) * (t - a) / s[0], next: w.steps[i + 1] }; a += s[0]; }
  return null;
}
export function target(level, p) { const c = level * p.ftp * (p.adj || 1), b = Math.max(6, c * .07); return [Math.round(c - b), Math.round(c + b)]; }

// Choisit la séance du jour et dit pourquoi.
export function suggest(rides, now = Date.now()) {
  const say = (id, why) => ({ workout: byId(id), why });
  if (!rides.length) return say('decouverte', 'Une première séance douce pour vérifier que tout marche.');
  const rs = [...rides].sort((a, b) => b.start - a.start), last = rs[0], gap = daysBetween(last.start, now), fit = fitness(rides, now).at(-1);
  const hard = r => ['soutenu', 'intense'].includes(byId(r.workout)?.kind) || (r.sum.zones ? r.sum.zones[3] + r.sum.zones[4] > 300 : r.feel >= 4);
  const week = rs.filter(r => daysBetween(r.start, now) < 7), pick = ids => ids.sort((a, b) => (rs.find(r => r.workout === a)?.start || 0) - (rs.find(r => r.workout === b)?.start || 0))[0];
  if (gap === 0) return say('recup', 'Tu as déjà roulé aujourd’hui. Le repos suffit ; si tu veux bouger encore, reste très facile.');
  if (gap > 10) return say('endurance30', `${gap} jours sans vélo : on reprend en douceur.`);
  if (last.feel === 5 && gap < 3) return say('recup', 'La dernière séance était très dure. On récupère avant de forcer.');
  if (rs.length >= 8 && fit.fresh < -12) return say('recup', 'La fatigue des derniers jours dépasse ta forme de fond. Séance légère.');
  if (hard(last) && gap < 2) return say(pick(['endurance30', 'cadence']), 'Hier, c’était soutenu. Aujourd’hui, on déroule.');
  if (rs.length < 4) return say(pick(['endurance30', 'cadence']), 'Encore quelques séances faciles pour poser la base.');
  const h = week.filter(hard).length;
  if (h === 0) return say(pick(['tempo', 'cotes', 'pyramide']), 'Rien de soutenu depuis une semaine et tu es assez frais.');
  if (h === 1 && last.feel <= 3 && rs.length >= 12 && fit.fresh > -6) return say(pick(['seuil', 'intervalles']), 'Tu as bien digéré tes dernières séances : place à un effort plus vif.');
  return say(pick(['endurance45', 'endurance30', 'cadence']), 'Assez d’efforts vifs cette semaine. L’endurance fait progresser sans user.');
}
// Ajuste les cibles après une séance guidée, selon le ressenti et la part de la séance terminée.
export function adapt(adj, feel, done) {
  let d = 0;
  if (feel === 5 || (done < .7 && feel >= 4)) d = -.05; else if (feel === 4) d = -.02; else if (done >= .95 && feel === 1) d = .04; else if (done >= .95 && feel === 2) d = .02;
  return Math.round(Math.min(1.2, Math.max(.75, adj + d)) * 100) / 100;
}

import test from 'node:test'; import assert from 'node:assert/strict';
import { parseIndoorBike, CyclingSensors, IConsole, withSum, fitFrame } from '../js/protocols.js';
import { Bike } from '../js/ble.js';
import { chooser, ftmsFrame, fakeFtms, fakeIConsole, fakeFitShow, iconsoleFrame, FakeDevice } from '../js/sim.js';
import { best, normalized, summarize, fitness, speedFromWatts, weeks } from '../js/metrics.js';
import { WORKOUTS, stepAt, suggest, adapt, target } from '../js/workouts.js';
const dv = a => new DataView(Uint8Array.from(a).buffer), nap = ms => new Promise(r => setTimeout(r, ms));
const D = { speed: 24.5, cadence: 82, resistance: 9, watts: 123, heart: 118 };
const timing = { quiet: 40, probe: 80, poll: 8, retry: 15 };
async function ride(dev, feed) {
  let got = {}, states = []; const b = new Bike({ onData: d => got = { ...got, ...d }, onState: s => states.push(s), bluetooth: chooser(dev), timing });
  await b.choose(); const t = setInterval(() => feed(dev), 5); await nap(450); clearInterval(t); return { b, got, states };
}
test('FTMS : champs et trames partielles', () => {
  assert.deepEqual(parseIndoorBike(dv(ftmsFrame(D))), D);
  assert.deepEqual(parseIndoorBike(dv([0x01, 0x00])), {});
  // vitesse, vitesse moyenne, cadence, distance, puissance, puissance moyenne, énergie, pouls
  const v = dv([0xd6, 0x03, 0xc4, 0x09, 0, 0, 0xa0, 0, 1, 2, 3, 0x96, 0, 0x90, 0, 9, 0, 9, 0, 9, 0x78]);
  assert.deepEqual(parseIndoorBike(v), { speed: 25, cadence: 80, watts: 150, heart: 120 });
});
test('Capteur de cadence, avec retour à zéro du compteur', () => {
  const s = new CyclingSensors(); s.parseCsc(dv([2, 0xff, 0xff, 0x00, 0xfc]), 0);
  assert.equal(Math.round(s.parseCsc(dv([2, 0, 0, 0, 0]), 1000).cadence), 60);
  assert.equal(s.parseCsc(dv([2, 0, 0, 0, 0]), 5000).cadence, 0);
});
test('Octets connus du protocole iConsole et FitShow', () => {
  assert.deepEqual([...withSum([0xf0, 0xa0, 1, 1])], [0xf0, 0xa0, 1, 1, 0x92]);
  assert.deepEqual([...withSum([0xf0, 0xa5, 1, 1, 2])], [0xf0, 0xa5, 1, 1, 2, 0x99]);
  assert.deepEqual([...fitFrame([0x43, 1])], [2, 0x43, 1, 0x42, 3]);
  const p = new IConsole(), f = iconsoleFrame(D); assert.deepEqual(p.push(f), D); f[9]++; assert.equal(p.push(f), null);
});
test('Connexion FTMS, y compris un vélo qui attend un départ', async () => {
  for (const needsStart of [false, true]) { const r = await ride(fakeFtms({ needsStart }), d => d.push(D)); assert.deepEqual(r.got, D); assert.equal(r.b.protocol, 'FTMS'); r.b.close(); }
});
test('Connexion iConsole : UART, FFF0, identifiant différent, trame coupée', async () => {
  for (const o of [{}, { uart: false }, { id: 0x23 }, { split: true }]) { const r = await ride(fakeIConsole(o), d => d.set(D)); assert.deepEqual(r.got, D); assert.equal(r.b.protocol, 'iConsole'); r.b.close(); }
});
test('Connexion FitShow', async () => { const r = await ride(fakeFitShow(), d => d.set(D)); assert.equal(r.got.watts, 123); assert.equal(r.got.cadence, 82); assert.equal(r.b.protocol, 'FitShow'); r.b.close(); });
test('Reconnexion après une coupure', async () => {
  const dev = fakeFtms(), r = await ride(dev, d => d.push(D)); dev.dead = true; dev.gatt.disconnect(); await nap(50); assert.equal(r.states.at(-1), 'lost');
  dev.dead = false; await nap(60); dev.push(D); assert.equal(r.states.at(-1), 'live'); r.b.close(); assert.equal(r.states.at(-1), 'off');
});
test('Appareil inconnu : erreur claire', async () => { await assert.rejects(ride(new FakeDevice('Enceinte', {}), () => {}), { code: 'unknown' }); });
const P = { ftp: 150, adj: 1, birth: 1955 }, flat = (n, w, h = 120) => Array.from({ length: n }, (_, i) => [i, w, 80, 25, h]);
test('Bilan : une heure à la puissance de référence vaut 100', () => {
  const s = summarize(flat(3600, 150), P); assert.equal(s.load, 100); assert.equal(s.kcal, 540); assert.equal(Math.round(s.km), 25); assert.equal(s.best[1200], 150); assert.equal(s.drift, 0); assert.equal(s.zones[3], 3600);
  assert.equal(best([1, 2, 9, 9], 2), 9); assert.equal(Math.round(normalized(Array(100).fill(200))), 200);
});
test('Bilan sans puissance ni pouls', () => { const s = summarize(Array.from({ length: 1800 }, (_, i) => [i, null, 70, 20, null]), P, 3); assert.equal(s.load, 28); assert.equal(s.zones, null); assert.equal(s.avgW, undefined); });
test('Vitesse estimée plausible', () => { assert.equal(speedFromWatts(0), 0); assert.ok(speedFromWatts(150) > 26 && speedFromWatts(150) < 32); });
test('Séances : durées et étapes', () => { for (const w of WORKOUTS) { assert.ok(w.secs >= 1200 && w.secs <= 3600, w.id); assert.equal(stepAt(w, w.secs), null); assert.equal(stepAt(w, 0).i, 0); assert.equal(stepAt(w, w.secs - 1).i, w.steps.length - 1); } });
const now = new Date(2026, 5, 18, 10).getTime(), R = (ago, o = {}) => ({ start: now - ago * 864e5, feel: 2, workout: 'endurance30', sum: { secs: 1800, km: 12, load: 25, zones: [600, 1200, 0, 0, 0] }, ...o });
test('Conseil du jour', () => {
  const id = rs => suggest(rs, now).workout.id;
  assert.equal(id([]), 'decouverte'); assert.equal(id([R(0)]), 'recup'); assert.equal(id([R(20)]), 'endurance30'); assert.equal(id([R(1, { feel: 5 })]), 'recup');
  assert.equal(suggest([R(1, { workout: 'seuil' }), R(4), R(6), R(8), R(10)], now).workout.kind, 'endurance');
  assert.equal(suggest([R(2), R(4), R(6), R(8), R(10)], now).workout.kind, 'soutenu');
  assert.ok(suggest([2, 4, 6, 9, 11, 13, 16, 18, 20, 23, 25, 27].map((d, i) => R(d, i ? {} : { workout: 'tempo' })), now).workout.kind === 'intense');
});
test('Adaptation bornée', () => { assert.equal(adapt(1, 1, 1), 1.04); assert.equal(adapt(1, 5, 1), .95); assert.equal(adapt(1.2, 1, 1), 1.2); assert.equal(adapt(1, 3, 1), 1); assert.deepEqual(target(.6, P), [84, 96]); });
test('Forme et semaines, changement d’heure compris', () => { const f = fitness([R(30), R(2)], now); assert.equal(f.length, 31); const t = new Date(2026, 9, 28, 9).getTime(); assert.equal(weeks([{ ...R(0), start: t }], 3, t).at(-1).n, 1); assert.equal(fitness([{ ...R(0), start: t - 6 * 864e5 }], t).length, 7); });
test('Arrêt oublié : le compteur ferme la séance, une courte veille non', async () => { const { Ride } = await import('../js/ride.js'); const r = new Ride(null, 0); r.data({ watts: 90, cadence: 80 }, 1000); r.tick(1, 1000); r.tick(360, 361000); assert.ok(r.idle < 300); for (let i = 0; i < 300; i++) r.tick(1, 362000 + i * 1000); assert.ok(r.idle >= 300); const q = new Ride(null, 0); q.tick(40000, 4e7); assert.ok(q.idle >= 300); });
test('Historique : totaux et comparaison sur quatre semaines', async () => { const { compare } = await import('../js/metrics.js'); const now = new Date(2026, 11, 27, 18).getTime(), R = (days, secs, avgW) => ({ start: new Date(2026, 11, 27 - days, 10).getTime(), sum: { secs, km: 10, avgW } }); const c = compare([R(0, 600, 100), R(27, 1800, 60), R(28, 1200, 80), R(55, 600, null), R(56, 999, 50)], now); assert.deepEqual([c.now.n, c.now.min, c.now.watts, c.before.n, c.before.min, c.before.watts], [2, 40, 70, 2, 30, 80]); });
test('Paysages : le voyage tourne, un choix fixe reste', async () => { const { sceneAt, SCENES } = await import('../js/scene.js'); assert.equal(sceneAt('voyage', 0), 'foret'); assert.equal(sceneAt('voyage', 300), 'montagne'); assert.equal(sceneAt('voyage', 300 * SCENES.length), 'foret'); assert.equal(sceneAt('lune', 900), 'lune'); assert.equal(sceneAt(undefined, 0), 'foret'); });

import { UUID, withSum } from './protocols.js';
// Faux appareils Bluetooth, pour la démonstration et les tests : ils passent par le vrai décodage.
const nap = ms => new Promise(r => setTimeout(r, ms));
class Char extends EventTarget {
  constructor(uuid, props, onWrite) { super(); this.uuid = uuid; this.properties = Object.fromEntries(props.map(p => [p, true])); this.onWrite = onWrite; }
  async startNotifications() { this.on = true; return this; }
  async stopNotifications() { this.on = false; }
  async writeValue(b) { this.onWrite?.(new Uint8Array(b)); }
  async writeValueWithoutResponse(b) { this.onWrite?.(new Uint8Array(b)); }
  send(bytes) { if (!this.on) return; this.value = new DataView(Uint8Array.from(bytes).buffer); this.dispatchEvent(new Event('characteristicvaluechanged')); }
}
export class FakeDevice extends EventTarget {
  constructor(name, services) {
    super(); this.name = name; const self = this;
    const list = Object.entries(services).map(([uuid, chars]) => ({ uuid, getCharacteristics: async () => chars, getCharacteristic: async u => { const c = chars.find(c => c.uuid === u); if (!c) throw new Error('absente'); return c; } }));
    this.gatt = { connected: false, async connect() { if (self.dead) throw new Error('hors de portée'); await nap(self.delay || 0); this.connected = true; return this; }, async getPrimaryServices() { return list; }, async getPrimaryService(u) { return list.find(s => s.uuid === u); }, disconnect() { this.connected = false; self.dispatchEvent(new Event('gattserverdisconnected')); } };
  }
}
export const chooser = device => ({ requestDevice: async () => device });
const le = n => [n & 255, n >> 8 & 255];
export function ftmsFrame({ speed, cadence, resistance, watts, heart }) { return [...le(0x264), ...le(Math.round(speed * 100)), ...le(Math.round(cadence * 2)), ...le(resistance), ...le(Math.round(watts)), heart]; }
export function fakeFtms({ needsStart = false, name = 'Démo FTMS' } = {}) {
  const data = new Char(UUID.bikeData, ['notify']); let go = !needsStart;
  const control = new Char(UUID.ftmsControl, ['write', 'indicate'], b => { if (b[0] === 7) go = true; });
  const dev = new FakeDevice(name, { [UUID.ftms]: [data, control] });
  dev.push = d => go && data.send(ftmsFrame(d)); return dev;
}
const c100 = n => [Math.floor(n / 100) + 1, Math.round(n) % 100 + 1];
export function iconsoleFrame({ speed, cadence, watts, heart, resistance }, id = 1) {
  return withSum([0xf0, 0xb2, id, 1, 1, 1, ...c100(speed * 10), ...c100(cadence), 1, 1, 1, 1, ...c100(heart), ...c100(watts * 10), resistance + 1, 1]);
}
export function fakeIConsole({ id = 1, uart = true, split = false } = {}) {
  let state = {}; const [s, n, w] = uart ? [UUID.uart, UUID.uartNotify, UUID.uartWrite] : [UUID.fff0, UUID.fff1, UUID.fff2];
  const out = new Char(n, ['notify']);
  const inp = new Char(w, ['writeWithoutResponse'], b => {
    if (b[1] === 0xa0) out.send(withSum([0xf0, 0xb0, id, 1]));
    if (b[1] === 0xa2 && b[2] === id) { const f = iconsoleFrame(state, id); split ? (out.send(f.slice(0, 20)), out.send(f.slice(20))) : out.send(f); }
  });
  const dev = new FakeDevice('iConsole+0123', { [s]: [out, inp] }); dev.set = x => state = x; return dev;
}
export function fakeFitShow() {
  let state = {}; const out = new Char(UUID.fff1, ['notify']);
  const inp = new Char(UUID.fff2, ['write'], b => {
    if (b[0] !== 2 || b[1] !== 0x42) return; const w = Math.round(state.watts * 10);
    const p = [0x42, 2, 0, 0, state.resistance, state.cadence, 0, 0, ...le(w), 0, 0];
    out.send([2, ...p, p.reduce((a, x) => a ^ x, 0), 3]);
  });
  const dev = new FakeDevice('FS-A1B2C3', { [UUID.fff0]: [out, inp] }); dev.set = x => state = x; return dev;
}
// Cycliste de démonstration : suit la cible avec un peu d'inertie et de bruit.
export function demoRider(dev, getTarget, speedup = 1) {
  let w = 40, h = 78, t = 0;
  const id = setInterval(() => {
    t++; const aim = getTarget() ?? 95; w += (aim - w) * .22 + (Math.random() - .5) * 7; w = Math.max(20, w); h += (68 + w * .55 - h) * .03;
    dev.push({ watts: w, heart: Math.round(h), cadence: 80 + Math.sin(t / 9) * 4 + (Math.random() - .5) * 2, speed: 8 + w * .16, resistance: Math.round(w / 13) });
  }, 1000 / speedup);
  return () => clearInterval(id);
}

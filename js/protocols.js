// Décodage des trames Bluetooth. Aucune dépendance au navigateur : testé dans test/.
const S = n => `0000${n.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb`;
export const UUID = {
  ftms: S(0x1826), bikeData: S(0x2ad2), ftmsControl: S(0x2ad9),
  power: S(0x1818), powerData: S(0x2a63),
  csc: S(0x1816), cscData: S(0x2a5b),
  heart: S(0x180d), heartData: S(0x2a37),
  fff0: S(0xfff0), fff1: S(0xfff1), fff2: S(0xfff2),
  uart: '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  uartNotify: '49535343-1e4d-4bd9-ba61-23c647249616',
  uartWrite: '49535343-8841-43f4-a8d4-ecbe34729bb3',
  battery: S(0x180f), info: S(0x180a), ffe0: S(0xffe0),
  nordic: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
};
export const OPTIONAL_SERVICES = [UUID.ftms, UUID.power, UUID.csc, UUID.heart, UUID.fff0, UUID.uart, UUID.battery, UUID.info, UUID.ffe0, UUID.nordic];

export const hex = a => [...a].map(b => b.toString(16).padStart(2, '0')).join(' ');
const bytesOf = v => new Uint8Array(v.buffer, v.byteOffset, v.byteLength);

// Fitness Machine Service, "Indoor Bike Data" : les champs présents dépendent des drapeaux.
export function parseIndoorBike(v) {
  const out = {}, f = v.getUint16(0, true); let i = 2;
  const has = b => f & (1 << b), room = n => i + n <= v.byteLength;
  const field = (n, read) => { if (room(n)) read(i); i += n; };
  if (!has(0)) field(2, p => out.speed = v.getUint16(p, true) / 100);
  if (has(1)) i += 2;
  if (has(2)) field(2, p => out.cadence = v.getUint16(p, true) / 2);
  if (has(3)) i += 2;
  if (has(4)) i += 3;
  if (has(5)) field(2, p => out.resistance = v.getInt16(p, true));
  if (has(6)) field(2, p => out.watts = Math.max(0, v.getInt16(p, true)));
  if (has(7)) i += 2;
  if (has(8)) i += 5;
  if (has(9)) field(1, p => { const h = v.getUint8(p); if (h) out.heart = h; });
  return out;
}

export function parseHeart(v) {
  const h = v.getUint8(0) & 1 ? v.getUint16(1, true) : v.getUint8(1);
  return h ? { heart: h } : {};
}

// Compteurs cumulés -> tours par minute. Une valeur inchangée pendant 3 s vaut zéro.
export class Revs {
  constructor(unit = 1024, bits = 16) { this.unit = unit; this.mod = 2 ** bits; }
  push(count, time, now) {
    const p = this.last;
    if (!p) { this.last = { count, time, now }; return undefined; }
    const dc = (count - p.count + this.mod) % this.mod, dt = (time - p.time + 65536) % 65536;
    if (dc && dt) { this.last = { count, time, now }; const r = dc * 60 * this.unit / dt; return r < 1500 ? r : undefined; }
    return now - p.now > 3000 ? 0 : undefined;
  }
}

const WHEEL_M = 2.1;
export class CyclingSensors {
  constructor() { this.crank = new Revs(); this.wheel = new Revs(1024, 32); this.crankP = new Revs(); this.wheelP = new Revs(2048, 32); }
  add(out, wheel, crank, w, c) {
    if (w !== undefined) out.speed = w * WHEEL_M * 60 / 1000;
    if (c !== undefined && c < 250) out.cadence = c;
    return out;
  }
  parseCsc(v, now = Date.now()) {
    const f = v.getUint8(0); let i = 1, w, c;
    if (f & 1) { w = this.wheel.push(v.getUint32(i, true), v.getUint16(i + 4, true), now); i += 6; }
    if (f & 2) c = this.crank.push(v.getUint16(i, true), v.getUint16(i + 2, true), now);
    return this.add({}, 0, 0, w, c);
  }
  parsePower(v, now = Date.now()) {
    const f = v.getUint16(0, true), out = { watts: Math.max(0, v.getInt16(2, true)) }; let i = 4, w, c;
    if (f & 1) i += 1;
    if (f & 4) i += 2;
    if (f & 16) { w = this.wheelP.push(v.getUint32(i, true), v.getUint16(i + 4, true), now); i += 6; }
    if (f & 32) c = this.crankP.push(v.getUint16(i, true), v.getUint16(i + 2, true), now);
    return this.add(out, 0, 0, w, c);
  }
}

// iConsole : trames F0 .. avec somme de contrôle ; les nombres sont en base 100, décalés de 1.
export const withSum = a => Uint8Array.from([...a, a.reduce((s, b) => s + b, 0) & 255]);
export class IConsole {
  constructor() { this.buf = []; this.id = 1; this.seen = false; }
  start() { return [[0xf0, 0xa0, 0, 0], ...this.session()].map(withSum); }
  session(id = this.id) { return [[0xf0, 0xa0, id, 1], [0xf0, 0xa1, id, 1], [0xf0, 0xa3, id, 1, 1], [0xf0, 0xa5, id, 1, 2]]; }
  poll() { return withSum([0xf0, 0xa2, this.id, 1]); }
  push(bytes) {
    if (bytes[0] === 0xf0 && bytes[1] >= 0xb0 && bytes[1] <= 0xbf) this.buf = [];
    this.buf.push(...bytes);
    const b = this.buf;
    if (b[0] !== 0xf0 || b.length > 40) { this.buf = []; return null; }
    if (b[1] === 0xb0 && b.length >= 5) { if (b[2]) this.id = b[2]; this.buf = []; return null; }
    if (b[1] !== 0xb2 || b.length < 21) return null;
    this.buf = [];
    const f = b.slice(0, 21);
    if ((f.slice(0, 20).reduce((s, x) => s + x, 0) & 255) !== f[20]) return null;
    const n = i => Math.max(0, f[i] - 1) * 100 + Math.max(0, f[i + 1] - 1);
    const out = { speed: n(6) / 10, cadence: n(8), watts: n(16) / 10, resistance: Math.max(0, f[18] - 1) };
    const h = n(14); if (h > 30 && h < 230) out.heart = h;
    if (out.cadence > 250 || out.watts > 2000 || out.speed > 120) return null;
    this.seen = true;
    return out;
  }
}

// FitShow : 02 ... xor 03.
export const fitFrame = a => Uint8Array.from([2, ...a, a.reduce((s, b) => s ^ b, 0), 3]);
export class FitShow {
  constructor() { this.n = 0; this.seen = false; }
  start() { return [[0x42], [0x41, 2], [0x41, 3], [0x44, 1]].map(fitFrame); }
  poll() { return fitFrame(this.n++ % 2 ? [0x43, 1] : [0x42]); }
  push(b) {
    if (b[0] !== 2 || b[1] !== 0x42 || b[b.length - 1] !== 3) return null;
    const x = b.slice(1, -2).reduce((s, v) => s ^ v, 0);
    if (x !== b[b.length - 2]) return null;
    if (b.length === 15) { this.seen = true; return { resistance: b[5], cadence: b[6], watts: (b[9] | b[10] << 8) / 10 }; }
    if (b.length === 14) { this.seen = true; return { speed: (b[6] | b[7] << 8) / 10, cadence: b[8] }; }
    return null;
  }
}
export { bytesOf };

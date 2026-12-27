import { UUID, OPTIONAL_SERVICES, parseIndoorBike, parseHeart, CyclingSensors, IConsole, FitShow, hex, bytesOf } from './protocols.js';
const wait = ms => new Promise(r => setTimeout(r, ms));

// Un vélo connecté. Émet des mesures partielles via onData({watts, cadence, speed, heart, resistance}).
export class Bike {
  constructor({ onData, onState, bluetooth = globalThis.navigator?.bluetooth, timing = {} }) {
    Object.assign(this, { onData, onState, bluetooth, log: [], got: 0, closed: false });
    this.t = { quiet: 4000, probe: 5000, poll: 500, retry: 2000, ...timing };
  }
  note(m) { this.log.push(`${new Date().toLocaleTimeString('fr-FR')}  ${m}`); if (this.log.length > 400) this.log.splice(60, 100); }
  async choose() {
    this.device = await this.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: OPTIONAL_SERVICES });
    this.name = this.device.name || 'Vélo sans nom';
    this.note(`Appareil : ${this.name}`);
    this.device.addEventListener('gattserverdisconnected', () => this.lost());
    await this.open();
  }
  async open() {
    const run = this.run = Symbol();
    clearInterval(this.timer); this.protocol = null;
    this.onState('connecting');
    const gatt = await this.device.gatt.connect();
    const services = new Map();
    for (const s of await gatt.getPrimaryServices()) {
      services.set(s.uuid, s);
      const cs = await s.getCharacteristics().catch(() => []);
      this.note(`Service ${s.uuid} : ${cs.map(c => c.uuid.slice(4, 8) + '[' + ['read', 'write', 'writeWithoutResponse', 'notify', 'indicate'].filter(p => c.properties?.[p]).join(',') + ']').join(' ')}`);
    }
    this.got = 0;
    const sensors = new CyclingSensors(), std = [];
    const sub = async (svc, chr, label, parse) => {
      if (!services.has(svc)) return;
      try { await this.listen(services.get(svc), chr, v => this.emit(parse(v), label, v)); std.push(label); }
      catch (e) { this.note(`${label} refusé : ${e.message}`); }
    };
    await sub(UUID.ftms, UUID.bikeData, 'FTMS', parseIndoorBike);
    // Si le FTMS existe, il fait foi : le mélanger avec les autres capteurs ferait sauter les valeurs.
    if (!std.length) {
      await sub(UUID.power, UUID.powerData, 'Puissance', v => sensors.parsePower(v));
      await sub(UUID.csc, UUID.cscData, 'Vitesse et cadence', v => sensors.parseCsc(v));
    }
    await sub(UUID.heart, UUID.heartData, 'Cardio', parseHeart);
    const bikeStd = std.filter(s => s !== 'Cardio');
    const own = [];
    if (services.has(UUID.uart)) own.push(['iConsole', IConsole, services.get(UUID.uart), UUID.uartNotify, UUID.uartWrite]);
    if (services.has(UUID.fff0)) {
      const a = ['iConsole', IConsole], b = ['FitShow', FitShow];
      for (const p of /^FS-/i.test(this.name) ? [b, a] : [a, b]) own.push([...p, services.get(UUID.fff0), UUID.fff1, UUID.fff2]);
    }
    if (!bikeStd.length && !own.length) {
      this.note('Aucun protocole de vélo reconnu');
      throw Object.assign(new Error('protocole inconnu'), { code: 'unknown' });
    }
    this.onState('connected');
    this.negotiate(run, bikeStd, services, own).catch(e => this.note(`Erreur : ${e.message}`));
  }
  async negotiate(run, std, services, own) {
    const alive = () => this.run === run && !this.closed;
    if (std.length) {
      await wait(this.t.quiet); if (!alive() || this.got) return;
      if (services.has(UUID.ftms)) {
        try { // Certains vélos n'envoient rien avant d'avoir reçu « prise de contrôle » puis « départ ».
          const c = await services.get(UUID.ftms).getCharacteristic(UUID.ftmsControl);
          await c.startNotifications(); await c.writeValue(Uint8Array.of(0)); await c.writeValue(Uint8Array.of(7));
          this.note('FTMS : demande de départ envoyée');
        } catch (e) { this.note(`FTMS : départ impossible (${e.message})`); }
        await wait(this.t.quiet); if (!alive() || this.got) return;
      }
    }
    while (alive() && own.length && !this.got) {
      for (const [label, Proto, svc, notify, write] of own) {
        this.note(`Essai ${label}`);
        try { if (await this.probe(run, label, new Proto(), svc, notify, write)) return; }
        catch (e) { this.note(`${label} : ${e.message}`); }
        if (!alive() || this.got) return;
      }
      this.onState('silent');
    }
    if (alive() && !this.got) this.onState('silent');
  }
  async probe(run, label, proto, svc, notify, write) {
    const out = await svc.getCharacteristic(write);
    const stop = await this.listen(svc, notify, v => {
      const d = proto.push(bytesOf(v)); if (d) this.emit(d, label, v); else this.raw(label, v);
    });
    const send = async b => out.properties?.writeWithoutResponse ? out.writeValueWithoutResponse(b) : out.writeValue(b);
    for (const b of proto.start()) { if (this.run !== run) return false; await send(b); await wait(this.t.poll * .8); }
    let busy = false;
    const timer = setInterval(async () => {
      if (busy) return; busy = true;
      try { await send(proto.poll()); } catch { /* la perte de connexion est traitée ailleurs */ }
      busy = false;
    }, this.t.poll);
    await wait(this.t.probe);
    if (proto.seen && this.run === run && !this.closed) { this.timer = timer; return true; }
    clearInterval(timer); await stop(); return false;
  }
  async listen(svc, uuid, fn) {
    const c = await svc.getCharacteristic(uuid), h = e => { try { fn(e.target.value); } catch (x) { this.note(`Trame illisible : ${x.message}`); } };
    c.addEventListener('characteristicvaluechanged', h);
    await c.startNotifications();
    return async () => { c.removeEventListener('characteristicvaluechanged', h); await c.stopNotifications?.().catch(() => {}); };
  }
  raw(label, v) { this.frames = (this.frames || 0) + 1; if (this.frames < 60 || this.frames % 60 === 0) this.note(`${label} < ${hex(bytesOf(v))}`); }
  emit(d, label, v) {
    this.raw(label, v);
    if (!Object.keys(d).length) return;
    if (label !== 'Cardio') { if (!this.got++) this.note(`Données reçues en ${label}`); this.protocol = label; this.onState('live'); }
    this.onData(d);
  }
  async lost() {
    clearInterval(this.timer); this.run = null;
    if (this.closed) return;
    this.note('Connexion perdue');
    if (this.retrying) return; this.retrying = true;
    for (let i = 0; i < 30 && !this.closed; i++) {
      this.onState('lost'); await wait(this.t.retry);
      if (this.closed) break;
      try { await this.open(); this.retrying = false; return; } catch (e) { this.note(`Reconnexion : ${e.message}`); }
    }
    this.retrying = false; if (!this.closed) this.onState('off');
  }
  close() { this.closed = true; this.run = null; clearInterval(this.timer); if (this.device?.gatt.connected) this.device.gatt.disconnect(); this.onState('off'); }
}

// Ceinture cardio Bluetooth, en plus du vélo.
export async function connectHeart(onHeart, bluetooth = navigator.bluetooth) {
  const d = await bluetooth.requestDevice({ filters: [{ services: [UUID.heart] }] });
  const open = async () => {
    const c = await (await (await d.gatt.connect()).getPrimaryService(UUID.heart)).getCharacteristic(UUID.heartData);
    c.addEventListener('characteristicvaluechanged', e => { const h = parseHeart(e.target.value).heart; if (h) onHeart(h); });
    await c.startNotifications();
  };
  d.addEventListener('gattserverdisconnected', async () => { for (let i = 0; i < 20; i++) { await wait(3000); try { return await open(); } catch { /* on réessaie */ } } });
  await open();
  return d.name || 'Ceinture cardio';
}

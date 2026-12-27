// Copie en ligne chiffrée. Un seul secret (la clé) donne le jeton d'accès et la clé de chiffrement ; il ne quitte jamais l'appareil.
export const SERVER = globalThis.location?.hostname === 'localhost' ? 'http://localhost:4391/api/copie' : 'https://velo-copie.vercel.app/api/copie';
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export const readKey = s => /(?:^|copie-)([\w-]{43})\s*$/.exec(String(s).trim())?.[1] || null;
export const newKey = () => b64(crypto.getRandomValues(new Uint8Array(32)));
const pipe = async (data, stream) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());

export class Vault {
  constructor(key, { url = SERVER, fetch: f = (...a) => fetch(...a) } = {}) { this.key = key; this.url = url; this.fetch = f; }
  async open() {
    const base = await crypto.subtle.importKey('raw', unb64(this.key), 'HKDF', false, ['deriveBits', 'deriveKey']), p = info => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode(info) });
    this.token = b64(new Uint8Array(await crypto.subtle.deriveBits(p('mon-velo jeton'), base, 256)));
    this.aes = await crypto.subtle.deriveKey(p('mon-velo contenu'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return this;
  }
  async print() { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(this.token)))].map(b => b.toString(16).padStart(2, '0')).join(''); }
  async seal(name, value) {
    const iv = crypto.getRandomValues(new Uint8Array(12)), z = await pipe(enc.encode(JSON.stringify(value)), new CompressionStream('gzip'));
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(name) }, this.aes, z)), out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return out;
  }
  async unseal(name, u) { return JSON.parse(dec.decode(await pipe(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12), additionalData: enc.encode(name) }, this.aes, u.slice(12)), new DecompressionStream('gzip')))); }
  async call(method, name, body) {
    const r = await this.fetch(this.url + (name ? `?nom=${name}` : ''), { method, body, headers: { Authorization: `Bearer ${this.token}`, ...(body ? { 'Content-Type': 'application/octet-stream' } : {}) }, signal: AbortSignal.timeout(30000) });
    if (r.status === 404 && name) return null;
    if (!r.ok) throw Object.assign(new Error(`serveur ${r.status}`), { status: r.status });
    return r;
  }
  async names() { return (await (await this.call('GET')).json()).noms; }
  async read(name) { const r = await this.call('GET', name); return r && this.unseal(name, new Uint8Array(await r.arrayBuffer())); }
  async write(name, value) { await this.call('PUT', name, await this.seal(name, value)); }
}
// Fusion dans les deux sens : rien n'est jamais écrasé, les suppressions voulues sont retenues dans « meta ».
export async function sync(vault, local) {
  const names = new Set(await vault.names()), remote = names.has('meta') ? await vault.read('meta') : null;
  const deleted = new Set([...(local.deleted || []), ...(remote?.deleted || [])].filter(id => !local.restored?.includes(id))), mine = new Set(local.rides.map(r => r.id));
  const up = local.rides.filter(r => !deleted.has(r.id) && !names.has(`r-${r.id}`)), down = [...names].filter(n => n !== 'meta').map(n => +n.slice(2)).filter(id => !mine.has(id) && !deleted.has(id));
  const each = async (list, fn) => { const q = [...list]; await Promise.all(Array.from({ length: 4 }, async () => { while (q.length) await fn(q.shift()); })); };
  const got = [];
  await each(up, ({ sum, ...r }) => vault.write(`r-${r.id}`, r));
  await each(down, async id => { const r = await vault.read(`r-${id}`); if (r) got.push(r); });
  const theirs = remote?.profile, profile = theirs && (local.first || (theirs.at || 0) > (local.profile.at || 0)) ? theirs : local.profile, feels = Object.fromEntries(Object.entries({ ...remote?.feels, ...local.feels }).sort(([a], [b]) => a - b)), meta = { profile, deleted: [...deleted].sort(), feels };
  if (JSON.stringify(meta) !== JSON.stringify(remote)) await vault.write('meta', meta);
  return { sent: up.length, got, deleted: meta.deleted, feels, profile: profile === theirs ? theirs : null, total: new Set([...mine, ...got.map(r => r.id)]).size - [...mine].filter(id => deleted.has(id)).length };
}

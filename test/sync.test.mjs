import test from 'node:test'; import assert from 'node:assert/strict';
import { Vault, sync, newKey, readKey } from '../js/sync.js';
import { makeHandler } from '../serveur/lib/handler.js';
const O = 'https://porenes.github.io';
async function setup() {
  const mem = new Map(), key = newKey(), v = await new Vault(key).open(); let down = false;
  const store = { list: async p => [...mem.keys()].filter(k => k.startsWith(p)), get: async k => mem.get(k), put: async (k, b, over) => { if (over || !mem.has(k)) mem.set(k, b); } };
  const h = makeHandler({ store, vaults: await v.print(), origins: [O] });
  const opt = { url: 'https://x.test/api/copie', fetch: async (u, o) => { if (down) throw new TypeError('réseau'); return h(new Request(u, { ...o, headers: { ...o.headers, origin: O } })); } };
  return { mem, h, key, opt, dev: () => new Vault(key, opt).open(), cut: b => down = b };
}
const R = i => ({ id: 1798381661000 + i, start: 1798381661000 + i, workout: 'tempo', feel: 2, ftp: 130, samples: Array.from({ length: 2400 }, (_, t) => [t, 90 + t % 40, 80, 25.1, 120]), sum: { load: 3 } });
const L = (rides, o = {}) => ({ rides, deleted: [], profile: { ftp: 130, at: 5 }, ...o });
test('Tout remonte, puis revient intact sur un appareil neuf', async () => {
  const s = await setup(), rs = [R(1), R(2), R(3)]; const a = await sync(await s.dev(), L(rs)); assert.equal(a.sent, 3); assert.equal(a.total, 3);
  const b = await sync(await s.dev(), L([], { profile: { ftp: 110 } })); assert.deepEqual(b.got.sort((x, y) => x.id - y.id), rs.map(({ sum, ...r }) => r)); assert.equal(b.profile.ftp, 130);
  assert.equal((await sync(await s.dev(), L(rs))).sent, 0);
  for (const v of s.mem.values()) { assert.ok(!Buffer.from(v).toString('latin1').includes('samples')); assert.ok(v.length < 40000); }
});
test('Deux appareils se complètent et les suppressions sont respectées', async () => {
  const s = await setup(); await sync(await s.dev(), L([R(1)])); const b = await sync(await s.dev(), L([R(2)])); assert.deepEqual(b.got.map(r => r.id), [R(1).id]);
  await sync(await s.dev(), L([R(2)], { deleted: [R(1).id] })); const c = await sync(await s.dev(), L([R(1), R(2)])); assert.deepEqual(c.deleted, [R(1).id]); assert.equal(c.total, 1); assert.equal(c.got.length, 0);
});
test('Réseau coupé : erreur, puis tout repart au prochain essai', async () => { const s = await setup(), v = await s.dev(); s.cut(true); await assert.rejects(sync(v, L([R(1)]))); s.cut(false); assert.equal((await sync(v, L([R(1)]))).sent, 1); });
test('Accès refusé sans la bonne clé, contenu falsifié détecté', async () => {
  const s = await setup(), bad = await new Vault(newKey(), s.opt).open(); await assert.rejects(bad.names(), { status: 401 });
  const v = await s.dev(); await v.write('r-1798381661001', { a: 1 }); const k = [...s.mem.keys()][0], x = Buffer.from(s.mem.get(k)); x[20] ^= 1; s.mem.set(k, x); await assert.rejects(v.read('r-1798381661001'));
  await assert.rejects(v.call('GET', '../autre'), { status: 400 }); await assert.rejects(v.call('PUT', 'meta', new Uint8Array(2e6)), { status: 413 });
  assert.equal((await s.h(new Request('https://x.test/api/copie'))).status, 401);
  assert.equal((await s.h(new Request('https://x.test/api/copie', { method: 'OPTIONS', headers: { origin: 'https://mechant.test' } }))).headers.get('access-control-allow-origin'), null);
});
test('Une séance déjà sauvegardée ne peut pas être remplacée', async () => { const s = await setup(), v = await s.dev(); await v.write('r-1798381661001', { a: 1 }); await v.write('r-1798381661001', { a: 2 }); assert.deepEqual(await v.read('r-1798381661001'), { a: 1 }); });
test('Lecture de la clé', () => { const k = newKey(); assert.equal(k.length, 43); assert.equal(readKey(`https://porenes.github.io/velo-moovyoo/#copie-${k}`), k); assert.equal(readKey(` ${k} `), k); assert.equal(readKey('bonjour'), null); });
test('Une séance supprimée puis restaurée depuis un fichier est gardée', async () => { const s = await setup(); await sync(await s.dev(), L([], { deleted: [R(1).id] })); const a = await sync(await s.dev(), L([R(1)], { deleted: [R(1).id], restored: [R(1).id] })); assert.deepEqual(a.deleted, []); assert.equal(a.total, 1); });
test('Un appareil neuf reprend le profil, même plus ancien', async () => { const s = await setup(); await sync(await s.dev(), L([], { first: true, profile: { ftp: 140 } })); const a = await sync(await s.dev(), L([], { first: true, profile: { ftp: 110, at: 99 } })); assert.equal(a.profile.ftp, 140); const b = await sync(await s.dev(), L([], { profile: { ftp: 150, at: 100 } })); assert.equal(b.profile, null); assert.equal((await (await s.dev()).read('meta')).profile.ftp, 150); });
test('Le ressenti donné après la copie arrive sur les autres appareils', async () => { const s = await setup(), v = await s.dev(); await sync(v, L([R(1)])); await sync(v, L([R(1)], { feels: { [R(1).id]: 4 } })); const a = await sync(await s.dev(), L([], { first: true })); assert.equal(a.feels[R(1).id], 4); assert.equal(a.got.length, 1); });

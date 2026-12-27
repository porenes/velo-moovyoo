import { createHash, timingSafeEqual } from 'node:crypto';
// Coffre de sauvegarde. Le contenu arrive déjà chiffré par l'appli : le serveur ne peut pas le lire.
// Accès : jeton secret dont l'empreinte SHA-256 figure dans la variable COFFRES. Une séance écrite n'est jamais modifiée ni effacée.
const NAME = /^(r-\d{12,14}|meta)$/, MAX = 1_500_000;
export function makeHandler({ store, vaults, origins }) {
  const allowed = vaults.split(',').map(s => s.trim()).filter(s => /^[0-9a-f]{64}$/.test(s)).map(s => Buffer.from(s, 'hex'));
  return async req => {
    const origin = req.headers.get('origin'), h = { 'Cache-Control': 'no-store', Vary: 'Origin' };
    if (origin && origins.includes(origin)) Object.assign(h, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS', 'Access-Control-Max-Age': '86400' });
    const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...h, 'Content-Type': 'application/json' } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const token = /^Bearer ([\w-]{43})$/.exec(req.headers.get('authorization') || '')?.[1], print = token && createHash('sha256').update(token).digest();
    if (!print || !allowed.some(a => timingSafeEqual(a, print))) return json(401, { erreur: 'accès refusé' });
    const dir = `${print.toString('hex')}/`, name = new URL(req.url).searchParams.get('nom');
    try {
      if (req.method === 'GET' && name === null) return json(200, { noms: (await store.list(dir)).map(p => p.slice(dir.length)) });
      if (!NAME.test(name || '')) return json(400, { erreur: 'nom invalide' });
      if (req.method === 'GET') {
        const body = await store.get(dir + name);
        return body ? new Response(body, { headers: { ...h, 'Content-Type': 'application/octet-stream' } }) : json(404, { erreur: 'absent' });
      }
      if (req.method === 'PUT') {
        if (+req.headers.get('content-length') > MAX) return json(413, { erreur: 'trop gros' });
        const body = Buffer.from(await req.arrayBuffer());
        if (body.length < 29 || body.length > MAX) return json(413, { erreur: 'taille invalide' });
        await store.put(dir + name, body, name === 'meta');
        return json(200, { ok: true });
      }
      return json(405, { erreur: 'méthode' });
    } catch (e) { console.error(e?.name, e?.message); return json(502, { erreur: 'stockage indisponible' }); }
  };
}

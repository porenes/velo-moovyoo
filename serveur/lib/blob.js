import { put, get, list } from '@vercel/blob';
export const blobStore = {
  async list(prefix) { const out = []; let cursor; do { const r = await list({ prefix, cursor, limit: 1000 }); out.push(...r.blobs.map(b => b.pathname)); cursor = r.hasMore ? r.cursor : null; } while (cursor); return out; },
  async get(path) { const r = await get(path, { access: 'private', useCache: false }); return r?.statusCode === 200 ? r.stream : null; },
  async put(path, body, overwrite) {
    try { await put(path, body, { access: 'private', addRandomSuffix: false, allowOverwrite: overwrite, contentType: 'application/octet-stream', cacheControlMaxAge: 60 }); }
    catch (e) { if (overwrite || !/already exists/i.test(e.message)) throw e; } // déjà sauvegardée : rien à refaire
  },
};

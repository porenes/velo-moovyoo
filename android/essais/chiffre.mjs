// OUTILS=dossier node android/essais/chiffre.mjs : l'appli et le site doivent lire les copies l'un de l'autre
import { execFileSync as x } from 'node:child_process'; import { mkdtempSync, readdirSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { Vault, newKey } from '../../js/sync.js';
const o = process.env.OUTILS, ici = new URL('..', import.meta.url).pathname, d = mkdtempSync(join(tmpdir(), 'velo-')), cp = [d, ...readdirSync(o).filter(f => f.startsWith('android-all')).map(f => join(o, f)), join(o, 'conscrypt/classes.jar')].join(':');
x('javac', ['-nowarn', '--release', '8', '-encoding', 'UTF-8', '-cp', cp, '-sourcepath', join(ici, 'src'), '-d', d, join(ici, 'essais/Chiffre.java')], { stdio: ['ignore', 'ignore', 'pipe'] });
const cle = newKey(), v = await new Vault(cle).open(), u = s => new Uint8Array(Buffer.from(s, 'base64url')), java = (...a) => x('java', ['-cp', cp.split(':').filter(p => !p.includes('android-all')).concat(cp.split(':').filter(p => p.includes('android-all'))).join(':'), 'fr.monvelo.Chiffre', '--', ...a].filter(p => p !== '--')).toString().trim();
const [jeton, scelle] = java(cle).split(' '); console.log('même jeton :', jeton === v.token ? 'ok' : 'ÉCHEC'); console.log('appli vers site :', await v.unseal('r-12', u(scelle)) === undefined ? 'ÉCHEC' : 'ok');
const long = { t: 'é'.repeat(50000), n: Array.from({ length: 3000 }, (_, i) => i * 7) }; console.log(java(cle, Buffer.from(await v.seal('meta', long)).toString('base64url'), JSON.stringify(long)));

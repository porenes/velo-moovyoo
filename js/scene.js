// Route animée pendant la séance : une perspective simple dessinée sur un canvas, sans image ni dépendance.
// Elle avance à la vitesse du vélo, s'arrête avec lui et monte quand l'effort demandé est dur.
const T = {
  foret: { name: 'Forêt', sky: ['#7fb7d6', '#dcebd9'], far: ['#7fa58a', '#5b8767'], ground: ['#4f8a4a', '#478043'], road: ['#5b5f60', '#626667'], hills: 14, side: [['pine', .55], ['tree', .3], ['bush', .15]], dense: .8, animal: 'deer' },
  montagne: { name: 'Montagne', sky: ['#5c9fd6', '#d5e8f3'], far: ['#8fa3b8', '#6f8a72'], ground: ['#7fae5c', '#77a655'], road: ['#686b6e', '#707376'], hills: 90, snow: 1, side: [['pine', .4], ['rock', .3], ['chalet', .1], ['bush', .2]], dense: .42, animal: 'cow' },
  desert: { name: 'Désert', sky: ['#e8a45c', '#fbe3b4'], far: ['#c9784a', '#d9945c'], ground: ['#e2b878', '#dbb070'], road: ['#77706a', '#7e7771'], hills: 34, mesa: 1, sun: '#fff3cf', side: [['cactus', .5], ['rock', .4], ['bush', .1]], dense: .34, animal: 'camel' },
  mer: { name: 'Bord de mer', sky: ['#3f9be0', '#cfeefb'], far: ['#7fb0a0', '#6aa38f'], ground: ['#ecd9a6', '#e6d29c'], road: ['#6b7074', '#73787c'], hills: 12, sea: ['#2b8fc0', '#3199ca'], sun: '#fffbe0', side: [['palm', .6], ['bush', .3], ['parasol', .1]], dense: .4 },
  provence: { name: 'Provence', sky: ['#6fb4e6', '#f7e9cf'], far: ['#a9a4c4', '#8b9a72'], ground: ['#b9a65e', '#b19e57'], road: ['#7a746c', '#827c74'], hills: 26, rows: '#7a57b5', sun: '#fff3cf', side: [['cypress', .4], ['lavender', .35], ['sunflower', .2], ['house', .05]], dense: .7 },
  neige: { name: 'Neige', sky: ['#9dbbd3', '#eef4f8'], far: ['#b7c6d4', '#c9d6e0'], ground: ['#f4f8fb', '#e9f0f5'], road: ['#8c959c', '#949da4'], hills: 60, snow: 1, flakes: 1, side: [['snowpine', .75], ['chalet', .08], ['snowman', .05], ['rock', .12]], dense: .6 },
  ville: { name: 'Ville la nuit', sky: ['#0b1230', '#3c3566'], far: ['#1b2144', '#252b52'], ground: ['#2a2f3d', '#272c39'], road: ['#3a3e48', '#40444e'], hills: 40, city: 1, stars: 1, moon: '#f6eec8', side: [['building', .6], ['lamp', .4]], dense: .85 },
  lune: { name: 'Lune', sky: ['#04050c', '#12131f'], far: ['#6d6f76', '#85878e'], ground: ['#a3a5ab', '#9a9ca2'], road: ['#75777e', '#7c7e85'], hills: 24, stars: 1, earth: 1, side: [['rock', .7], ['crater', .27], ['rocket', .03]], dense: .4 },
};
export const SCENES = Object.entries(T).map(([id, t]) => [id, t.name]);
export const NAMES = Object.fromEntries(SCENES);
const KEYS = Object.keys(T), LEG = 300; // en voyage, un paysage dure cinq minutes de séance
export const sceneAt = (choice, secs) => T[choice] ? choice : KEYS[Math.floor(secs / LEG) % KEYS.length];
const rnd = n => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return ((x ^ x >>> 16) >>> 0) / 4294967296; };

// Chaque élément est dessiné posé au point 0,0, en mètres.
const tri = (c, w, y, h) => { c.beginPath(); c.moveTo(-w, -y); c.lineTo(w, -y); c.lineTo(0, -y - h); c.fill(); };
const disc = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const box = (c, col, x, y, w, h) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
const beast = (c, col, spots, hump) => { box(c, col, -1.1, -1.6, 2.2, .9); for (const x of [-1, -.6, .5, .9]) box(c, col, x, -.8, .18, .8); box(c, col, 1, -2.2, .3, .9); box(c, col, 1.05, -2.3, .7, .42); if (spots) { box(c, spots, -.7, -1.5, .6, .4); box(c, spots, .3, -1.25, .5, .4); } if (hump) { c.fillStyle = col; disc(c, -.4, -1.7, .42); disc(c, .45, -1.7, .42); } };
const D = {
  pine(c, r) { box(c, '#5a4030', -.25, -1.6, .5, 1.6); c.fillStyle = r < .5 ? '#235c38' : '#2d6b41'; tri(c, 2.3, 1.2, 3.4); tri(c, 1.8, 3, 3); tri(c, 1.2, 4.9, 2.8); },
  snowpine(c, r) { D.pine(c, r); c.fillStyle = '#f7fbfe'; tri(c, 1.25, 3.4, 1.4); tri(c, 1, 5, 1.2); tri(c, .75, 6.3, 1.5); },
  tree(c, r) { box(c, '#6b4a33', -.3, -3, .6, 3); c.fillStyle = r < .5 ? '#4c8c3f' : '#6a9c3c'; disc(c, 0, -5, 2.2); disc(c, -1.4, -4, 1.5); disc(c, 1.4, -4, 1.5); },
  cypress(c) { c.fillStyle = '#2f5a3a'; c.beginPath(); c.ellipse(0, -4, .9, 4, 0, 0, 7); c.fill(); },
  palm(c, r) { c.strokeStyle = '#8a6a45'; c.lineWidth = .4; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(.2, -3, r - .5, -6); c.stroke(); c.strokeStyle = '#2f8a4c'; c.lineWidth = .45; for (const [x, y] of [[-2.6, -5.2], [2.6, -5.2], [-2, -7.2], [2, -7.2], [-.8, -4.2], [1, -4.2]]) { c.beginPath(); c.moveTo(r - .5, -6); c.quadraticCurveTo((r - .5 + x) / 2, -7.4, x + r - .5, y); c.stroke(); } },
  bush(c, r) { c.fillStyle = r < .5 ? '#4f8a3f' : '#6f9a4a'; disc(c, 0, -.5, .8); disc(c, .8, -.4, .6); disc(c, -.7, -.35, .55); },
  rock(c, r) { c.fillStyle = r < .5 ? '#8d8a86' : '#7b7975'; c.beginPath(); c.moveTo(-1.3, 0); c.lineTo(-.9, -1); c.lineTo(.1, -1.5 - r); c.lineTo(1, -.8); c.lineTo(1.4, 0); c.fill(); },
  cactus(c) { c.strokeStyle = '#3f7d4a'; c.lineCap = 'round'; c.lineWidth = .7; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -4.4); c.moveTo(0, -1.8); c.lineTo(-1.3, -1.8); c.lineTo(-1.3, -3.2); c.moveTo(0, -2.4); c.lineTo(1.3, -2.4); c.lineTo(1.3, -3.7); c.stroke(); c.lineCap = 'butt'; },
  lavender(c) { box(c, '#6f8a55', -2, -.4, 4, .4); c.fillStyle = '#7d58ba'; for (let i = -2; i <= 2; i++) disc(c, i * .8, -.75, .5); },
  sunflower(c) { for (const x of [-.9, 0, .9]) { box(c, '#4c7a35', x - .06, -1.8, .12, 1.8); c.fillStyle = '#f5bd1f'; disc(c, x, -2, .45); c.fillStyle = '#5b3a1a'; disc(c, x, -2, .2); } },
  parasol(c) { box(c, '#f2f2ee', -.06, -2.4, .12, 2.4); c.fillStyle = '#d8323a'; c.beginPath(); c.arc(0, -2.2, 1.6, Math.PI, 0); c.fill(); },
  house(c) { box(c, '#ead7ae', -3, -3, 6, 3); c.fillStyle = '#b8593c'; tri(c, 3.5, 3, 1.6); box(c, '#5f7fa6', -1.8, -2.1, 1, 1.1); box(c, '#6b4a33', .6, -2, 1, 2); },
  chalet(c) { box(c, '#8a5a38', -2.6, -2.6, 5.2, 2.6); c.fillStyle = '#f4f6f8'; tri(c, 3.4, 2.6, 2.1); box(c, '#ffd97a', -1.6, -1.9, .9, .9); box(c, '#ffd97a', .7, -1.9, .9, .9); },
  snowman(c) { c.fillStyle = '#fff'; c.strokeStyle = '#a9bac7'; c.lineWidth = .06; for (const [y, r] of [[-.8, .8], [-2, .58], [-2.9, .4]]) { disc(c, 0, y, r); c.stroke(); } box(c, '#22282c', -.35, -3.75, .7, .55); box(c, '#f08a24', 0, -2.95, .5, .12); },
  building(c, r) { const h = 9 + r * 16; box(c, r < .5 ? '#1c2242' : '#232a4e', -4, -h, 8, h); c.fillStyle = '#ffd778'; for (let y = 1.4; y < h - 1; y += 2) for (let x = 0; x < 4; x++) if (rnd(Math.round(r * 9999) + x * 31 + Math.round(y * 7)) > .5) c.fillRect(-3.3 + x * 1.8, -h + y, .9, 1); },
  lamp(c) { box(c, '#59607a', -.09, -5, .18, 5); box(c, '#59607a', -.09, -5, 1.2, .15); c.fillStyle = '#ffe9a855'; disc(c, 1.1, -4.8, 1.1); c.fillStyle = '#ffe9a8'; disc(c, 1.1, -4.8, .3); },
  crater(c) { c.fillStyle = '#7e8087'; c.beginPath(); c.ellipse(0, 0, 2.6, .5, 0, 0, 7); c.fill(); c.fillStyle = '#5d5f66'; c.beginPath(); c.ellipse(0, .06, 2, .34, 0, 0, 7); c.fill(); },
  rocket(c) { box(c, '#eceef2', -.8, -6, 1.6, 5); c.fillStyle = '#d8323a'; tri(c, .8, 6, 1.8); tri(c, 1.8, .4, 2.2); c.fillStyle = '#4d86c9'; disc(c, 0, -4.4, .42); },
  deer(c) { beast(c, '#9a6438'); c.strokeStyle = '#6b4526'; c.lineWidth = .1; c.beginPath(); c.moveTo(1.2, -2.2); c.lineTo(1, -3.1); c.moveTo(1.1, -2.7); c.lineTo(1.5, -3); c.stroke(); },
  cow(c) { beast(c, '#f6f3ec', '#3a2f2a'); }, camel(c) { beast(c, '#c08a4e', null, 1); },
};

export class Scene {
  // state() donne { speed en m/s, secs, level de 0 à 1,2, choice }
  constructor(canvas, state, onScene = () => {}) {
    Object.assign(this, { canvas, state, onScene, pos: 0, v: 0, grade: 0, last: 0, slow: 0, max: 1.5, still: matchMedia('(prefers-reduced-motion:reduce)').matches });
    this.c = canvas.getContext('2d'); this.ro = new ResizeObserver(() => { this.fit(); this.draw(); }); this.ro.observe(canvas);
    const step = t => { this.id = requestAnimationFrame(step); if (document.hidden || t - this.last < 30) return; const dt = Math.min(.1, (t - this.last) / 1000); this.last = t; this.tick(dt); }; this.id = requestAnimationFrame(step);
  }
  stop() { cancelAnimationFrame(this.id); this.ro.disconnect(); }
  fit() { const d = Math.min(this.max, devicePixelRatio || 1); this.W = this.canvas.clientWidth; this.H = this.canvas.clientHeight; this.canvas.width = Math.round(this.W * d); this.canvas.height = Math.round(this.H * d); this.d = d; }
  tick(dt) {
    const s = this.state(), key = sceneAt(s.choice, s.secs);
    if (key !== this.key) { this.old = this.key && !this.still ? this.key : null; this.mix = 0; this.key = key; this.onScene(T[key].name); this.dirty = true; }
    this.v += (s.speed - this.v) * Math.min(1, dt * 1.5); if (this.v < .05 && !s.speed) this.v = 0;
    const g = Math.max(-.4, Math.min(1, ((s.level ?? .6) - .6) * 1.8)); this.grade += (g - this.grade) * Math.min(1, dt * .5);
    if (this.still) { if (this.dirty) { this.dirty = false; this.draw(); } return; }
    if (this.old) { this.mix += dt / 1.5; if (this.mix >= 1) this.old = null; }
    this.pos += this.v * dt; this.time = (this.time || 0) + dt;
    const t0 = performance.now(); this.draw(); const ms = performance.now() - t0; this.slow = this.slow * .95 + ms * .05;
    if (this.slow > 14 && this.max > .75) { this.max = .75; this.slow = 0; this.fit(); } // vieux téléphone : moins de détails
  }
  draw() { if (!this.W || !this.H || !this.key) return; const c = this.c; c.setTransform(this.d, 0, 0, this.d, 0, 0); if (this.old) { this.paint(T[this.old]); c.globalAlpha = this.mix; } this.paint(T[this.key], this.old ? this.mix : 1); c.globalAlpha = 1; }
  paint(t, A = 1) {
    const { c, W, H, pos } = this, near = 5, hy = H * (.46 - this.grade * .1), F = (H - hy) * 2.6, tm = this.time || 0;
    const C = s => 24 * Math.sin(s / 75) + 9 * Math.sin(s / 31), dC = s => 24 / 75 * Math.cos(s / 75) + 9 / 31 * Math.cos(s / 31), h0 = dC(pos), c0 = C(pos);
    const X = m => W / 2 + (C(pos + m) - c0 - h0 * m) * F / m, Y = m => hy + (H - hy) * near / m, turn = h0 * W * .5;
    const sky = c.createLinearGradient(0, 0, 0, hy); sky.addColorStop(0, t.sky[0]); sky.addColorStop(1, t.sky[1]); c.fillStyle = sky; c.fillRect(0, 0, W, hy + 1);
    if (t.stars) { c.fillStyle = '#fff'; for (let i = 0; i < 60; i++) c.fillRect((rnd(i) * W * 1.4 - turn + W * 3) % (W * 1.4), rnd(i + 99) * hy, 1.4, 1.4); }
    if (t.sun || t.moon) { c.fillStyle = t.sun || t.moon; disc(c, W * .76 - turn, hy * .36, Math.min(W, H) * .07); }
    if (t.earth) { const r = Math.min(W, H) * .11, x = W * .24 - turn, y = hy * .4; c.fillStyle = '#3f86d8'; disc(c, x, y, r); c.fillStyle = '#6fbf73'; disc(c, x - r * .3, y - r * .2, r * .38); disc(c, x + r * .35, y + r * .3, r * .3); }
    if (!t.stars) { c.fillStyle = '#ffffffb0'; for (let i = 0; i < 4; i++) { const w = W * (.1 + rnd(i + 5) * .1), x = ((rnd(i) * W * 1.6 + tm * 3 - turn) % (W * 1.6) + W * 1.6) % (W * 1.6) - W * .3, y = hy * (.15 + rnd(i + 7) * .4); c.beginPath(); c.ellipse(x, y, w, w * .16, 0, 0, 7); c.ellipse(x + w * .3, y - w * .1, w * .5, w * .16, 0, 0, 7); c.fill(); } }
    for (let l = 0; l < 2; l++) { // reliefs lointains
      const amp = Math.min(t.hills * H / 260, hy * .7) * (l ? .5 : 1), off = turn * (1 + l * .4) + l * 400 + pos * .03 * (l + 1);
      if (t.city) { c.fillStyle = t.far[l]; const bw = 26; for (let i = Math.floor(off / bw) - 1; i * bw - off < W; i++) { const h = amp * (.4 + rnd(i + l * 500) * .9); c.fillRect(i * bw - off, hy - h, bw + 1, h + 1); } continue; }
      const e = x => { const u = (x + off) / 90; if (t.mesa) return amp * (Math.sin(u) + Math.sin(u * .43 + 2) > .5 ? 1 : .22); return amp * (t.hills > 50 && !l ? .35 + .65 * Math.abs(Math.sin(u * .9) * .6 + Math.sin(u * 2.1 + 1) * .4) : .55 + .3 * Math.sin(u) + .15 * Math.sin(u * 2.3)); };
      const line = (base, k) => { c.beginPath(); c.moveTo(0, base); for (let x = 0; x <= W + 6; x += 6) c.lineTo(x, hy - e(x) * k); c.lineTo(W + 6, base); c.fill(); };
      c.fillStyle = t.far[l]; line(hy + 1, 1);
      if (t.snow && !l) { c.save(); c.beginPath(); c.rect(0, 0, W, hy - amp * .62); c.clip(); c.fillStyle = '#ffffffd9'; line(hy, 1); c.restore(); }
    }
    const B = 5, first = Math.floor(pos / B), N = 34, road = 2.3;
    c.fillStyle = t.ground[0]; c.fillRect(0, hy, W, H - hy); if (t.sea) { c.fillStyle = t.sea[0]; c.fillRect(0, hy, Math.max(0, X(N * B)), Y(near) - hy); }
    const quad = (a, b, l, r, col) => { const ya = Y(a), yb = Y(b), xa = X(a), xb = X(b), fa = F / a, fb = F / b; c.fillStyle = col; c.beginPath(); c.moveTo(xa + l * fa, ya + .5); c.lineTo(xa + r * fa, ya + .5); c.lineTo(xb + r * fb, yb); c.lineTo(xb + l * fb, yb); c.fill(); };
    for (let i = N; i >= 0; i--) {
      const k = first + i, a = Math.max(near * .95, k * B - pos), b = (k + 1) * B - pos, odd = k & 1; if (b <= a) continue;
      const ya = Y(a), yb = Y(b); c.fillStyle = t.ground[odd]; c.fillRect(0, yb, W, ya - yb + 1);
      if (t.sea) quad(a, b, -900, -4.6, t.sea[Math.floor(k + tm * 1.5) & 1]);
      if (t.rows) for (const x of [-20, -15, -10, 10, 15, 20]) quad(a, b, x - .9, x + .9, t.rows);
      quad(a, b, -road - .35, road + .35, odd ? '#f2f2ec' : t.road[0]); quad(a, b, -road, road, t.road[odd]); if (odd) quad(a, b, -.09, .09, '#f7f5e8');
    }
    for (let i = N; i >= 0; i--) for (const side of [-1, 1]) {
      const k = first + i, n = k * 2 + (side > 0 ? 1 : 0), m = k * B - pos + rnd(n + 11) * B; if (m < near * 1.1 || rnd(n) > t.dense) continue;
      let q = rnd(n + 77), what = t.side.at(-1)[0]; for (const [w, p] of t.side) { if (q < p) { what = w; break; } q -= p; }
      if (t.animal && rnd(n + 303) < .05) what = t.animal;
      const wide = { building: 9, house: 9, chalet: 8 }[what] || 4.4; if (t.sea && side < 0) continue;
      const x = X(m) + side * (wide + rnd(n + 23) * 15) * F / m, s = F / m; if (x < -9 * s || x > W + 9 * s) continue;
      c.save(); c.globalAlpha = A * Math.min(1, (N * B - m) / 40); c.translate(x, Y(m)); c.scale(s * (side < 0 && t.animal === what ? -1 : 1), s); D[what](c, rnd(n + 41)); c.restore();
    }
    if (t.flakes) { c.fillStyle = '#ffffffd0'; for (let i = 0; i < 50; i++) { const z = .5 + rnd(i + 3); disc(c, ((rnd(i) * W + Math.sin(tm + i) * 12 - turn) % W + W) % W, (rnd(i + 60) * H + tm * 34 * z) % H, 1.6 * z); } }
  }
}

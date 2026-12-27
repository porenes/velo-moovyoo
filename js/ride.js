import { speedFromWatts } from './metrics.js';
import { stepAt } from './workouts.js';
// Enregistre une séance, une mesure par seconde de pédalage. La pause est automatique.
export class Ride {
  constructor(workout, start = Date.now()) { this.workout = workout; this.start = start; this.samples = []; this.live = {}; this.idle = 0; this.last = 0; this.km = 0; this.kj = 0; }
  static restore(d, workout) { const r = new Ride(workout, d.start); r.samples = d.samples; for (const s of r.samples) { r.km += (s[3] || 0) / 3600; r.kj += (s[1] || 0) / 1000; } return r; }
  data(d, now = Date.now()) { Object.assign(this.live, d); if (Object.keys(d).some(k => k !== 'heart')) this.last = now; if (d.heart) this.lastHeart = now; }
  get secs() { return this.samples.length; }
  get step() { return this.workout ? stepAt(this.workout, this.secs) : null; }
  get finished() { return !!this.workout && this.secs >= this.workout.secs; }
  get speed() { const l = this.live; return l.speed ?? (l.watts != null ? speedFromWatts(l.watts) : (l.cadence || 0) * .37); }
  // n : secondes écoulées depuis le dernier appel
  tick(n = 1, now = Date.now(), at = (now - this.start) / 1000) {
    const l = this.live, fresh = now - this.last < 5000;
    const turning = fresh && (l.cadence != null ? l.cadence > 0 : (l.watts || 0) > 0 || (l.speed || 0) > 0);
    this.idle = turning ? 0 : this.idle + (n > 1800 ? n : Math.min(n, 70)); // une courte mise en veille ne doit pas clore la séance
    this.stale = !fresh;
    if (now - (this.lastHeart || 0) > 15000) delete l.heart;
    this.moving = turning || (fresh && this.idle <= 2 && this.secs > 0);
    if (!this.moving) return false;
    for (let i = 0; i < Math.min(n, 5); i++) {
      const v = this.speed; this.km += v / 3600; this.kj += (l.watts || 0) / 1000;
      this.samples.push([Math.round(at) - n + 1 + i, l.watts == null ? null : Math.round(l.watts), l.cadence == null ? null : Math.round(l.cadence), Math.round(v * 10) / 10, l.heart || null]);
    }
    return true;
  }
}

package fr.monvelo;
import android.os.Handler; import java.util.*;
/** Vélo simulé et séances inventées, dans une base à part. Les trames passent par le vrai décodage. */
final class Demo {
  interface Sur { void trame(Calc.Trame t); } interface But { double watts(); }
  static final class Velo implements Runnable { final Handler h; final Sur sur; final But but; double w = 40, p = 78; int t, vite = 1; final Random r = new Random(); boolean fini; Velo(Handler h, Sur s, But b) { this.h = h; sur = s; but = b; h.post(this); } void stop() { fini = true; } void vite(int v) { vite = v; h.removeCallbacks(this); h.post(this); }
    public void run() { if (fini) return; t++; double a = but.watts(); if (a != a) a = 95; w = Math.max(20, w + (a - w) * .22 + (r.nextDouble() - .5) * 7); p += (68 + w * .55 - p) * .03; int c = (int) Math.round((80 + Math.sin(t / 9.) * 4 + r.nextDouble() * 2 - 1) * 2), v = (int) Math.round((8 + w * .16) * 100), x = (int) Math.round(w), e = (int) Math.round(w / 13); sur.trame(Trames.velo(Trames.octets(0x64, 2, v & 255, v >> 8, c & 255, c >> 8, e, 0, x & 255, x >> 8, (int) Math.round(p)))); h.postDelayed(this, 1000 / vite); } }
  static Calc.Profil seme(Magasin m, Calc.Profil p) throws Exception {
    p.ftp = 135; p.naissance = 1956; p.pret = true; String[] plan = {"endurance30", "cadence", "endurance45", "tempo", "cotes", "recup"}; Random r = new Random(7); int k = 0; List<Calc.Sortie> l = new ArrayList<Calc.Sortie>();
    for (int d = 68; d > 1; d -= 2 + (r.nextDouble() > .45 ? 1 : 0), k++) { Calc.Seance w = Calc.seance(k < 4 ? plan[k % 2] : plan[k % 6]); Calendar c = Calc.jour(Calc.decale(System.currentTimeMillis(), -d)); c.set(Calendar.HOUR_OF_DAY, 9 + k % 2); c.set(Calendar.MINUTE, 12); double q = 40, h = 80, g = 1 + k * .004; Calc.Sortie s = new Calc.Sortie(); s.debut = c.getTimeInMillis(); s.seance = w.id; s.fait = 1; s.ftp = p.ftp; s.ressenti = 2 + (int) Math.round(r.nextDouble() * 1.4); s.m = new Calc.Mesures(); for (int t = 0; t < w.secs; t++) { Calc.Moment o = Calc.moment(w, t); q += (o.niveau * 128 * g - q) * .15 + (r.nextDouble() - .5) * 9; h += (66 + q * (.55 - k * .002) + t * .002 - h) * .02; s.m.add(t, (int) Math.round(q), (int) Math.round(o.e.cad + (r.nextDouble() - .5) * 5), Math.round((8 + q * .16) * 10) / 10f, (int) Math.round(h)); } l.add(s); }
    m.garde(l); m.mets("profil", Magasin.json(p).toString()); return p; }
}

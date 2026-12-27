package fr.monvelo;
import java.util.*;
/** Séances, cibles, bilans et progression. Même calcul que js/metrics.js, workouts.js et ride.js ; aucune dépendance à Android. */
final class Calc {
  static final String[] ZONES = {"Très facile", "Endurance", "Soutenu", "Difficile", "Très difficile"}, DIRE = {"Tu peux chanter", "Tu parles sans gêne", "Phrases courtes", "Quelques mots", "Impossible de parler"}, EFFORT = {"2/10", "3 à 4/10", "5 à 6/10", "7 à 8/10", "9/10"}, RESSENTI = {"", "Très facile", "Facile", "Juste bien", "Dur", "Très dur"};
  static final double[] BORNES = {.55, .75, .9, 1.05, 9}, POULS = {.68, .78, .86, .93, 9};
  static final int RIEN = Integer.MIN_VALUE;
  static int zone(double r) { for (int i = 0; i < 5; i++) if (r <= BORNES[i]) return i; return 4; }

  // ---- Séances
  static final class Etape { final double a, b; final int secs, cad; final String nom; Etape(int s, double a, double b, int c, String n) { secs = s; this.a = a; this.b = b; cad = c; nom = n; } }
  static final class Seance {
    final String id, nom, genre, pourquoi; final List<Etape> etapes; final int secs; boolean ecourtee;
    Seance(String id, String nom, String genre, String pq, List<Etape> e) { this.id = id; this.nom = nom; this.genre = genre; pourquoi = pq; etapes = e; int s = 0; for (Etape x : e) s += x.secs; secs = s; }
    double max() { double m = 0; for (Etape e : etapes) m = Math.max(m, e.a); return m; }
  }
  static final class Moment { int i; Etape e, suite; double reste, niveau; }
  static Etape e(double min, double a, double b, int c, String n) { return new Etape((int) Math.round(min * 60), a, b, c, n); }
  static Etape debut(int n) { return e(n, .4, .62, 80, "Échauffement"); }
  static Etape fin() { return e(5, .55, .38, 75, "Retour au calme"); }
  static List<Etape> suite(Object... o) { List<Etape> r = new ArrayList<Etape>(); for (Object x : o) if (x instanceof Etape) r.add((Etape) x); else for (Object y : (List<?>) x) r.add((Etape) y); return r; }
  static List<Etape> fois(int n, Etape... es) { List<Etape> r = new ArrayList<Etape>(); for (int i = 1; i <= n; i++) for (Etape x : es) r.add(new Etape(x.secs, x.a, x.b, x.cad, x.nom.replace("#", i + " sur " + n))); return r; }
  static final Seance[] SEANCES = {
    new Seance("decouverte", "Premier tour", "facile", "Faire connaissance avec le vélo et trouver ta cadence.", suite(debut(5), e(4, .6, .6, 75, "Rythme tranquille"), e(3, .6, .6, 85, "Même effort, jambes plus rapides"), e(3, .68, .68, 80, "Un cran au-dessus"), fin())),
    new Seance("recup", "Jambes légères", "facile", "Faire circuler le sang sans ajouter de fatigue.", suite(debut(5), e(15, .5, .5, 85, "Très facile, sans forcer"), fin())),
    new Seance("endurance30", "Endurance courte", "endurance", "La base : le cœur travaille, tu peux encore discuter.", suite(debut(6), e(19, .66, .66, 80, "Allure de conversation"), fin())),
    new Seance("endurance45", "Endurance longue", "endurance", "Tenir plus longtemps au même rythme.", suite(debut(6), e(16, .65, .65, 80, "Allure de conversation"), e(2, .55, .55, 90, "Jambes rapides et légères"), e(16, .68, .68, 80, "Allure de conversation"), fin())),
    new Seance("cadence", "Jambes rapides", "endurance", "Pédaler plus rond, avec moins de pression sur les genoux.", suite(debut(6), fois(5, e(1, .62, .62, 95, "Vite et léger, #"), e(2, .58, .58, 75, "Cadence normale")), fin())),
    new Seance("cotes", "Petites côtes", "soutenu", "Renforcer les cuisses, à cadence basse et sans à-coups.", suite(debut(8), fois(4, e(3, .82, .82, 65, "Côte #, reste assis"), e(2, .55, .55, 80, "Descente, souffle")), fin())),
    new Seance("tempo", "Allure soutenue", "soutenu", "Apprendre à tenir un effort régulier.", suite(debut(8), fois(2, e(8, .82, .82, 80, "Bloc soutenu #"), e(3, .52, .52, 80, "Récupération")), fin())),
    new Seance("pyramide", "Pyramide", "soutenu", "Un effort varié : ça monte, puis ça redescend.", suite(debut(8), e(1, .85, .85, 85, "Une minute"), e(1, .55, .55, 80, "Récupération"), e(2, .85, .85, 85, "Deux minutes"), e(2, .55, .55, 80, "Récupération"), e(3, .85, .85, 85, "Trois minutes, le sommet"), e(3, .55, .55, 80, "Récupération"), e(2, .88, .88, 85, "Deux minutes"), e(2, .55, .55, 80, "Récupération"), e(1, .92, .92, 90, "Dernière minute"), fin())),
    new Seance("seuil", "Trois fois cinq", "intense", "Repousser le moment où les jambes brûlent.", suite(debut(10), fois(3, e(5, .95, .95, 85, "Effort #, régulier"), e(3, .5, .5, 80, "Récupération")), fin())),
    new Seance("intervalles", "Une minute vive", "intense", "Du souffle en peu de temps, avec de vraies pauses.", suite(debut(10), fois(6, e(1, 1.1, 1.1, 90, "Vif, #"), e(2, .5, .5, 80, "Récupération")), fin())) };
  static Seance seance(String id) { for (Seance s : SEANCES) if (s.id.equals(id)) return s; return null; }
  static Moment moment(Seance w, double t) { double a = 0; int i = 0; for (Etape s : w.etapes) { if (t < a + s.secs) { Moment m = new Moment(); m.i = i; m.e = s; m.reste = a + s.secs - t; m.niveau = s.a + (s.b - s.a) * (t - a) / s.secs; m.suite = i + 1 < w.etapes.size() ? w.etapes.get(i + 1) : null; return m; } a += s.secs; i++; } return null; }

  // ---- Profil et sorties
  static final class Profil { double ftp = 110, adj = 1; int objectif = 150, naissance, poulsMax, alerte; boolean voix = true, pret; String paysage = "voyage"; long maj;
    int max() { return poulsMax > 0 ? poulsMax : naissance > 0 ? (int) Math.round(208 - .7 * (Calendar.getInstance().get(Calendar.YEAR) - naissance)) : 0; } }
  static int[] cible(double niveau, Profil p) { double c = niveau * p.ftp * p.adj, b = Math.max(6, c * .07); return new int[]{(int) Math.round(c - b), (int) Math.round(c + b)}; }
  static final class Mesures { int n; int[] t = new int[1800], w = new int[1800], c = new int[1800], h = new int[1800]; float[] v = new float[1800];
    void add(int t, int w, int c, float v, int h) { if (n == this.t.length) { int k = n * 2; this.t = Arrays.copyOf(this.t, k); this.w = Arrays.copyOf(this.w, k); this.c = Arrays.copyOf(this.c, k); this.h = Arrays.copyOf(this.h, k); this.v = Arrays.copyOf(this.v, k); } this.t[n] = t; this.w[n] = w; this.c[n] = c; this.v[n] = v; this.h[n++] = h; } }
  static final class Bilan { int secs, cad = RIEN, pouls = RIEN, poulsHaut = RIEN, watts = RIEN, wattsMax, np, charge, kcal; double km, intensite, derive = Double.NaN; int[] meilleur = {RIEN, RIEN, RIEN}, zones; String par; }
  static final class Sortie { long debut; String seance; int ressenti; double fait = -1, ftp; Mesures m; Bilan b; String note; }
  static final int[] DUREES = {60, 300, 1200};
  static int meilleur(int[] w, int n, int s) { if (n < s) return RIEN; long sum = 0, top = 0; for (int i = 0; i < n; i++) { sum += Math.max(0, w[i]); if (i >= s) sum -= Math.max(0, w[i - s]); if (i >= s - 1) top = Math.max(top, sum); } return (int) Math.round((double) top / s); }
  static double lisse(int[] w, int n) { double sum = 0, acc = 0; int k = 0; if (n < 60) { for (int i = 0; i < n; i++) sum += Math.max(0, w[i]); return n == 0 ? 0 : sum / n; } for (int i = 0; i < n; i++) { sum += Math.max(0, w[i]); if (i >= 30) sum -= Math.max(0, w[i - 30]); if (i >= 29) { double q = sum / 30; acc += q * q * q * q; k++; } } return Math.pow(acc / k, .25); }
  static double vitesse(double w) { if (!(w > 0)) return 0; double lo = 0, hi = 25; for (int i = 0; i < 30; i++) { double v = (lo + hi) / 2; if (.2 * v * v * v + 4 * v < w * .97) lo = v; else hi = v; } return lo * 3.6; }
  static Bilan bilan(Mesures m, Profil p, double ftp, int ressenti) {
    Bilan r = new Bilan(); int n = r.secs = m.n, nc = 0, nh = 0; long sc = 0, sh = 0, sw = 0; boolean aW = false;
    for (int i = 0; i < n; i++) { r.km += Math.round(m.v[i] * 10) / 36000.; if (m.c[i] > 0) { sc += m.c[i]; nc++; } if (m.h[i] > 0) { sh += m.h[i]; nh++; r.poulsHaut = Math.max(r.poulsHaut, m.h[i]); } if (m.w[i] > 0) { aW = true; sw += m.w[i]; r.wattsMax = Math.max(r.wattsMax, m.w[i]); } }
    if (nc > 0) r.cad = (int) Math.round((double) sc / nc); if (nh > 0) r.pouls = (int) Math.round((double) sh / nh); double h = n / 3600.; int hm = p.max();
    if (aW) { double np = lisse(m.w, n); r.intensite = np / ftp; r.np = (int) Math.round(np); r.watts = (int) Math.round((double) sw / n); r.charge = (int) Math.round(h * r.intensite * r.intensite * 100); r.kcal = (int) Math.round(sw / 1000.); for (int i = 0; i < 3; i++) r.meilleur[i] = meilleur(m.w, n, DUREES[i]); r.par = "la puissance"; r.zones = new int[5]; for (int i = 0; i < n; i++) r.zones[zone(Math.max(0, m.w[i]) / ftp)]++; }
    else if (nh > n / 2. && hm > 0) { r.par = "le pouls"; r.zones = new int[5]; for (int i = 0; i < n; i++) if (m.h[i] > 0) { int z = 0; while ((double) m.h[i] / hm > POULS[z]) z++; r.zones[z]++; } double q = r.pouls / (hm * .87); r.charge = (int) Math.round(h * q * q * 100); }
    else r.charge = (int) Math.round(h * new int[]{45, 25, 40, 55, 75, 95}[ressenti]);
    if (aW && (double) r.np / r.watts < 1.05 && n >= 1200 && nh > n * .9) { int l = n - 300, mi = l >> 1; r.derive = Math.round((rapport(m, 300, 300 + mi) / rapport(m, 300 + mi, n) - 1) * 1000) / 10.; }
    return r;
  }
  static double rapport(Mesures m, int a, int b) { double w = 0, h = 0; int k = 0; for (int i = a; i < b; i++) { w += Math.max(0, m.w[i]); if (m.h[i] > 0) { h += m.h[i]; k++; } } return (w / (b - a)) / (h / k); }

  // ---- Calendrier
  static Calendar jour(long t) { Calendar c = Calendar.getInstance(); c.setTimeInMillis(t); c.set(Calendar.HOUR_OF_DAY, 0); c.set(Calendar.MINUTE, 0); c.set(Calendar.SECOND, 0); c.set(Calendar.MILLISECOND, 0); return c; }
  static long decale(long t, int jours) { Calendar c = jour(t); c.add(Calendar.DATE, jours); return c.getTimeInMillis(); }
  static int ecart(long a, long b) { return (int) Math.round((jour(b).getTimeInMillis() - jour(a).getTimeInMillis()) / 864e5); }
  static long lundi(long t) { Calendar c = jour(t); c.add(Calendar.DATE, -((c.get(Calendar.DAY_OF_WEEK) + 5) % 7)); return c.getTimeInMillis(); }
  static final class Forme { long jour; double fond, fatigue; double fraicheur() { return fond - fatigue; } }
  static List<Forme> forme(List<Sortie> rs, long now) { // moyennes sur 42 et 7 jours ; les sorties sont triées
    List<Forme> out = new ArrayList<Forme>(); if (rs.isEmpty()) return out; double f = 0, t = 0; int k = 0; Calendar c = jour(rs.get(0).debut); long fin = jour(now).getTimeInMillis();
    while (c.getTimeInMillis() <= fin) { long a = c.getTimeInMillis(); c.add(Calendar.DATE, 1); double l = 0; while (k < rs.size() && rs.get(k).debut < c.getTimeInMillis()) l += rs.get(k++).b.charge; f += (l - f) / 42; t += (l - t) / 7; Forme x = new Forme(); x.jour = a; x.fond = f; x.fatigue = t; out.add(x); }
    return out;
  }
  static final class Total { long debut; int n, min; double km; int watts = RIEN; List<Sortie> rs = new ArrayList<Sortie>(); }
  static Total total(List<Sortie> rs, long a, long b) { Total t = new Total(); t.debut = a; double s = 0, ps = 0, pw = 0; for (Sortie r : rs) if (r.debut >= a && r.debut < b) { t.rs.add(r); t.n++; s += r.b.secs; t.km += r.b.km; if (r.b.watts > 0) { ps += r.b.secs; pw += (double) r.b.watts * r.b.secs; } } t.min = (int) Math.round(s / 60); if (ps > 0) t.watts = (int) Math.round(pw / ps); return t; }
  static List<Total> semaines(List<Sortie> rs, int n, long now) { List<Total> out = new ArrayList<Total>(); long l = lundi(now); for (int i = n - 1; i >= 0; i--) out.add(total(rs, decale(l, -7 * i), decale(l, -7 * i + 7))); return out; }

  // ---- Conseil du jour
  static final class Conseil { Seance s; String pourquoi; Conseil(String id, String p) { s = seance(id); pourquoi = p; } }
  static boolean dure(Sortie r) { Seance w = seance(r.seance); if (w != null && (w.genre.equals("soutenu") || w.genre.equals("intense"))) return true; return r.b.zones != null ? r.b.zones[3] + r.b.zones[4] > 300 : r.ressenti >= 4; }
  static String moinsRecente(List<Sortie> rs, String... ids) { String m = null; long mt = 0; for (String id : ids) { long t = 0; for (Sortie r : rs) if (id.equals(r.seance)) t = Math.max(t, r.debut); if (m == null || t < mt) { m = id; mt = t; } } return m; }
  static Conseil conseil(List<Sortie> rs, long now) {
    if (rs.isEmpty()) return new Conseil("decouverte", "Une première séance douce pour vérifier que tout marche.");
    Sortie d = rs.get(rs.size() - 1); int gap = ecart(d.debut, now), n = rs.size(), h = 0; List<Forme> f = forme(rs, now); double frais = f.isEmpty() ? 0 : f.get(f.size() - 1).fraicheur(); for (Sortie r : rs) if (ecart(r.debut, now) < 7 && dure(r)) h++;
    if (gap == 0) return new Conseil("recup", "Tu as déjà roulé aujourd’hui. Le repos suffit ; si tu veux bouger encore, reste très facile.");
    if (gap > 10) return new Conseil("endurance30", gap + " jours sans vélo : on reprend en douceur.");
    if (d.ressenti == 5 && gap < 3) return new Conseil("recup", "La dernière séance était très dure. On récupère avant de forcer.");
    if (n >= 8 && frais < -12) return new Conseil("recup", "La fatigue des derniers jours dépasse ta forme de fond. Séance légère.");
    if (dure(d) && gap < 2) return new Conseil(moinsRecente(rs, "endurance30", "cadence"), "Hier, c’était soutenu. Aujourd’hui, on déroule.");
    if (n < 4) return new Conseil(moinsRecente(rs, "endurance30", "cadence"), "Encore quelques séances faciles pour poser la base.");
    if (h == 0) return new Conseil(moinsRecente(rs, "tempo", "cotes", "pyramide"), "Rien de soutenu depuis une semaine et tu es assez frais.");
    if (h == 1 && d.ressenti <= 3 && n >= 12 && frais > -6) return new Conseil(moinsRecente(rs, "seuil", "intervalles"), "Tu as bien digéré tes dernières séances : place à un effort plus vif.");
    return new Conseil(moinsRecente(rs, "endurance45", "endurance30", "cadence"), "Assez d’efforts vifs cette semaine. L’endurance fait progresser sans user.");
  }
  static double ajuste(double adj, int r, double fait) { double d = 0; if (r == 5 || (fait < .7 && r >= 4)) d = -.05; else if (r == 4) d = -.02; else if (fait >= .95 && r == 1) d = .04; else if (fait >= .95 && r == 2) d = .02; return Math.round(Math.min(1.2, Math.max(.75, adj + d)) * 100) / 100.; }

  // ---- Séance en cours : une mesure par seconde de pédalage, pause automatique
  static final class EnCours {
    Seance w; final long debut; Mesures m = new Mesures(); double watts = Double.NaN, cad = Double.NaN, vit = Double.NaN, res = Double.NaN; int pouls; long vu, vuPouls; double km; int arret; boolean roule;
    EnCours(Seance w, long d) { this.w = w; debut = d; }
    synchronized void recoit(Trame d, long now) { if (d.watts == d.watts) watts = d.watts; if (d.cad == d.cad) cad = d.cad; if (d.vit == d.vit) vit = d.vit; if (d.res == d.res) res = d.res; if (d.pouls > 0) { pouls = d.pouls; vuPouls = now; } if (d.watts == d.watts || d.cad == d.cad || d.vit == d.vit) vu = now; }
    boolean frais(long now) { return now - vu < 5000; }
    double vitesse() { return vit == vit ? vit : watts == watts ? Calc.vitesse(watts) : cad == cad ? cad * .37 : 0; }
    Moment moment() { return w == null ? null : Calc.moment(w, m.n); }
    synchronized boolean tic(int n, long now, double at) {
      boolean f = frais(now), tourne = f && (cad == cad ? cad > 0 : (watts == watts && watts > 0) || (vit == vit && vit > 0)); arret = tourne ? 0 : arret + (n > 1800 ? n : Math.min(n, 70)); if (now - vuPouls > 15000) pouls = 0; roule = tourne || (f && arret <= 2 && m.n > 0); if (!roule) return false;
      for (int i = 0; i < Math.min(n, 5); i++) { double v = vitesse(); km += v / 3600; m.add((int) Math.round(at) - n + 1 + i, watts == watts ? (int) Math.round(watts) : RIEN, cad == cad ? (int) Math.round(cad) : RIEN, Math.round(v * 10) / 10f, pouls > 0 ? pouls : RIEN); } return true;
    }
  }
  static final class Trame { double watts = Double.NaN, cad = Double.NaN, vit = Double.NaN, res = Double.NaN; int pouls; boolean vide() { return watts != watts && cad != cad && vit != vit && res != res && pouls == 0; } }
}

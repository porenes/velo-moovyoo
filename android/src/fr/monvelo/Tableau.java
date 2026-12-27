package fr.monvelo;
import android.content.Context; import android.graphics.*; import android.view.*; import static fr.monvelo.Dessins.*;
/** Les chiffres pendant la séance, dessinés par-dessus la route. En largeur, deux panneaux posés sur le paysage ; en hauteur, tout en dessous. */
final class Tableau extends View {
  static final class Vue { String titre = "", chrono = "", suite = "", gros = "–", unite = "", conseil = "", vise = "", lieu; boolean perdu, ok, jauge; float a, b, curseur; int couleur = BLEU; String[][] cases = {}; Calc.Seance seance; double fait; }
  Vue v = new Vue(); boolean route = true; final RectF r = new RectF(); final Paint f = new Paint(Paint.ANTI_ALIAS_FLAG);
  Tableau(Context c) { super(c); }
  static float bandeau() { return 104 * dp; }
  boolean large() { return getWidth() > getHeight(); }
  /** Bas du paysage visible. */
  float basRoute(int W, int H, float pied) { return W > H ? H - pied : Math.round(H * .44f); }
  float pied;
  void texte(Canvas c, String s, float x, float y, float taille, Typeface t, int col, Paint.Align a, float max) { Paint p = plume(col, taille, t); p.setTextAlign(a); float w = p.measureText(s); if (w > max) p.setTextSize(p.getTextSize() * max / w); c.drawText(s, x, y, p); }
  protected void onDraw(Canvas c) {
    float W = getWidth(), H = getHeight(), m = 24 * dp, h = bandeau(); f.setStyle(Paint.Style.FILL); f.setColor(v.perdu ? ROUGE : SOLEIL); c.drawRect(0, 0, W, h, f); int enc = v.perdu ? FOND : ENCRE; Paint.Align G = Paint.Align.LEFT, M = Paint.Align.CENTER, D = Paint.Align.RIGHT; float cw = v.chrono.length() == 0 ? 0 : plume(enc, 74, noir).measureText(v.chrono) + m;
    texte(c, v.titre, m, 48 * dp, 38, noir, enc, G, W - 2 * m - cw); texte(c, v.suite, m, 82 * dp, 21, normal, enc, G, W - 2 * m - cw); texte(c, v.chrono, W - m, 78 * dp, 74, noir, enc, D, W / 2);
    if (large()) paysage(c, W, H, m, h); else portrait(c, W, H, m, h);
    if (v.lieu != null && route) { Paint p = plume(FOND, 17, gras); float w = p.measureText(v.lieu); f.setColor(0xcc1b2125); r.set(W - w - 34 * dp, h + 10 * dp, W - 10 * dp, h + 42 * dp); c.drawRoundRect(r, 6 * dp, 6 * dp, f); c.drawText(v.lieu, W - w - 22 * dp, h + 32 * dp, p); }
  }
  void jauge(Canvas c, float x, float y, float w, float h) { if (!v.jauge) return; f.setColor(CARTE); r.set(x, y, x + w, y + h); c.drawRoundRect(r, 6 * dp, 6 * dp, f); f.setColor(v.couleur); r.set(x + w * v.a, y, x + w * v.b, y + h); c.drawRoundRect(r, 4 * dp, 4 * dp, f); float q = x + 3 * dp + (w - 6 * dp) * v.curseur; f.setColor(FOND); r.set(q - 6 * dp, y - 7 * dp, q + 6 * dp, y + h + 7 * dp); c.drawRoundRect(r, 4 * dp, 4 * dp, f); f.setColor(ENCRE); r.set(q - 3.5f * dp, y - 5 * dp, q + 3.5f * dp, y + h + 5 * dp); c.drawRoundRect(r, 3 * dp, 3 * dp, f); }
  void gros(Canvas c, float x, float y, float t, float max) { Paint p = plume(ENCRE, t, noir), u = plume(ENCRE, t * .24f, noir); float a = p.measureText(v.gros), b = v.unite.length() == 0 ? 0 : u.measureText(v.unite) + 10 * dp, k = Math.min(1, max / (a + b)); p.setTextSize(p.getTextSize() * k); u.setTextSize(u.getTextSize() * k); a *= k; b *= k; c.drawText(v.gros, x - (a + b) / 2, y, p); if (b > 0) c.drawText(v.unite, x - (a + b) / 2 + a + 10 * dp * k, y, u); }
  void cases(Canvas c, float x, float y, float w, float h, int col) { int n = v.cases.length; if (n == 0) return; int lig = (n + col - 1) / col; float cw = w / col, lh = h / lig; for (int i = 0; i < n; i++) { float cx = x + cw * (i % col) + cw / 2, cy = y + lh * (i / col) + lh / 2; texte(c, v.cases[i][0], cx, cy + 10 * dp, Math.min(54, lh / dp * .6f), noir, ENCRE, Paint.Align.CENTER, cw - 8 * dp); texte(c, v.cases[i][1], cx, cy + 34 * dp, 18, normal, DOUX, Paint.Align.CENTER, cw - 8 * dp); } }
  void paysage(Canvas c, float W, float H, float m, float h) {
    float bas = H - pied, ph = 200 * dp, pw = Math.min(340 * dp, W * .36f), jy = bas - 38 * dp, y = jy - 16 * dp - ph; f.setColor(route ? 0 : v.ok ? VERT : FOND); c.drawRect(0, h, W, bas, f); f.setColor(v.ok ? VERT : 0xeeffffff); r.set(m, y, m + pw, y + ph); c.drawRoundRect(r, 12 * dp, 12 * dp, f); f.setColor(0xeeffffff); r.set(W - m - pw, y, W - m, y + ph); c.drawRoundRect(r, 12 * dp, 12 * dp, f);
    gros(c, m + pw / 2, y + 108 * dp, 128, pw - 24 * dp); texte(c, v.conseil, m + pw / 2, y + 152 * dp, 32, noir, ENCRE, Paint.Align.CENTER, pw - 20 * dp); texte(c, v.vise, m + pw / 2, y + 182 * dp, 21, normal, ENCRE, Paint.Align.CENTER, pw - 20 * dp); cases(c, W - m - pw, y + 6 * dp, pw, ph - 12 * dp, 2); jauge(c, m, jy, W - 2 * m, 22 * dp); }
  void portrait(Canvas c, float W, float H, float m, float h) {
    float y = route ? basRoute((int) W, (int) H, pied) : h, bas = H - pied, ps = v.seance == null ? 0 : 54 * dp, z = bas - ps - y; f.setColor(v.ok ? VERT : FOND); c.drawRect(0, y, W, bas - ps, f); f.setColor(FOND); c.drawRect(0, bas - ps, W, H, f); float cx = W / 2; gros(c, cx, y + z * .30f, Math.min(170, z / dp * .36f), W - 2 * m); texte(c, v.conseil, cx, y + z * .43f, 38, noir, ENCRE, Paint.Align.CENTER, W - 2 * m); texte(c, v.vise, cx, y + z * .51f, 24, normal, ENCRE, Paint.Align.CENTER, W - 2 * m); jauge(c, m, y + z * .57f, W - 2 * m, 26 * dp); cases(c, m, y + z * .68f, W - 2 * m, z * .30f, 4); if (v.seance != null) profil(c, v.seance, m, bas - ps + 6 * dp, W - 2 * m, ps - 8 * dp, v.fait, FOND); }
}

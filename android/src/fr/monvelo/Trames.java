package fr.monvelo;
import java.util.*;
/** Décodage des trames du vélo, comme js/protocols.js. */
final class Trames {
  static UUID u(int n) { return UUID.fromString(String.format("0000%04x-0000-1000-8000-00805f9b34fb", n)); }
  static final UUID FTMS = u(0x1826), VELO = u(0x2ad2), COMMANDE = u(0x2ad9), PUISSANCE = u(0x1818), PUISSANCE_D = u(0x2a63), CSC = u(0x1816), CSC_D = u(0x2a5b), COEUR = u(0x180d), COEUR_D = u(0x2a37), FFF0 = u(0xfff0), FFF1 = u(0xfff1), FFF2 = u(0xfff2), CCCD = u(0x2902),
    UART = UUID.fromString("49535343-fe7d-4ae5-8fa9-9fafd205e455"), UART_N = UUID.fromString("49535343-1e4d-4bd9-ba61-23c647249616"), UART_W = UUID.fromString("49535343-8841-43f4-a8d4-ecbe34729bb3");
  static String hex(byte[] b) { StringBuilder s = new StringBuilder(); for (byte x : b) s.append(String.format("%02x ", x)); return s.toString().trim(); }
  static int u8(byte[] b, int i) { return b[i] & 255; }
  static int u16(byte[] b, int i) { return u8(b, i) | u8(b, i + 1) << 8; }
  static int s16(byte[] b, int i) { return (short) u16(b, i); }
  static long u32(byte[] b, int i) { return u16(b, i) | (long) u16(b, i + 2) << 16; }
  static byte[] octets(int... a) { byte[] b = new byte[a.length]; for (int i = 0; i < a.length; i++) b[i] = (byte) a[i]; return b; }
  interface Lecteur { Calc.Trame lit(byte[] b); }

  static Calc.Trame velo(byte[] b) {
    Calc.Trame o = new Calc.Trame(); int f = u16(b, 0), i = 2, n = b.length;
    if ((f & 1) == 0) { if (i + 2 <= n) o.vit = u16(b, i) / 100.; i += 2; } if ((f & 2) != 0) i += 2; if ((f & 4) != 0) { if (i + 2 <= n) o.cad = u16(b, i) / 2.; i += 2; } if ((f & 8) != 0) i += 2; if ((f & 16) != 0) i += 3;
    if ((f & 32) != 0) { if (i + 2 <= n) o.res = s16(b, i); i += 2; } if ((f & 64) != 0) { if (i + 2 <= n) o.watts = Math.max(0, s16(b, i)); i += 2; } if ((f & 128) != 0) i += 2; if ((f & 256) != 0) i += 5; if ((f & 512) != 0 && i + 1 <= n) o.pouls = u8(b, i); return o;
  }
  static Calc.Trame coeur(byte[] b) { Calc.Trame o = new Calc.Trame(); o.pouls = (b[0] & 1) != 0 ? u16(b, 1) : u8(b, 1); return o; }
  /** Compteurs cumulés vers tours par minute ; inchangés pendant 3 s, c'est zéro. */
  static final class Tours { final double unite; final long mod; long n = -1, quand; int t; Tours(double u, int bits) { unite = u; mod = 1L << bits; }
    double push(long c, int time, long now) { if (n < 0) { n = c; t = time; quand = now; return Double.NaN; } long dc = (c - n + mod) % mod; int dt = (time - t + 65536) % 65536; if (dc != 0 && dt != 0) { n = c; t = time; quand = now; double r = dc * 60 * unite / dt; return r < 1500 ? r : Double.NaN; } return now - quand > 3000 ? 0 : Double.NaN; } }
  static final class Capteurs { final Tours a = new Tours(1024, 16), r = new Tours(1024, 32), ap = new Tours(1024, 16), rp = new Tours(2048, 32);
    Calc.Trame met(Calc.Trame o, double w, double c) { if (w == w) o.vit = w * 2.1 * 60 / 1000; if (c < 250) o.cad = c; return o; }
    Calc.Trame csc(byte[] b, long now) { int i = 1; double w = Double.NaN, c = Double.NaN; if ((b[0] & 1) != 0) { w = r.push(u32(b, i), u16(b, i + 4), now); i += 6; } if ((b[0] & 2) != 0) c = a.push(u16(b, i), u16(b, i + 2), now); return met(new Calc.Trame(), w, c); }
    Calc.Trame puissance(byte[] b, long now) { int f = u16(b, 0), i = 4; Calc.Trame o = new Calc.Trame(); o.watts = Math.max(0, s16(b, 2)); double w = Double.NaN, c = Double.NaN; if ((f & 1) != 0) i++; if ((f & 4) != 0) i += 2; if ((f & 16) != 0) { w = rp.push(u32(b, i), u16(b, i + 4), now); i += 6; } if ((f & 32) != 0) c = ap.push(u16(b, i), u16(b, i + 2), now); return met(o, w, c); } }

  interface Protocole extends Lecteur { byte[][] depart(); byte[] question(); boolean vu(); }
  static byte[] somme(int... a) { byte[] b = Arrays.copyOf(octets(a), a.length + 1); int s = 0; for (int x : a) s += x; b[a.length] = (byte) s; return b; }
  static final class IConsole implements Protocole { byte[] buf = {}; int id = 1; boolean vu;
    public byte[][] depart() { return new byte[][]{somme(0xf0, 0xa0, 0, 0), somme(0xf0, 0xa0, id, 1), somme(0xf0, 0xa1, id, 1), somme(0xf0, 0xa3, id, 1, 1), somme(0xf0, 0xa5, id, 1, 2)}; }
    public byte[] question() { return somme(0xf0, 0xa2, id, 1); } public boolean vu() { return vu; }
    static int n(byte[] f, int i) { return Math.max(0, u8(f, i) - 1) * 100 + Math.max(0, u8(f, i + 1) - 1); }
    public Calc.Trame lit(byte[] x) { if (x.length > 1 && u8(x, 0) == 0xf0 && u8(x, 1) >= 0xb0 && u8(x, 1) <= 0xbf) buf = new byte[0]; int l = buf.length; buf = Arrays.copyOf(buf, l + x.length); System.arraycopy(x, 0, buf, l, x.length); byte[] b = buf; if (b.length < 2) return null; if (u8(b, 0) != 0xf0 || b.length > 40) { buf = new byte[0]; return null; }
      if (u8(b, 1) == 0xb0 && b.length >= 5) { if (b[2] != 0) id = u8(b, 2); buf = new byte[0]; return null; } if (u8(b, 1) != 0xb2 || b.length < 21) return null; buf = new byte[0]; int s = 0; for (int i = 0; i < 20; i++) s += u8(b, i); if ((s & 255) != u8(b, 20)) return null;
      Calc.Trame o = new Calc.Trame(); o.vit = n(b, 6) / 10.; o.cad = n(b, 8); o.watts = n(b, 16) / 10.; o.res = Math.max(0, u8(b, 18) - 1); int h = n(b, 14); if (h > 30 && h < 230) o.pouls = h; if (o.cad > 250 || o.watts > 2000 || o.vit > 120) return null; vu = true; return o; } }
  static byte[] fit(int... a) { byte[] b = new byte[a.length + 3]; b[0] = 2; int s = 0; for (int i = 0; i < a.length; i++) { b[i + 1] = (byte) a[i]; s ^= a[i]; } b[a.length + 1] = (byte) s; b[a.length + 2] = 3; return b; }
  static final class FitShow implements Protocole { int n; boolean vu;
    public byte[][] depart() { return new byte[][]{fit(0x42), fit(0x41, 2), fit(0x41, 3), fit(0x44, 1)}; } public byte[] question() { return n++ % 2 == 1 ? fit(0x43, 1) : fit(0x42); } public boolean vu() { return vu; }
    public Calc.Trame lit(byte[] b) { int l = b.length; if (l < 4 || b[0] != 2 || b[1] != 0x42 || b[l - 1] != 3) return null; int s = 0; for (int i = 1; i < l - 2; i++) s ^= u8(b, i); if (s != u8(b, l - 2)) return null; Calc.Trame o = new Calc.Trame(); if (l == 15) { o.res = u8(b, 5); o.cad = u8(b, 6); o.watts = u16(b, 9) / 10.; } else if (l == 14) { o.vit = u16(b, 6) / 10.; o.cad = u8(b, 8); } else return null; vu = true; return o; } }
}

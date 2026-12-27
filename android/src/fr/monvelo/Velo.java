package fr.monvelo;
import android.bluetooth.*; import android.content.Context; import android.os.Handler; import android.os.Looper; import com.samsung.android.sdk.bt.gatt.*; import java.text.SimpleDateFormat; import java.util.*; import java.util.concurrent.*;
/** Le vélo, par le service Bluetooth basse consommation de Samsung : Android 4.2 n'en a pas d'autre. Le travail se fait sur un fil à part, étape par étape. */
final class Velo {
  static final String COUPE = "coupe", CONNEXION = "connexion", CONNECTE = "connecte", DIRECT = "direct", MUET = "muet", PERDU = "perdu";
  interface Ecoute { void etat(String e); void trame(Calc.Trame t); void trouve(BluetoothDevice d, String nom, int signal); void echec(String message); }
  static final class Inconnu extends Exception { Inconnu(String m) { super(m); } }
  final Context ctx; final Ecoute ecoute; final Handler ui = new Handler(Looper.getMainLooper()); final List<String> journal = Collections.synchronizedList(new ArrayList<String>());
  volatile BluetoothGatt gatt; volatile BluetoothDevice cible; String nom = "Vélo", protocole = "aucun"; volatile String etat = COUPE; volatile int essai; volatile boolean cherche; int recus, trames;
  final Map<UUID, Trames.Lecteur> lecteurs = new ConcurrentHashMap<UUID, Trames.Lecteur>(); final Map<UUID, String> etiquettes = new ConcurrentHashMap<UUID, String>(); final BlockingQueue<String> retours = new LinkedBlockingQueue<String>(); final CountDownLatch pret = new CountDownLatch(1);
  Velo(Context c, Ecoute e) { ctx = c.getApplicationContext(); ecoute = e; }
  void note(String m) { android.util.Log.i("velo", "ble " + m); journal.add(new SimpleDateFormat("HH:mm:ss", Locale.FRANCE).format(new Date()) + "  " + m); if (journal.size() > 400) for (int i = 0; i < 100; i++) journal.remove(60); }
  void etat(final String e) { if (e.equals(etat)) return; etat = e; ui.post(new Runnable() { public void run() { ecoute.etat(e); } }); }
  static boolean possible() { try { Class.forName("com.samsung.android.sdk.bt.gatt.BluetoothGatt"); return BluetoothAdapter.getDefaultAdapter() != null; } catch (Throwable t) { return false; } }

  final BluetoothGattCallback retour = new BluetoothGattCallback() {
    public void onAppRegistered(int s) { note("Service Samsung prêt (" + s + ")"); pret.countDown(); }
    public void onScanResult(final BluetoothDevice d, final int r, byte[] rec) { if (attendu != null && d.getAddress().equals(attendu)) retours.offer("vu"); if (!cherche) return; String n = nomAnnonce(rec); if (n == null) n = d.getName(); final String f = n; ui.post(new Runnable() { public void run() { if (cherche) ecoute.trouve(d, f, r); } }); }
    public void onConnectionStateChange(BluetoothDevice d, int s, int e) { if (cible == null || !d.equals(cible)) return; note("Connexion : état " + e + ", code " + s); retours.offer(e == 2 ? "relie" : "perdu"); if (e == 0) perdu(); }
    public void onServicesDiscovered(BluetoothDevice d, int s) { retours.offer("services"); }
    public void onDescriptorWrite(BluetoothGattDescriptor d, int s) { retours.offer("desc" + s); }
    public void onCharacteristicWrite(BluetoothGattCharacteristic c, int s) { retours.offer("ecrit" + s); }
    public void onCharacteristicChanged(BluetoothGattCharacteristic c) { byte[] v = c.getValue(); if (v != null) recoit(c.getUuid(), v.clone()); }
  };
  static String nomAnnonce(byte[] r) { if (r == null) return null; for (int i = 0; i + 1 < r.length; ) { int l = r[i] & 255; if (l == 0 || i + l >= r.length) return null; int t = r[i + 1] & 255; if (t == 8 || t == 9) try { return new String(r, i + 2, l - 1, "UTF-8").trim(); } catch (Exception e) { return null; } i += l + 1; } return null; }

  /** Allume le Bluetooth s'il le faut et relie le service. À appeler hors du fil d'affichage. */
  boolean ouvre() throws Exception {
    BluetoothAdapter a = BluetoothAdapter.getDefaultAdapter(); if (a == null) return false; if (!a.isEnabled()) { note("Bluetooth éteint, je l’allume"); a.enable(); for (int i = 0; i < 100 && !a.isEnabled(); i++) Thread.sleep(100); Thread.sleep(1500); } if (gatt != null) return true;
    ui.post(new Runnable() { public void run() { BluetoothGattAdapter.getProfileProxy(ctx, new BluetoothProfile.ServiceListener() { public void onServiceConnected(int p, BluetoothProfile x) { gatt = (BluetoothGatt) x; gatt.registerApp(retour); } public void onServiceDisconnected(int p) { gatt = null; } }, 7); } });
    return pret.await(10, TimeUnit.SECONDS) && gatt != null;
  }
  void cherche() { arrete(); cherche = true; new Thread() { public void run() { try { if (!ouvre()) { echec("Le Bluetooth de la tablette ne répond pas. Éteins et rallume la tablette, puis réessaie."); return; } if (cherche) note("Recherche : " + gatt.startScan()); } catch (Throwable e) { note("Recherche impossible : " + e); echec("La recherche n’a pas démarré. Réessaie."); } } }.start(); }
  void stopRecherche() { cherche = false; try { if (gatt != null) gatt.stopScan(); } catch (Throwable e) { note("" + e); } }
  void echec(final String m) { cherche = false; ui.post(new Runnable() { public void run() { ecoute.echec(m); } }); }

  void connecte(final BluetoothDevice d, final String n) {
    stopRecherche(); final int moi = ++essai; cible = d; nom = n == null || n.length() == 0 ? "Vélo" : n; note("Appareil : " + nom); etat(CONNEXION);
    new Thread("velo") { public void run() { try { Thread.sleep(400); if (!ouvre()) throw new Exception("Bluetooth indisponible"); ouvreVelo(moi); } catch (Inconnu e) { fin(moi); echec("Cet appareil n’est pas reconnu comme un vélo. Vérifie que tu as choisi le bon dans la liste."); } catch (Throwable e) { note("Échec : " + e); if (moi == essai) { fin(moi); echec("Connexion impossible. Ferme les autres applis de vélo, pédale un peu, puis réessaie."); } } } }.start();
  }
  void fin(int moi) { if (moi != essai) return; essai++; BluetoothDevice d = cible; cible = null; try { if (gatt != null && d != null) gatt.cancelConnection(d); } catch (Throwable e) { note("" + e); } etat(COUPE); }
  void arrete() { stopRecherche(); fin(essai); }
  void ferme() { arrete(); try { if (gatt != null) { gatt.unregisterApp(); BluetoothGattAdapter.closeProfileProxy(7, gatt); gatt = null; } } catch (Throwable e) { note("" + e); } }
  boolean vivant(int moi) { return moi == essai && cible != null; }
  boolean attends(String quoi, long ms) throws InterruptedException { long fin = System.currentTimeMillis() + ms; for (long r = ms; r > 0; r = fin - System.currentTimeMillis()) { String s = retours.poll(r, TimeUnit.MILLISECONDS); if (s == null) return false; if (s.startsWith(quoi)) return true; if (s.equals("perdu")) return false; } return false; }

  volatile String attendu;
  /** Une courte recherche avant chaque connexion : c'est elle qui apprend à la tablette que l'appareil parle le Bluetooth basse consommation. Sinon elle tente l'ancien Bluetooth. */
  boolean repere(BluetoothDevice d) throws InterruptedException { boolean vu; attendu = d.getAddress(); retours.clear(); try { gatt.startScan(); vu = attends("vu", 10000); note(vu ? "Vélo repéré" : "Vélo pas vu"); } finally { attendu = null; gatt.stopScan(); } Thread.sleep(300); return vu; }

  void ouvreVelo(int moi) throws Exception {
    lecteurs.clear(); etiquettes.clear(); retours.clear(); recus = 0; boolean ok = false; BluetoothDevice d = cible;
    for (int i = 0; i < 3 && !ok && vivant(moi); i++) { if (!repere(d)) continue; if (!vivant(moi)) break; retours.clear(); gatt.connect(d, false); ok = attends("relie", 12000); if (!ok) { note("Pas de réponse, essai " + (i + 1)); gatt.cancelConnection(d); Thread.sleep(800); } }
    if (!ok || !vivant(moi)) throw new Exception("vélo hors de portée"); Thread.sleep(300); retours.clear(); gatt.discoverServices(d); if (!attends("services", 15000)) throw new Exception("services illisibles");
    Map<UUID, BluetoothGattService> s = new LinkedHashMap<UUID, BluetoothGattService>(); for (Object x : gatt.getServices(d)) { BluetoothGattService v = (BluetoothGattService) x; s.put(v.getUuid(), v); StringBuilder t = new StringBuilder("Service " + v.getUuid() + " :"); for (Object c : v.getCharacteristics()) t.append(" ").append(((BluetoothGattCharacteristic) c).getUuid().toString().substring(4, 8)).append("[").append(((BluetoothGattCharacteristic) c).getProperties()).append("]"); note(t.toString()); }
    final Trames.Capteurs cap = new Trames.Capteurs(); boolean std = abonne(s.get(Trames.FTMS), Trames.VELO, "FTMS", new Trames.Lecteur() { public Calc.Trame lit(byte[] b) { return Trames.velo(b); } });
    if (!std) { std = abonne(s.get(Trames.PUISSANCE), Trames.PUISSANCE_D, "Puissance", new Trames.Lecteur() { public Calc.Trame lit(byte[] b) { return cap.puissance(b, System.currentTimeMillis()); } }); std |= abonne(s.get(Trames.CSC), Trames.CSC_D, "Vitesse et cadence", new Trames.Lecteur() { public Calc.Trame lit(byte[] b) { return cap.csc(b, System.currentTimeMillis()); } }); }
    abonne(s.get(Trames.COEUR), Trames.COEUR_D, "Cardio", new Trames.Lecteur() { public Calc.Trame lit(byte[] b) { return Trames.coeur(b); } });
    List<Object[]> own = new ArrayList<Object[]>(); if (s.containsKey(Trames.UART)) own.add(new Object[]{"iConsole", s.get(Trames.UART), Trames.UART_N, Trames.UART_W}); if (s.containsKey(Trames.FFF0)) { Object[] a = {"iConsole", s.get(Trames.FFF0), Trames.FFF1, Trames.FFF2}, b = {"FitShow", s.get(Trames.FFF0), Trames.FFF1, Trames.FFF2}; boolean fs = nom.toUpperCase(Locale.US).startsWith("FS-"); own.add(fs ? b : a); own.add(fs ? a : b); }
    if (!std && own.isEmpty()) { note("Aucun protocole de vélo reconnu"); throw new Inconnu(""); }
    if (!vivant(moi)) return; if (recus == 0) etat(CONNECTE);
    if (std) { Thread.sleep(4000); if (!vivant(moi) || recus > 0) return; BluetoothGattService f = s.get(Trames.FTMS); BluetoothGattCharacteristic c = f == null ? null : f.getCharacteristic(Trames.COMMANDE); if (c != null) { active(c); ecrit(c, Trames.octets(0)); ecrit(c, Trames.octets(7)); note("FTMS : demande de départ envoyée"); Thread.sleep(4000); if (!vivant(moi) || recus > 0) return; } }
    while (vivant(moi) && !own.isEmpty() && recus == 0) { for (Object[] o : own) { note("Essai " + o[0]); if (sonde(moi, o) || !vivant(moi) || recus > 0) return; } etat(MUET); }
    if (vivant(moi) && recus == 0) etat(MUET);
  }
  boolean abonne(BluetoothGattService s, UUID u, String nom, Trames.Lecteur l) throws Exception { BluetoothGattCharacteristic c = s == null ? null : s.getCharacteristic(u); if (c == null) return false; lecteurs.put(u, l); etiquettes.put(u, nom); boolean ok = active(c); note(nom + (ok ? " : abonné" : " refusé")); return ok; }
  boolean active(BluetoothGattCharacteristic c) throws Exception { if (!gatt.setCharacteristicNotification(c, true)) return false; BluetoothGattDescriptor d = c.getDescriptor(Trames.CCCD); if (d == null) return true; d.setValue((c.getProperties() & 16) != 0 ? Trames.octets(1, 0) : Trames.octets(2, 0)); retours.clear(); return gatt.writeDescriptor(d) && attends("desc", 5000); }
  void ecrit(BluetoothGattCharacteristic c, byte[] b) throws Exception { boolean sans = (c.getProperties() & 4) != 0; c.setWriteType(sans ? 1 : 2); c.setValue(b); retours.clear(); if (gatt.writeCharacteristic(c)) attends("ecrit", sans ? 250 : 2000); }
  boolean sonde(int moi, Object[] o) throws Exception { // les consoles à protocole maison ne parlent que si on les interroge
    Trames.Protocole p = o[0].equals("FitShow") ? new Trames.FitShow() : new Trames.IConsole(); BluetoothGattService s = (BluetoothGattService) o[1]; BluetoothGattCharacteristic c = s.getCharacteristic((UUID) o[3]); if (c == null || !abonne(s, (UUID) o[2], (String) o[0], p)) return false;
    for (byte[] b : p.depart()) { if (!vivant(moi)) return false; ecrit(c, b); Thread.sleep(400); } long t0 = System.currentTimeMillis(); while (vivant(moi) && (p.vu() || System.currentTimeMillis() - t0 < 5000)) { ecrit(c, p.question()); Thread.sleep(450); } return p.vu(); }
  void recoit(UUID u, byte[] b) {
    Trames.Lecteur l = lecteurs.get(u); String n = etiquettes.get(u); if (l == null) return; if (++trames < 60 || trames % 60 == 0) note(n + " < " + Trames.hex(b)); final Calc.Trame t; try { t = l.lit(b); } catch (RuntimeException e) { note("Trame illisible : " + e); return; } if (t == null || t.vide()) return;
    if (!"Cardio".equals(n)) { if (recus++ == 0) note("Données reçues en " + n); protocole = n; etat(DIRECT); } ui.post(new Runnable() { public void run() { ecoute.trame(t); } }); }
  void perdu() { final int moi = essai; if (cible == null || CONNEXION.equals(etat) || PERDU.equals(etat)) return; note("Connexion perdue"); etat(PERDU); final int m = ++essai;
    new Thread("velo") { public void run() { for (int i = 0; i < 30 && vivant(m); i++) try { Thread.sleep(2000); if (vivant(m)) { ouvreVelo(m); return; } } catch (Throwable e) { note("Reconnexion : " + e); if (vivant(m)) etat(PERDU); } fin(m); } }.start(); }
}

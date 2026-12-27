package fr.monvelo;
/** Vérifie que l'appli et le site se relisent : scelle une phrase, ouvre celle du site. */
class Chiffre { public static void main(String[] a) throws Exception { Nuage n = new Nuage(a[0], null); if (a.length == 1) System.out.println(n.jeton + " " + Nuage.b64(n.scelle("r-12", "{\"a\":\"Été, 100 W, vélo\"}"))); else System.out.println(n.ouvre("meta", Nuage.unb64(a[1])).equals(a[2]) ? "site vers appli : ok" : "site vers appli : ÉCHEC"); } }

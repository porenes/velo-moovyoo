import com.android.apksig.ApkSigner; import java.io.*; import java.security.*; import java.security.cert.X509Certificate; import java.util.*;
// java Signer cle.p12 motdepasse entree.apk sortie.apk
public class Signer { public static void main(String[] a) throws Exception { KeyStore k = KeyStore.getInstance("PKCS12"); k.load(new FileInputStream(a[0]), a[1].toCharArray());
  ApkSigner.SignerConfig c = new ApkSigner.SignerConfig.Builder("VELO", (PrivateKey) k.getKey("velo", a[1].toCharArray()), Collections.singletonList((X509Certificate) k.getCertificate("velo"))).build();
  new ApkSigner.Builder(Collections.singletonList(c)).setInputApk(new File(a[2])).setOutputApk(new File(a[3])).setMinSdkVersion(17).setV1SigningEnabled(true).setV2SigningEnabled(true).build().sign(); } }

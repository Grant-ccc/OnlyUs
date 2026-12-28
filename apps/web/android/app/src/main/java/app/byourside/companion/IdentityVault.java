package app.byourside.companion;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

/** Only Us cookies stay in native, Keystore-encrypted app-private storage. */
final class IdentityVault {
    private static final String ALIAS = "only_us_identity_v1";
    private final Context context;
    IdentityVault(Context context) { this.context = context; }
    private static synchronized SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore"); store.load(null);
        if (!store.containsAlias(ALIAS)) {
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
            generator.generateKey();
        }
        return (SecretKey) store.getKey(ALIAS, null);
    }
    synchronized String read(String server) throws Exception {
        String encoded = context.getSharedPreferences("only_us_identity", Context.MODE_PRIVATE).getString("cookies", "");
        if (encoded.isEmpty()) return "";
        JSONObject envelope = new JSONObject(encoded);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(envelope.getString("iv"), Base64.NO_WRAP)));
        cipher.updateAAD(server.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        return new String(cipher.doFinal(Base64.decode(envelope.getString("data"), Base64.NO_WRAP)), java.nio.charset.StandardCharsets.UTF_8);
    }
    synchronized void write(String server, String cookies) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE, key());
        cipher.updateAAD(server.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        JSONObject envelope = new JSONObject();
        envelope.put("iv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP));
        envelope.put("data", Base64.encodeToString(cipher.doFinal(cookies.getBytes(java.nio.charset.StandardCharsets.UTF_8)), Base64.NO_WRAP));
        if (!context.getSharedPreferences("only_us_identity", Context.MODE_PRIVATE).edit().putString("cookies", envelope.toString()).commit()) throw new IllegalStateException();
    }
    synchronized void clear() {
        if (!context.getSharedPreferences("only_us_identity", Context.MODE_PRIVATE)
                .edit().clear().commit()) throw new IllegalStateException();
    }
}

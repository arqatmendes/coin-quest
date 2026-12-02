package br.coinquest.app;

import android.app.Activity;
import android.content.Context;
import android.content.DialogInterface;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Desbloqueio por biometria (Android 9+).
 * O PIN do app é cifrado com uma chave AES do Android Keystore que só pode ser usada depois de uma
 * autenticação biométrica forte, a cada uso. Cadastrar uma digital nova invalida a chave.
 * O PIN cifrado fica nas preferências privadas do app; a chave nunca sai do Keystore.
 */
final class Biometria {
    interface Resposta { void ok(String valor); void erro(String motivo); }

    private static final String ALIAS = "coinquest_biometria";
    private static final String PREFS = "coinquest_bio";

    private Biometria() { }

    static boolean disponivel(Context c) {
        if (Build.VERSION.SDK_INT < 28) return false;
        if (Build.VERSION.SDK_INT >= 30) {
            BiometricManager bm = c.getSystemService(BiometricManager.class);
            return bm != null && bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) == BiometricManager.BIOMETRIC_SUCCESS;
        }
        if (Build.VERSION.SDK_INT >= 29) {
            BiometricManager bm = c.getSystemService(BiometricManager.class);
            return bm != null && bm.canAuthenticate() == BiometricManager.BIOMETRIC_SUCCESS;
        }
        return c.getPackageManager().hasSystemFeature(PackageManager.FEATURE_FINGERPRINT);
    }

    static boolean ativa(Context c) {
        return prefs(c).contains("ct");
    }

    static void remover(Context c) {
        prefs(c).edit().clear().apply();
        try { KeyStore ks = KeyStore.getInstance("AndroidKeyStore"); ks.load(null); ks.deleteEntry(ALIAS); } catch (Exception ignored) { }
    }

    /** Pede a biometria e guarda o PIN cifrado. */
    static void ativar(final Activity a, final String pin, final Resposta r) {
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, novaChave());
            pedir(a, c, "Ativar biometria", new Resposta() {
                public void ok(String ignorado) { }
                public void erro(String motivo) { remover(a); r.erro(motivo); }
            }, new Cifra() {
                public void usar(Cipher ok) throws Exception {
                    byte[] ct = ok.doFinal(pin.getBytes(StandardCharsets.UTF_8));
                    prefs(a).edit().putString("ct", Base64.encodeToString(ct, Base64.NO_WRAP))
                        .putString("iv", Base64.encodeToString(ok.getIV(), Base64.NO_WRAP)).apply();
                    r.ok("");
                }
            });
        } catch (Exception e) {
            remover(a);
            r.erro("Não foi possível preparar a biometria: " + e.getClass().getSimpleName());
        }
    }

    /** Pede a biometria e devolve o PIN. */
    static void desbloquear(final Activity a, final Resposta r) {
        try {
            SharedPreferences p = prefs(a);
            final byte[] ct = Base64.decode(p.getString("ct", ""), Base64.NO_WRAP);
            byte[] iv = Base64.decode(p.getString("iv", ""), Base64.NO_WRAP);
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore"); ks.load(null);
            SecretKey k = (SecretKey) ks.getKey(ALIAS, null);
            if (k == null || ct.length == 0) { remover(a); r.erro("Biometria não configurada. Use o PIN."); return; }
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, k, new GCMParameterSpec(128, iv));
            pedir(a, c, "Desbloquear o Coin Quest", r, new Cifra() {
                public void usar(Cipher ok) throws Exception {
                    r.ok(new String(ok.doFinal(ct), StandardCharsets.UTF_8));
                }
            });
        } catch (KeyPermanentlyInvalidatedException e) {
            remover(a);
            r.erro("As digitais do aparelho mudaram. Entre com o PIN e ative a biometria de novo.");
        } catch (Exception e) {
            r.erro("Biometria indisponível: " + e.getClass().getSimpleName() + ". Use o PIN.");
        }
    }

    // ---------- internos

    private interface Cifra { void usar(Cipher c) throws Exception; }

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    private static SecretKey novaChave() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore"); ks.load(null);
        ks.deleteEntry(ALIAS);
        KeyGenParameterSpec.Builder b = new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setUserAuthenticationRequired(true)
            .setInvalidatedByBiometricEnrollment(true);
        if (Build.VERSION.SDK_INT >= 30) b.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG);
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        kg.init(b.build());
        return kg.generateKey();
    }

    private static void pedir(final Activity a, Cipher c, String titulo, final Resposta r, final Cifra uso) {
        BiometricPrompt.Builder b = new BiometricPrompt.Builder(a).setTitle(titulo).setSubtitle("Coin Quest");
        if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG);
        b.setNegativeButton("Usar PIN", a.getMainExecutor(), new DialogInterface.OnClickListener() {
            public void onClick(DialogInterface d, int w) { r.erro("cancelado"); }
        });
        b.build().authenticate(new BiometricPrompt.CryptoObject(c), new CancellationSignal(), a.getMainExecutor(),
            new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult res) {
                    try { uso.usar(res.getCryptoObject().getCipher()); }
                    catch (Exception e) { r.erro("Falha ao usar a chave: " + e.getClass().getSimpleName()); }
                }

                @Override
                public void onAuthenticationError(int codigo, CharSequence msg) {
                    r.erro(codigo == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED || codigo == BiometricPrompt.BIOMETRIC_ERROR_CANCELED ? "cancelado" : String.valueOf(msg));
                }
            });
    }
}

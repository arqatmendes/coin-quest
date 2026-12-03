package br.coinquest.app;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Coin Quest: o app (pasta assets/www) roda num WebView servido pela origem segura
 * https://appassets.androidplatform.net/, sem acesso a arquivos do aparelho.
 * Os dados vêm direto da API da Pluggy (https://api.pluggy.ai) pelo próprio JavaScript.
 * A ponte CoinQuestNative só salva arquivos escolhidos pela pessoa e agenda avisos de fatura.
 */
public class MainActivity extends Activity {
    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + ASSET_HOST + "/www/index.html";
    private static final int SAVE_REQ = 42;
    private static final int FILE_REQ = 41;
    static final int MAX_ALERTAS = 20;

    private WebView web;
    private volatile boolean destroyed = false;
    private byte[] pendingSave;
    private ValueCallback<Uri[]> fileCallback;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        // sem print nem prévia nos apps recentes até o JS dizer o contrário (opção nas configurações)
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        web = new WebView(this);
        web.setBackgroundColor(0xFF11131A);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true); // o arquivo escolhido no seletor (extrato) chega como content://; a CSP da página impede outros usos
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        String versao = "1";
        try { versao = getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception ignored) { }
        s.setUserAgentString(s.getUserAgentString() + " CoinQuestAndroid/" + versao);
        web.addJavascriptInterface(new Bridge(), "CoinQuestNative");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        setContentView(web);
        // Android 13+: "voltar" pelo sistema novo (obrigatório a partir do targetSdk 35); antes disso vale onBackPressed
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                new android.window.OnBackInvokedCallback() { public void onBackInvoked() { voltar(); } });
        }
        // página única: sempre começa do zero (restoreState podia deixar a tela em branco)
        web.loadUrl(START_URL);
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) {
            web.evaluateJavascript("window.onAndroidPause && window.onAndroidPause()", null);
            web.onPause();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();
            js("window.onAndroidResume && window.onAndroidResume()");
        }
    }

    @Override
    protected void onDestroy() {
        destroyed = true;
        if (web != null) { web.removeJavascriptInterface("CoinQuestNative"); web.destroy(); }
        super.onDestroy();
    }

    @Override
    public void onBackPressed() { voltar(); }

    private void voltar() {
        web.evaluateJavascript("window.onAndroidBack ? window.onAndroidBack() : false", new ValueCallback<String>() {
            public void onReceiveValue(String value) {
                if (!"true".equals(value)) finish();
            }
        });
    }

    private void js(final String code) {
        runOnUiThread(new Runnable() { public void run() { if (!destroyed && web != null) web.evaluateJavascript(code, null); } });
    }

    private void openExternal(Uri uri) {
        if (!"https".equalsIgnoreCase(uri.getScheme())) return; // só abre links https no navegador
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException ignored) {
        } catch (Exception ignored) { }
    }

    // ---------- Servidor local dos arquivos do app ----------
    private static final Map<String, String> MIME;
    static {
        Map<String, String> m = new HashMap<String, String>();
        m.put("html", "text/html"); m.put("js", "text/javascript"); m.put("css", "text/css");
        m.put("json", "application/json"); m.put("webmanifest", "application/manifest+json");
        m.put("png", "image/png"); m.put("svg", "image/svg+xml"); m.put("woff2", "font/woff2");
        MIME = Collections.unmodifiableMap(m);
    }

    private WebResourceResponse asset(Uri uri) {
        String path = uri.getPath();
        if (path == null || path.contains("..")) return notFound();
        if (path.startsWith("/")) path = path.substring(1);
        if (path.endsWith("/")) path += "index.html";
        if (!path.startsWith("www/")) return notFound();
        String ext = path.substring(path.lastIndexOf('.') + 1).toLowerCase();
        String mime = MIME.containsKey(ext) ? MIME.get(ext) : "application/octet-stream";
        try {
            InputStream in = getAssets().open(path);
            WebResourceResponse r = new WebResourceResponse(mime, "UTF-8", in);
            Map<String, String> h = new HashMap<String, String>();
            h.put("Cache-Control", "no-cache");
            r.setResponseHeaders(h);
            return r;
        } catch (Exception e) {
            return notFound();
        }
    }

    private WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
    }

    class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (ASSET_HOST.equalsIgnoreCase(u.getHost())) return asset(u);
            return null; // demais pedidos (api.pluggy.ai) seguem normalmente pela rede
        }

        // API 24+ (o app roda a partir da API 23, que só tem a versão com String abaixo)
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
            return handle(req.getUrl());
        }

        @Override
        @SuppressWarnings("deprecation")
        public boolean shouldOverrideUrlLoading(WebView v, String url) {
            return handle(Uri.parse(url));
        }

        private boolean handle(Uri u) {
            if (ASSET_HOST.equalsIgnoreCase(u.getHost())) return false;
            openExternal(u);
            return true;
        }
    }

    /** Escolher arquivo (extrato OFX/CSV para a conferência). */
    class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = cb;
            Intent i = new Intent(Intent.ACTION_GET_CONTENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("*/*"); // OFX não tem um tipo padrão no Android
            try {
                startActivityForResult(Intent.createChooser(i, "Escolha o extrato (OFX ou CSV)"), FILE_REQ);
            } catch (Exception e) {
                fileCallback = null;
                return false;
            }
            return true;
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == FILE_REQ) {
            if (fileCallback != null) {
                Uri[] r = null;
                if (res == RESULT_OK && data != null && data.getData() != null) r = new Uri[] { data.getData() };
                fileCallback.onReceiveValue(r);
                fileCallback = null;
            }
            return;
        }
        if (req == SAVE_REQ) {
            boolean ok = false;
            if (res == RESULT_OK && data != null && data.getData() != null && pendingSave != null) {
                OutputStream out = null;
                try {
                    out = getContentResolver().openOutputStream(data.getData());
                    out.write(pendingSave);
                    ok = true;
                } catch (Exception ignored) {
                } finally {
                    try { if (out != null) out.close(); } catch (Exception ignored) { }
                }
            }
            pendingSave = null;
            js("window.__onNativeFileSaved && window.__onNativeFileSaved(" + ok + ")");
            return;
        }
        super.onActivityResult(req, res, data);
    }

    class Bridge {
        /** Salva um arquivo de texto (CSV) onde a pessoa escolher. */
        @JavascriptInterface
        public void saveFile(final String name, final String text) {
            runOnUiThread(new Runnable() { public void run() {
                try {
                    pendingSave = text.getBytes("UTF-8");
                    Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType(name.endsWith(".json") ? "application/json" : "text/csv");
                    i.putExtra(Intent.EXTRA_TITLE, name);
                    startActivityForResult(i, SAVE_REQ);
                } catch (Exception e) {
                    pendingSave = null;
                    js("window.__onNativeFileSaved && window.__onNativeFileSaved(false)");
                }
            }});
        }

        // ---------- biometria: o JS recebe a resposta em window.__bio(evento, valor)
        @JavascriptInterface
        public boolean bioDisponivel() { return Biometria.disponivel(MainActivity.this); }

        @JavascriptInterface
        public boolean bioAtiva() { return Biometria.ativa(MainActivity.this); }

        @JavascriptInterface
        public void bioRemover() { Biometria.remover(MainActivity.this); }

        @JavascriptInterface
        public void bioAtivar(final String pin) {
            runOnUiThread(new Runnable() { public void run() {
                Biometria.ativar(MainActivity.this, pin, resposta("ativada"));
            }});
        }

        @JavascriptInterface
        public void bioDesbloquear() {
            runOnUiThread(new Runnable() { public void run() {
                Biometria.desbloquear(MainActivity.this, resposta("pin"));
            }});
        }

        private Biometria.Resposta resposta(final String evento) {
            return new Biometria.Resposta() {
                public void ok(String valor) { js("window.__bio && window.__bio(" + q(evento) + "," + q(valor) + ")"); }
                public void erro(String motivo) { js("window.__bio && window.__bio('erro'," + q(motivo) + ")"); }
            };
        }

        /** Troca os avisos agendados: [{quando: ms, titulo, texto}, ...] (no máximo 20). Guardados para voltar após reiniciar. */
        @JavascriptInterface
        public void agendar(final String json) {
            runOnUiThread(new Runnable() { public void run() {
                pedirPermissaoNotificacao();
                getSharedPreferences("coinquest", MODE_PRIVATE).edit().putString("alertas", json).apply();
                Alerta.agendarTodos(MainActivity.this, json);
            }});
        }

        /** Bloqueia (true) ou libera (false) print e prévia nos apps recentes. */
        @JavascriptInterface
        public void setSeguro(final boolean seguro) {
            runOnUiThread(new Runnable() { public void run() {
                if (seguro) getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
            }});
        }

        /** "ok", "negada" ou "pendente" (Android 13+ ainda não perguntou). */
        @JavascriptInterface
        public String notifStatus() {
            try {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED)
                    return getSharedPreferences("coinquest", MODE_PRIVATE).getBoolean("pediu_notif", false) ? "negada" : "pendente";
                if (Build.VERSION.SDK_INT >= 24) {
                    android.app.NotificationManager nm = (android.app.NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                    if (!(Boolean) android.app.NotificationManager.class.getMethod("areNotificationsEnabled").invoke(nm)) return "negada";
                }
            } catch (Exception ignored) { }
            return "ok";
        }

        @JavascriptInterface
        public void abrirAjustesNotif() {
            runOnUiThread(new Runnable() { public void run() {
                try {
                    Intent i = new Intent("android.settings.APP_NOTIFICATION_SETTINGS");
                    i.putExtra("android.provider.extra.APP_PACKAGE", getPackageName());
                    startActivity(i);
                } catch (Exception e) {
                    try { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))); } catch (Exception ignored) { }
                }
            }});
        }
    }

    /** Texto JS entre aspas, sem quebrar o código (aspas, barras, quebras de linha, U+2028/9, "<"). */
    static String q(String s) {
        if (s == null) s = "";
        StringBuilder sb = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch == '"') sb.append("\\\"");
            else if (ch == '\\') sb.append("\\\\");
            else if (ch < 0x20 || ch == '<' || ch == '\u2028' || ch == '\u2029') sb.append(String.format("\\u%04x", (int) ch));
            else sb.append(ch);
        }
        return sb.append("\"").toString();
    }

    private void pedirPermissaoNotificacao() {
        if (Build.VERSION.SDK_INT < 33) return;
        String perm = "android.permission.POST_NOTIFICATIONS";
        if (checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED) return;
        SharedPreferences p = getSharedPreferences("coinquest", MODE_PRIVATE);
        if (p.getBoolean("pediu_notif", false)) return; // pergunta uma vez só
        p.edit().putBoolean("pediu_notif", true).apply();
        requestPermissions(new String[] { perm }, 7);
    }
}

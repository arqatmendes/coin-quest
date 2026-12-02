package br.coinquest.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

/**
 * Coin Quest: o app (pasta assets/www) roda num WebView servido pela origem segura
 * https://appassets.androidplatform.net/, sem acesso a arquivos do aparelho.
 * Os dados vêm direto da API da Pluggy (https://api.pluggy.ai) pelo próprio JavaScript.
 */
public class MainActivity extends Activity {
    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + ASSET_HOST + "/www/index.html";

    private WebView web;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this);
        web.setBackgroundColor(0xFF11131A);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setUserAgentString(s.getUserAgentString() + " CoinQuestAndroid/1.0");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new WebChromeClient());
        setContentView(web);
        if (b != null) web.restoreState(b); else web.loadUrl(START_URL);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onDestroy() {
        if (web != null) web.destroy();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.onAndroidBack ? window.onAndroidBack() : false", new ValueCallback<String>() {
            public void onReceiveValue(String value) {
                if (!"true".equals(value)) finish();
            }
        });
    }

    private void openExternal(Uri uri) {
        String sch = uri.getScheme();
        if (!"https".equalsIgnoreCase(sch)) return; // só abre links https no navegador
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

        // API 24+ (sem @Override porque o projeto compila contra a API 23)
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
}

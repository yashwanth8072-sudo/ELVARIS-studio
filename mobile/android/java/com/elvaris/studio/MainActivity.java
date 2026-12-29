package com.elvaris.studio;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

/** Shows the app (the files of dist/, inside this package) and lends it the few things only Android can do. */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net", START = "https://" + HOST + "/index.html";
    private static final int PICK = 7;
    private FrameLayout root;
    private WebView web;
    private View full;
    private WebChromeClient.CustomViewCallback fullDone;
    private ValueCallback<Uri[]> picked;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) {   // the page lies between the system bars and above the keyboard
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override public WindowInsets onApplyWindowInsets(View v, WindowInsets w) {
                    Insets i = w.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                    v.setPadding(i.left, i.top, i.right, i.bottom);
                    return WindowInsets.CONSUMED;
                }
            });
        }
        colours();
        open();
    }

    /** the colours chosen in the app are remembered here, because the window stands before the page does */
    private boolean dark() { return getPreferences(MODE_PRIVATE).getBoolean("dark", false); }
    private int ground() { return dark() ? Color.BLACK : Color.rgb(0xff, 0xd6, 0x0a); }

    /** the bars of the phone take the colour of the page; their signs are dark on yellow and light on black */
    private void colours() {
        root.setBackgroundColor(ground());
        if (web != null) web.setBackgroundColor(ground());
        getWindow().setStatusBarColor(ground());
        getWindow().setNavigationBarColor(ground());
        if (Build.VERSION.SDK_INT >= 30) {
            int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) c.setSystemBarsAppearance(dark() ? 0 : light, light);
        } else getWindow().getDecorView().setSystemUiVisibility(dark() ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
    }

    private void open() {
        web = new WebView(this);
        web.setBackgroundColor(ground());
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(Math.min(130, s.getTextZoom()));
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        web.addJavascriptInterface(new Phone(), "ElvarisNative");
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Chrome());
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        web.loadUrl(START);
    }

    /** the back button first closes sheets and goes up inside the app; at the top the app steps aside and keeps its work */
    @Override public void onBackPressed() {
        if (full != null) { fullDone.onCustomViewHidden(); return; }
        web.evaluateJavascript("!!(window.elvarisBack && window.elvarisBack())", new ValueCallback<String>() {
            @Override public void onReceiveValue(String handled) { if (!"true".equals(handled)) moveTaskToBack(true); }
        });
    }

    @Override protected void onDestroy() {
        if (web != null) { root.removeView(web); web.destroy(); web = null; }
        super.onDestroy();
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code != PICK || picked == null) return;
        Uri[] out = null;
        if (result == RESULT_OK && data != null) {
            ClipData many = data.getClipData();
            if (many != null) { out = new Uri[many.getItemCount()]; for (int i = 0; i < out.length; i++) out[i] = many.getItemAt(i).getUri(); }
            else if (data.getData() != null) out = new Uri[] { data.getData() };
        }
        picked.onReceiveValue(out);
        picked = null;
    }

    private static String type(String f) {
        String e = f.substring(f.lastIndexOf('.') + 1);
        switch (e) {
            case "html": return "text/html";
            case "js": case "mjs": return "text/javascript";
            case "css": return "text/css";
            case "json": case "webmanifest": return "application/json";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "ttf": return "font/ttf";
            case "wasm": return "application/wasm";
            case "md": case "txt": return "text/plain";
            default: return "application/octet-stream";
        }
    }

    private class Pages extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) {
            Uri u = q.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String f = u.getPath() == null || u.getPath().length() < 2 ? "index.html" : u.getPath().substring(1);
            Map<String, String> head = new HashMap<>();
            head.put("Cache-Control", "no-cache");
            head.put("Cross-Origin-Opener-Policy", "same-origin");
            head.put("Cross-Origin-Embedder-Policy", "require-corp");
            String t = type(f), enc = t.startsWith("text/") || t.endsWith("json") ? "utf-8" : null;
            try {
                InputStream in = getAssets().open("www/" + f);
                return new WebResourceResponse(t, enc, 200, "OK", head, in);
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", head, new ByteArrayInputStream(new byte[0]));
            }
        }

        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest q) {
            Uri u = q.getUrl();
            if (HOST.equals(u.getHost())) return false;
            if ("https".equals(u.getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { /* no browser */ }
            return true;
        }

        /** Android took the page's memory away: start it again, the app continues where it stopped */
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            root.removeView(v);
            v.destroy();
            if (picked != null) { picked.onReceiveValue(null); picked = null; }
            open();
            return true;
        }
    }

    private class Chrome extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
            if (picked != null) picked.onReceiveValue(null);
            picked = done;
            Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE);
            java.util.ArrayList<String> kinds = new java.util.ArrayList<>();
            for (String t : p.getAcceptTypes()) for (String x : t.split(",")) if (x.contains("/")) kinds.add(x.trim());
            i.setType(kinds.size() == 1 ? kinds.get(0) : "*/*");
            if (kinds.size() > 1) i.putExtra(Intent.EXTRA_MIME_TYPES, kinds.toArray(new String[0]));
            i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            try { startActivityForResult(i, PICK); return true; } catch (ActivityNotFoundException e) { picked = null; return false; }
        }

        @Override public void onShowCustomView(View v, CustomViewCallback done) {
            full = v; fullDone = done;
            v.setBackgroundColor(Color.BLACK);
            root.addView(v, new FrameLayout.LayoutParams(-1, -1));
        }

        @Override public void onHideCustomView() { if (full != null) root.removeView(full); full = null; fullDone = null; }
    }

    /** window.ElvarisNative, see src/local/device.js. Files go into the gallery (album ELVARIS) or into Download/ELVARIS. */
    private class Phone {
        private final Map<String, OutputStream> open = new HashMap<>();

        @JavascriptInterface public synchronized String begin(String name, String type, double size) {
            boolean video = type.startsWith("video/"), image = type.startsWith("image/");
            Uri where = video ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : image ? MediaStore.Images.Media.EXTERNAL_CONTENT_URI : MediaStore.Downloads.EXTERNAL_CONTENT_URI;
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, type);
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, (video ? Environment.DIRECTORY_MOVIES : image ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOWNLOADS) + "/ELVARIS");
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri u = null;
            try {
                u = getContentResolver().insert(where, v);
                OutputStream out = u == null ? null : getContentResolver().openOutputStream(u);
                if (out == null) return "";
                open.put(u.toString(), out);
                return u.toString();
            } catch (Exception e) { if (u != null) remove(u); return ""; }
        }

        @JavascriptInterface public synchronized boolean chunk(String id, String base64) {
            try { open.get(id).write(Base64.decode(base64, Base64.DEFAULT)); return true; } catch (Exception e) { return false; }
        }

        @JavascriptInterface public synchronized String end(String id) {
            try {
                open.remove(id).close();
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                getContentResolver().update(Uri.parse(id), v, null, null);
                return id;
            } catch (Exception e) { return ""; }
        }

        /** throws away a file that this page began and could not finish */
        @JavascriptInterface public synchronized void drop(String id) {
            OutputStream out = open.remove(id);
            if (out == null) return;
            try { out.close(); } catch (IOException e) { /* it is deleted anyway */ }
            remove(Uri.parse(id));
        }

        private void remove(Uri u) { try { getContentResolver().delete(u, null, null); } catch (Exception e) { /* already gone */ } }

        /** is a file saved earlier still in the gallery? */
        @JavascriptInterface public boolean has(String uri) {
            try (InputStream in = getContentResolver().openInputStream(Uri.parse(uri))) { return in != null; } catch (Exception e) { return false; }
        }

        @JavascriptInterface public void share(final String uri, final String type) {
            runOnUiThread(new Runnable() { @Override public void run() {
                Uri u = Uri.parse(uri);
                Intent i = new Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                i.setClipData(ClipData.newRawUri("", u));
                startActivity(Intent.createChooser(i, null));
            } });
        }

        @JavascriptInterface public void theme(final boolean dark) {
            runOnUiThread(new Runnable() { @Override public void run() { getPreferences(MODE_PRIVATE).edit().putBoolean("dark", dark).apply(); colours(); } });
        }

        @JavascriptInterface public void awake(final boolean on) {
            runOnUiThread(new Runnable() { @Override public void run() {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } });
        }

        @JavascriptInterface public void copy(final String text) {
            runOnUiThread(new Runnable() { @Override public void run() { ((ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("ELVARIS", text)); } });
        }

        @JavascriptInterface public String paste() {
            try { ClipData c = ((ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE)).getPrimaryClip(); return c == null || c.getItemCount() == 0 ? "" : String.valueOf(c.getItemAt(0).coerceToText(MainActivity.this)); } catch (Exception e) { return ""; }
        }
    }
}

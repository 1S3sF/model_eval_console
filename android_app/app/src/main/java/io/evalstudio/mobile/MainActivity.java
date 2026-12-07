package io.evalstudio.mobile;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

public final class MainActivity extends Activity {
    private static final String START = "file:///android_asset/start.html";
    private WebView webView;
    private FilePicker filePicker;
    private ExportBridge exporter;
    private TextView title;
    private String address = "";

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        filePicker = new FilePicker(this); exporter = new ExportBridge(this);
        LinearLayout layout = createLayout();
        webView = new WebView(this); configureWebView();
        layout.addView(webView, new LinearLayout.LayoutParams(-1, 0, 1)); setContentView(layout);
        layout.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(), insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        address = ServerSettings.read(this);
        if (saved == null || webView.restoreState(saved) == null) load(address);
    }

    private LinearLayout createLayout() {
        LinearLayout layout = new LinearLayout(this); layout.setOrientation(LinearLayout.VERTICAL); layout.setBackgroundColor(Color.rgb(245, 244, 239));
        LinearLayout toolbar = new LinearLayout(this); toolbar.setPadding(20, 4, 12, 4); toolbar.setGravity(16); toolbar.setBackgroundColor(Color.rgb(24, 50, 45));
        title = new TextView(this); title.setText("序衡工作台"); title.setTextColor(Color.rgb(250, 243, 224)); title.setTextSize(18);
        toolbar.addView(title, new LinearLayout.LayoutParams(0, -2, 1));
        Button settings = new Button(this); settings.setText("服务设置"); settings.setTextSize(14); settings.setTextColor(Color.rgb(255, 224, 160)); settings.setBackgroundColor(Color.TRANSPARENT);
        settings.setOnClickListener(view -> ServerSettings.show(this, this::load)); toolbar.addView(settings);
        layout.addView(toolbar, new LinearLayout.LayoutParams(-1, -2)); return layout;
    }

    @SuppressLint("SetJavaScriptEnabled") private void configureWebView() {
        WebSettings settings = webView.getSettings(); settings.setJavaScriptEnabled(true); settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false); settings.setAllowContentAccess(true); settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW); settings.setSafeBrowsingEnabled(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false);
        webView.setBackgroundColor(Color.rgb(245, 244, 239));
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) { filePicker.show(callback); return true; }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) { return handleNavigation(request.getUrl()); }
            @Override public void onPageFinished(WebView view, String url) {
                title.setText("序衡工作台");
                if (sameOrigin(url)) exporter.attach(view, origin(Uri.parse(address)));
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) Toast.makeText(MainActivity.this, "无法连接工作台，请检查服务地址和网络。", Toast.LENGTH_LONG).show();
            }
        });
    }

    private void load(String selected) { address = selected; title.setText(selected.isEmpty() ? "序衡工作台" : "正在连接…"); webView.loadUrl(selected.isEmpty() ? START : selected); }
    private Uri origin(Uri uri) { return Uri.parse(uri.getScheme() + "://" + uri.getEncodedAuthority()); }
    private boolean sameOrigin(String url) { return !address.isEmpty() && origin(Uri.parse(url)).equals(origin(Uri.parse(address))); }

    private boolean handleNavigation(Uri uri) {
        if (sameOrigin(uri.toString()) || START.equals(uri.toString())) return false;
        if ("https".equals(uri.getScheme()) || "http".equals(uri.getScheme())) {
            try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); } catch (android.content.ActivityNotFoundException error) { Toast.makeText(this, "没有可用的浏览器。", Toast.LENGTH_SHORT).show(); }
        }
        return true;
    }

    @Override protected void onActivityResult(int request, int result, Intent intent) {
        super.onActivityResult(request, result, intent);
        if (request == FilePicker.REQUEST) filePicker.complete(result, intent);
        if (request == ExportBridge.REQUEST) exporter.complete(result, intent);
    }
    @Override protected void onSaveInstanceState(Bundle saved) { webView.saveState(saved); super.onSaveInstanceState(saved); }
    @Override public void onBackPressed() { if (webView.canGoBack()) webView.goBack(); else super.onBackPressed(); }
    @Override protected void onDestroy() { filePicker.cancel(); exporter.dispose(); webView.destroy(); super.onDestroy(); }
}

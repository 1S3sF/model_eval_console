package io.evalstudio.mobile;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebView;
import android.widget.Toast;
import org.json.JSONObject;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

final class ExportBridge {
    static final int REQUEST = 1002;
    private static final int MAX_BYTES = 8 * 1024 * 1024;
    private final Activity activity;
    private byte[] pending;
    private WebMessagePort channel;

    ExportBridge(Activity activity) { this.activity = activity; }

    void attach(WebView webView, Uri origin) {
        if (channel != null) channel.close();
        WebMessagePort[] ports = webView.createWebMessageChannel();
        channel = ports[0];
        channel.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort port, WebMessage message) {
                activity.runOnUiThread(() -> beginSave(message.getData()));
            }
        });
        String script = "(function(){function bind(e){if(e.data!=='evalstudio-export-port'||!e.ports[0])return;var p=e.ports[0];window.evalStudioSaveFile=function(file){p.postMessage(JSON.stringify(file));};window.removeEventListener('message',bind);}window.addEventListener('message',bind);})();";
        webView.evaluateJavascript(script, ignored -> webView.postWebMessage(new WebMessage("evalstudio-export-port", new WebMessagePort[]{ports[1]}), origin));
    }

    private void beginSave(String encoded) {
        if (pending != null) { notifyUser("请先完成或取消上一次保存。"); return; }
        try {
            JSONObject file = new JSONObject(encoded);
            byte[] content = file.getString("content").getBytes(StandardCharsets.UTF_8);
            if (content.length > MAX_BYTES) throw new IllegalArgumentException("导出文件不能超过8MB。");
            String name = file.getString("filename").replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
            String mime = file.optString("contentType", "text/plain").split(";")[0];
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(mime).putExtra(Intent.EXTRA_TITLE, name);
            pending = content; activity.startActivityForResult(intent, REQUEST);
        } catch (Exception error) { pending = null; notifyUser("无法准备导出文件，请检查文件格式。"); }
    }

    void complete(int result, Intent intent) {
        byte[] content = pending; pending = null;
        if (result != Activity.RESULT_OK || intent == null || intent.getData() == null || content == null) return;
        try (OutputStream stream = activity.getContentResolver().openOutputStream(intent.getData())) {
            if (stream == null) throw new IllegalStateException("文件不可写");
            stream.write(content); notifyUser("文件已保存。");
        } catch (Exception error) { notifyUser("保存失败，请重新选择文件位置。"); }
    }

    void dispose() { pending = null; if (channel != null) { channel.close(); channel = null; } }
    private void notifyUser(String message) { Toast.makeText(activity, message, Toast.LENGTH_LONG).show(); }
}

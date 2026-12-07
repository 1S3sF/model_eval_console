package io.evalstudio.mobile;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.webkit.ValueCallback;

final class FilePicker {
    static final int REQUEST = 1001;
    private final Activity activity;
    private ValueCallback<Uri[]> pending;

    FilePicker(Activity activity) { this.activity = activity; }

    void show(ValueCallback<Uri[]> callback) {
        cancel(); pending = callback;
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        activity.startActivityForResult(intent, REQUEST);
    }

    void complete(int result, Intent intent) {
        if (pending == null) return;
        pending.onReceiveValue(result == Activity.RESULT_OK && intent != null && intent.getData() != null ? new Uri[]{intent.getData()} : null);
        pending = null;
    }

    void cancel() { if (pending != null) { pending.onReceiveValue(null); pending = null; } }
}

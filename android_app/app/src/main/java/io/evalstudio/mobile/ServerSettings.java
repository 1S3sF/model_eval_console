package io.evalstudio.mobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.net.Uri;
import android.widget.EditText;
import android.widget.Toast;
import java.util.function.Consumer;

final class ServerSettings {
    private static final String STORE = "evalstudio_settings";
    private static final String ADDRESS = "server_address";

    static String read(Context context) {
        return context.getSharedPreferences(STORE, Context.MODE_PRIVATE).getString(ADDRESS, "");
    }

    static Uri validate(String value) {
        Uri uri = Uri.parse(value.trim());
        String host = uri.getHost();
        boolean https = "https".equals(uri.getScheme());
        boolean local = isPrivateAddress(host);
        if (host == null || uri.getUserInfo() != null || uri.getFragment() != null || uri.getQuery() != null || (!https && !("http".equals(uri.getScheme()) && local))) {
            throw new IllegalArgumentException("请填写 HTTPS 地址；同一 Wi-Fi 可使用电脑的局域网 HTTP 地址。不能填 127.0.0.1 或模型 API 地址。");
        }
        return uri;
    }

    private static boolean isPrivateAddress(String host) {
        if (host == null || !host.matches("[0-9.]+")) return false;
        String[] parts = host.split("\\.", -1);
        if (parts.length != 4) return false;
        int[] numbers = new int[4];
        try {
            for (int index = 0; index < 4; index++) {
                numbers[index] = Integer.parseInt(parts[index]);
                if (numbers[index] < 0 || numbers[index] > 255) return false;
            }
        } catch (NumberFormatException error) { return false; }
        return numbers[0] == 10 || (numbers[0] == 192 && numbers[1] == 168) || (numbers[0] == 172 && numbers[1] >= 16 && numbers[1] <= 31);
    }

    static void show(Activity activity, Consumer<String> connected) {
        EditText input = new EditText(activity);
        input.setSingleLine(true);
        input.setHint("https://你的工作台服务地址");
        input.setText(read(activity));
        input.setPadding(32, 20, 32, 20);
        AlertDialog dialog = new AlertDialog.Builder(activity).setTitle("工作台服务地址")
            .setMessage("填写已运行本工具后端的网页地址。Dify 和模型地址请在工作台内配置；APK 不包含后端或密钥。")
            .setView(input).setNegativeButton("取消", null).setNeutralButton("离线欢迎页", (selected, which) -> {
                activity.getSharedPreferences(STORE, Context.MODE_PRIVATE).edit().remove(ADDRESS).apply(); connected.accept("");
            }).setPositiveButton("保存并连接", null).create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            try {
                String address = validate(input.getText().toString()).toString();
                activity.getSharedPreferences(STORE, Context.MODE_PRIVATE).edit().putString(ADDRESS, address).apply();
                dialog.dismiss(); connected.accept(address);
            } catch (IllegalArgumentException error) { Toast.makeText(activity, error.getMessage(), Toast.LENGTH_LONG).show(); }
        }));
        dialog.show();
    }
}

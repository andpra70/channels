package it.channels.telegram2sms;

import android.content.*;
import android.net.*;
import android.os.BatteryManager;
import org.json.*;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.net.HttpURLConnection;

final class Central {
    private final String base, key;
    Central(String base, String key) {
        this.base = base;
        this.key = key;
    }

    static JSONObject report(Context context, boolean sms, long ack) throws JSONException {
        Intent b = context.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        int level = b == null ? -1 : b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
        int scale = b == null ? 0 : b.getIntExtra(BatteryManager.EXTRA_SCALE, 0);
        int percent = level < 0 || scale <= 0 ? -1 : Math.round(100f * level / scale);
        ConnectivityManager manager = context.getSystemService(ConnectivityManager.class);
        NetworkCapabilities caps = manager.getNetworkCapabilities(manager.getActiveNetwork());
        String network = caps == null ? "Offline"
                : caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) ? "VPN"
                : caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ? "Wi-Fi"
                : caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) ? "Mobile"
                : caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) ? "Ethernet" : "Altro";
        return new JSONObject().put("battery", percent)
                .put("charging", context.getSystemService(BatteryManager.class).isCharging())
                .put("network", network).put("sms", sms).put("ack", ack);
    }

    JSONObject post(String endpoint, JSONObject data) throws IOException, JSONException {
        HttpURLConnection conn = (HttpURLConnection) new URL(base + "api/device/" + endpoint).openConnection();
        try {
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(20000);
            conn.setRequestMethod("POST");
            conn.setRequestProperty("Authorization", "Bearer " + key);
            conn.setRequestProperty("Content-Type","application/json");
            conn.setDoOutput(true);
            try (OutputStream out = conn.getOutputStream()) {
                out.write(data.toString().getBytes(StandardCharsets.UTF_8));
            }
            int code = conn.getResponseCode();
            if (code != 200) {
                Relay.activity.event("Bun " + endpoint + " · HTTP " + code +
                    (code == 401 ? " · verifica DEVICE_TOKEN" : code == 403 ? " · verifica host" :
                    code == 404 ? " · verifica il percorso /channels/" : ""));
                throw new IOException();
            }
            try (BufferedReader in = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"))) {
                StringBuilder json = new StringBuilder();
                String line;
                while ((line = in.readLine()) != null) json.append(line);
                return new JSONObject(json.toString());
            }
        } finally { conn.disconnect(); }
    }
}

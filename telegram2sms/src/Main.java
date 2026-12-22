package it.channels.telegram2sms;

import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.os.*;
import android.view.*;
import android.widget.*;
import static android.content.pm.PackageManager.PERMISSION_GRANTED;

public class Main extends Activity {
    EditText token, server;
    TextView status, messages, diagnostics;
    String shownEvents;
    String displayed;
    final Handler handler = new Handler(Looper.getMainLooper());
    final Runnable refresh = new Runnable() {
        public void run() {
            long since = Relay.pollingSince;
            status.setText((Relay.running ? Relay.mode() + "\n" : "") + Relay.state + (since == 0 ? "" : "\nSincronizzazione Bun · " +
                    ((SystemClock.elapsedRealtime() - since) / 1000) + " s"));
            showMessages();
            findViewById(R.id.shareInbox).setVisibility(InboxRequest.pending() != null ? View.VISIBLE : View.GONE);
            boolean granted = checkSelfPermission(Manifest.permission.SEND_SMS) == PERMISSION_GRANTED;
            findViewById(R.id.enableSms).setVisibility(granted ? View.GONE : View.VISIBLE);
            ((Button)findViewById(R.id.start)).setText(granted ? "Avvia Telegram e inoltro SMS" : "Avvia solo ricezione Telegram");
            findViewById(R.id.start).setEnabled(!Relay.running);
            handler.postDelayed(this, 1000);
        }
    };

    private void showMessages() {
        String events = Relay.activity.read();
        if (!events.equals(shownEvents)) {
            diagnostics.setText(events);
            shownEvents = events;
        }
        String snapshot = Relay.log.read();
        if (!snapshot.equals(displayed)) {
            messages.setText(snapshot);
            displayed = snapshot;
        }
    }

    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        setContentView(R.layout.main);
        View root = findViewById(android.R.id.content);
        root.setOnApplyWindowInsetsListener((v, i) -> {
            v.setPadding(i.getSystemWindowInsetLeft(), i.getSystemWindowInsetTop(),
                         i.getSystemWindowInsetRight(), i.getSystemWindowInsetBottom());
            return i;
        });
        SharedPreferences prefs = getSharedPreferences("relay", MODE_PRIVATE);
        // Fino alla 2.1 la chiave del cursore includeva anche la chat.
        if (prefs.contains("owner")) {
            String cursor = "ack:" + prefs.getString("server", "");
            String legacy = cursor + prefs.getString("owner", "");
            SharedPreferences.Editor migration = prefs.edit().remove("owner").remove(legacy);
            if (prefs.contains(legacy)) migration.putLong(cursor, prefs.getLong(legacy, 0));
            migration.apply();
        }
        server = findViewById(R.id.server);
        server.setText(prefs.getString("server", "https://belle.iliadboxos.it/channels/"));
        token = findViewById(R.id.token);
        status = findViewById(R.id.status);
        messages = findViewById(R.id.messages);
        diagnostics = findViewById(R.id.diagnostics);
        Relay.activity.event("Schermata aperta · v2.4 · Android API " + Build.VERSION.SDK_INT);
        findViewById(R.id.copy).setOnClickListener(v -> {
            getSystemService(ClipboardManager.class).setPrimaryClip(
                    ClipData.newPlainText("Diagnostica Telegram2SMS", Relay.activity.read()));
            Toast.makeText(this, "Diagnostica copiata", Toast.LENGTH_SHORT).show();
        });
        findViewById(R.id.expand).setOnClickListener(v -> {
            boolean expand = diagnostics.getMaxLines() == 12;
            diagnostics.setMaxLines(expand ? Integer.MAX_VALUE : 12);
            ((Button)v).setText(expand ? "Riduci" : "Espandi");
        });
        findViewById(R.id.reset).setOnClickListener(v -> {
            Relay.activity.clear();
            showMessages();
        });
        findViewById(R.id.clear).setOnClickListener(v -> {
            Relay.log.clear();
            showMessages();
        });
        token.setText(prefs.getString("deviceKey", ""));
        findViewById(R.id.enableSms).setOnClickListener(v ->
                requestPermissions(new String[]{Manifest.permission.SEND_SMS}, 2));
        findViewById(R.id.shareInbox).setOnClickListener(v ->
                InboxPicker.open(this, InboxRequest.pending()));
        findViewById(R.id.settings).setOnClickListener(v -> startActivity(new Intent(
                android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                android.net.Uri.parse("package:" + getPackageName()))));
        findViewById(R.id.stop).setOnClickListener(v -> stopService(new Intent(this, Relay.class)));
        findViewById(R.id.start).setOnClickListener(v -> {
            Relay.activity.event("Avvio richiesto");
            String key = token.getText().toString().trim();
            String base;
            try { base = ServerUrl.normalize(server.getText().toString()); }
            catch (IllegalArgumentException error) {
                server.setError("Usa http://host[:porta]/channels o https://host[:porta]/channels");
                return;
            }
            if (base.startsWith("http://")) {
                Relay.activity.event("HTTP · chiave e comandi in chiaro");
                Toast.makeText(this, "HTTP espone la chiave e i comandi. Preferisci HTTPS.", Toast.LENGTH_LONG).show();
            }
            if (!key.matches("[A-Za-z0-9_-]{32,128}")) { token.setError("Inserisci DEVICE_TOKEN di Bun"); return; }
            prefs.edit().remove("token").putString("server", base).putString("deviceKey", key).apply();
            start();
            if (Build.VERSION.SDK_INT >= 33 &&
                    checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
            }
        });
    }

    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code, names, results);
        if (code == 2) {
            boolean granted = checkSelfPermission(Manifest.permission.SEND_SMS) == PERMISSION_GRANTED;
            String info = granted ? (Relay.running ? "Ferma e riavvia il servizio per inoltrare SMS." : "Permesso SMS concesso.")
                    : "SMS negati. Puoi ricevere Telegram. Controlla Autorizzazioni app.";
            Relay.activity.event(info);
            Toast.makeText(this, info, Toast.LENGTH_LONG).show();
        }
        if (code == 1 && (results.length == 0 || results[0] != PERMISSION_GRANTED)) {
            Relay.activity.event("Notifiche non autorizzate · ricezione indipendente");
        }
    }

    void start() {
        Relay.activity.event("Connessione alla centrale Bun");
        try { startForegroundService(new Intent(this, Relay.class)); }
        catch (RuntimeException e) {
            Relay.state = "Avvio fallito · " + e.getClass().getSimpleName();
            Relay.activity.event(Relay.state);
        }
    }
    protected void onResume() { super.onResume(); handler.post(refresh); }
    protected void onPause() { handler.removeCallbacks(refresh); super.onPause(); }
}

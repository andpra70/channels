package it.channels.telegram2sms;

import android.app.*;
import android.content.*;
import android.os.IBinder;
import android.telephony.SmsManager;
import org.json.*;
import java.io.*;
import java.util.ArrayList;

public class Relay extends Service {
    static final ReceiveLog log = new ReceiveLog();
    static final ReceiveLog activity = new ReceiveLog("Nessuna attività");
    static volatile long pollingSince;
    static volatile String state = "Inoltro fermo";
    static volatile boolean running;
    private static volatile boolean smsEnabled;

    static String mode() {
        return smsEnabled ? "Telegram RX · inoltro SMS attivo" : "Telegram RX · solo ricezione";
    }

    private boolean smsGranted() {
        return checkSelfPermission(android.Manifest.permission.SEND_SMS)
                == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }
    private volatile boolean active;
    private Thread worker;
    private SharedPreferences prefs;
    private Central central;
    private String token, cursor;
    private int submitted;
    private final CommandRouter commands = new CommandRouter();
    private TelegramReplies replies;
    private SmsTracker tracker;

    public IBinder onBind(Intent intent) { return null; }

    public int onStartCommand(Intent intent, int flags, int id) {
        if ("STOP".equals(intent.getAction())) {
            activity.event("Stop dalla notifica");
            state = "Inoltro fermo";
            active = false;
            stopSelf();
            return START_NOT_STICKY;
        }
        if (active) return START_NOT_STICKY;
        smsEnabled = smsGranted();
        NotificationManager manager = getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel("relay", "Inoltro SMS", NotificationManager.IMPORTANCE_LOW));
        PendingIntent stop = PendingIntent.getService(this, 1, new Intent(this, Relay.class).setAction("STOP"), PendingIntent.FLAG_IMMUTABLE);
        startForeground(1, new Notification.Builder(this, "relay")
            .setSmallIcon(android.R.drawable.stat_notify_chat)
            .setContentTitle("Telegram → SMS")
            .setContentText(mode())
            .setContentIntent(PendingIntent.getActivity(this, 0, new Intent(this, Main.class), PendingIntent.FLAG_IMMUTABLE))
            .setOngoing(true).addAction(0, "Stop", stop).build());
        prefs = getSharedPreferences("relay", MODE_PRIVATE);
        token = prefs.getString("deviceKey", "");
        String base = prefs.getString("server", "");
        central = new Central(base, token);
        cursor = "ack:" + base;
        replies = new TelegramReplies(central);
        tracker = new SmsTracker(this);
        commands.register("sms", this::send);
        commands.register("readsms", (messageId, text, reply) -> {
            synchronized (InboxRequest.class) {
                return active ? InboxRequest.request(text, reply) : "Servizio fermo";
            }
        });
        active = running = true;
        state = "Connessione a Bun…";
        activity.event("Servizio avviato · " + mode());
        worker = new Thread(() -> {
            try { listen(); }
            catch (RuntimeException e) { fail("Errore del servizio · " + e.getClass().getSimpleName()); }
        });
        worker.start();
        return START_NOT_STICKY;
    }

    private void listen() {
        long ack = prefs.getLong(cursor, 0);
        while (active) {
            try {
                pollingSince = android.os.SystemClock.elapsedRealtime();
                JSONObject report = Central.report(this, smsEnabled && smsGranted(), ack);
                JSONArray jobs = central.post("sync", report).getJSONArray("result");
                if (!active) return;
                state = "Bun connesso · aggiornamento ogni 15 s";
                activity.event("Bun HTTP 200 · comandi " + jobs.length());
                for (int i = 0; active && i < jobs.length(); i++) {
                    JSONObject job = jobs.getJSONObject(i);
                    long id = job.getLong("id");
                    String text = job.getString("text");
                    if (id <= ack) continue;
                    if (!prefs.edit().putLong(cursor, id).commit()) {
                        fail("Impossibile salvare lo stato. Inoltro fermo.");
                        return;
                    }
                    ack = id;
                    String result = commands.dispatch(id, text, answer -> replies.send(id, answer));
                    activity.event("RX #" + id + " · " + result);
                    log.add(id, text.replace(token, "[token]"), result);
                }
            } catch (IOException | JSONException e) {
                if (!active) return;
                state = "Bun non raggiungibile o risposta non valida";
                activity.event(e.getClass().getSimpleName() + " · riprovo tra 15 s");
            } finally { pollingSince = 0; }
            try { Thread.sleep(15000); } catch (InterruptedException stopped) { return; }
        }
    }

    private String send(long id, String text, java.util.function.Consumer<String> reply) {
        Command cmd = Command.parse(text);
        if (cmd == null) {
            String usage = "SMS non inviato · usa sms|telefono|testo";
            reply.accept(usage);
            return usage;
        }
        if (!smsEnabled || !smsGranted()) {
            smsEnabled = false;
            String reason = "SMS non inviato · solo ricezione, verifica il permesso SMS e riavvia il servizio";
            reply.accept(reason);
            return reason;
        }
        boolean tracked = false;
        try {
            SmsManager sms = SmsManager.getDefault();
            ArrayList<String> parts = sms.divideMessage(cmd.body);
            if (!active) return "Inoltro fermo";
            activity.event("Invio SMS · " + parts.size() + " segmenti");
            ArrayList<PendingIntent> callbacks = tracker.watch(id, parts.size(), reply);
            tracked = true;
            sms.sendMultipartTextMessage(cmd.phone, null, parts, callbacks, null);
            state = "Richieste affidate ad Android: " + (++submitted) + " · Ultimo SMS: " + parts.size() + " segmenti";
            return "SMS affidato ad Android · Segmenti: " + parts.size();
        } catch (RuntimeException error) {
            activity.event("Errore SMS · " + error.getClass().getSimpleName());
            state = "Invio fallito. Controlla SIM e permesso SMS.";
            if (tracked) tracker.finish(id, state);
            else reply.accept(state);
            return state;
        }
    }

    private void fail(String message) {
        if (!active) return;
        active = false;
        activity.event(message);
        state = message;
        stopSelf();
    }

    public void onDestroy() {
        if (active || state.startsWith("In ascolto") || state.startsWith("Richieste")) state = "Inoltro fermo";
        activity.event("Servizio arrestato");
        pollingSince = 0;
        active = running = false;
        if (worker != null) worker.interrupt();
        if (tracker != null) tracker.close();
        InboxRequest.close();
        if (replies != null) replies.close();
        super.onDestroy();
    }
}

package it.channels.telegram2sms;

import android.app.*;
import android.content.*;
import android.os.*;
import android.telephony.SmsManager;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Consumer;

final class SmsTracker extends BroadcastReceiver {
    private final Context context;
    private final Handler timer = new Handler(Looper.getMainLooper());
    private final String action = "it.channels.telegram2sms.SENT." + UUID.randomUUID();
    private final Map<Long, Pending> pending = new ConcurrentHashMap<>();

    SmsTracker(Context context) {
        this.context = context;
        IntentFilter filter = new IntentFilter(action);
        filter.addDataScheme("smsresult");
        if (Build.VERSION.SDK_INT >= 33) context.registerReceiver(this, filter, Context.RECEIVER_NOT_EXPORTED);
        else context.registerReceiver(this, filter);
    }

    private final class Pending {
        final SmsResult result;
        final Consumer<String> reply;
        final Runnable expire;

        Pending(long id, int parts, Consumer<String> reply) {
            result = new SmsResult(parts);
            this.reply = reply;
            expire = () -> finish(id, result.timeout());
        }
    }

    ArrayList<PendingIntent> watch(long id, int count, Consumer<String> reply) {
        ArrayList<PendingIntent> callbacks = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            Intent intent = new Intent(action).setPackage(context.getPackageName())
                    .setData(android.net.Uri.parse("smsresult://sent/" + id + "/" + i))
                    .putExtra("message", id).putExtra("index", i);
            callbacks.add(PendingIntent.getBroadcast(context, i, intent,
                    PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_ONE_SHOT));
        }
        Pending item = new Pending(id, count, reply);
        pending.put(id, item);
        timer.postDelayed(item.expire, 120000);
        return callbacks;
    }

    public void onReceive(Context ctx, Intent intent) {
        long id = intent.getLongExtra("message", -1);
        Pending item = pending.get(id);
        if (item == null) return;
        String error;
        switch (getResultCode()) {
            case Activity.RESULT_OK: error = null; break;
            case SmsManager.RESULT_ERROR_NO_SERVICE: error = "nessun servizio mobile"; break;
            case SmsManager.RESULT_ERROR_RADIO_OFF: error = "radio mobile spenta"; break;
            case SmsManager.RESULT_ERROR_LIMIT_EXCEEDED: error = "limite SMS raggiunto"; break;
            default: error = "errore Android " + getResultCode();
        }
        finish(id, item.result.record(intent.getIntExtra("index", -1), error));
    }

    void finish(long id, String status) {
        if (status == null) return;
        Pending item = pending.remove(id);
        if (item == null) return;
        timer.removeCallbacks(item.expire);
        Relay.activity.event("SMS #" + id + " · " + status);
        item.reply.accept(status);
    }

    void close() {
        context.unregisterReceiver(this);
        for (long id : pending.keySet()) finish(id, "SMS · esito non confermato, servizio arrestato");
        timer.removeCallbacksAndMessages(null);
    }
}

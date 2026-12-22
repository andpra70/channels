package it.channels.telegram2sms;

import java.io.IOException;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import org.json.JSONObject;
import org.json.JSONException;

final class TelegramReplies {
    private final ExecutorService queue = Executors.newSingleThreadExecutor();
    private final Central central;

    TelegramReplies(Central central) { this.central = central; }

    synchronized void send(long messageId, String text) {
        if (queue.isShutdown()) return;
        queue.execute(() -> {
            try {
                central.post("reply", new JSONObject().put("id", messageId).put("text", text));
                Relay.activity.event("Risposta via Bun #" + messageId + " · HTTP 200");
            } catch (IOException | JSONException e) {
                Relay.activity.event("Risposta Telegram fallita · " + e.getClass().getSimpleName());
            }
        });
    }

    synchronized void close() { queue.shutdown(); }
}

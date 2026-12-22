package it.channels.telegram2sms;

import java.util.ArrayDeque;
import java.util.Locale;
import java.text.SimpleDateFormat;
import java.util.Date;

final class ReceiveLog {
    private final ArrayDeque<String> entries = new ArrayDeque<>();
    private final String empty;
    private volatile String snapshot;

    ReceiveLog() { this("Nessun messaggio ricevuto"); }
    ReceiveLog(String empty) { this.empty = empty; snapshot = empty; }

    synchronized void add(long id, String text, String result) {
        event("Comando #" + id + "\n" + text + "\n→ " + result);
    }

    synchronized void event(String description) {
        String time = new SimpleDateFormat("dd/MM HH:mm:ss", Locale.ITALY).format(new Date());
        entries.addFirst(time + " · " + description);
        if (entries.size() > 100) entries.removeLast();
        snapshot = String.join("\n\n", entries);
    }

    synchronized void clear() {
        entries.clear();
        snapshot = empty;
    }

    String read() { return snapshot; }
}

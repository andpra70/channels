package it.channels.telegram2sms;

import java.util.List;
import java.util.function.Consumer;

final class InboxRequest {
    static final int LIMIT = 10;
    private static volatile InboxRequest current;
    private final Consumer<String> reply;

    private InboxRequest(Consumer<String> reply) {
        this.reply = reply;
    }

    static InboxRequest pending() { return current; }

    static synchronized String request(String text, Consumer<String> reply) {
        if (!text.equals("readsms")) {
            reply.accept("Usa readsms senza parametri");
            return "Parametri non validi";
        }
        if (current != null) {
            reply.accept("Richiesta già in attesa sul telefono");
            return "readsms già in attesa";
        }
        current = new InboxRequest(reply);
        reply.accept("Apri Telegram2SMS e tocca «Incolla testo per Telegram». La lettura automatica degli SMS è disattivata.");
        return "readsms · in attesa sul telefono";
    }

    static synchronized void close() { current = null; }

    void cancel(String reason) {
        synchronized (InboxRequest.class) {
            if (current != this) return;
            current = null;
            reply.accept(reason);
        }
    }

    boolean share(List<String> selected) {
        synchronized (InboxRequest.class) {
            if (current != this || selected.isEmpty() || selected.size() > LIMIT) return false;
            current = null;
            String text = String.join("\n\n", selected);
            for (int start = 0; start < text.length();) {
                int end = Math.min(start + 3900, text.length());
                if (end < text.length() && Character.isHighSurrogate(text.charAt(end - 1))) end--;
                reply.accept(text.substring(start, end));
                start = end;
            }
            return true;
        }
    }
}

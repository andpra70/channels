package it.channels.telegram2sms;

import java.util.HashMap;
import java.util.Map;
import java.util.function.Consumer;

final class CommandRouter {
    interface Handler {
        String handle(long id, String text, Consumer<String> reply);
    }

    private final Map<String, Handler> handlers = new HashMap<>();


    void register(String name, Handler handler) {
        handlers.put(name, handler);
    }

    String dispatch(long id, String text, Consumer<String> reply) {
        int end = text.indexOf('|');
        Handler handler = handlers.get(end < 0 ? text : text.substring(0, end));
        if (handler != null) return handler.handle(id, text, reply);
        reply.accept("?");
        return "Comando sconosciuto";
    }
}

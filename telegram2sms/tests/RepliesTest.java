package it.channels.telegram2sms;

import java.util.ArrayList;
import java.util.Arrays;

public class RepliesTest {
    public static void main(String[] args) {
        CommandRouter router = new CommandRouter();
        ArrayList<String> replies = new ArrayList<>();
        router.register("sms", (id, text, reply) -> {
            assert id == 10;
            assert Command.parse(text) != null;
            reply.accept("SMS inviato");
            return "OK";
        });
        router.dispatch(9, "smsaltro|1", replies::add);
        router.dispatch(10, "sms|+12025550123|ciao !oioi", replies::add);
        router.register("ping", (id, text, reply) -> { reply.accept("pong"); return "OK"; });
        router.dispatch(11, "ping", replies::add);
        assert replies.equals(Arrays.asList("?", "SMS inviato", "pong"));
        SmsResult success = new SmsResult(2);
        assert success.record(1, null) == null;
        assert success.record(1, null) == null;
        assert success.record(0, null).equals("SMS inviato");
        assert success.timeout() == null;
        SmsResult partial = new SmsResult(2);
        assert partial.record(0, "errore") == null;
        assert partial.record(1, null).contains("1/2");
        assert new SmsResult(1).record(0, "errore").contains("non inviato");
        SmsResult late = new SmsResult(1);
        assert late.timeout().contains("incompleto");
        assert late.record(0, null) == null;
        System.out.println("Comandi e stati SMS OK");
    }
}

package it.channels.telegram2sms;

public class ReceiveLogTest {
    public static void main(String[] args) {
        ReceiveLog log = new ReceiveLog();
        String empty = log.read();
        for (int i = 0; i <= 100; i++) log.add(42, "Test " + i, "Ignorato");
        String snapshot = log.read();
        assert !snapshot.contains("Test 0\n");
        assert snapshot.split("Comando #42").length == 101;
        assert snapshot.indexOf("Test 100\n") < snapshot.indexOf("Test 99\n");
        assert snapshot.contains("Test 1\n→ Ignorato");
        log.clear();
        assert log.read().equals(empty);
        ReceiveLog events = new ReceiveLog("Vuoto");
        events.event("HTTP 200 · 0 aggiornamenti");
        events.event("HTTP 409");
        assert events.read().indexOf("HTTP 409") < events.read().indexOf("HTTP 200");
        assert events.read().contains("0 aggiornamenti");
        events.clear();
        assert events.read().equals("Vuoto");
        System.out.println("Registro OK");
    }
}

package it.channels.telegram2sms;

// Each segment generates a separate sent callback. Only publish one final result.
final class SmsResult {
    private final boolean[] received;
    private int count, sent;
    private String failure;
    private boolean done;

    SmsResult(int parts) {
        if (parts < 1) throw new IllegalArgumentException();
        received = new boolean[parts];
    }

    synchronized String record(int index, String error) {
        if (done || index < 0 || index >= received.length || received[index]) return null;
        received[index] = true;
        if (error == null) sent++;
        else if (failure == null) failure = error;
        if (++count < received.length) return null;
        done = true;
        if (sent == count) return "SMS inviato";
        if (sent == 0) return "SMS non inviato · " + failure;
        return "SMS parziale · " + sent + "/" + count + " segmenti inviati · " + failure;
    }

    synchronized String timeout() {
        if (done) return null;
        done = true;
        return "SMS · esito incompleto dopo 2 minuti. Segmenti inviati: " + sent +
                "/" + received.length + ". Mancano " + (received.length - count) + " conferme.";
    }
}

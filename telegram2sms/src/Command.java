package it.channels.telegram2sms;

final class Command {
    final String phone, body;

    private Command(String phone, String body) {
        this.phone = phone;
        this.body = body;
    }

    static Command parse(String text) {
        if (!text.startsWith("sms|")) return null;
        int split = text.indexOf('|', 4);
        if (split < 0) return null;
        String phone = text.substring(4, split).trim();
        String body = text.substring(split + 1);
        if (!phone.matches("\\+?[1-9][0-9]{6,14}") || body.trim().isEmpty()) return null;
        return new Command(phone, body);
    }
}

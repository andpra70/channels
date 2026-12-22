package it.channels.telegram2sms;

public class CommandTest {
    public static void main(String[] args) {
        String valid = "sms|+393331234567|Ciao|seconda parte\nè";
        Command c = Command.parse(valid);
        assert c.phone.equals("+393331234567");
        assert c.body.equals("Ciao|seconda parte\nè");
        assert Command.parse("sms|3331234567|ok") != null;
        for (String bad : new String[]{"", "sms|", "sms|3331234567", "sms|123|ok",
                "sms|3331234567|  ", "sms|*1234567#|ok", "sms||ok", " SMS|3331234567|ok",
                "SMS|3331234567|ok", "test sms|3331234567|ok"}) {
            assert Command.parse(bad) == null : bad;
        }
        System.out.println("13 controlli superati");
    }
}

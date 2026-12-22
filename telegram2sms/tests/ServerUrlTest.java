package it.channels.telegram2sms;

public class ServerUrlTest {
    public static void main(String[] args) {
        for (String scheme : new String[]{"http", "https"}) {
            for (String host : new String[]{"localhost", "dev.local", "pc", "192.168.1.12", "[::1]", "belle.iliadboxos.it"}) {
            for (String port : new String[]{"", ":4000", ":65535"}) {
                String url = scheme + "://" + host + port + "/channels";
                assert ServerUrl.normalize(url).equals(url + "/");
                assert ServerUrl.normalize(url + "/").equals(url + "/");
            }
            }
        }
        for (String bad : new String[]{"ftp://example.org/channels", "http://belle.iliadboxos.it:0/channels",
                "http://belle.iliadboxos.it:65536/channels", "http://belle.iliadboxos.it:/channels",
                "https://example.org/channels?key=a", "https://user@example.org/channels",
                "http://belle.iliadboxos.it/channels/api", "https://example.org/channels#abc"}) {
            try { ServerUrl.normalize(bad); throw new AssertionError(bad); }
            catch (IllegalArgumentException expected) { }
        }
        System.out.println("URL OK");
    }
}

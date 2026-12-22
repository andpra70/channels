package it.channels.telegram2sms;

import java.net.URI;
import java.util.Locale;

final class ServerUrl {
    static String normalize(String value) {
        URI uri = URI.create(value.trim());
        String host = uri.getHost();
        String path = uri.getRawPath();
        boolean https = "https".equalsIgnoreCase(uri.getScheme());
        boolean http = "http".equalsIgnoreCase(uri.getScheme());
        int port = uri.getPort();
        if ((!http && !https) || host == null || uri.getRawUserInfo() != null ||
                uri.getRawQuery() != null || uri.getRawFragment() != null ||
                port == 0 || port > 65535 || uri.getRawAuthority().endsWith(":") ||
                !("/channels".equals(path) || "/channels/".equals(path))) {
            throw new IllegalArgumentException();
        }
        return (https ? "https://" : "http://") + host.toLowerCase(Locale.ROOT)
                + (port == -1 ? "" : ":" + port) + "/channels/";
    }
}

package it.channels.telegram2sms;

import java.util.*;

public class InboxTest {
    public static void main(String[] args) {
        ArrayList<String> replies = new ArrayList<>();
        InboxRequest.request("readsms", replies::add);
        InboxRequest first = InboxRequest.pending();
        assert first != null && replies.size() == 1;
        assert !first.share(Collections.emptyList());
        assert !first.share(Collections.nCopies(11, "x"));
        first.cancel("annullato");
        assert !first.share(Collections.singletonList("riservato"));
        assert replies.size() == 2 && replies.get(1).equals("annullato");
        InboxRequest.request("readsms", replies::add);
        InboxRequest next = InboxRequest.pending();
        assert !first.share(Collections.singletonList("scaduto"));
        assert next.share(Collections.nCopies(10, "test"));
        assert replies.get(3).equals(String.join("\n\n", Collections.nCopies(10, "test")));
        assert !next.share(Collections.singletonList("duplicato"));
        InboxRequest.request("readsms", replies::add);
        String longText = String.join("",Collections.nCopies(3899,"a")) + "🙂fine";
        assert InboxRequest.pending().share(Collections.singletonList(longText));
        assert replies.get(5).length() == 3899;
        assert (replies.get(5) + replies.get(6)).equals(longText);
        System.out.println("readsms OK");
    }
}

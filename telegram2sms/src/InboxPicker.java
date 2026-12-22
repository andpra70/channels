package it.channels.telegram2sms;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.Toast;
import java.util.Collections;

final class InboxPicker {
    static void open(Activity screen, InboxRequest request) {
        if (request == null) return;
        EditText text = new EditText(screen);
        text.setHint("Incolla qui il testo da condividere");
        text.setMinLines(3);
        text.setMaxLines(8);
        text.setSaveEnabled(false);
        text.setImportantForAutofill(EditText.IMPORTANT_FOR_AUTOFILL_NO);
        AlertDialog dialog = new AlertDialog.Builder(screen)
                .setTitle("Invia alla chat autorizzata su Bun")
                .setMessage("Copia il testo dall’app Messaggi. Escludi codici di accesso e dati riservati.")
                .setView(text)
                .setPositiveButton("Invia", null)
                .setNegativeButton("Annulla", (d,which) -> request.cancel("Richiesta annullata"))
                .setOnCancelListener(d -> request.cancel("Richiesta annullata"))
                .create();
        dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        dialog.show();
        dialog.getButton(DialogInterface.BUTTON_POSITIVE).setOnClickListener(v -> {
            String content = text.getText().toString().trim();
            if (content.isEmpty()) {
                text.setError("Inserisci il testo da inviare");
                return;
            }
            boolean queued = request.share(Collections.singletonList(content));
            Toast.makeText(screen, queued ? "Invio richiesto" : "Richiesta scaduta", Toast.LENGTH_SHORT).show();
            dialog.dismiss();
        });
    }
}

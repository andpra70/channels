# Telegram2SMS 2.4

L’app collega un telefono Android 8 o successivo alla [centrale Bun](../README.md). Bun riceve i messaggi Telegram e verifica la chat autorizzata. Sul telefono servono solo **URL del server** e **chiave dispositivo**.

## Installazione e prima prova

1. Configura [Bun sulla rete locale](../README.md#prova-in-rete-locale) oppure [pubblica il server in HTTPS](../README.md#pubblicazione-https).
2. Apri sul telefono la pagina `/channels/` del server, scarica `telegram2sms.apk` e apri il file. Se il PC usa `10.188.180.128` con `DEV_HOST` attivo, puoi usare [il download LAN](http://10.188.180.128:4000/channels/telegram2sms.apk).
3. Inserisci l’URL della centrale e la chiave `DEVICE_TOKEN` del file `.env` di Bun. Il token del bot, la password amministrativa e l’ID Telegram restano sul server.
4. Avvia il servizio. Per la prima prova basta la modalità di sola ricezione. Cerca `Bun HTTP 200` nella diagnostica.
5. Scrivi `status`, `battery` o `network` al bot dalla chat privata autorizzata. Con `sync` controlli l’ultimo contatto. Con `help` ottieni [tutti i comandi](../README.md#comandi-telegram).

### URL accettati

Puoi usare HTTP o HTTPS con un dominio, un nome locale risolvibile dal telefono, un IPv4 o un IPv6 tra parentesi quadre. La porta è facoltativa. Il percorso `/channels` è obbligatorio e l’app aggiunge la barra finale. Evita credenziali, parametri e frammenti nell’URL.

```text
http://10.188.180.128:4000/channels
http://dev.local:4000/channels/
http://[fd00::10]:4000/channels/
https://belle.iliadboxos.it/channels/
https://example.org:8443/channels
```

Il comando `host` restituisce l’indirizzo configurato in `PUBLIC_URL` sul server. Per una prova in LAN puoi inserire direttamente l’IP del PC. Usa **HTTPS** fuori dalla rete di prova perché HTTP trasmette chiave, comandi e messaggi in chiaro.

## Servizio e permessi

Il telefono invia ogni 15 secondi lo stato della batteria, la ricarica, il tipo di rete, lo stato dell’inoltro SMS e l’ID dell’ultimo comando elaborato. Ferma il servizio dall’app o dalla notifica. Dopo un riavvio del telefono avvialo manualmente.

- **Invio SMS.** Premi **Richiedi permesso SMS** e riavvia il servizio dopo aver concesso `SEND_SMS`. Il comando `sms|telefono|testo` usa la SIM predefinita. Il gestore può addebitare ogni segmento. Il bot riporta l’esito di invio comunicato da Android. La consegna al destinatario non viene verificata.
- **Condivisione manuale.** Dopo `readsms`, tocca **Incolla testo per Telegram**, incolla il testo scelto e premi **Invia**. Escludi codici di accesso e dati riservati. L’app non legge la casella SMS.
- **Diagnostica.** Usa **Espandi** per leggere gli eventi e **Copia log** per copiarli. Il registro RX separato può contenere numeri e testi dei comandi. Evita di condividere dati personali.

## Risoluzione dei problemi

| Sintomo | Verifica |
|---|---|
| Nessuna connessione in LAN | Controlla che PC e telefono comunichino sulla stessa rete, che `DEV_HOST` corrisponda all’IP attuale del PC e che il firewall consenta la porta di Bun. Sul telefono `localhost` indica il telefono stesso. |
| Download riuscito, sincronizzazione fallita | La porta 4001 di `bun run apk` serve solo il download. Usa la porta di Bun, normalmente 4000, nel campo URL dell’app. |
| HTTP 301, 302, 307 o 308 | Inserisci l’indirizzo finale. Il client non segue redirect. |
| HTTP 401 | Verifica `DEVICE_TOKEN` e l’inoltro dell’header `Authorization` sul proxy. |
| HTTP 403 o 404 | Verifica host, porta e percorso `/channels/`. Il proxy deve mantenere il prefisso. |
| Il bot indica telefono offline | Controlla che il servizio sia attivo e che Android non ne stia limitando l’attività in background. |
| Il bot non risponde | Verifica `TELEGRAM_CHAT_ID`, lo stato RX di Bun e l’assenza di altri ricevitori Telegram o webhook attivi. |

## Compilazione e test

Servono JDK 17, Android SDK Platform 35 e Build Tools 35.0.0. Imposta `ANDROID_HOME` oppure `BUILD_TOOLS` e `ANDROID_JAR`. Esegui i comandi in Bash dalla cartella `telegram2sms/`.

```bash
./build.sh
javac -encoding UTF-8 -d build src/{Command,CommandRouter,SmsResult,ReceiveLog,InboxRequest,ServerUrl}.java tests/*.java
for test in CommandTest ReceiveLogTest RepliesTest InboxTest ServerUrlTest; do
  java -ea -cp build it.channels.telegram2sms.$test
done
```

Lo script genera `telegram2sms.apk` e ne verifica la firma. Conserva la chiave locale `debug.jks` per firmare gli aggiornamenti di sviluppo.

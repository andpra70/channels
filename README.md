# Channels

Channels collega un bot Telegram a un telefono Android tramite Bun ed Express. Bun riceve i comandi da una chat privata autorizzata. [Telegram2SMS 2.4](telegram2sms/README.md) contatta Bun ogni 15 secondi, comunica lo stato del telefono e ritira i comandi in coda. La dashboard permette anche di inviare email con Gmail e messaggi Telegram.

## Prova in rete locale

Per provare l’app dal telefono basta la LAN. Collega PC e telefono alla stessa rete fidata. Negli esempi il PC ha l’indirizzo `10.188.180.128`. Se cambia, sostituiscilo con quello attuale.

1. Dalla radice del progetto esegui `bun install`. Se manca `.env`, crealo con `cp .env.example .env`.
2. Configura le [credenziali](#credenziali) e imposta queste variabili in `.env`. Per fare in modo che il comando Telegram `host` restituisca l’indirizzo di sviluppo, imposta anche `PUBLIC_URL` come nell’esempio.

   ```dotenv
   PORT=4000
   DEV_HOST=10.188.180.128
   PUBLIC_URL=http://10.188.180.128:4000/channels/
   TELEGRAM_RX_ENABLED=true
   ```

3. Esegui `bun start`, oppure `bun run dev` per riavviare Bun quando modifichi i sorgenti. Dopo modifiche a `.env` riavvia il processo.
4. Sul PC apri [la dashboard](http://127.0.0.1:4000/channels/). Sul telefono apri [la pagina di download LAN](http://10.188.180.128:4000/channels/) e installa l’APK.
5. Nell’app inserisci l’URL `http://10.188.180.128:4000/channels/` e la chiave `DEVICE_TOKEN`. Avvia il servizio e attendi il primo aggiornamento.
6. Scrivi `status` e `battery` al bot dalla chat autorizzata. Puoi verificare la connessione senza inviare SMS.

**HTTP trasmette chiave e comandi in chiaro.** Usalo solo su una rete di prova fidata. Per l’accesso esterno configura [HTTPS](#pubblicazione-https).

### Quale indirizzo usare

| Indirizzo di esempio | Uso |
|---|---|
| `http://127.0.0.1:4000/channels/` | Dashboard e API sul PC. Sul telefono, `127.0.0.1` indica il telefono stesso. |
| `http://10.188.180.128:4000/channels/` | Pagina statica, download, widget e API del dispositivo tramite `DEV_HOST`. Le API amministrative e il registro Telegram restano disponibili solo sul server principale. |
| `https://belle.iliadboxos.it/channels/` | Esempio di indirizzo pubblico con proxy HTTPS. |

`DEV_HOST` è l’indirizzo dell’interfaccia di rete del PC su cui Bun ascolta in aggiunta a `127.0.0.1`. Lascialo vuoto per disabilitare l’accesso LAN. `PUBLIC_URL` definisce l’indirizzo restituito da `host` e l’origine autorizzata per la dashboard esterna. Cambiare `DEV_HOST` non modifica la risposta di `host`.

## Credenziali

Tieni i segreti in `.env`. Per una nuova installazione esegui due volte `openssl rand -hex 32` e usa valori distinti per la password amministrativa e la chiave del dispositivo.

| Variabile | Configurazione |
|---|---|
| `ADMIN_PASSWORD` | Password HTTP Basic della dashboard e delle API web. Utente `admin`. Impostala prima di pubblicare il server. |
| `DEVICE_TOKEN` | Chiave Bearer condivisa con l’APK, da 32 a 128 caratteri tra lettere, numeri, trattino e trattino basso. |
| `WIDGET_TOKEN` | Chiave Bearer separata per i tre invii. Generala con `openssl rand -hex 32`. Se assente o più corta di 32 caratteri, gli invii con il widget esterno sono disabilitati. |
| `WIDGET_ORIGINS` | Origini browser autorizzate, separate da virgole, ad esempio `https://app.example.org,http://localhost:5173`. Senza elenco sono ammesse tutte le origini HTTP(S) con token valido. |
| `TELEGRAM_BOT_TOKEN` | Token fornito da BotFather. Rimane su Bun. |
| `TELEGRAM_CHAT_ID` | ID numerico della tua chat privata. Rimane su Bun. |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | Indirizzo Gmail e password per le app, necessari per inviare email. |
| `EMAIL_INTERVAL_MINUTES` | Intervallo minimo tra tentativi di invio email per processo. Predefinito: 5 minuti, minimo: 1 minuto. Il limite è condiviso tra dashboard, widget e script. |
| `SMS_INTERVAL_MINUTES` | Intervallo minimo tra tentativi di invio SMS per processo. Predefinito: 5 minuti, minimo: 1 minuto. Il limite vale anche per i comandi nella chat Telegram. |

Bun deve essere l’unico processo che chiama `getUpdates`. Ferma eventuali vecchie versioni dell’APK che leggono Telegram direttamente. Un webhook attivo impedisce il polling. Per sospendere la ricezione su Bun imposta `TELEGRAM_RX_ENABLED=false`.

## Comandi Telegram

Scrivi nella chat privata del bot. I comandi informativi accettano anche il prefisso `/`. Usa `sms` e `readsms` in minuscolo senza prefisso.

| Comando | Risultato |
|---|---|
| `help` | Elenco dei comandi |
| `host` | URL da copiare nell’APK, disponibile anche a telefono scollegato |
| `status` | Stato del telefono e disponibilità dell’inoltro SMS |
| `battery` | Percentuale e stato di ricarica |
| `network` | Tipo di connessione, senza SSID o IP |
| `sync` | Tempo dall’ultimo contatto e numero di comandi in attesa di conferma |
| `sms\|telefono\|testo` | Invio dalla SIM predefinita con esito Android. Possono essere applicati costi per ogni segmento. |
| `readsms` | Richiesta di incollare e condividere manualmente un testo dal telefono |

Bun risponde con `?` ai comandi sconosciuti. Esegue solo i comandi nuovi della chat privata autorizzata. La dashboard mostra gli ultimi 100 messaggi ricevuti dal bot, anche da altre chat.

Dopo 60 secondi senza aggiornamenti il telefono risulta offline. I comandi per il telefono scadono dopo 60 secondi. Il dispositivo salva l’ID prima dell’esecuzione per evitare reinvii. Bun accetta risposte relative ai comandi trasmessi per 15 minuti. Stato, registro RX e coda sono in memoria e si azzerano al riavvio di Bun.

## Widget JavaScript per altri siti

Il modulo ES è pubblico in `/channels/channels.js`. Puoi anche scaricarlo dalla dashboard. Importandolo direttamente da Channels, le funzioni usano l’origine del modulo, inclusa la porta. Sostituisci il dominio con quello della tua installazione.

Esempio per un operatore autorizzato che inserisce la chiave durante la sessione. Il pulsante invia un messaggio reale alla chat predefinita.

```html
<input id="key" type="password" placeholder="Chiave widget" autocomplete="off">
<button id="send" type="button">Invia su Telegram</button>
<output id="result"></output>
<script type="module">
  import { createChannels } from "https://belle.iliadboxos.it/channels/channels.js";

  const button = document.querySelector("#send");
  const result = document.querySelector("#result");
  button.onclick = async () => {
    const token = document.querySelector("#key").value.trim();
    if (!token) return;
    button.disabled = true;
    try {
      const channels = createChannels({ token });
      await channels.sendTelegram({ message: "Prova da un altro sito" });
      result.value = "Messaggio accettato";
    } catch (error) {
      result.value = error.message;
    } finally {
      button.disabled = false;
    }
  };
</script>
```

Per una copia locale del modulo, passa `host` esplicitamente. Puoi importare le tre funzioni singolarmente oppure usare i metodi omonimi di `createChannels({ host, token })`.

```js
import { sendEmail, sendTelegram, sendSms } from "./channels.js";

async function esempi(token) {
  const options = { host: "https://belle.iliadboxos.it", token };
  await sendEmail({ to: "prova@example.com", subject: "Prova", message: "Ciao" }, options);
  await sendTelegram({ message: "Ciao" }, options);
  const sms = await sendSms({ to: "+12025550123", message: "Ciao" }, options);
  console.log(sms.queued, sms.messageId);
}
```

Tutte le funzioni restituiscono una Promise con la risposta JSON. Per gli errori HTTP puoi leggere `error.status`, `error.message` e `error.fields`. Per cancellare la richiesta passa `signal` nelle opzioni. Un SMS accodato può ancora essere inviato dopo la cancellazione.

**Non incorporare chiavi nel codice pubblico.** Per siti aperti ai visitatori usa un backend che autorizzi gli invii, conservi `WIDGET_TOKEN` lato server e imponga limiti ai destinatari. Chiunque conosca la chiave può effettuare invii, anche SMS a pagamento. CORS limita il browser e non sostituisce l’autenticazione. Il token del widget non concede accesso alla dashboard, al registro RX o alla sincronizzazione del dispositivo.

Le chiamate da un sito HTTPS richiedono un endpoint HTTPS. Il proxy deve inoltrare anche le richieste `OPTIONS`. Nella LAN di sviluppo il modulo è disponibile sulla porta di Bun, ad esempio `http://10.188.180.128:4000/channels/channels.js`.

## API e test

Tutti i percorsi partono da `/channels/`. Le richieste POST usano JSON.

| Metodo e percorso | Autenticazione | Dati |
|---|---|---|
| POST `api/email` | Basic o Bearer widget | `to`, `subject`, `message` |
| POST `api/telegram` | Basic o Bearer widget | `message`, `chatId` facoltativo |
| POST `api/telegram/sms` | Basic o Bearer widget | `to`, `message` per la SIM del telefono |
| GET `api/telegram/messages` | Basic | Array JSON e header `X-Telegram-Status` |
| GET `api/status` | Basic | Ultimo stato del telefono |
| POST `api/device/sync` | Bearer | `battery`, `charging`, `network`, `sms`, `ack` |
| POST `api/device/reply` | Bearer | `id`, `text` |
| GET `channels.js` | Pubblico | Modulo ES per gli invii |
| GET `telegram2sms.apk` | Pubblico | APK firmata per lo sviluppo |

Gli script leggono `PORT` e `ADMIN_PASSWORD` dal progetto ed effettuano **invii reali**. Per cambiare server imposta `BASE_URL` con l’URL completo di un host fidato, incluso `/channels/`.

```sh
scripts/email.sh prova@example.com "Oggetto" "Ciao"
scripts/telegram.sh "" "Chat predefinita"
```

### SMS da terminale

Con il telefono online e l’inoltro SMS abilitato, sostituisci il numero di esempio con il destinatario.

```sh
scripts/sms.sh +12025550123 "Ciao da Channels"
```

Bun pubblica numero e testo nella chat privata configurata e accoda il comando per Android. HTTP 202 con `queued: true` indica la presa in carico. L’esito arriva in Telegram come risposta al comando. L’operatore può addebitare ogni segmento SMS. Se il telefono è offline o l’inoltro è disabilitato, la richiesta viene rifiutata. Usa la porta della dashboard o il proxy HTTPS per gli script.

## Test

Per verificare il server con servizi simulati esegui `bun test` e `bun run typecheck`. Per compilare l’APK segui la [guida Android](telegram2sms/README.md#compilazione-e-test).

## Pubblicazione e deploy Docker

Dalla radice del progetto:

| Comando | Risultato |
|---|---|
| `./publish.sh "Messaggio di commit"` | Registra le modifiche di Channels e invia il branch al suo upstream Git. |
| `./deploy.sh [tag]` | Costruisce e pubblica l’immagine Docker. Il riferimento predefinito è `docker.io/andpra70/channels:latest`. |
| `./deploy-server.sh [servizio]` | Pubblica l’immagine e aggiorna via SSH il servizio del front controller. |

Per pubblicare l’immagine serve una sessione Docker autenticata sul registro. Puoi impostare `REGISTRY`, `IMAGE_NAME` e `TAG`. Per il deploy remoto i valori predefiniti sono `DEPLOY_HOST=server`, `REMOTE_FRONT_CONTROLLER=/home/andrea/podmans/front-controller` e `SERVICE_NAME=channels`. Configura prima il servizio remoto con lo stesso riferimento immagine pubblicato dallo script.

Il container include il client e l’APK, ascolta sulla porta `4000` e serve il client sotto `/channels/`. Passa le credenziali al container in esecuzione tramite file di ambiente o configurazione del servizio. Imposta `PUBLIC_URL` sul dominio del proxy e lascia vuoto `DEV_HOST` nel container.

## Pubblicazione HTTPS

Imposta `PUBLIC_URL=https://belle.iliadboxos.it/channels/` o l’URL del tuo dominio. Configura DNS, certificato e proxy sul server. Esempio Nginx nel virtual host TLS con Bun sullo stesso PC.

```nginx
location = /channels { return 308 /channels/; }
location /channels/ {
    proxy_pass http://127.0.0.1:4000;
    proxy_set_header Host $host;
    proxy_set_header Authorization $http_authorization;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Il proxy deve preservare `/channels/` e l’header `Authorization`. Lascia `proxy_pass` senza barra dopo la porta. Se il sito usa HTTPS, inserisci direttamente l’URL HTTPS nell’app perché il client non segue i redirect.
# channels

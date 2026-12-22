for (const form of document.forms) {
  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector("button");
    const result = form.querySelector("output");
    button.disabled = true;
    result.value = "Invio in corso…";
    result.className = "";
    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      const data = await response.json();
      result.value = data.ok ? "Richiesta accettata dal servizio." :
        [data.error, ...(data.fields || [])].filter(Boolean).join(" · ");
      if (!data.ok) result.className = "error";
    } catch {
      result.value = "Nessuna conferma dal server.";
      result.className = "error";
    } finally {
      button.disabled = false;
    }
  };
}

const states = {
  disabled: "Ricezione disattivata. Verifica TELEGRAM_RX_ENABLED e TELEGRAM_BOT_TOKEN.",
  connecting: "In attesa della prima risposta da Telegram…",
  active: "In ascolto · Dal meno recente al più recente",
  conflict: "Disattiva il webhook o l’altro ricevitore del bot e riavvia il server.",
  unauthorized: "Controlla il token del bot e riavvia il server.",
  retry: "Telegram non raggiungibile. Nuovo tentativo automatico…",
};
const log = document.querySelector("#rx pre");
const statusLine = document.querySelector("#rx #status");
async function refreshMessages() {
  try {
    const response = await fetch("/channels/api/telegram/messages", {signal: AbortSignal.timeout(8000)});
    if (!response.ok) throw new Error();
    const messages = await response.json();
    const json = JSON.stringify(messages, null, 2);
    if (json !== log.textContent) {
      const follow = log.scrollHeight - log.clientHeight - log.scrollTop < 10;
      log.textContent = json;
      if (follow) log.scrollTop = log.scrollHeight;
      document.querySelector("#count").textContent = messages.length + " / 100";
    }
    statusLine.textContent = states[response.headers.get("X-Telegram-Status")] || "Stato sconosciuto";
  } catch {
    statusLine.textContent = "Server non raggiungibile. Nuovo tentativo automatico…";
  } finally {
    setTimeout(refreshMessages, 3000);
  }
}
refreshMessages();

async function refreshDevice() {
  const panel = document.querySelector("#deviceState");
  try {
    const response = await fetch("/channels/api/status", {signal: AbortSignal.timeout(8000)});
    if (!response.ok) throw new Error();
    const device = await response.json();
    const details = [device.status];
    if (device.online) {
      details.push(device.network);
      if (device.battery >= 0) details.push(device.battery + "%" + (device.charging ? " in carica" : ""));
    }
    if (device.lastSeen) details.push(device.sync);
    panel.textContent = details.join(" · ");
  } catch {
    panel.textContent = "Stato del dispositivo non disponibile";
  } finally {
    setTimeout(refreshDevice, 5000);
  }
}
refreshDevice();

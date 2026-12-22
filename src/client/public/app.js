import { sendEmail, sendSms, sendTelegram } from "./channels.js";

const senders = {
  "/channels/api/email": sendEmail,
  "/channels/api/telegram": sendTelegram,
  "/channels/api/telegram/sms": sendSms,
};

for (const form of document.forms) {
  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector("button");
    const result = form.querySelector("output");
    button.disabled = true;
    result.value = "Invio in corso…";
    result.className = "";
    try {
      const send = senders[form.getAttribute("action")];
      const response = await send(Object.fromEntries(new FormData(form)));
      result.value = response.queued
        ? "SMS in coda per il telefono. L’esito arriverà su Telegram."
        : "Richiesta accettata dal servizio.";
    } catch (error) {
      result.value = error.status ? [error.message, ...error.fields].filter(Boolean).join(" · ")
        : "Nessuna conferma dal server.";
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
const log = document.querySelector("#rx .messages");
const statusLine = document.querySelector("#rx #status");
let renderedHistory = "";
async function refreshMessages() {
  try {
    const response = await fetch("/channels/api/telegram/history", {signal: AbortSignal.timeout(8000)});
    if (!response.ok) throw new Error();
    const messages = await response.json();
    const json = JSON.stringify(messages);
    if (json !== renderedHistory) {
      const follow = log.scrollHeight - log.clientHeight - log.scrollTop < 10;
      log.replaceChildren(...messages.map(({direction, text}) => {
        const row = document.createElement("li");
        const sent = direction === "sent";
        row.className = sent ? "sent" : "received";
        row.textContent = text;
        row.setAttribute("aria-label", (sent ? "Inviato: " : "Ricevuto: ") + text);
        return row;
      }));
      renderedHistory = json;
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

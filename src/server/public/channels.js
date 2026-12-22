/**
 * Client ES module per Channels. Il token va fornito a runtime.
 * host può essere un'origine o l'URL completo fino a /channels/.
 */
export function createChannels({ host = import.meta.url, token } = {}) {
  const base = new URL("/channels/api/", host);
  if (!["http:", "https:"].includes(base.protocol) || base.username || base.password) {
    throw new TypeError("Specifica un host HTTP o HTTPS senza credenziali");
  }

  async function post(path, body, { signal } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    const response = await fetch(new URL(path, base), {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      credentials: token ? "omit" : "same-origin",
      redirect: "error",
      signal,
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok) {
      const error = new Error(data?.error || "Risposta Channels non valida (HTTP " + response.status + ")");
      error.status = response.status;
      error.fields = data?.fields || [];
      throw error;
    }
    return data;
  }

  return {
    sendEmail: (data, options) => post("email", data, options),
    sendTelegram: (data, options) => post("telegram", data, options),
    sendSms: (data, options) => post("telegram/sms", data, options),
  };
}

export function sendEmail(data, options) {
  return createChannels(options).sendEmail(data, options);
}

export function sendTelegram(data, options) {
  return createChannels(options).sendTelegram(data, options);
}

export function sendSms(data, options) {
  return createChannels(options).sendSms(data, options);
}

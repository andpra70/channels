import express from "express";
import { networkInterfaces } from "node:os";

export function downloadApp() {
  const app = express();
  app.disable("x-powered-by");
  app.get("/", (_req, res) => res.redirect("/channels/"));
  app.get("/channels/", (_req, res) => {
    res.set("Content-Security-Policy", "default-src 'none'; style-src 'self'; frame-ancestors 'none'");
    res.send(`<!doctype html><html lang="it"><meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Telegram2SMS per Android</title><link rel="stylesheet" href="/channels/style.css">
      <main><h1>Telegram2SMS</h1><p>Android 8 o successivo · Versione di prova</p>
      <aside><a href="/channels/telegram2sms.apk" download>↓ Scarica Telegram2SMS (.apk)</a></aside>
      <p>Apri il file scaricato e conferma l’installazione. Se richiesto, autorizza il browser a installare app da questa fonte.</p>
      <p>Gli SMS vengono inviati dalla SIM e possono comportare costi.</p></main></html>`);
  });
  app.get("/channels/style.css", (_req, res) => res.sendFile(import.meta.dir + "/public/style.css"));
  app.get("/channels/telegram2sms.apk", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/vnd.android.package-archive")
      .download(import.meta.dir + "/../../telegram2sms/telegram2sms.apk");
  });
  app.use((_req, res) => res.sendStatus(404));
  return app;
}

if (import.meta.main) {
  const hosts = Object.entries(networkInterfaces())
    .filter(([name]) => !/^(docker|br-|veth)/.test(name))
    .flatMap(([, addresses]) => addresses ?? [])
    .filter(a => a.family === "IPv4" && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address));
  const host = process.env.APK_HOST || hosts[0]?.address;
  if (!host || !hosts.some(a => a.address === host)) throw Error("Indica un IPv4 privato locale in APK_HOST");
  const port = Number(process.env.APK_PORT || 4001);
  downloadApp().listen(port, host, error => {
    if (error) throw error;
    console.log(`Download Android su http://${host}:${port}/channels/`);
  });
}

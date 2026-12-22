import { widgetRoutes } from "./widget";
import { Hub, matches } from "./hub";
import { TelegramReceiver } from "./receiver";
import express, { type ErrorRequestHandler } from "express";
import { resolve } from "node:path";
import { rateLimit } from "express-rate-limit";
import nodemailer from "nodemailer";
import { Api, GrammyError, HttpError } from "grammy";
import { z } from "zod";

const message = z.string().trim().min(1);
const schemas = {
  email: z.strictObject({ to: z.email(), subject: message.max(200).regex(/^[^\r\n]+$/), message: message.max(10000) }),
  telegram: z.strictObject({ chatId: z.string().trim().regex(/^(?:-?[1-9]\d{0,19}|@[a-zA-Z0-9_]{5,32})?$/).optional(), message: message.max(4096) }),
};
const sms = z.strictObject({
  to: z.string().trim().regex(/^\+?[1-9]\d{6,14}$/),
  message: message.max(4075),
});
type Senders = {
  [K in keyof typeof schemas]: (data: z.infer<typeof schemas[K]>) => Promise<K extends "telegram" ? number : void>
};
class MissingConfig extends Error {}
class EmailRateExceeded extends Error {
  constructor(readonly retryAfter: number) {
    super("Limite invio email raggiunto. Riprova più tardi.");
  }
}

function sendInterval(env: Record<string,string | undefined>, key: string) {
  const interval = Number(env[key]?.trim() || 5) * 60000;
  if (!Number.isSafeInteger(interval) || interval < 60000) {
    throw new Error(key + " richiede un intervallo valido di almeno un minuto");
  }
  return interval;
}

export function providers(env: Record<string,string | undefined>, onTelegramSent?: (text: string) => void): Senders {
  const emailInterval = sendInterval(env, "EMAIL_INTERVAL_MINUTES");
  let nextEmailAt = 0;
  return {
    async email({ to, subject, message }) {
      const user = env.GMAIL_USER;
      const pass = env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
      if (!user || !pass) throw new MissingConfig("Configura Gmail in .env");
      const now = performance.now();
      if (now < nextEmailAt) throw new EmailRateExceeded(Math.ceil((nextEmailAt - now) / 1000));
      nextEmailAt = now + emailInterval;
      const smtp = nodemailer.createTransport({
        service: "gmail", auth: { user, pass }, connectionTimeout: 15000, socketTimeout: 30000,
      });
      await smtp.sendMail({ from: user, to, subject, text: message });
    },
    async telegram({ chatId, message }) {
      const token = env.TELEGRAM_BOT_TOKEN;
      const target = chatId || env.TELEGRAM_CHAT_ID?.trim();
      if (!token || !target) throw new MissingConfig("Configura il token del bot e indica la chat Telegram");
      const api = new Api(token, {timeoutSeconds: 15});
      if (target.startsWith("@") && (await api.getChat(target)).type === "private") {
        throw new MissingConfig("Usa l’ID numerico della chat privata dopo /start. @nome è per gruppi e canali.");
      }
      const sent = await api.sendMessage(target, message);
      onTelegramSent?.(message);
      return sent.message_id;
    },
  };
}

export function publicBase(value?: string) {
  const url = new URL(value || "https://belle.iliadboxos.it");
  const http = url.protocol === "http:";
  if ((!http && url.protocol !== "https:") || url.username || url.password || url.port === "0")
    throw new Error("PUBLIC_URL richiede HTTP o HTTPS senza credenziali");
  return new URL("/channels/", url);
}

function deliveryRoutes(send: Senders, hub?: Hub) {
  const app = express.Router();
  app.use("/api", rateLimit({windowMs: 60000, limit: 15, message: {error:"Attendi un minuto"}}),
    express.json({limit: "64kb"}));

  function register<T>(path: string, schema: z.ZodType<T>, deliver: (input:T) => Promise<unknown>) {
    app.post("/api/" + path, async (req, res) => {
      if (!req.is("application/json")) return res.status(415).json({error:"Usa application/json"});
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({error: "Controlla i campi", fields: parsed.error.issues.map(i => i.path.join("."))});
      await deliver(parsed.data);
      res.json({ok:true});
    });
  }
  register("email", schemas.email, send.email);
  register("telegram", schemas.telegram, send.telegram);
  if (hub) app.post("/api/telegram/sms", async (req, res) => {
    if (!req.is("application/json")) return res.status(415).json({error:"Usa application/json"});
    const input = sms.safeParse(req.body);
    if (!input.success) return res.status(400).json({error:"Numero o testo SMS non valido"});
    const outcome = await hub.queueSms(input.data.to, input.data.message, send.telegram);
    if (outcome.status !== undefined) {
      if (outcome.retryAfter) res.set("Retry-After", String(outcome.retryAfter));
      return res.status(outcome.status).json({error:outcome.error});
    }
    res.status(202).json({ok:true, queued:true, messageId:outcome.id});
  });
  return app;
}

const errors: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent || !req.path.startsWith("/api/")) return next(err);
  if (err instanceof EmailRateExceeded) {
    return res.set("Retry-After", String(err.retryAfter)).status(429).json({error:err.message});
  }
  if (err instanceof MissingConfig) return res.status(503).json({error:err.message});
  if (err instanceof GrammyError) {
    const code = err.error_code;
    const error = code === 401 ? "Telegram ha rifiutato il token del bot."
      : /bot.*bot/i.test(err.description) ? "Il destinatario è un bot. Inserisci l’ID della chat privata."
      : code === 403 ? "Il bot non può scrivere nella chat. Verifica blocchi e permessi."
      : code === 429 ? "Limite Telegram raggiunto. Riprova più tardi."
      : /chat not found/i.test(err.description) ? "Chat non trovata. Invia /start al bot e usa l’ID numerico della chat privata."
      : `Telegram ha rifiutato la richiesta (codice ${code}).`;
    return res.status(502).json({error});
  }
  if (err instanceof HttpError) return res.status(502).json({error:"Connessione a Telegram non riuscita."});
  if (err.type === "entity.parse.failed") return res.status(400).json({error:"JSON non valido"});
  if (err.type === "entity.too.large") return res.status(413).json({error:"Richiesta troppo grande"});
  res.status(502).json({error:"Invio non confermato. Verifica destinatario, credenziali e quota."});
};

export function deviceDevApp(hub: Hub, key: string, env: Record<string,string | undefined> = {}, send = providers(env)) {
  const app = express();
  app.disable("x-powered-by");
  app.use("/channels/api/device", hub.deviceRoutes(key));
  app.use("/channels", widgetRoutes(env, deliveryRoutes(send, hub)));
  app.use("/channels", errors);
  app.use("/channels", express.static(import.meta.dir + "/../client/public"));
  return app;
}

export function createApp(send: Senders, receiver = new TelegramReceiver(), hub?: Hub,
    env: Record<string,string | undefined> = {}) {
  const root = express();
  root.disable("x-powered-by");
  const app = express.Router();
  root.get("/", (_req, res) => res.redirect("/channels/"));
  root.get(/^\/channels$/, (_req, res) => res.redirect("/channels/"));
  root.use("/channels", app);
  const delivery = deliveryRoutes(send, hub);
  app.use(widgetRoutes(env, delivery));
  const publicDir = resolve(import.meta.dir, "../client/public");
  const external = publicBase(env.PUBLIC_URL);
  app.use((req, res, next) => {
    const local = ["localhost", "127.0.0.1"].includes(req.hostname);
    if ((!local && req.hostname !== external.hostname) ||
        (req.headers.origin && req.headers.origin !== (local ? "http://" + req.headers.host : external.origin)))
      return res.status(403).json({error:"Origine non autorizzata"});
    res.set("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    next();
  });
  if (hub) app.use("/api/device", hub.deviceRoutes(env.DEVICE_TOKEN || ""));
  app.get("/telegram2sms.apk", (_req, res) => {
    res.set("Cache-Control", "no-store").download(resolve(publicDir, "telegram2sms.apk"));
  });
  app.use((req,res,next) => {
    const pass = env.ADMIN_PASSWORD;
    if (!pass && ["localhost","127.0.0.1"].includes(req.hostname)) return next();
    if (!pass || !matches(req.headers.authorization, "Basic " + Buffer.from("admin:" + pass).toString("base64")))
      return res.set("WWW-Authenticate", 'Basic realm="Channels"').sendStatus(401);
    next();
  });
  app.use(express.static(publicDir));
  if (hub) app.get("/api/status", (_req,res) => res.set("Cache-Control","no-store").json(hub.summary()));
  app.get("/api/telegram/messages", (_req, res) => {
    res.set("Cache-Control", "no-store")
      .set("X-Telegram-Status", receiver.status)
      .json(receiver.messages);
  });
  app.get("/api/telegram/history", (_req, res) => {
    res.set("Cache-Control", "no-store").set("X-Telegram-Status", receiver.status).json(receiver.history);
  });
  app.use(delivery);
  app.use(errors);
  return root;
}

if (import.meta.main) {
  const port = Number(process.env.PORT || 4000);
  const host = process.env.HOST?.trim() || "127.0.0.1";
  const owner = process.env.TELEGRAM_CHAT_ID?.trim() || "";
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const api = token ? new Api(token, {timeoutSeconds:15}) : undefined;
  const hub = new Hub(owner, async (text, id) => {
    if (!api) throw new MissingConfig("Configura Telegram");
    await api.sendMessage(owner, text, {reply_parameters:{message_id:id,allow_sending_without_reply:true},
      link_preview_options:{is_disabled:true}});
    receiver.record("sent", text);
  }, publicBase(process.env.PUBLIC_URL).href, sendInterval(process.env, "SMS_INTERVAL_MINUTES"));
  const receiver = new TelegramReceiver(message => hub.receive(message));
  const controller = new AbortController();
  const devHost = process.env.DEV_HOST?.trim();
  const publicUrl = publicBase(process.env.PUBLIC_URL).href;
  console.log("Channels avviato");
  console.log("  host: " + host);
  console.log("  porta: " + port);
  console.log("  dev host: " + (devHost || "disabilitato"));
  console.log("  public url: " + publicUrl);
  const recordSent = (text: string) => receiver.record("sent", text);
  const send = providers(process.env, recordSent);
  const server = createApp(send, receiver, hub, process.env).listen(port, host, error => {
    if (error) throw error;
    console.log("http://" + host + ":" + port + "/channels/");
    if (token && process.env.TELEGRAM_RX_ENABLED !== "false") void receiver.start(token, controller.signal);
  });
  if (devHost) {
    const dev = deviceDevApp(hub, process.env.DEVICE_TOKEN || "", process.env, send).listen(port, devHost, error => {
      if (error) console.warn("Interfaccia di sviluppo non disponibile, verifica DEV_HOST", error.message);
      else console.log("Android dev: http://" + devHost + ":" + port + "/channels/");
    });
    server.once("close", () => dev.close());
  }
  server.once("close", () => controller.abort());
}

import { timingSafeEqual } from "node:crypto";
import express from "express";
import type { Message } from "grammy/types";
import { z } from "zod";

export function matches(actual: string | undefined, expected: string) {
  const a = Buffer.from(actual ?? ""), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const report = z.strictObject({
  ack: z.int().nonnegative(),
  battery: z.int().min(-1).max(100),
  charging: z.boolean(),
  network: z.enum(["Wi-Fi", "Mobile", "Ethernet", "VPN", "Offline", "Altro"]),
  sms: z.boolean(),
  owner: z.string().regex(/^[1-9]\d{0,15}$/).optional(),
});
type Reply = (text: string, id: number) => Promise<void>;
type Job = {id:number, date:number, text:string};
const help = [
  "status · stato del telefono e invio SMS",
  "battery · livello e ricarica",
  "network · connessione del telefono",
  "sync · ultimo contatto e coda",
  "host · URL da copiare nell’app Android",
  "help · comandi disponibili",
  "sms|telefono|testo · invia dalla SIM",
  "readsms · incolla sul telefono il testo da condividere",
].join("\n");

export class Hub {
  private latest?: z.infer<typeof report> & {at:number};
  private jobs: Job[] = [];
  private issued = new Map<number,number>();
  private started = Math.floor(Date.now()/1000);
  private nextSmsAt = 0;
  constructor(private owner:string, private reply:Reply, private baseUrl:string, private smsInterval = 300000) {}

  private reserveSms() {
    const now = performance.now();
    if (now < this.nextSmsAt) return Math.ceil((this.nextSmsAt - now) / 1000);
    this.nextSmsAt = now + this.smsInterval;
    return 0;
  }

  private prune() {
    this.jobs = this.jobs.filter(job => Date.now() - job.date * 1000 < 60000);
    for (const [id, expires] of this.issued) if (expires <= Date.now()) this.issued.delete(id);
  }

  summary() {
    this.prune();
    const d = this.latest;
    const age = d ? Math.floor((Date.now() - d.at) / 1000) : null;
    const online = age !== null && age < 60 && d?.network !== "Offline";
    const lastContact = d ? "Ultimo contatto " + age + " s fa" : "Nessun contatto dal telefono";
    const sync = d ? lastContact + " · in coda " + this.jobs.length : lastContact;
    const status = !d ? sync : online ? "Telefono online · " + (d.sms ? "SMS abilitati" : "solo ricezione") : "Telefono offline";
    return {online, status, sync, lastContact, battery:d?.battery, charging:d?.charging, network:d?.network, lastSeen:d?.at};
  }

  private enqueue(job: Job) {
    if (this.jobs.some(j => j.id === job.id) || this.issued.has(job.id)) return;
    this.jobs.push(job);
    this.jobs.sort((a,b) => a.id - b.id);
  }

  async queueSms(to: string, body: string, publish: (data:{chatId:string,message:string}) => Promise<number>) {
    if (!/^[1-9]\d{0,15}$/.test(this.owner))
      return {status:503, error:"Configura TELEGRAM_CHAT_ID con una chat privata"};
    if (!this.summary().online) return {status:503, error:"Telefono offline"};
    if (!this.latest?.sms) return {status:409, error:"Inoltro SMS disabilitato sul telefono"};
    if (this.jobs.length >= 20) return {status:429, error:"Coda piena"};
    const retryAfter = this.reserveSms();
    if (retryAfter) return {status:429, retryAfter, error:"Limite invio SMS raggiunto. Riprova tra " + retryAfter + " s."};
    const text = "sms|" + to + "|" + body;
    // Telegram non rimanda a getUpdates i messaggi pubblicati dal bot.
    const id = await publish({chatId:this.owner, message:text});
    if (id <= this.latest.ack || this.jobs.length >= 20)
      return {status:409, error:"Comando pubblicato in chat ma non accodato"};
    this.enqueue({id, text, date:Math.floor(Date.now()/1000)});
    return {id};
  }

  async receive(m: Message) {
    if (!this.owner || m.chat.type !== "private" || String(m.chat.id) !== this.owner ||
        String(m.from?.id) !== this.owner || m.from?.is_bot || m.date < this.started || !m.text) return;
    const {online,status,sync,lastContact,lastSeen,battery,charging,network} = this.summary();
    const unavailable = lastSeen === undefined ? status : status + "\n" + sync;
    const commands: Record<string,string> = {
      status: lastSeen === undefined ? status : status + "\n" + lastContact,
      sync, help, start: help, host: this.baseUrl,
      battery: online ? (battery === -1 ? "Batteria non disponibile" : battery + "% · " + (charging ? "in carica" : "non in carica")) : unavailable,
      network: online ? "Rete · " + network : unavailable,
    };
    const name = m.text.trim().replace(/^\//, "").toLowerCase();
    if (Object.hasOwn(commands, name)) return this.reply(commands[name], m.message_id);
    if (m.text === "readsms" || /^sms(?:\||$)/.test(m.text)) {
      if (!online) return this.reply(unavailable, m.message_id);
      if (Date.now() - m.date*1000 >= 60000 || this.jobs.length >= 20)
        return this.reply("Comando scaduto o coda piena", m.message_id);
      if (m.text !== "readsms") {
        if (!this.latest?.sms) return this.reply("Inoltro SMS disabilitato sul telefono", m.message_id);
        const retryAfter = this.reserveSms();
        if (retryAfter) return this.reply("Limite invio SMS raggiunto. Riprova tra " + retryAfter + " s.", m.message_id);
      }
      this.enqueue({id:m.message_id, date:m.date, text:m.text});
      return;
    }
    await this.reply("?", m.message_id);
  }

  deviceRoutes(key: string) {
    const router = express.Router();
    router.use((req,res,next) => {
      res.set("Cache-Control", "no-store");
      if (key.length < 32 || !matches(req.headers.authorization, "Bearer " + key))
        return res.sendStatus(401);
      next();
    }, express.json({limit:"32kb"}));
    router.post("/sync", (req,res) => {
      const parsed = report.safeParse(req.body);
      if (!parsed.success) return res.sendStatus(400);
      if (parsed.data.owner !== undefined && parsed.data.owner !== this.owner) return res.sendStatus(403);
      this.latest = {...parsed.data,at:Date.now()};
      this.prune();
      this.jobs = this.jobs.filter(job => job.id > parsed.data.ack);
      const jobs = this.jobs.slice(0, 5);
      for (const j of jobs) this.issued.set(j.id,Date.now()+900000);
      res.json({result:jobs});
    });
    router.post("/reply", async (req,res) => {
      const parsed = z.strictObject({id:z.int().positive(),text:z.string().min(1).max(4096)}).safeParse(req.body);
      if (!parsed.success) return res.sendStatus(400);
      this.prune();
      if (!this.issued.has(parsed.data.id)) return res.sendStatus(404);
      await this.reply(parsed.data.text,parsed.data.id);
      res.json({ok:true});
    });
    return router;
  }
}

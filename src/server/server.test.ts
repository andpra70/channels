import { TelegramReceiver } from "./receiver";
import type { Update } from "grammy/types";
import { GrammyError } from "grammy";
import { test, expect, afterAll } from "bun:test";
import { once } from "node:events";
import { createApp, deviceDevApp, providers } from "./server";
import { Hub } from "./hub";

const calls: unknown[] = [];
const receiver = new TelegramReceiver();
const server = createApp({
  async email(data) { calls.push(data); },
  async telegram(data) {
    if(data.chatId === "1") throw new Error("secret");
    if (data.chatId === "2") throw new GrammyError("secret", {ok:false, error_code:400, description:"Bad Request: chat not found"}, "sendMessage", {text:"secret"});
    calls.push(data);
    return 99;
  },
}, receiver).listen(0, "127.0.0.1");
if (!server.listening) await once(server, "listening");
afterAll(() => { server.close(); });
const address = server.address();
if (!address || typeof address === "string") throw Error();
const url = "http://127.0.0.1:" + address.port + "/channels";
function post(channel:string, data:unknown, headers = {}) {
  return fetch(url + "/api/" + channel, {
    method:"POST", headers:{"Content-Type":"application/json", ...headers},
    body:JSON.stringify(data),
  });
}

test("pagina con email e Telegram", async () => {
  const page = await (await fetch(url)).text();
  expect(page.match(/<form /g)).toHaveLength(2);
  expect((await fetch(url + "/.env")).status).toBe(404);
});
const message = "Ciao!";
for (const [channel,data] of Object.entries({
  email:{to:"test@example.com",subject:"Test",message},
  telegram:{chatId:"-12345",message},
})) {
  test(channel, async () => {
    expect(await (await post(channel,data)).json()).toEqual({ok:true});
    expect(calls.at(-1)).toEqual(data);
  });
  test(channel + " rifiuta testo vuoto", async () => {
    const count = calls.length;
    expect((await post(channel,{...data,message:" "})).status).toBe(400);
    expect(calls.length).toBe(count);
  });
}
test("endpoint SMS rimosso e origine esterna rifiutata", async () => {
  expect((await post("sms",{to:"123",message})).status).toBe(404);
  expect((await post("telegram",{message},{origin:"https://example.com"})).status).toBe(403);
});
test("nasconde errori del provider", async () => {
  const res = await post("telegram",{chatId:"1",message});
  expect(res.status).toBe(502);
  expect(await res.text()).not.toContain("secret");
});
test("credenziali mancanti", async () => {
  await expect(providers({}).telegram({message})).rejects.toThrow("Configura");
  await expect(providers({}).email({to:"a@example.com",subject:"Test",message})).rejects.toThrow("Configura");
});
test("Telegram suggerisce come trovare la chat senza esporre il payload", async () => {
  const res = await post("telegram", {chatId:"2", message});
  expect(res.status).toBe(502);
  const body = await res.text();
  expect(body).toContain("/start");
  expect(body).not.toContain("secret");
});

test("RX conserva gli ultimi 100 messaggi in ordine e ignora duplicati", async () => {
  const signal = new AbortController().signal;
  const endpoint = url + "/api/telegram/messages";
  expect(await (await fetch(endpoint)).json()).toEqual([]);
  const update = (id: number): Update => ({
    update_id: id,
    message: {
      message_id: id, date: 1700000000, text: "Messaggio " + id,
      from: {id:123, first_name:"Test", is_bot:false},
      chat: {type:"private", id:123, first_name:"Test"},
    },
  });
  await receiver.poll({getUpdates: async () => Array.from({length:100}, (_,i) => update(i+1))}, signal);
  await receiver.poll({getUpdates: async options => {
    expect(options?.offset).toBe(101);
    return [update(100), update(101), update(102)];
  }}, signal);
  const response = await fetch(endpoint);
  expect(response.headers.get("X-Telegram-Status")).toBe("active");
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.json()).toEqual(Array.from({length:100}, (_,i) => update(i+3).message));
});

test("download Android isolato dalle API", async () => {
  const hub = new Hub("42", async () => {}, "http://localhost/channels/");
  const lan = deviceDevApp(hub, "").listen(0, "127.0.0.1");
  try {
    if (!lan.listening) await once(lan,"listening");
    const addr = lan.address();
    if (!addr || typeof addr === "string") throw Error();
    const base = "http://127.0.0.1:" + addr.port + "/channels";
    for (const origin of [url, base]) {
      expect(await (await fetch(origin)).text()).toContain('href="/channels/telegram2sms.apk"');
      const apk = await fetch(origin + "/telegram2sms.apk");
      expect(apk.headers.get("content-type")).toContain("application/vnd.android.package-archive");
      expect(await apk.arrayBuffer()).toEqual(await Bun.file("src/client/public/telegram2sms.apk").arrayBuffer());
    }
    for (const path of ["/api/telegram/messages", "/.env", "/debug.jks"]) {
      expect((await fetch(base + path)).status).toBe(404);
    }
  } finally { lan.close(); }
});

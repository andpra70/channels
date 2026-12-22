import {test,expect} from "bun:test";
import { once } from "node:events";
import { Hub } from "./hub";
import { TelegramReceiver } from "./receiver";
import { createApp, providers, publicBase, deviceDevApp } from "./server";
import type { Update } from "grammy/types";

const message = (text:string,id=1):NonNullable<Update["message"]> => ({
  text, message_id:id, date:Math.floor(Date.now()/1000),
  chat:{type:"private", id:42,first_name:"Test"}, from:{id:42,is_bot:false,first_name:"Test"},
});

test("Centrale Bun · autorizzazione, comandi e conferma della coda", async () => {
  const replies: string[] = [];
  const hub = new Hub("42", async text => {replies.push(text)}, publicBase("https://test.example:8443/channels").href);
  const receiver = new TelegramReceiver(m=>hub.receive(m));
  const key = "a".repeat(43);
  const server = createApp(providers({}), receiver, hub, {DEVICE_TOKEN:key,ADMIN_PASSWORD:"test"}).listen(0,"127.0.0.1");
  try {
    if (!server.listening) await once(server,"listening");
    const addr = server.address();
    if (!addr || typeof addr === "string") throw Error();
    const host = "http://127.0.0.1:" + addr.port;
    const base = host + "/channels";
    const admin = {authorization:"Basic "+btoa("admin:test")};
    const post = (path:string, data:unknown, token=key) => fetch(base+"/api/device/"+path,{
      method:"POST", headers:{authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(data),
    });
    const data = {battery:76,network:"Wi-Fi",charging:true,sms:true,ack:0};
    expect((await fetch(host+"/api/telegram/messages")).status).toBe(404);
    expect((await fetch(base+"/")).status).toBe(401);
    expect((await fetch(base+"/api/telegram/messages")).status).toBe(401);
    expect((await fetch(base+"/api/status",{headers:admin})).status).toBe(200);
    expect((await post("sync",data,"wrong")).status).toBe(401);
    expect((await post("sync",{...data,owner:"7"})).status).toBe(403);
    expect((await post("sync",{...data,battery:101})).status).toBe(400);
    const foreign = message("status");
    foreign.from!.id = 123;
    await hub.receive(foreign);
    expect(replies).toHaveLength(0);
    for (const command of ["host", "/host"]) {
      await hub.receive(message(command));
      expect(replies.pop()).toBe("https://test.example:8443/channels/");
    }
    await hub.receive(message("status"));
    expect(replies.pop()).toContain("Nessun contatto");
    expect((await post("sync",{...data,owner:"42"})).status).toBe(200);
    expect(await (await post("sync",data)).json()).toEqual({result:[]});
    const commands=["/status","battery","network","sync","help","unknown","sms|+12025550123|test","readsms"];
    await receiver.poll({getUpdates:async()=>commands.map((text,i)=>({update_id:i+1,message:message(text,i+1)}))},new AbortController().signal);
    expect(replies).toEqual([expect.stringMatching(/^Telefono online · SMS abilitati\nUltimo contatto \d+ s fa$/),"76% · in carica","Rete · Wi-Fi",
      expect.stringContaining("Ultimo contatto"),expect.stringContaining("battery"),"?"]);
    const jobs=await (await post("sync",data)).json();
    expect(jobs).toMatchObject({result:[{id:7,text:commands[6]},{id:8,text:"readsms"}]});
    expect(await (await post("sync",data)).json()).toEqual(jobs);
    expect(await (await post("sync",{...data,ack:8})).json()).toEqual({result:[]});
    expect((await post("reply",{id:55,text:"test"})).status).toBe(404);
    expect((await post("reply",{id:7,text:"SMS inviato"})).status).toBe(200);
    expect(replies.pop()).toBe("SMS inviato");
  } finally {server.close()}
});

test("host accetta HTTP e HTTPS su domini e IP con porta", () => {
  for (const scheme of ["http","https"]) {
    for (const port of ["",":4000"]) {
      const base = scheme + "://belle.iliadboxos.it" + port + "/channels";
      expect(publicBase(base).href).toBe(base + "/");
    }
  }
  expect(publicBase("http://dev.local:4000/channels").href).toBe("http://dev.local:4000/channels/");
  expect(publicBase("http://192.168.1.12:4000").hostname).toBe("192.168.1.12");
  expect(() => publicBase("ftp://example.org/channels")).toThrow();
});

test("LAN di sviluppo · sync autenticata senza esporre la dashboard", async () => {
  const key = "a".repeat(43);
  const hub = new Hub("42", async () => {}, "http://dev.local:4000/channels/");
  const server = deviceDevApp(hub,key).listen(0,"127.0.0.1");
  try {
    if (!server.listening) await once(server,"listening");
    const addr = server.address();
    if (!addr || typeof addr === "string") throw Error();
    const base = "http://127.0.0.1:" + addr.port + "/channels";
    expect((await fetch(base+"/api/telegram/messages")).status).toBe(404);
    expect((await fetch(base+"/api/device/sync",{method:"POST"})).status).toBe(401);
    const res = await fetch(base+"/api/device/sync",{
      method:"POST", headers:{authorization:"Bearer "+key,"content-type":"application/json"},
      body:JSON.stringify({ack:0,battery:80,charging:false,sms:false,network:"Wi-Fi"}),
    });
    expect(res.status).toBe(200);
    expect(hub.summary().online).toBe(true);
  } finally {server.close()}
});

test("sms.sh pubblica il comando nella chat privata e lo accoda per Android", async () => {
  const sent: unknown[] = [];
  const replies: unknown[] = [];
  const key = "x".repeat(32);
  const hub = new Hub("42", async (text,id) => { replies.push({text,id}) }, "https://test.example/channels/");
  const server = createApp({
    ...providers({}),
    async telegram(data) {sent.push(data); return 123},
  },new TelegramReceiver(),hub,{DEVICE_TOKEN:key,ADMIN_PASSWORD:"test"}).listen(0,"127.0.0.1");
  try {
    if (!server.listening) await once(server,"listening");
    const addr = server.address();
    if (!addr || typeof addr === "string") throw Error();
    const base = "http://127.0.0.1:" + addr.port + "/channels/";
    const post = (path:string,body:unknown,authorization="Basic "+btoa("admin:test")) =>
      fetch(base+"api/"+path,{method:"POST",headers:{authorization,"Content-Type":"application/json"},body:JSON.stringify(body)});
    const sync = (sms:boolean,ack=0) => post("device/sync",{battery:65,charging:true,network:"Wi-Fi",sms,ack},"Bearer "+key);
    const sms = {to:"+12025550123",message:'Ciao "test" | €\nseconda riga'};
    expect((await post("telegram/sms",sms,"")).status).toBe(401);
    expect((await post("telegram/sms",{...sms,to:"123"})).status).toBe(400);
    expect((await post("telegram/sms",sms)).status).toBe(503);
    await sync(false);
    expect((await post("telegram/sms",sms)).status).toBe(409);
    expect(sent).toHaveLength(0);
    await sync(true);
    const proc = Bun.spawn(["scripts/sms.sh",sms.to,sms.message],{
      env:{...process.env,BASE_URL:base,ADMIN_PASSWORD:"test"},stdout:"pipe",
    });
    expect(await proc.exited).toBe(0);
    expect(await new Response(proc.stdout).json()).toEqual({ok:true,queued:true,messageId:123});
    const text = "sms|" + sms.to + "|" + sms.message;
    expect(sent).toEqual([{chatId:"42",message:text}]);
    expect(await (await sync(true)).json()).toMatchObject({result:[{id:123,text}]});
    expect(await (await sync(true,123)).json()).toEqual({result:[]});
    expect((await post("device/reply",{id:123,text:"SMS inviato"},"Bearer "+key)).status).toBe(200);
    expect(replies).toEqual([{id:123,text:"SMS inviato"}]);
  } finally {server.close()}
});

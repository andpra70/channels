import { expect, test } from "bun:test";
import { once } from "node:events";
import { Hub } from "./hub";
import { createApp } from "./server";

test("widget pubblico, CORS e invii con autorizzazione limitata", async () => {
  const calls: unknown[] = [];
  const hub = new Hub("42", async () => {}, "https://example.org/channels/");
  const origin = "https://app.example.org";
  const token = "w".repeat(43);
  const device = "d".repeat(43);
  const app = createApp({
    async email(data) { calls.push(data); },
    async telegram(data) { calls.push(data); return 42; },
  }, undefined, hub, {WIDGET_TOKEN:token, WIDGET_ORIGINS:origin, DEVICE_TOKEN:device, ADMIN_PASSWORD:"secret"});
  const server = app.listen(0,"127.0.0.1");
  try {
    if (!server.listening) await once(server,"listening");
    const addr = server.address();
    if (!addr || typeof addr === "string") throw Error();
    const host = "http://127.0.0.1:" + addr.port;
    const base = host + "/channels/api/";
    const script = await fetch(host+"/channels/channels.js",{headers:{origin}});
    expect(script.status).toBe(200);
    expect(script.headers.get("content-type")).toContain("javascript");
    expect(script.headers.get("access-control-allow-origin")).toBe("*");
    const js = await script.text();
    expect(js).not.toContain(token);
    const widget = await import("../client/public/" + "channels.js");
    for (const route of ["email","telegram","telegram/sms"]) {
      const preflight = await fetch(base+route, {method:"OPTIONS",headers:{
        origin, "Access-Control-Request-Method":"POST", "Access-Control-Request-Headers":"authorization,content-type",
      }});
      expect(preflight.status).toBe(204);
      expect(preflight.headers.get("access-control-allow-origin")).toBe(origin);
      expect(preflight.headers.get("access-control-allow-headers")).toContain("Authorization");
    }
    const headers = {origin, authorization:"Bearer "+token,"Content-Type":"application/json"};
    const email = {to:"test@example.com",subject:"prova",message:"ciao"};
    const post = {method:"POST",headers,body:JSON.stringify(email)};
    expect((await fetch(base+"email",{...post,headers:{...headers,origin:"https://other.example"}})).status).toBe(403);
    expect((await fetch(base+"email",{...post,headers:{...headers,authorization:"Bearer wrong"}})).status).toBe(401);
    expect((await fetch(base+"telegram/messages",{headers})).status).toBe(403);
    expect((await fetch(base+"device/sync",post)).status).toBe(403);
    expect(calls).toHaveLength(0);
    const response = await fetch(base+"email",post);
    expect(response.headers.get("access-control-allow-origin")).toBe(origin);
    expect(response.status).toBe(200);
    const client = widget.createChannels({host:host+"/channels/",token});
    expect(await widget.sendEmail(email,{host,token})).toEqual({ok:true});
    expect(await client.sendTelegram({message:"ciao"})).toEqual({ok:true});
    await expect(client.sendSms({to:"123",message:"ciao"})).rejects.toMatchObject({status:400});
    await fetch(base+"device/sync",{method:"POST", headers:{authorization:"Bearer "+device,"Content-Type":"application/json"},
      body:JSON.stringify({network:"Wi-Fi",battery:50,charging:true,ack:0,sms:true})});
    expect(await client.sendSms({to:"+12025550123",message:"prova"})).toEqual({ok:true,queued:true,messageId:42});
    expect(calls).toEqual([email,email,{message:"ciao"},{chatId:"42",message:"sms|+12025550123|prova"}]);
  } finally {server.close()}
});

import { Api, GrammyError } from "grammy";
import type { Message, Update } from "grammy/types";
import { setTimeout as delay } from "node:timers/promises";

export class TelegramReceiver {
  constructor(private onMessage?: (m: Message) => Promise<void>) {}
  readonly messages: Message[] = [];
  readonly history: { direction: "sent" | "received"; text: string }[] = [];
  record(direction: "sent" | "received", text: string) {
    this.history.push({direction, text});
    if (this.history.length > 100) this.history.shift();
  }
  status = "disabled";
  private offset = 0;

  async poll(api: Pick<Api, "getUpdates">, signal: AbortSignal) {
    const updates: Update[] = await api.getUpdates({
      offset: this.offset, timeout: 25, allowed_updates: ["message", "channel_post"],
    }, signal as Parameters<Api["getUpdates"]>[1]);
    for (const update of updates) {
      if (update.update_id < this.offset) continue;
      this.offset = update.update_id + 1;
      const message = update.message ?? update.channel_post;
      if (message) {
        this.messages.push(message);
        const text = message.text ?? message.caption;
        if (text) this.record("received", text);
        if (this.onMessage) await this.onMessage(message).catch(() => console.warn("Risposta bot non riuscita"));
      }
    }
    if (this.messages.length > 100) this.messages.splice(0, this.messages.length - 100);
    this.status = "active";
  }

  async start(token: string, signal: AbortSignal) {
    const api = new Api(token, {timeoutSeconds: 40});
    this.status = "connecting";
    while (!signal.aborted) {
      try {
        await this.poll(api, signal);
      } catch (error) {
        if (signal.aborted) return;
        const code = error instanceof GrammyError ? error.error_code : 0;
        this.status = code === 409 ? "conflict" : code === 401 ? "unauthorized" : "retry";
        if (code === 401 || code === 409) return;
        const seconds = error instanceof GrammyError ? error.parameters.retry_after : undefined;
        await delay((seconds || 5) * 1000, undefined, {signal}).catch(() => {});
      }
    }
  }
}

import express from "express";
import { resolve } from "node:path";
import { matches } from "./hub";

const paths = ["/api/email", "/api/telegram", "/api/telegram/sms"];

export function widgetRoutes(env: Record<string, string | undefined>, delivery: express.Router) {
  const widget = express.Router();
  const key = env.WIDGET_TOKEN || "";
  const origins = new Set((env.WIDGET_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean));

  widget.get("/channels.js", (_req, res) => {
    res.set("Access-Control-Allow-Origin", "*")
      .set("X-Content-Type-Options", "nosniff")
      .type("application/javascript")
      .sendFile(resolve(import.meta.dir, "../client/public/channels.js"));
  });

  widget.all(paths, (req, res, next) => {
    const preflight = req.method === "OPTIONS";
    // Le normali richieste della dashboard proseguono verso HTTP Basic.
    if (!preflight && (req.method !== "POST" || !req.headers.authorization?.startsWith("Bearer "))) {
      return next("router");
    }
    const origin = req.headers.origin;
    res.vary("Origin");
    if (origin && (origin === "null" || (origins.size && !origins.has(origin)))) {
      return res.status(403).json({error:"Origine non autorizzata"});
    }
    if (origin) res.set("Access-Control-Allow-Origin", origin);
    if (preflight) {
      return res.set("Access-Control-Allow-Methods", "POST")
        .set("Access-Control-Allow-Headers", "Authorization, Content-Type")
        .set("Access-Control-Max-Age", "600").sendStatus(204);
    }
    if (key.length < 32 || !matches(req.headers.authorization, "Bearer " + key)) {
      return res.status(401).json({error:"Chiave widget assente o non valida"});
    }
    delivery(req, res, next);
  });
  return widget;
}

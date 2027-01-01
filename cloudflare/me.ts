// A player's own page, on /portal. Each question goes to the Cobalt bot, which checks who's asking. Nothing about them is kept here.
import { env } from "cloudflare:workers";
import { getStore } from "./blobs.ts";

const say = (status: number, body: unknown) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const away = "The bot's having a quick break. Try again in a minute.";
export async function me(req: Request): Promise<Response> {
  if (req.method !== "POST") return say(405, {});
  const from = req.headers.get("origin");
  if (from && from !== new URL(req.url).origin) return say(403, {});
  const text = await req.text();
  if (text.length > 2000) return say(413, {});
  let b: any;
  try { b = JSON.parse(text); } catch { return say(400, {}); }
  if (!["open", "me", "out", "spin"].includes(b?.op) || (b.op === "spin" && !/^t[1-3]$/.test(b.tier)) || !/^[\w-]{43}$/.test(b?.token ?? "")) return say(400, {});
  const id = (await getStore("rusty-data").get("me", { type: "json" }))?.id;
  if (!/^[0-9a-f]{64}$/.test(id || "")) return say(503, { error: away });
  // The bot gets a scrambled address, only to slow down anyone hammering it
  const mark = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${id}|${req.headers.get("cf-connecting-ip") || ""}`)));
  const ip = [...mark.slice(0, 8)].map((x) => x.toString(16).padStart(2, "0")).join("");
  const ns = (env as any).RELAY;
  const r = await ns.get(ns.idFromName(id)).ask(JSON.stringify({ op: b.op, token: b.token, ip, ...(b.op === "spin" && { tier: b.tier }) }));
  if (r.status !== 200 || !r.m) return say(503, { error: away });
  try { return say(200, JSON.parse(r.m)); } catch { return say(503, { error: away }); }
}

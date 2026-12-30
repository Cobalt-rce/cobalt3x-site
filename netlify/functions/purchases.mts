import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

// Public read-only: recent purchases + top supporters (daily / month / all time) + competition standings.
const SEED = [
  { uid: "1228996947499552779", name: "Aids", item: "Bradley Kit", amount: 4.39, ts: Date.parse("2026-12-24T01:35:00Z") },
  { uid: "1435308319920099398", name: "bp_9828", item: "Store order", amount: 40.64, ts: Date.parse("2026-12-24T15:56:00Z") },
  { uid: "1430537479319982178", name: "Rebelcock83", item: "Resource Kit V2", amount: 12, ts: Date.parse("2026-12-24T16:36:00Z") },
  { uid: "419664706815655958", name: "rw1.mz", item: "Ultra Vip", amount: 20, ts: Date.parse("2026-12-24T17:51:00Z") },
];
const COMP = { name: "Top Buyer Competition", start: "2026-12-24T00:00:00Z", end: "2027-01-31T23:59:59Z" };

const dayKey = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date(t));

function board(rows: any[]) {
  const m: Record<string, any> = {};
  for (const r of rows) {
    const e = (m[r.uid] ||= { uid: r.uid, name: r.name, total: 0, payments: 0 });
    e.name = r.name; e.total += r.amount; e.payments++;
  }
  return Object.values(m).map((e: any) => ({ ...e, total: Math.round(e.total * 100) / 100 }))
    .sort((a: any, b: any) => b.total - a.total).slice(0, 10);
}

export default async () => {
  const store = getStore({ name: "purchases", consistency: "strong" });
  let log: any[] = ((await store.get("log", { type: "json" })) as any[]) || [];
  if (!(await store.get("seeded"))) {
    log = [...SEED, ...log].sort((a, b) => a.ts - b.ts);
    await store.setJSON("log", log); await store.set("seeded", "1");
  }
  const now = Date.now(), today = dayKey(now), month = today.slice(0, 7);
  const body = {
    recent: [...log].sort((a, b) => b.ts - a.ts).slice(0, 30).map(({ uid, id, ...r }) => r),
    day: board(log.filter(r => dayKey(r.ts) === today)),
    month: board(log.filter(r => dayKey(r.ts).slice(0, 7) === month)),
    all: board(log),
    comp: { ...COMP, standings: board(log.filter(r => r.ts >= Date.parse(COMP.start) && r.ts <= Date.parse(COMP.end))) },
    now,
  };
  const strip = (a: any[]) => a.map(({ uid, ...r }) => r);
  body.day = strip(body.day) as any; body.month = strip(body.month) as any; body.all = strip(body.all) as any;
  body.comp.standings = strip(body.comp.standings) as any;
  return new Response(JSON.stringify(body), { headers: { "content-type": "application/json", "cache-control": "public, max-age=10" } });
};

export const config: Config = { path: "/api/purchases", method: "GET" };

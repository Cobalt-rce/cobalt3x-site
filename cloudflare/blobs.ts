// Stands in for Netlify Blobs, so the functions work on Cloudflare without changing them
import { env } from "cloudflare:workers";
const box = () => { const ns = (env as any).STORE; return ns.get(ns.idFromName("main")); };

export function getStore(options: string | { name: string }) {
  const store = typeof options === "string" ? options : options.name;
  return {
    async get(key: string, opts?: { type?: string }) {
      const text = await box().read(store, key);
      return text === null ? null : opts?.type === "json" ? JSON.parse(text) : text;
    },
    set: async (key: string, value: string, opts?: { onlyIfNew?: boolean }) => ({ modified: await box().write(store, key, String(value), !!opts?.onlyIfNew) }),
    setJSON: async (key: string, value: unknown, opts?: { onlyIfNew?: boolean }) => ({ modified: await box().write(store, key, JSON.stringify(value), !!opts?.onlyIfNew) }),
    delete: async (key: string) => { await box().remove(store, key); },
    list: async () => ({ blobs: (await box().keys(store)).map((key: string) => ({ key })) }),
  };
}

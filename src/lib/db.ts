// Local-first storage (IndexedDB). Every document of the training data lives here first; GitHub is a mirror.
// Paths: "plan", "settings", "sessions/<YYYY-MM-DD>_<A|B|C>", "notes/<Monday YYYY-MM-DD>".
import { openDB, type IDBPDatabase } from "idb";

export type Doc = {
  path: string;
  data: any;
  sha?: string; // blob sha last seen on GitHub
  dirty?: boolean; // changed locally, not pushed yet
  deleted?: boolean; // deleted locally, delete not pushed yet
  updatedAt: number;
};

let dbp: Promise<IDBPDatabase> | null = null;
function db() {
  if (!dbp)
    dbp = openDB("training-log", 1, {
      upgrade(d) {
        d.createObjectStore("docs", { keyPath: "path" });
        d.createObjectStore("meta");
      },
    });
  return dbp;
}

export const docs = {
  async all(): Promise<Doc[]> {
    return (await db()).getAll("docs");
  },
  async get(path: string): Promise<Doc | undefined> {
    return (await db()).get("docs", path);
  },
  async put(doc: Doc) {
    await (await db()).put("docs", doc);
  },
  async remove(path: string) {
    await (await db()).delete("docs", path);
  },
  async clear() {
    await (await db()).clear("docs");
  },
};

export const meta = {
  async get<T = any>(key: string): Promise<T | undefined> {
    return (await db()).get("meta", key);
  },
  async set(key: string, value: any) {
    await (await db()).put("meta", value, key);
  },
};

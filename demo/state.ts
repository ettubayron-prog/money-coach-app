// Builds the demo database: the sample data for `today`, plus the visitor's
// own changes, kept as a short compressed text.
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { apply, createDemoClient, emptyTables, USER_ID, type Database, type Op, type Tables } from "./db.ts";
import { seedDemo } from "./seed.ts";

/** Three cookies' worth. Request headers have a size limit, so this can't grow much. */
export const MAX_SAVED = 11_400;

const CATEGORIES: [string, number][] = [
  ["Food and groceries", 200], ["Eating out", 100], ["Transportation (MetroCard/OMNY)", 132], ["School", 50], ["Phone", 40],
  ["Subscriptions", 25], ["Clothing and personal care", 50], ["Fun", 60], ["Other", 40],
];

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function database(tables: Tables, today: string, ops: Op[], save: (text: string) => boolean): Database {
  let ids = Object.values(tables).reduce((n, rows) => n + rows.length, 0);
  // Visitor rows are numbered apart from sample rows, continuing where they left off.
  let made = ops.reduce((n, op) => n + (op[0] === "i" ? op[2].length : 0), 100_000);
  let seeding = true;
  return {
    tables,
    newId: () => uuid(seeding && ids < 100_000 ? ++ids : ++made),
    // Sample rows get fixed, increasing times so lists keep the same order.
    now: () => (seeding ? new Date(Date.parse(today) + ids).toISOString() : new Date().toISOString()),
    write(op) {
      if (!seeding) {
        const next = [...ops, op];
        if (!save(pack(today, next))) return { message: "The demo is full. Tap “Reset demo” to start over." };
        ops.push(op);
      }
      apply(this.tables, op);
      return null;
    },
    // Called once the sample data is in: from here on, changes are saved.
    start() {
      seeding = false;
    },
  } as Database & { start(): void };
}

const samples = new Map<string, Promise<Tables>>();

function sample(today: string) {
  let found = samples.get(today);
  if (!found) {
    const db = database(emptyTables(), today, [], () => true);
    const client = createDemoClient(db);
    found = (async () => {
      await client.from("user_settings").insert({ id: uuid(0), alert_email: null });
      await client.from("categories").insert(CATEGORIES.map(([name, monthly_budget], i) => ({ name, monthly_budget, sort_order: i + 1 })));
      // The real seed script runs here, against the in-memory client.
      await seedDemo(client as never, USER_ID, today);
      return db.tables;
    })();
    samples.clear(); // only one day is ever needed
    samples.set(today, found);
  }
  return found;
}

export function pack(day: string, ops: Op[]) {
  return deflateRawSync(JSON.stringify([day, ops])).toString("base64url");
}

/** The visitor's changes, or none if the text is damaged, too big or from another day. */
export function unpack(text: string, today: string): Op[] {
  if (!text || text.length > MAX_SAVED) return [];
  try {
    const [day, ops] = JSON.parse(inflateRawSync(Buffer.from(text, "base64url"), { maxOutputLength: 1_000_000 }).toString());
    return day === today && Array.isArray(ops) ? ops : [];
  } catch {
    return [];
  }
}

export async function openDemo(today: string, saved: string, save: (text: string) => boolean) {
  const tables = structuredClone(await sample(today));
  let ops = unpack(saved, today);
  try {
    for (const op of ops) apply(tables, op);
  } catch {
    // Someone edited their cookie by hand: start clean.
    return openDemo(today, "", save);
  }
  ops = [...ops];
  const db = database(tables, today, ops, save) as Database & { start(): void };
  db.start();
  return { db, client: createDemoClient(db) };
}

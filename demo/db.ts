// An in-memory stand-in for the parts of the Supabase client this app uses.
// The public demo has no database: rows live here for one request, built from
// sample data plus the visitor's own changes.

export type Row = Record<string, unknown> & { id: string };
export type Tables = Record<string, Row[]>;
export type Op = ["i", string, Row[]] | ["u", string, string[], Record<string, unknown>] | ["d", string, string[]];
type Failure = { message: string; code?: string };

export const USER_ID = "00000000-0000-4000-8000-000000000000";

// Column defaults copied from supabase/migrations: what an insert leaves out.
const DEFAULTS: Record<string, Record<string, unknown>> = {
  dismissed_offers: {},
  user_settings: { hourly_rate: 19.25, take_home_percent: 82, time_zone: "America/New_York", alert_email: null, credit_target_score: null, credit_util_target: 10, credit_months_open: 12 },
  accounts: { statement_closing_day: null, payment_due_day: null, credit_limit: null, current_balance: 0, last4: null, last_statement_balance: null, last_statement_date: null },
  categories: { monthly_budget: 0, neutral_color: "#737373", sort_order: 0 },
  imports: { account_id: null, storage_path: null, status: "pending", transactions_detected: 0, error: null },
  transactions: { category_id: null, needs_review: false, is_recurring: false, import_id: null, plaid_transaction_id: null },
  transaction_splits: { category_id: null },
  categorization_rules: { category_id: null },
  paychecks: { net_is_estimated: false, account_id: null, transaction_id: null },
  savings_goals: { current_amount: 0 },
  scheduled_payments: { account_id: null },
  ai_usage: {},
  alerts_sent: {},
  bank_connections: {},
  credit_scores: { source: null },
  card_profiles: { annual_fee: 0, base_rate: 1, rates: [], url: null, verified_on: null, opened_on: null, notes: null },
  credit_reminders: { done: false },
};
export const TABLES = Object.keys(DEFAULTS);

const UNIQUE: Record<string, string> = { transactions: "unique_hash", categories: "name", categorization_rules: "text_pattern", alerts_sent: "alert_key", bank_connections: "item_id", dismissed_offers: "offer_id" };
// numeric(12,2) columns: Postgres rounds these on the way in.
const MONEY = ["amount", "current_balance", "credit_limit", "last_statement_balance", "monthly_budget", "target_amount", "current_amount", "gross_amount", "net_amount", "hourly_rate"];
// [child table, column, delete the child or just clear the column]
const ON_DELETE: Record<string, [string, string, "cascade" | "null"][]> = {
  accounts: [["transactions", "account_id", "cascade"], ["imports", "account_id", "null"], ["paychecks", "account_id", "null"], ["scheduled_payments", "account_id", "null"]],
  imports: [["transactions", "import_id", "cascade"]],
  transactions: [["transaction_splits", "transaction_id", "cascade"], ["paychecks", "transaction_id", "null"]],
  categories: [["transactions", "category_id", "null"], ["transaction_splits", "category_id", "null"], ["categorization_rules", "category_id", "cascade"]],
};
// Embedded selects like "accounts(name)": which column of the row points there.
const PARENT_KEY: Record<string, string> = { accounts: "account_id", categories: "category_id" };

export const emptyTables = (): Tables => Object.fromEntries(TABLES.map((t) => [t, []]));

/** Applies one change. Used both live and when replaying a visitor's changes. */
export function apply(tables: Tables, op: Op) {
  const [kind, table] = op;
  if (!TABLES.includes(table)) throw new Error("Unknown table");
  if (kind === "i") tables[table].push(...op[2].map((r) => ({ ...r })));
  else if (kind === "u") {
    const ids = new Set(op[2]);
    for (const row of tables[table]) {
      if (!ids.has(row.id)) continue;
      // Like the database trigger: a changed amount makes the old split parts wrong.
      if (table === "transactions" && "amount" in op[3] && op[3].amount !== row.amount) {
        tables.transaction_splits = tables.transaction_splits.filter((s) => s.transaction_id !== row.id);
      }
      Object.assign(row, op[3]);
    }
  } else {
    const ids = new Set(op[2]);
    tables[table] = tables[table].filter((r) => !ids.has(r.id));
    for (const [child, column, action] of ON_DELETE[table] ?? []) {
      const hit = tables[child].filter((r) => ids.has(r[column] as string)).map((r) => r.id);
      if (!hit.length) continue;
      if (action === "cascade") apply(tables, ["d", child, hit]);
      else apply(tables, ["u", child, hit, { [column]: null }]);
    }
  }
}

// ── PostgREST-style filters ────────────────────────────────────────

const compare = (a: unknown, b: unknown) =>
  typeof a === "number" ? a - Number(b) : String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;

function like(pattern: string) {
  let out = "";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "\\" && i + 1 < pattern.length) out += pattern[++i].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    else if (c === "%" || c === "*") out += ".*";
    else if (c === "_") out += ".";
    else out += c.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${out.replace(/\.\*/g, "[\\s\\S]*")}$`, "i");
}

type Test = (row: Row) => boolean;

function test(column: string, op: string, value: unknown): Test {
  return (row) => {
    const v = row[column] ?? null;
    if (op === "is") return v === (value === "null" ? null : value);
    if (v === null) return false; // SQL: null never equals, orders or matches.
    if (op === "eq") return compare(v, value) === 0 || String(v) === String(value);
    if (op === "neq") return String(v) !== String(value);
    if (op === "gt") return compare(v, value) > 0;
    if (op === "gte") return compare(v, value) >= 0;
    if (op === "lt") return compare(v, value) < 0;
    if (op === "lte") return compare(v, value) <= 0;
    if (op === "in") return (value as unknown[]).map(String).includes(String(v));
    if (op === "ilike") return like(String(value)).test(String(v));
    throw new Error(`The demo database has no "${op}" filter`);
  };
}

// Splits "a.eq.1,and(b.lt.2,c.in.(x,y))" on the commas that aren't inside brackets.
function splitTop(text: string) {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") depth--;
    else if (text[i] === "," && depth === 0) {
      parts.push(text.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(text.slice(from));
  return parts;
}

function parseCondition(text: string): Test {
  const group = text.match(/^(and|or)\(([\s\S]*)\)$/);
  if (group) {
    const tests = splitTop(group[2]).map(parseCondition);
    return group[1] === "and" ? (r) => tests.every((t) => t(r)) : (r) => tests.some((t) => t(r));
  }
  const [column, ...rest] = text.split(".");
  const negate = rest[0] === "not";
  if (negate) rest.shift();
  const [op, ...value] = rest;
  const raw = value.join(".");
  const inner = test(column, op, op === "in" ? raw.slice(1, -1).split(",") : raw);
  // "not ilike" on a null column is still unknown in SQL, so the row stays out.
  return negate ? (r) => (op !== "is" && (r[column] ?? null) === null ? false : !inner(r)) : inner;
}

// ── The query builder ──────────────────────────────────────────────

export type Database = {
  tables: Tables;
  /** Saves a change. Returns an error when the visitor's storage is full. */
  write(op: Op): Failure | null;
  newId(): string;
  now(): string;
};

type Result = { data: unknown; error: Failure | null; count: number | null };

class Query implements PromiseLike<Result> {
  private tests: Test[] = [];
  private orders: { column: string; ascending: boolean; nullsFirst: boolean }[] = [];
  private action: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private values: Record<string, unknown>[] = [];
  private columns: string | null = null;
  private options: { count?: string; head?: boolean; onConflict?: string; ignoreDuplicates?: boolean } = {};
  private from = 0;
  private to = Infinity;
  private one: "single" | "maybe" | null = null;
  private db: Database;
  private table: string;

  constructor(db: Database, table: string) {
    this.db = db;
    this.table = table;
    if (!TABLES.includes(table)) throw new Error("Unknown table");
  }

  select(columns = "*", options: Query["options"] = {}) {
    this.columns = columns;
    Object.assign(this.options, options);
    return this;
  }
  insert(values: object | object[]) {
    this.action = "insert";
    this.values = [values].flat() as Record<string, unknown>[];
    return this;
  }
  upsert(values: object | object[], options: Query["options"] = {}) {
    this.insert(values);
    this.action = "upsert";
    Object.assign(this.options, options);
    return this;
  }
  update(values: object) {
    this.action = "update";
    this.values = [values as Record<string, unknown>];
    return this;
  }
  delete() {
    this.action = "delete";
    return this;
  }

  private where(column: string, op: string, value: unknown) {
    this.tests.push(test(column, op, value));
    return this;
  }
  eq(c: string, v: unknown) { return this.where(c, "eq", v); }
  neq(c: string, v: unknown) { return this.where(c, "neq", v); }
  gt(c: string, v: unknown) { return this.where(c, "gt", v); }
  gte(c: string, v: unknown) { return this.where(c, "gte", v); }
  lt(c: string, v: unknown) { return this.where(c, "lt", v); }
  lte(c: string, v: unknown) { return this.where(c, "lte", v); }
  in(c: string, v: unknown[]) { return this.where(c, "in", v); }
  is(c: string, v: unknown) { return this.where(c, "is", v); }
  ilike(c: string, v: string) { return this.where(c, "ilike", v); }
  not(column: string, op: string, value: unknown) {
    const inner = test(column, op, value);
    this.tests.push((r) => (op !== "is" && (r[column] ?? null) === null ? false : !inner(r)));
    return this;
  }
  or(text: string) {
    this.tests.push(parseCondition(`or(${text})`));
    return this;
  }
  order(column: string, options: { ascending?: boolean; nullsFirst?: boolean } = {}) {
    const ascending = options.ascending ?? true;
    this.orders.push({ column, ascending, nullsFirst: options.nullsFirst ?? !ascending });
    return this;
  }
  limit(n: number) {
    this.to = this.from + n - 1;
    return this;
  }
  range(from: number, to: number) {
    this.from = from;
    this.to = to;
    return this;
  }
  single() {
    this.one = "single";
    return this;
  }
  maybeSingle() {
    this.one = "maybe";
    return this;
  }

  private prepare(values: Record<string, unknown>) {
    const row: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(values)) {
      if (v === undefined) continue;
      row[k] = MONEY.includes(k) && typeof v === "number" ? Math.round(v * 100) / 100 : v;
    }
    return row;
  }

  private run(): Result {
    const rows = this.db.tables[this.table];
    const matches = () => this.db.tables[this.table].filter((r) => this.tests.every((t) => t(r)));
    let found: Row[];

    if (this.action === "insert" || this.action === "upsert") {
      const key = this.options.onConflict?.split(",").pop() ?? UNIQUE[this.table];
      const added: Row[] = [];
      const changed: Row[] = [];
      for (const value of this.values) {
        const clean = this.prepare(value);
        const clash = key && clean[key] != null ? [...rows, ...added].find((r) => r[key] === clean[key]) : undefined;
        if (clash) {
          if (this.action === "insert") return this.fail({ message: `duplicate key value violates unique constraint on ${key}`, code: "23505" });
          if (this.options.ignoreDuplicates) continue;
          const error = this.db.write(["u", this.table, [clash.id], clean]);
          if (error) return this.fail(error);
          changed.push(clash);
          continue;
        }
        added.push({ ...DEFAULTS[this.table], user_id: USER_ID, created_at: this.db.now(), ...clean, id: (clean.id as string) ?? this.db.newId() });
      }
      if (added.length) {
        const error = this.db.write(["i", this.table, added]);
        if (error) return this.fail(error);
      }
      const ids = new Set([...added, ...changed].map((r) => r.id));
      found = this.db.tables[this.table].filter((r) => ids.has(r.id));
    } else if (this.action === "update") {
      found = matches();
      const ids = found.map((r) => r.id);
      const error = ids.length ? this.db.write(["u", this.table, ids, this.prepare(this.values[0])]) : null;
      if (error) return this.fail(error);
    } else if (this.action === "delete") {
      found = matches();
      const error = found.length ? this.db.write(["d", this.table, found.map((r) => r.id)]) : null;
      if (error) return this.fail(error);
    } else {
      found = matches();
    }

    const count = found.length;
    const sorted = [...found].sort((a, b) => {
      for (const { column, ascending, nullsFirst } of this.orders) {
        const x = a[column] ?? null;
        const y = b[column] ?? null;
        if (x === y) continue;
        if (x === null || y === null) return (x === null) === nullsFirst ? -1 : 1;
        const c = compare(x, y);
        if (c) return ascending ? c : -c;
      }
      return 0;
    });
    // A write returns rows only when .select() was asked for.
    const wantsRows = this.columns !== null && !this.options.head;
    const page = sorted.slice(this.from, this.to === Infinity ? undefined : this.to + 1);
    const data = wantsRows ? page.map((r) => this.shape(r)) : null;

    if (this.one) {
      const list = data ?? [];
      if (list.length > 1 || (this.one === "single" && list.length === 0)) return this.fail({ message: "Not found", code: "PGRST116" });
      return { data: list[0] ?? null, error: null, count };
    }
    return { data, error: null, count: this.options.count ? count : null };
  }

  // Whole rows, plus whatever related rows the select asked for.
  private shape(row: Row) {
    const out: Record<string, unknown> = structuredClone(row);
    for (const [, alias, table] of (this.columns ?? "").matchAll(/(?:(\w+):)?(\w+)\(/g)) {
      out[alias ?? table] =
        table === "transaction_splits"
          ? structuredClone(this.db.tables[table].filter((s) => s.transaction_id === row.id))
          : (structuredClone(this.db.tables[table]?.find((p) => p.id === row[PARENT_KEY[table]])) ?? null);
    }
    return out;
  }

  private fail(error: Failure): Result {
    return { data: null, error, count: null };
  }

  then<A = Result, B = never>(ok?: ((value: Result) => A | PromiseLike<A>) | null, bad?: ((reason: unknown) => B | PromiseLike<B>) | null) {
    return new Promise<Result>((resolve) => resolve(this.run())).then(ok, bad);
  }
}

// ── The two database functions the app calls ───────────────────────

type Rpc = Record<string, unknown>;

async function commitImport(db: Database, { p_import, p_rows }: { p_import: Rpc; p_rows: Rpc[] }) {
  let id = p_import.id as string | null;
  const account_id = p_import.account_id as string;
  if (!id) {
    const made = await new Query(db, "imports").insert({ account_id, kind: p_import.kind, file_name: p_import.file_name }).select().single();
    if (made.error) return made;
    id = (made.data as Row).id;
  }
  const saved = await new Query(db, "imports").update({ status: "saved", account_id, transactions_detected: p_import.detected }).eq("id", id);
  if (saved.error) return saved;
  const rows = p_rows.map((r) => ({ ...r, account_id, import_id: id }));
  const { error } = await new Query(db, "transactions").upsert(rows, { onConflict: "unique_hash", ignoreDuplicates: true });
  return { data: id, error, count: null };
}

async function setSplits(db: Database, { p_transaction_id, p_splits }: { p_transaction_id: string; p_splits: { category_id: string; amount: number }[] }) {
  const no = (message: string) => ({ data: null, error: { message }, count: null });
  const tx = db.tables.transactions.find((t) => t.id === p_transaction_id && t.type === "expense");
  if (!tx) return no("Purchase not found");
  if (p_splits.length === 1) return no("A split needs at least two parts");
  if (p_splits.some((s) => !db.tables.categories.some((c) => c.id === s.category_id))) return no("Unknown category");
  const cents = (n: number) => Math.round(n * 100);
  if (p_splits.length && p_splits.reduce((sum, s) => sum + cents(s.amount), 0) !== cents(tx.amount as number)) return no("The parts must add up to the purchase");
  await new Query(db, "transaction_splits").delete().eq("transaction_id", tx.id);
  if (!p_splits.length) return { data: null, error: null, count: null };
  await new Query(db, "transaction_splits").insert(p_splits.map((s) => ({ transaction_id: tx.id, category_id: s.category_id, amount: s.amount })));
  const largest = [...p_splits].sort((a, b) => b.amount - a.amount)[0].category_id;
  const { error } = await new Query(db, "transactions").update({ category_id: largest, needs_review: false }).eq("id", tx.id);
  return { data: null, error, count: null };
}

export function createDemoClient(db: Database) {
  const off = { data: null, error: { message: "Off in the demo." } };
  const session = { data: { claims: { sub: USER_ID, email: "visitor@example.com" }, user: { id: USER_ID, email: "visitor@example.com" } }, error: null };
  return {
    from: (table: string) => new Query(db, table),
    rpc: (name: string, args: never) => {
      if (name === "commit_import") return commitImport(db, args);
      if (name === "set_splits") return setSplits(db, args);
      throw new Error(`The demo database has no function ${name}`);
    },
    auth: {
      getClaims: async () => session,
      getUser: async () => session,
      signOut: async () => ({ error: null }),
      signInWithOtp: async () => off,
      signInWithOAuth: async () => off,
      verifyOtp: async () => off,
      exchangeCodeForSession: async () => off,
    },
    storage: { from: () => ({ upload: async () => off, download: async () => off, remove: async () => off, createSignedUrl: async () => off }) },
  };
}

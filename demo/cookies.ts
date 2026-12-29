// The visitor's changes, split over a few cookies in their own browser.
export const NAMES = ["demo0", "demo1", "demo2"];
const CHUNK = 3800;

type Store = { get(name: string): { value: string } | undefined; set(name: string, value: string, options: object): void };

export const readSaved = (store: Store) => NAMES.map((n) => store.get(n)?.value ?? "").join("");

/** False when it doesn't fit. During a page render cookies can't be set, so nothing is saved. */
export function writeSaved(store: Store, text: string) {
  if (text.length > CHUNK * NAMES.length) return false;
  try {
    NAMES.forEach((name, i) => {
      const part = text.slice(i * CHUNK, (i + 1) * CHUNK);
      store.set(name, part, { path: "/", sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production", maxAge: part ? 86_400 : 0 });
    });
  } catch {
    return true;
  }
  return true;
}

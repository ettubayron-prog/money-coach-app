"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { NAMES } from "./cookies";

export async function resetDemo() {
  const store = await cookies();
  for (const name of NAMES) store.delete(name);
  refresh();
}

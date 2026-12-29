"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { OFFERS } from "@/lib/offers";

// "Not for me": that offer is never suggested to you again.
export async function dismissOffer(formData: FormData) {
  const id = String(formData.get("offer_id"));
  if (!OFFERS.some((o) => o.id === id)) return;
  const supabase = await createClient();
  const { error } = await supabase.from("dismissed_offers").insert({ offer_id: id });
  // 23505: already dismissed (a double tap or a second tab).
  if (error && error.code !== "23505") throw error;
  refresh();
}

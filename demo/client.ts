// Stands in for lib/supabase/client.ts (the browser client, used only to upload PDFs).
export function createClient() {
  return { storage: { from: () => ({ upload: async () => ({ data: null, error: { message: "PDF reading is off in the demo." } }) }) } };
}

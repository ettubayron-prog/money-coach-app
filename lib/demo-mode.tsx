// The demo build swaps this file for demo/mode.tsx (see next.config.ts).
export const DEMO: boolean = false;

export function DemoBanner() {
  return null;
}

export function DemoImport({ onFile }: { onFile: (file: File, account: "credit" | "checking") => void }) {
  void onFile;
  return null;
}

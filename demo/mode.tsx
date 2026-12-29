// Stands in for lib/demo-mode.tsx in the demo build.
import { todayNY } from "@/lib/dates";
import { sampleCsv } from "./sample-files";

export { Banner as DemoBanner } from "./banner";
export const DEMO: boolean = true;

export function DemoImport({ onFile }: { onFile: (file: File) => void }) {
  const use = (kind: "card" | "checking") => onFile(new File([sampleCsv(kind, todayNY())], `sample-${kind}.csv`, { type: "text/csv" }));
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-card p-3 shadow-sm">
      <p className="text-sm">Try a made-up statement. Pick the matching account above first.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => use("card")} className="h-11 rounded-lg border px-3 text-sm font-medium">Sample card file</button>
        <button type="button" onClick={() => use("checking")} className="h-11 rounded-lg border px-3 text-sm font-medium">Sample checking file</button>
      </div>
      <p className="text-xs text-muted-foreground">Please don&apos;t upload a real statement here.</p>
    </div>
  );
}

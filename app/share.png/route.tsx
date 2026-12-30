import { ImageResponse } from "next/og";
import { DEMO } from "@/lib/demo-mode";

// The share image of the public demo, drawn at build time. Every word and number
// is fixed sample text: it never reads any data. The normal app answers 404.
export function GET() {
  if (!DEMO) return new Response(null, { status: 404 });
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 80, background: "#F7F6F2", color: "#17181A" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
            <div style={{ width: 80, height: 80, borderRadius: 18, display: "flex", alignItems: "center", justifyContent: "center", background: "#ee9a42", color: "#3a2410", fontSize: 52, fontWeight: 700 }}>$</div>
            <div style={{ fontSize: 52, fontWeight: 700 }}>Money Coach</div>
          </div>
          <div style={{ display: "flex", padding: "12px 28px", borderRadius: 999, background: "#E9E7E0", fontSize: 30 }}>Sample data</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 34, color: "#5F625F" }}>Safe to spend this month</div>
          <div style={{ fontSize: 180, fontWeight: 700, letterSpacing: -6 }}>$515.79</div>
        </div>
        <div style={{ fontSize: 40 }}>One number: what I can safely spend</div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}

import { ImageResponse } from "next/og";

// The card shown when a link to the app is pasted into LinkedIn, Slack or a chat. Built once at build
// time from the app's own colours, so there is no image file to keep in step with the design.

export const alt = "SiteRecon: technical SEO and AI search audit";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#071631", color: "#ffffff", padding: 72 }}>
        <div style={{ display: "flex", fontSize: 26, letterSpacing: 6, color: "#a9beeb" }}>GEORGEMRIDUN.DEV</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 124, fontWeight: 700, letterSpacing: -3 }}>SiteRecon</div>
          <div style={{ display: "flex", marginTop: 12, fontSize: 40, color: "#c9d3e6", maxWidth: 980 }}>Technical SEO and AI search audit, with evidence for every finding.</div>
        </div>
        <div style={{ display: "flex", gap: 16, fontSize: 26, color: "#c9d3e6" }}>
          <div style={{ display: "flex", border: "2px solid #1d3565", borderRadius: 8, padding: "10px 18px", background: "#0d2148" }}>Deterministic scoring</div>
          <div style={{ display: "flex", border: "2px solid #1d3565", borderRadius: 8, padding: "10px 18px", background: "#0d2148" }}>Ready-to-paste fixes</div>
          <div style={{ display: "flex", border: "2px solid #1d3565", borderRadius: 8, padding: "10px 18px", background: "#0d2148" }}>Free</div>
        </div>
      </div>
    ),
    size,
  );
}

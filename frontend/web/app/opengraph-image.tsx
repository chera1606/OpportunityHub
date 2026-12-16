import { ImageResponse } from "next/og";

export const alt = "OpportunityHub — Know if you're eligible before you apply.";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          backgroundColor: "#faf8f5",
          color: "#18181b",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              width: "48px",
              height: "48px",
              borderRadius: "10px",
              backgroundColor: "#166534",
              color: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "20px",
              fontWeight: 700,
            }}
          >
            OH
          </div>
          <div style={{ fontSize: "26px", fontWeight: 600 }}>OpportunityHub</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              fontSize: "62px",
              lineHeight: 1.08,
              fontWeight: 600,
              letterSpacing: "-0.02em",
              maxWidth: "960px",
            }}
          >
            Know if you&apos;re eligible before you apply.
          </div>
          <div
            style={{
              fontSize: "26px",
              lineHeight: 1.4,
              color: "#4a4a52",
              maxWidth: "880px",
            }}
          >
            Gather scattered internships, scholarships, and graduate roles.
            Verify the fine print against your real profile.
          </div>
        </div>

        <div style={{ display: "flex", gap: "14px", fontSize: "18px" }}>
          <div
            style={{
              padding: "10px 18px",
              borderRadius: "8px",
              backgroundColor: "#ecf7f0",
              border: "1px solid #b8dfc4",
              color: "#166534",
              fontWeight: 600,
            }}
          >
            Matched with proof
          </div>
          <div
            style={{
              padding: "10px 18px",
              borderRadius: "8px",
              backgroundColor: "#fef8e7",
              border: "1px solid #f3d796",
              color: "#8a5000",
              fontWeight: 600,
            }}
          >
            Needs confirmation
          </div>
          <div
            style={{
              padding: "10px 18px",
              borderRadius: "8px",
              backgroundColor: "#fdf1f1",
              border: "1px solid #f3c4c4",
              color: "#991b1b",
              fontWeight: 600,
            }}
          >
            Traps flagged
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}

import { ImageResponse } from "next/og";

export const alt =
  "wired-in — We make things work. Applications and open-source tools. From lovetaps, est. 2017.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "64px 72px",
        background: "#161715",
        color: "#f0f0e9",
        fontFamily: "sans-serif",
      }}
    >
      <span style={{ fontSize: 28, letterSpacing: "-1px" }}>(wired-in)</span>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          fontSize: 96,
          lineHeight: 1.05,
          letterSpacing: "-5px",
        }}
      >
        <span>We make</span>
        <span>things work.</span>
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 20,
          color: "#a7aaa0",
        }}
      >
        <span>Applications. Open source. Community.</span>
        <span>wiredin.gg</span>
      </div>
    </div>,
    size,
  );
}

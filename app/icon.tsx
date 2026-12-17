import { ImageResponse } from "next/og";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

// Orange rounded square with a "$", drawn at build time (no image file to keep).
export default function Icon() {
  return drawIcon(size);
}

export function drawIcon(box: { width: number; height: number }) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#ee9a42",
          color: "#3a2410",
          fontSize: box.width * 0.66,
          fontWeight: 700,
        }}
      >
        $
      </div>
    ),
    box
  );
}

import { ImageResponse } from "next/og";
import { BrandMark } from "@/lib/brand-mark";
import { BRAND, SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

// Share preview (og:image), rendered once at build time in Tempered colors.
export const alt = `${SITE_NAME}: ${SITE_DESCRIPTION}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 96,
          background: BRAND.background,
          color: BRAND.text,
          position: "relative",
        }}
      >
        {/* Heat-tint line along the top, like the cards in the app. */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 8,
            background: `linear-gradient(90deg, ${BRAND.heat.join(", ")})`,
          }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 40 }}>
          <BrandMark size={160} />
          <div style={{ fontSize: 112, fontWeight: 700 }}>{SITE_NAME}</div>
        </div>
        <div style={{ marginTop: 48, fontSize: 40, color: BRAND.muted, maxWidth: 960, lineHeight: 1.35 }}>
          {SITE_DESCRIPTION}
        </div>
      </div>
    ),
    size,
  );
}

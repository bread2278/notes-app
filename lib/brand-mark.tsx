import { BRAND } from "@/lib/site";

// The app mark (same design as app/icon.svg) as plain styled divs, for
// next/og's ImageResponse (apple-icon, opengraph-image), which renders
// inline styles only. `size` is the outer square in pixels. `square` drops the
// rounded corners (iOS masks home-screen icons itself; transparent corners
// would show as white there).
export function BrandMark({ size, square = false }: { size: number; square?: boolean }) {
  const u = size / 64; // icon.svg is drawn on a 64-unit grid
  const line = (width: number, opacity: number) => (
    <div
      style={{
        width: width * u,
        height: 3 * u,
        borderRadius: 1.5 * u,
        background: BRAND.text,
        opacity,
      }}
    />
  );
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: square ? 0 : 14 * u,
        background: BRAND.background,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          width: 34 * u,
          height: 40 * u,
          borderRadius: 5 * u,
          background: BRAND.card,
          border: `${1.5 * u}px solid rgba(220, 222, 228, 0.35)`,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: 5 * u,
            background: `linear-gradient(90deg, ${BRAND.heat.join(", ")})`,
          }}
        />
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 4 * u,
            padding: `${7 * u}px ${5 * u}px`,
          }}
        >
          {line(22, 1)}
          {line(22, 0.7)}
          {line(14, 0.7)}
        </div>
      </div>
    </div>
  );
}

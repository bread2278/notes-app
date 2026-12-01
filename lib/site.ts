// Site-wide facts used by metadata, the sitemap, robots.txt, the privacy page,
// and the footer. Server and client safe (no secrets).

export const SITE_NAME = "Notes";

export const SITE_DESCRIPTION =
  "Private notes that only you can see, with a 7-day recycle bin, weather stamps, and four themes.";

/** Where people write in about privacy and account deletion. */
export const SUPPORT_EMAIL = "4caydenbragg@gmail.com";

/**
 * The deployed site's origin, for absolute URLs (Open Graph, sitemap, robots).
 * Set SITE_URL (server-only) in production; read at build/request time on the
 * server. Falls back to the local dev server.
 */
export function siteUrl(): URL {
  try {
    return new URL(process.env.SITE_URL || "http://localhost:3000");
  } catch {
    return new URL("http://localhost:3000");
  }
}

/** Tempered theme colors used by the icon and share image (they can't read CSS variables). */
export const BRAND = {
  background: "#0d0b12",
  card: "#16131d",
  text: "#dcdee4",
  muted: "#a39fae",
  heat: ["#d9b36a", "#b87a3d", "#9b5fe0", "#5b7be0"],
} as const;

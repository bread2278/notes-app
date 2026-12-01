import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

// /robots.txt: crawl everything except the OAuth callback (it only exchanges
// one-time sign-in codes and redirects).
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/auth/callback" },
    sitemap: new URL("/sitemap.xml", siteUrl()).toString(),
  };
}

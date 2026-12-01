import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

// /sitemap.xml: the two public pages. URLs come from SITE_URL.
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return [
    { url: new URL("/", base).toString(), changeFrequency: "monthly", priority: 1 },
    { url: new URL("/privacy", base).toString(), changeFrequency: "yearly", priority: 0.5 },
  ];
}

import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "",
    "/community",
    "/support",
    "/careers",
    "/privacy",
    "/terms",
    "/cookies",
    "/dmca",
  ].map((path) => ({
    url: `${site.url}${path}`,
    changeFrequency: path === "" ? ("monthly" as const) : ("yearly" as const),
    priority: path === "" ? 1 : 0.4,
  }));
}

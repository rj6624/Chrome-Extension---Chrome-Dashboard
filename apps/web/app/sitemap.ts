import type { MetadataRoute } from "next";
export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.APP_BASE_URL;
  if (!base || process.env.VERCEL_ENV !== "production") return [];
  return [
    "",
    "/features",
    "/pricing",
    "/faq",
    "/support",
    "/privacy",
    "/terms",
    "/cancellation",
    "/deletion",
  ].map((p) => ({ url: new URL(p, base).href }));
}

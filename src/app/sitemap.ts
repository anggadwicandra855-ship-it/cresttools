import type { MetadataRoute } from "next";
import { LIVE_TOOLS } from "@/lib/tools";
import { SITE_URL } from "@/lib/siteUrl";

// Sitemap buat Google Search Console.
// Daftar tool dibaca dari LIVE_TOOLS (sumber tunggal katalog), jadi tool live
// baru otomatis ikut masuk sitemap begitu entri katalognya ditambah.
// Halaman akun/auth/API sengaja tidak dimasukkan.
export default function sitemap(): MetadataRoute.Sitemap {
  const toolPages: MetadataRoute.Sitemap = LIVE_TOOLS.filter(
    (tool) => tool.href,
  ).map((tool) => ({
    url: `${SITE_URL}${tool.href}`,
    changeFrequency: "monthly",
    priority: 0.8,
  }));

  return [
    {
      url: SITE_URL,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${SITE_URL}/tools`,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    ...toolPages,
    {
      url: `${SITE_URL}/privacy`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${SITE_URL}/terms`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];
}

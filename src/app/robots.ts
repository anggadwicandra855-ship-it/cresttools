import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/siteUrl";

// Robots buat crawler: halaman publik boleh dirayap, area akun/auth/API tidak.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/auth/", "/profile", "/settings"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}

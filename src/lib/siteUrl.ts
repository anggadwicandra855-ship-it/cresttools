// Base URL publik CrestTools buat metadata, sitemap, dan robots.
// Domain utama: cresttools.my.id (www redirect 308 ke sini).
// Bisa di-override lewat env NEXT_PUBLIC_SITE_URL (mis. buat preview/staging).
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.NODE_ENV === "production"
    ? "https://cresttools.my.id"
    : "http://localhost:3000")
).replace(/\/+$/, "");

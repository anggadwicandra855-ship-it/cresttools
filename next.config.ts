import type { NextConfig } from "next";

// Content-Security-Policy masih report-only: browser melaporkan pelanggaran
// di console tanpa memblokir, jadi allowlist bisa divalidasi di production
// dulu (Supabase auth, thumbnail rbxcdn, preset Unsplash, avatar
// Google/Discord/DiceBear, worker audio, encoder wasm) sebelum di-enforce.
// 'unsafe-inline' script/style dibutuhkan Next.js + style inline komponen;
// 'wasm-unsafe-eval' buat encoder MP3/OGG wasm-media-encoders.
const contentSecurityPolicyReportOnly = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.rbxcdn.com https://images.unsplash.com https://api.dicebear.com https://*.googleusercontent.com https://cdn.discordapp.com",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://images.unsplash.com",
  "worker-src 'self' blob:",
  "media-src 'self' blob: data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://*.supabase.co",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
  {
    key: "Content-Security-Policy-Report-Only",
    value: contentSecurityPolicyReportOnly,
  },
];

const nextConfig: NextConfig = {
  // JANGAN pasang output: 'export' ya Bree!
  // Supaya API Route /api/roblox/upload bisa jalan sebagai Node.js Serverless Function di Vercel
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;

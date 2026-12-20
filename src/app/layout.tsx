import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import Navbar from "@/components/layout/Navbar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Base URL buat metadata (OG, dsb). Bisa di-override lewat env NEXT_PUBLIC_SITE_URL.
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000");

const siteDescription =
  "Tools Roblox tanpa ribet: Skybox Converter 3D, Robux Tax Calculator, Lua Formatter, Color3, dan lainnya. Langsung dari browser.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "CrestTools — Tools untuk Developer Roblox",
    template: "%s · CrestTools",
  },
  description: siteDescription,
  applicationName: "CrestTools",
  openGraph: {
    type: "website",
    siteName: "CrestTools",
    title: "CrestTools — Tools untuk Developer Roblox",
    description: siteDescription,
    locale: "id_ID",
  },
};

export const viewport: Viewport = {
  themeColor: "#faf6ee",
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col text-[#171717]">
        <Navbar />
        
        {/* Main Content Area */}
        <main className="flex-1">{children}</main>

        {/* FOOTER GLOBAL */}
        <footer className="border-t-2 border-[#171717] bg-[#171717] px-4 py-8 text-[#faf6ee]">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-5 sm:flex-row">
            <div className="flex items-center gap-4">
              <span className="crest-barcode" aria-hidden />
              <div>
                <p className="text-sm font-extrabold tracking-tight">CrestTools</p>
                <p className="crest-tag mt-0.5 text-neutral-400">
                  Tools Roblox, tanpa ribet — © 2026 Crest Team
                </p>
              </div>
            </div>
            <nav aria-label="Tautan footer" className="flex items-center gap-6 text-xs font-bold">
              <Link href="/tools" className="transition-colors hover:text-[#7dd3fc]">
                Tools
              </Link>
              <Link href="/privacy" className="transition-colors hover:text-[#7dd3fc]">
                Kebijakan Privasi
              </Link>
              <Link href="/terms" className="transition-colors hover:text-[#7dd3fc]">
                Syarat Layanan
              </Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}

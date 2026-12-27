import Link from "next/link";
import { ArrowRight, Box, Code2, ShieldCheck, Zap } from "lucide-react";
import { LIVE_TOOLS } from "@/lib/tools";
import ToolCard from "@/components/brand/ToolCard";
import VeroMascot from "@/components/brand/VeroMascot";
import type { Metadata } from "next";
import JsonLd from "@/components/seo/JsonLd";
import { homeMetadata, itemListJsonLd, websiteJsonLd } from "@/lib/seo";

export const metadata: Metadata = homeMetadata();

export default function HomePage() {
  return (
    <div className="overflow-x-clip">
      <JsonLd data={websiteJsonLd()} />
      <JsonLd data={itemListJsonLd()} />
      {/* ---------- HERO ---------- */}
      <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-14 pt-12 sm:px-6 lg:grid-cols-2 lg:px-8 lg:pt-16">
        <div>
          <p className="crest-chip">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
            Crest Team — Tools Developer Roblox
          </p>
          <h1 className="mt-5 text-5xl font-black leading-[0.95] tracking-tight text-[#171717] sm:text-6xl lg:text-7xl">
            Tools Roblox,
            <br />
            <span className="text-[#0284c7]">tanpa ribet.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-neutral-600 sm:text-lg">
            Bangun GUI dan export .rbxmx, konversi skybox 360°, scan
            backdoor model, ubah decal jadi Image ID, edit audio, sampai
            urusan Color3 — langsung dari
            browser, tanpa instalasi. Sebagian besar proses jalan di
            perangkat kamu sendiri.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/tools/skybox-converter"
              className="crest-btn crest-btn-primary px-6 py-3.5 text-sm"
            >
              <Box className="h-4 w-4" aria-hidden />
              Coba Skybox Converter
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link href="/tools" className="crest-btn px-6 py-3.5 text-sm">
              Lihat Semua Tools
            </Link>
          </div>
          <div className="mt-8 flex items-center gap-4 text-neutral-500">
            <span className="crest-barcode" aria-hidden />
            <span className="crest-tag">CREST-01 / SKYBOX — EST. 2026</span>
          </div>
        </div>

        {/* Vero + panel preview skybox */}
        <div className="relative mx-auto w-full max-w-md lg:max-w-none">
          <div className="crest-panel-dark relative overflow-hidden p-5">
            <div className="flex items-center justify-between">
              <span className="crest-tag text-[#7dd3fc]">
                360° POV Preview
              </span>
              <span className="crest-tag text-neutral-400">FT · BK · LF · RT</span>
            </div>
            {/* Ilustrasi langit sederhana (bukan preview asli) */}
            <svg
              viewBox="0 0 400 220"
              className="mt-4 w-full rounded-xl border-2 border-[#faf6ee]/20"
              role="img"
              aria-label="Ilustrasi langit skybox dengan awan dan matahari"
            >
              <rect width="400" height="220" fill="#7dd3fc" />
              <circle cx="322" cy="52" r="26" fill="#fef08a" stroke="#171717" strokeWidth="3" />
              <g fill="#ffffff" stroke="#171717" strokeWidth="3">
                <ellipse cx="92" cy="66" rx="52" ry="20" />
                <ellipse cx="128" cy="54" rx="36" ry="18" />
                <ellipse cx="268" cy="104" rx="58" ry="20" />
                <ellipse cx="306" cy="92" rx="34" ry="16" />
                <ellipse cx="120" cy="140" rx="64" ry="20" />
              </g>
              <path d="M0 196 L70 158 L140 188 L220 150 L300 186 L400 156 L400 220 L0 220 Z" fill="#171717" />
            </svg>
            {/* pl menyisakan ruang buat maskot di kiri biar caption terbaca utuh */}
            <p className="mt-4 pl-24 text-[13px] leading-relaxed text-neutral-300 sm:pl-28">
              Preview aslinya POV player, kayak lihat langsung di map Roblox.
              Upload panorama, putar, cek orientasinya, baru export.
            </p>
          </div>
          <VeroMascot className="pointer-events-none absolute bottom-0 -left-2 w-28 drop-shadow-[4px_4px_0_rgba(23,23,23,0.25)] sm:-left-8 sm:w-36" />
          <span className="crest-chip absolute -top-4 right-5 z-10 rotate-3 bg-[#38bdf8]">
            Vero siap bantu
          </span>
        </div>
      </section>

      {/* ---------- STRIP BERJALAN ---------- */}
      <div
        className="overflow-hidden border-y-2 border-[#171717] bg-[#171717] py-2.5"
        aria-hidden
      >
        <div className="crest-marquee-track">
          {[0, 1].map((copy) => (
            <div key={copy} className="flex shrink-0 items-center">
              {LIVE_TOOLS.map((tool) => (
                <span
                  key={`${copy}-${tool.id}`}
                  className="crest-tag flex items-center gap-6 pr-6 text-[#faf6ee]"
                >
                  {tool.title}
                  <span className="text-[#38bdf8]">✦</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* ---------- KATALOG TOOLS (hitungan dinamis dari LIVE_TOOLS) ---------- */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="crest-tag text-[#0369a1]">Katalog / {String(LIVE_TOOLS.length).padStart(2, "0")} Tools Aktif</p>
            <h2 className="mt-2 text-3xl font-black tracking-tight text-[#171717]">
              Tools siap pakai
            </h2>
            <p className="mt-1 text-sm text-neutral-600">
              Langsung bisa dipakai, tanpa instalasi dan tanpa daftar dulu.
            </p>
          </div>
          <Link
            href="/tools"
            className="crest-btn px-4 py-2.5 text-xs"
          >
            Buka Katalog
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {LIVE_TOOLS.map((tool, i) => (
            <ToolCard key={tool.id} tool={tool} index={i} />
          ))}
        </div>
      </section>

      {/* ---------- KENAPA CRESTTOOLS ---------- */}
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {[
            {
              icon: Zap,
              title: "Langsung jalan",
              desc: "Tidak perlu instalasi. Sebagian besar proses berjalan langsung di browser kamu.",
            },
            {
              icon: ShieldCheck,
              title: "Privasi dijaga",
              desc: "Gambar dan kode diproses di browser. Upload ke Roblox hanya meneruskan file lewat server kami ke Roblox, tanpa disimpan.",
            },
            {
              icon: Code2,
              title: "Dibuat developer Roblox",
              desc: "Setiap tool dirancang dari kebutuhan nyata saat ngembangin game di Roblox Studio.",
            },
          ].map((item) => (
            <div key={item.title} className="crest-panel p-6">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg border-2 border-[#171717] bg-[#e8e2d4]">
                <item.icon className="h-5 w-5 text-[#171717]" aria-hidden />
              </span>
              <h3 className="mt-4 text-base font-extrabold tracking-tight text-[#171717]">
                {item.title}
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-neutral-600">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

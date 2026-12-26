import Link from "next/link";
import { ArrowLeft, ShieldCheck, Lock, Database, Key, UserCheck, Trash2 } from "lucide-react";

export const metadata = {
  title: "Kebijakan Privasi",
  description: "Kebijakan privasi dan perlindungan data pengguna di CrestTools.",
  alternates: { canonical: "/privacy" },
  openGraph: {
    type: "website",
    url: "/privacy",
    siteName: "CrestTools",
    title: "Kebijakan Privasi · CrestTools",
    description: "Kebijakan privasi dan perlindungan data pengguna di CrestTools.",
    locale: "id_ID",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "CrestTools — Tools Roblox, tanpa ribet" }],
  },
  twitter: { card: "summary_large_image", images: ["/twitter-image"] },
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#faf6ee] text-neutral-800 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-8">
        
        {/* Navigasi Kembali */}
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-[#0369a1] transition-colors font-mono"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Beranda
        </Link>

        {/* Header */}
        <div className="space-y-3 border-b border-neutral-300/80 pb-6">
          <div className="crest-chip bg-[#e0f2fe]">
            <ShieldCheck className="w-3.5 h-3.5" />
            Dokumen Legalitas
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-neutral-950 tracking-tight">
            Kebijakan Privasi
          </h1>
          <p className="text-neutral-600 text-sm sm:text-base">
            Terakhir diperbarui: 26 Desember 2026. Transparansi pengelolaan data Anda di platform CrestTools.
          </p>
        </div>

        {/* Konten Utama */}
        <div className="space-y-6">
          <div className="crest-panel p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#0369a1] font-semibold text-lg">
              <UserCheck className="w-5 h-5" />
              <h2>1. Data yang Kami Kumpulkan</h2>
            </div>
            <p className="text-neutral-700 text-sm leading-relaxed">
              CrestTools hanya mengumpulkan informasi profil publik dasar yang diberikan secara sukarela saat Anda masuk melalui penyedia autentikasi pihak ketiga (seperti Google atau Discord). Data ini mencakup alamat email, nama tampilan, dan foto profil.
            </p>
          </div>

          <div className="crest-panel p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#0369a1] font-semibold text-lg">
              <Database className="w-5 h-5" />
              <h2>2. Tujuan Penggunaan Data</h2>
            </div>
            <p className="text-neutral-700 text-sm leading-relaxed">
              Informasi profil Anda digunakan khusus untuk identifikasi sesi akun di platform dan menampilkan identitas pada halaman profil Anda. CrestTools tidak menjalankan sistem kuota atau token penggunaan; tools dapat dipakai tanpa login, dan login hanya diperlukan untuk fitur auto-upload skybox ke Roblox.
            </p>
          </div>

          <div className="crest-panel p-6 space-y-4">
            <div className="flex items-center gap-3 text-amber-700 font-semibold text-lg">
              <Key className="w-5 h-5" />
              <h2>3. Keamanan Roblox API Key</h2>
            </div>
            <p className="text-neutral-700 text-sm leading-relaxed">
              Semua kunci akses (Roblox Open Cloud API Key) yang Anda masukkan disimpan sementara di <code className="bg-[#e8e2d4] px-1.5 py-0.5 rounded text-amber-700 font-mono text-xs">sessionStorage</code> browser Anda dan terhapus saat tab ditutup. Kunci ini dikirim langsung ke server backend hanya saat proses upload berlangsung dan <strong>tidak pernah disimpan permanen</strong> di database server kami.
            </p>
          </div>

          <div className="crest-panel p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#0369a1] font-semibold text-lg">
              <Database className="w-5 h-5" />
              <h2>4. Pemrosesan File di Tools</h2>
            </div>
            <p className="text-neutral-700 text-sm leading-relaxed">
              Sebagian besar tools memproses file langsung di browser Anda dan file tidak dikirim ke server kami: RBXMX Inspector, Audio Editor, Lua Formatter, Color Palette, Robux Tax Calculator, Image Upscaler, dan konversi Skybox Converter. Pengecualiannya: auto-upload skybox mengirim gambar hasil konversi beserta API key Anda melalui server kami ke Roblox, dan Asset ID Extractor mengirim ID asset yang Anda tempel melalui server kami ke API publik Roblox untuk mengambil nama, thumbnail, dan Image ID di dalam decal.
            </p>
          </div>

          <div className="crest-panel p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#0369a1] font-semibold text-lg">
              <Lock className="w-5 h-5" />
              <h2>5. Kebijakan Pihak Ketiga & Infrastruktur</h2>
            </div>
            <p className="text-neutral-700 text-sm leading-relaxed">
              Kami menggunakan layanan Supabase untuk manajemen autentikasi yang aman. CrestTools berkomitmen penuh untuk <strong>tidak pernah menjual, menyewakan, atau membagikan</strong> data pribadi Anda kepada pihak mana pun untuk keperluan pemasaran atau iklan.
            </p>
          </div>

          <div className="crest-panel p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-400 font-semibold text-lg">
              <Trash2 className="w-5 h-5" />
              <h2>6. Hak Pengguna & Penghapusan Akun</h2>
            </div>
            <p className="text-neutral-700 text-sm leading-relaxed">
              Anda berhak meminta penghapusan akun Anda dari sistem kami kapan saja. Untuk pengajuan penghapusan data, Anda dapat menghubungi tim pengembang melalui menu Pengaturan Pengguna.
            </p>
          </div>
        </div>

      </div>
    </div>
  );
}

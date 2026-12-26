import Link from "next/link";
import { ArrowLeft, FileText, AlertTriangle, Cpu, ShieldAlert, Sparkles } from "lucide-react";

export const metadata = {
  title: "Syarat Layanan",
  description: "Syarat dan ketentuan penggunaan platform CrestTools.",
  alternates: { canonical: "/terms" },
  openGraph: {
    type: "website",
    url: "/terms",
    siteName: "CrestTools",
    title: "Syarat Layanan · CrestTools",
    description: "Syarat dan ketentuan penggunaan platform CrestTools.",
    locale: "id_ID",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "CrestTools — Tools Roblox, tanpa ribet" }],
  },
  twitter: { card: "summary_large_image", images: ["/twitter-image"] },
};

export default function TermsPage() {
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
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/10 border border-orange-500/20 text-[#0369a1] text-xs font-mono">
            <FileText className="w-3.5 h-3.5" />
            Ketentuan Layanan
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-neutral-950 tracking-tight">
            Syarat Ketentuan
          </h1>
          <p className="text-neutral-600 text-sm sm:text-base">
            Terakhir diperbarui: 26 Desember 2026. Aturan dan batasan penggunaan platform pengembang CrestTools.
          </p>
        </div>

        {/* Konten Utama */}
        <div className="space-y-6">
          <div className="crest-panel p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#0369a1] font-semibold text-lg">
              <AlertTriangle className="w-5 h-5" />
              <h2>1. Penegasan Status Independen</h2>
            </div>
            <p className="text-neutral-700 text-sm leading-relaxed">
              CrestTools adalah platform penyedia alat bantu pengembang (developer tools) independen. CrestTools <strong>tidak terafiliasi, diendors, atau dikelola secara resmi oleh Roblox Corporation</strong>. Seluruh merek dagang Roblox adalah milik sepenuhnya dari Roblox Corporation.
            </p>
          </div>

          <div className="crest-panel p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#0369a1] font-semibold text-lg">
              <Cpu className="w-5 h-5" />
              <h2>2. Batas Teknis & Fair Use</h2>
            </div>
            <p className="text-neutral-700 text-sm leading-relaxed">
              CrestTools tidak memakai sistem kuota atau token harian. Yang berlaku adalah batas teknis untuk menjaga layanan tetap sehat, antara lain: auto-upload skybox maksimal 18 upload per pengguna per 10 menit, Asset ID Extractor maksimal 30 permintaan per alamat IP per 10 menit dengan maksimal 10 ID per permintaan, serta batas ukuran file di masing-masing tool. Penggunaan otomatis berlebihan yang membebani infrastruktur dapat dibatasi sementara.
            </p>
          </div>

          <div className="crest-panel p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#0369a1] font-semibold text-lg">
              <ShieldAlert className="w-5 h-5" />
              <h2>3. Tanggung Jawab Konten & Aset</h2>
            </div>
            <p className="text-neutral-700 text-sm leading-relaxed">
              Pengguna bertanggung jawab penuh atas seluruh gambar, tekstur, dan skrip Luau yang diolah serta di-upload ke Roblox Creator Dashboard melalui bantuan tools kami. Pastikan seluruh aset Anda tidak melanggar <em>Roblox Community Standards</em>.
            </p>
          </div>

          <div className="crest-panel p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-400 font-semibold text-lg">
              <AlertTriangle className="w-5 h-5" />
              <h2>4. Larangan Penyalahgunaan</h2>
            </div>
            <p className="text-neutral-700 text-sm leading-relaxed">
              Dilarang keras melakukan tindakan yang merugikan infrastruktur CrestTools, termasuk eksploitasi celah keamanan, pemindaian otomatis (scraping) berlebihan, atau rekayasa balik (reverse-engineering) pada sistem internal aplikasi.
            </p>
          </div>

          <div className="crest-panel p-6 space-y-4">
            <div className="flex items-center gap-3 text-emerald-700 font-semibold text-lg">
              <Sparkles className="w-5 h-5" />
              <h2>5. Fitur Fase Beta</h2>
            </div>
            <p className="text-neutral-700 text-sm leading-relaxed">
              Karena platform ini masih dalam fase pengembangan Beta, fitur, batas teknis, dan antarmuka dapat disesuaikan sewaktu-waktu demi meningkatkan performa dan stabilitas layanan.
            </p>
          </div>
        </div>

      </div>
    </div>
  );
}

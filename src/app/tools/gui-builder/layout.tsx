import type { Metadata } from "next";

// GUI Builder masih tahap fondasi dan belum masuk katalog/sitemap, jadi
// halaman ini noindex dulu. Metadata SEO penuh + katalog CREST-09 masuk
// di PR export sesuai brief — jangan ubah src/lib/tools.ts / seo.ts di
// PR fondasi ini.
export const metadata: Metadata = {
  title: "GUI Builder Roblox — Fondasi Editor UI",
  description:
    "Bangun GUI Roblox di browser: canvas drag/resize/snap, layers parent-child, properties UDim2 dan AnchorPoint. Tahap fondasi, export .rbxmx ke Studio menyusul.",
  robots: { index: false, follow: false },
};

export default function GuiBuilderLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}

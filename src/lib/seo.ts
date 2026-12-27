// Metadata SEO + structured data CrestTools.
// Sumber daftar tool tetap src/lib/tools.ts; file ini hanya menambah
// judul/deskripsi pencarian yang jujur per halaman supaya Google bisa
// membedakan tiap tool (sebelumnya semua halaman judulnya sama).

import type { Metadata } from "next";
import { LIVE_TOOLS } from "@/lib/tools";
import { SITE_URL } from "@/lib/siteUrl";

export const SITE_NAME = "CrestTools";
export const SITE_DESCRIPTION =
  "9 tools Roblox tanpa ribet langsung dari browser: GUI Builder export .rbxmx, Skybox Converter 360°, RBXMX Backdoor Scanner, Decal ke Image ID, Audio Editor, Asset ID Extractor, Robux Tax Calculator, Lua Formatter, dan Color3.";

interface PageSeo {
  title: string;
  description: string;
  keywords: string[];
}

/** SEO per slug rute tool live. Slug = segmen terakhir href di katalog. */
export const TOOL_SEO: Record<string, PageSeo> = {
  "skybox-converter": {
    title: "Skybox Converter Roblox — Panorama 360° ke 6 Sisi",
    description:
      "Konversi gambar panorama 360 derajat jadi 6 sisi Skybox Roblox (BK, DN, FT, LF, RT, UP) dengan preview 3D POV player, download ZIP, dan opsi upload ke Roblox.",
    keywords: ["skybox converter roblox", "panorama 360 skybox", "roblox skybox generator"],
  },
  "robux-calculator": {
    title: "Robux Tax Calculator — Hitung Potongan 30% Marketplace",
    description:
      "Hitung Robux bersih setelah potongan 30% Marketplace Roblox untuk game pass dan developer product, atau hitung harga jual dari target Robux yang mau diterima.",
    keywords: ["robux tax calculator", "kalkulator pajak robux", "potongan 30% roblox"],
  },
  "lua-formatter": {
    title: "Lua Formatter & Cleaner — Rapikan Script Luau Roblox",
    description:
      "Rapikan indentasi dan bersihkan script Luau Roblox langsung di browser. Tempel kode, format, lalu salin hasilnya ke Roblox Studio.",
    keywords: ["lua formatter roblox", "luau formatter", "rapikan script roblox"],
  },
  "color-palette": {
    title: "Color Palette & Color3 — Palet Warna ke Color3.fromRGB",
    description:
      "Buat palet warna buat UI dan map Roblox, lalu salin nilainya sebagai Color3.fromRGB siap tempel di script Luau.",
    keywords: ["color3 roblox", "color palette roblox", "Color3.fromRGB generator"],
  },
  "image-upscaler": {
    title: "Image Upscaler — Pertajam Tekstur & Decal Roblox 2x–4x",
    description:
      "Pertajam gambar, tekstur, dan decal Roblox 2x sampai 4x langsung di browser sebelum di-upload, tanpa instalasi aplikasi.",
    keywords: ["image upscaler roblox", "pertajam decal roblox", "upscale tekstur roblox"],
  },
  "asset-id-extractor": {
    title: "Asset ID Extractor & Decal ke Image ID Roblox",
    description:
      "Tempel link Creator Store, catalog, atau rbxassetid:// jadi ID bersih siap pakai. Decal otomatis dikonversi ke Image ID di dalamnya biar tidak blank di ImageLabel.",
    keywords: ["decal to image id roblox", "asset id extractor", "rbxassetid converter"],
  },
  "rbxmx-inspector": {
    title: "RBXMX Inspector & Backdoor Scanner Model Roblox",
    description:
      "Bedah file .rbxmx atau tempel script untuk scan pola backdoor seperti require asset eksternal dan loadstring. 100% di browser, file tidak naik server.",
    keywords: ["roblox backdoor scanner", "rbxmx inspector", "cek backdoor model roblox"],
  },
  "gui-builder": {
    title: "GUI Builder Roblox — Bangun UI, Preview HP, Export .rbxmx",
    description:
      "Bangun GUI Roblox di browser ala Figma: drag/resize/snap, layers parent-child, properties UDim2 + AnchorPoint, preview Mobile Landscape/Portrait, Auto Scale, template HUD/menu/shop, lalu export .rbxmx ke StarterGui Studio. 100% client-side.",
    keywords: ["gui builder roblox", "roblox ui builder", "export rbxmx gui", "auto scale gui roblox"],
  },
  "audio-editor": {
    title: "Audio Editor — Trim, Pitch & Speed, Export MP3/OGG/WAV",
    description:
      "Edit audio di browser: trim, fade, gain, normalize, speed dan pitch terpisah dengan preview live, lalu export WAV, MP3, atau OGG. File tidak naik server.",
    keywords: ["audio editor roblox", "pitch speed audio editor", "edit audio online mp3 ogg"],
  },
};

function buildMetadata(path: string, seo: PageSeo): Metadata {
  return {
    title: seo.title,
    description: seo.description,
    keywords: seo.keywords,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      url: path,
      siteName: SITE_NAME,
      title: `${seo.title} · ${SITE_NAME}`,
      description: seo.description,
      locale: "id_ID",
      // Eksplisit: openGraph di route ini menimpa file convention root.
      images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "CrestTools — Tools Roblox, tanpa ribet" }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${seo.title} · ${SITE_NAME}`,
      description: seo.description,
      images: ["/twitter-image"],
    },
  };
}

export function toolMetadata(slug: string): Metadata {
  const seo = TOOL_SEO[slug];
  if (!seo) throw new Error(`SEO tool belum didefinisikan: ${slug}`);
  return buildMetadata(`/tools/${slug}`, seo);
}

export function toolsCatalogMetadata(): Metadata {
  return buildMetadata("/tools", {
    title: "Semua Tools Roblox — Katalog CrestTools",
    description: SITE_DESCRIPTION,
    keywords: ["tools roblox", "roblox developer tools", "cresttools"],
  });
}

export function homeMetadata(): Metadata {
  return {
    ...buildMetadata("/", {
      title: "CrestTools — Tools untuk Developer Roblox",
      description: SITE_DESCRIPTION,
      keywords: ["tools roblox", "roblox developer tools", "cresttools"],
    }),
    // Beranda pakai judul penuh, bukan template "%s · CrestTools".
    title: { absolute: "CrestTools — Tools untuk Developer Roblox" },
  };
}

// ---------- Structured data (JSON-LD) ----------

export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: SITE_URL,
    description: SITE_DESCRIPTION,
    inLanguage: "id-ID",
  };
}

export function itemListJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Tools Roblox CrestTools",
    numberOfItems: LIVE_TOOLS.length,
    itemListElement: LIVE_TOOLS.filter((t) => t.href).map((tool, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: tool.title,
      url: `${SITE_URL}${tool.href}`,
    })),
  };
}

export function toolJsonLd(slug: string) {
  const seo = TOOL_SEO[slug];
  const tool = LIVE_TOOLS.find((t) => t.href === `/tools/${slug}`);
  if (!seo || !tool) throw new Error(`JSON-LD tool tidak dikenal: ${slug}`);
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: tool.title,
    url: `${SITE_URL}${tool.href}`,
    description: seo.description,
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Web browser",
    inLanguage: "id-ID",
    offers: { "@type": "Offer", price: "0", priceCurrency: "IDR" },
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE_URL },
  };
}

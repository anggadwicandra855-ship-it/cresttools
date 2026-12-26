import type { Metadata } from "next";
import JsonLd from "@/components/seo/JsonLd";
import { toolJsonLd, toolMetadata } from "@/lib/seo";

// Metadata + structured data halaman tool ini. Page-nya client component,
// jadi SEO ditaruh di layout server ini tanpa mengubah perilaku tool.
export const metadata: Metadata = toolMetadata("asset-id-extractor");

export default function ToolLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd data={toolJsonLd("asset-id-extractor")} />
      {children}
    </>
  );
}

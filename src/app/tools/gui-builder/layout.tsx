import type { Metadata } from "next";
import JsonLd from "@/components/seo/JsonLd";
import { toolJsonLd, toolMetadata } from "@/lib/seo";

// Metadata + structured data GUI Builder (CREST-09). Page-nya client
// component, jadi SEO ditaruh di layout server ini tanpa mengubah
// perilaku editor.
export const metadata: Metadata = toolMetadata("gui-builder");

export default function ToolLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd data={toolJsonLd("gui-builder")} />
      {children}
    </>
  );
}

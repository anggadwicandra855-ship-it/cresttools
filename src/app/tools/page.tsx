import type { Metadata } from "next";
import JsonLd from "@/components/seo/JsonLd";
import { itemListJsonLd, toolsCatalogMetadata } from "@/lib/seo";
import ToolsDirectory from "./ToolsDirectory";

// Wrapper server buat metadata katalog; UI interaktifnya di ToolsDirectory.
export const metadata: Metadata = toolsCatalogMetadata();

export default function ToolsPage() {
  return (
    <>
      <JsonLd data={itemListJsonLd()} />
      <ToolsDirectory />
    </>
  );
}

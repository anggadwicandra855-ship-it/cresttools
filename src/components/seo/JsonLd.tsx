// Structured data JSON-LD buat mesin pencari. Isinya dibangun di
// src/lib/seo.ts dari katalog tools, komponen ini cuma mencetaknya.
export default function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

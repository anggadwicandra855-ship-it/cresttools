import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ToolItem } from "@/lib/tools";

/**
 * Kartu tool gaya stiker streetwear.
 * Judul sengaja biru terang dan tebal biar jelas terbaca
 * (feedback user: jangan abu-abu gelap).
 */
export default function ToolCard({
  tool,
  index,
}: {
  tool: ToolItem;
  index: number;
}) {
  const Icon = tool.icon;
  const code = `CREST-${String(index + 1).padStart(2, "0")}`;
  return (
    <Link
      href={tool.href}
      className="crest-panel crest-card-hover group flex h-full flex-col p-5"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#171717] bg-[#38bdf8] shadow-[3px_3px_0_#171717]">
          <Icon className="h-5 w-5 text-[#171717]" aria-hidden />
        </span>
        <span className="crest-chip">
          <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
          Aktif
        </span>
      </div>

      <p className="crest-tag text-neutral-500">
        {code} / {tool.category}
      </p>
      <h3 className="mt-1.5 text-lg font-extrabold tracking-tight text-[#0369a1] group-hover:text-[#0284c7]">
        {tool.title}
      </h3>
      <p className="mt-2 flex-1 text-[13px] leading-relaxed text-neutral-600">
        {tool.description}
      </p>

      <span className="mt-5 inline-flex items-center gap-1.5 border-t-2 border-dashed border-neutral-300 pt-4 text-xs font-bold text-[#171717]">
        Buka Tool
        <ArrowRight
          className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1"
          aria-hidden
        />
      </span>
    </Link>
  );
}

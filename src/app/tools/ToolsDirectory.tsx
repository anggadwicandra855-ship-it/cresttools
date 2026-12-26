"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Search, ArrowLeft } from "lucide-react";
import { LIVE_TOOLS } from "@/lib/tools";
import ToolCard from "@/components/brand/ToolCard";
import VeroMascot from "@/components/brand/VeroMascot";

// Kategori hanya dari tools yang sudah live, biar tidak ada filter kosong.
const CATEGORIES = [
  "Semua",
  ...Array.from(new Set(LIVE_TOOLS.map((t) => t.category))),
];

export default function ToolsDirectoryPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("Semua");

  const query = searchQuery.trim().toLowerCase();
  const filteredTools = LIVE_TOOLS.filter((tool) => {
    const matchesSearch =
      tool.title.toLowerCase().includes(query) ||
      tool.description.toLowerCase().includes(query);
    const matchesCategory =
      selectedCategory === "Semua" || tool.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        href="/"
        className="group inline-flex items-center gap-2 text-xs font-bold text-neutral-600 transition-colors hover:text-[#0369a1]"
      >
        <ArrowLeft
          className="h-4 w-4 transition-transform group-hover:-translate-x-1"
          aria-hidden
        />
        Kembali ke Beranda
      </Link>

      <div className="mb-8 mt-6">
        <p className="crest-tag text-[#0369a1]">Katalog / CrestTools</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-[#171717] sm:text-4xl">
          Semua tools, siap dipakai
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-neutral-600">
          {LIVE_TOOLS.length} tools buat kebutuhan developer Roblox sehari-hari. Pilih,
          klik, langsung jalan — tanpa instalasi.
        </p>
      </div>

      <div className="crest-panel mb-8 flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500"
            aria-hidden
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari tools berdasarkan nama atau fungsi..."
            aria-label="Cari tools"
            className="crest-input pl-10"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter kategori">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              aria-pressed={selectedCategory === cat}
              className={
                selectedCategory === cat
                  ? "crest-btn crest-btn-dark px-3.5 py-2 text-xs"
                  : "crest-btn px-3.5 py-2 text-xs"
              }
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {filteredTools.length > 0 ? (
        <div className="grid grid-cols-1 gap-5 pb-10 md:grid-cols-2 lg:grid-cols-3">
          {filteredTools.map((tool) => (
            <ToolCard
              key={tool.id}
              tool={tool}
              index={LIVE_TOOLS.indexOf(tool)}
            />
          ))}
        </div>
      ) : (
        <div className="crest-panel mb-10 flex flex-col items-center px-6 py-14 text-center">
          <VeroMascot className="w-24" />
          <p className="mt-4 text-sm font-bold text-[#171717]">
            Nggak ketemu, bree.
          </p>
          <p className="mt-1 text-sm text-neutral-600">
            Coba kata kunci atau kategori lain ya.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setSelectedCategory("Semua");
            }}
            className="crest-btn crest-btn-primary mt-5 px-4 py-2.5 text-xs"
          >
            Reset Pencarian
          </button>
        </div>
      )}
    </div>
  );
}

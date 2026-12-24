"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Copy,
  ImageOff,
  Loader2,
  ScanSearch,
  ShieldAlert,
  Sparkles,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import {
  MAX_ASSET_IDS,
  parseAssetInput,
} from "@/lib/assetIdParser";

type DecalImageStatus =
  | "converted"
  | "already-image"
  | "not-decal"
  | "not-found"
  | "error";

interface AssetResult {
  id: string;
  status: DecalImageStatus;
  name: string | null;
  assetTypeId: number | null;
  assetTypeName: string | null;
  imageId: string | null;
  usableId: string | null;
  thumbnailUrl: string | null;
  message: string | null;
}

const STATUS_LABEL: Record<DecalImageStatus, string> = {
  converted: "Decal → Image ✓",
  "already-image": "Sudah Image",
  "not-decal": "Bukan Decal",
  "not-found": "Nggak Ketemu",
  error: "Perlu Dicek",
};

const STATUS_CLASS: Record<DecalImageStatus, string> = {
  converted: "bg-emerald-300 text-neutral-950",
  "already-image": "bg-[#38bdf8] text-neutral-950",
  "not-decal": "bg-amber-300 text-neutral-950",
  "not-found": "bg-rose-300 text-neutral-950",
  error: "bg-amber-300 text-neutral-950",
};

const EXAMPLE_INPUT = "137925403549900";

function snippetFor(result: AssetResult): string | null {
  if (!result.usableId) return null;
  const label = result.name ? ` -- ${result.name.replace(/\n/g, " ")}` : "";
  return `local assetId = "rbxassetid://${result.usableId}"${label}`;
}

export default function AssetIdExtractorPage() {
  const [input, setInput] = useState("");
  const [results, setResults] = useState<AssetResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const parsed = useMemo(() => parseAssetInput(input), [input]);
  const hasInput = input.trim().length > 0;

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 2000);
    } catch {
      setRequestError("Browser menolak akses clipboard. Salin manual dari kartunya ya.");
    }
  };

  const handleExtract = async () => {
    if (parsed.items.length === 0 || loading) return;
    setLoading(true);
    setRequestError(null);
    try {
      const res = await fetch("/api/roblox/decal-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: parsed.items.map((item) => item.id) }),
      });
      const data = (await res.json().catch(() => null)) as {
        results?: AssetResult[];
        error?: string;
      } | null;
      if (!res.ok || !data?.results) {
        setResults(null);
        setRequestError(
          data?.error ?? "Gagal menghubungi server CrestTools. Coba lagi ya.",
        );
        return;
      }
      setResults(data.results);
    } catch {
      setResults(null);
      setRequestError("Gagal menghubungi server CrestTools. Coba lagi ya.");
    } finally {
      setLoading(false);
    }
  };

  const usableResults = (results ?? []).filter((r) => r.usableId);
  const copyAllSnippet =
    usableResults.length > 0
      ? [
          "local ASSET_IDS = {",
          ...usableResults.map(
            (r) =>
              `\t"rbxassetid://${r.usableId}",${r.name ? ` -- ${r.name.replace(/\n/g, " ")}` : ""}`,
          ),
          "}",
        ].join("\n")
      : null;

  return (
    <div className="min-h-screen bg-[#faf6ee] text-neutral-900 selection:bg-[#38bdf8] selection:text-neutral-950">
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <Link
          href="/tools"
          className="group mb-8 inline-flex items-center gap-2 text-xs font-mono text-neutral-600 transition-colors hover:text-[#0369a1]"
        >
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
          Kembali ke Katalog Tools
        </Link>

        {/* Header */}
        <div className="mb-8 flex items-center gap-4">
          <div className="rounded-2xl border-2 border-[#171717] bg-[#38bdf8] p-3.5 shadow-[4px_4px_0_#171717]">
            <ScanSearch className="h-8 w-8 text-[#171717]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black tracking-tight text-[#0369a1] sm:text-3xl">
                Asset ID Extractor
              </h1>
              <span className="rounded-md border border-[#0284c7]/30 bg-[#38bdf8]/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#0369a1]">
                DECAL → IMAGE ID
              </span>
            </div>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-neutral-600 sm:text-sm">
              Tempel link Creator Store, catalog, <code>rbxassetid://</code>,
              atau ID mentah — keluar ID bersih siap pakai. Khusus decal,
              sekalian dikonversi ke Image ID di dalamnya biar nggak blank di
              ImageLabel.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Input panel */}
          <section className="crest-panel p-6 lg:col-span-7">
            <label
              htmlFor="asset-input"
              className="mb-2 block font-mono text-xs font-bold text-neutral-700"
            >
              Link / ID asset (satu per baris, maks {MAX_ASSET_IDS})
            </label>
            <textarea
              id="asset-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              rows={7}
              spellCheck={false}
              placeholder={[
                "https://create.roblox.com/store/asset/137925403549900/contoh-decal",
                "rbxassetid://120352828007436",
                "123456789012",
              ].join("\n")}
              className="w-full resize-y rounded-xl border-2 border-[#171717] bg-white px-4 py-3 font-mono text-[13px] leading-relaxed text-neutral-950 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#38bdf8]"
            />

            {hasInput && (
              <div className="mt-3 space-y-1.5 text-xs">
                <p className="font-mono text-neutral-600">
                  {parsed.items.length} ID siap diproses
                  {parsed.duplicates.length > 0 &&
                    ` · ${parsed.duplicates.length} duplikat dilewati`}
                  {parsed.overflow.length > 0 &&
                    ` · ${parsed.overflow.length} kelebihan dari batas ${MAX_ASSET_IDS}`}
                </p>
                {parsed.invalid.map((line) => (
                  <p
                    key={`invalid-${line.line}`}
                    className="flex items-start gap-1.5 text-rose-700"
                  >
                    <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      Baris {line.line}: {line.reason}
                    </span>
                  </p>
                ))}
                {parsed.duplicates.map((line) => (
                  <p
                    key={`dup-${line.line}`}
                    className="flex items-start gap-1.5 text-amber-700"
                  >
                    <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      Baris {line.line}: {line.reason}
                    </span>
                  </p>
                ))}
                {parsed.overflow.map((item) => (
                  <p
                    key={`overflow-${item.line}`}
                    className="flex items-start gap-1.5 text-amber-700"
                  >
                    <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      Baris {item.line}: ID {item.id} kelebihan, proses
                      terpisah ya (maks {MAX_ASSET_IDS} sekali jalan).
                    </span>
                  </p>
                ))}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleExtract}
                disabled={loading || parsed.items.length === 0}
                className="crest-btn crest-btn-primary px-5 py-2.5 text-sm"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {loading ? "Lagi ngecek ke Roblox..." : "Ekstrak & Konversi"}
              </button>
              <button
                type="button"
                onClick={() => setInput(EXAMPLE_INPUT)}
                className="crest-btn px-4 py-2.5 text-xs"
              >
                Coba contoh decal
              </button>
              {hasInput && (
                <button
                  type="button"
                  onClick={() => {
                    setInput("");
                    setResults(null);
                    setRequestError(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-500 transition-colors hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Bersihkan
                </button>
              )}
            </div>

            {requestError && (
              <p className="mt-4 flex items-start gap-2 rounded-xl border-2 border-rose-700/40 bg-rose-50 p-3 text-xs leading-relaxed text-rose-800">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                {requestError}
              </p>
            )}
          </section>

          {/* Penjelasan */}
          <aside className="crest-panel h-fit p-6 lg:col-span-5">
            <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-neutral-600">
              Kenapa decal sering blank?
            </h2>
            <div className="mt-3 space-y-3 text-[13px] leading-relaxed text-neutral-700">
              <p>
                ID decal dari Creator Store itu ID <em>bungkusnya</em>, bukan
                gambar di dalamnya. Ditempel langsung ke{" "}
                <code className="font-mono text-[#0369a1]">ImageLabel.Image</code>{" "}
                atau <code className="font-mono text-[#0369a1]">Sky</code>,
                hasilnya sering kosong.
              </p>
              <p>
                Tool ini ngecek tipe tiap asset ke Roblox. Kalau decal, Image
                ID aslinya diambilkan; kalau sudah Image, ID-nya langsung siap
                pakai; kalau tipe lain, dikasih tahu tipenya apa.
              </p>
              <p className="rounded-xl border border-neutral-300 bg-[#faf6ee] p-3 text-xs text-neutral-600">
                Jujur-jujuran: asset private / kena moderasi / salah ID itu
                nggak bisa dibedain dari API publik Roblox, jadi statusnya
                digabung jadi “Nggak Ketemu”. Decal yang tidak terdaftar di
                Creator Store juga mungkin nggak bisa dikonversi — kartunya
                bakal bilang apa adanya.
              </p>
            </div>
          </aside>
        </div>

        {/* Hasil */}
        {results && (
          <section className="mt-10">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-black tracking-tight text-[#0369a1]">
                Hasil ({results.length})
              </h2>
              {copyAllSnippet && (
                <button
                  type="button"
                  onClick={() => copyText("all", copyAllSnippet)}
                  className="crest-btn crest-btn-dark px-4 py-2 text-xs"
                >
                  {copiedKey === "all" ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedKey === "all"
                    ? "Kesalin!"
                    : `Salin semua (${usableResults.length}) sebagai tabel Luau`}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              {results.map((result) => {
                const snippet = snippetFor(result);
                return (
                  <article key={result.id} className="crest-panel p-5">
                    <div className="flex items-start gap-4">
                      {result.thumbnailUrl ? (
                        // Thumbnail dari CDN Roblox; next/image butuh
                        // allowlist domain, jadi pakai img biasa.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={result.thumbnailUrl}
                          alt={result.name ?? `Asset ${result.id}`}
                          className="h-20 w-20 shrink-0 rounded-xl border-2 border-[#171717] bg-[#e8e2d4] object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-neutral-400 bg-[#faf6ee] text-neutral-400">
                          <ImageOff className="h-6 w-6" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <span
                          className={`inline-block rounded-full border-2 border-[#171717] px-2.5 py-0.5 font-mono text-[10px] font-bold ${STATUS_CLASS[result.status]}`}
                        >
                          {STATUS_LABEL[result.status]}
                        </span>
                        <h3 className="mt-2 truncate text-sm font-extrabold text-neutral-950">
                          {result.name ?? "Tanpa nama"}
                        </h3>
                        <p className="font-mono text-[11px] text-neutral-500">
                          {result.assetTypeName
                            ? `Tipe: ${result.assetTypeName} · `
                            : ""}
                          ID asal: {result.id}
                        </p>
                      </div>
                    </div>

                    {result.usableId && (
                      <div className="mt-4 space-y-2">
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-neutral-300 bg-[#faf6ee] px-3 py-2">
                          <code className="min-w-0 truncate font-mono text-xs font-bold text-[#0369a1]">
                            rbxassetid://{result.usableId}
                          </code>
                          <button
                            type="button"
                            onClick={() =>
                              copyText(
                                `id-${result.id}`,
                                `rbxassetid://${result.usableId}`,
                              )
                            }
                            className="shrink-0 rounded-lg bg-[#e8e2d4] p-1.5 text-neutral-700 transition-colors hover:bg-[#d8d0bd]"
                            title="Salin rbxassetid"
                            aria-label={`Salin rbxassetid ${result.usableId}`}
                          >
                            {copiedKey === `id-${result.id}` ? (
                              <Check className="h-3.5 w-3.5 text-emerald-700" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                        {result.status === "converted" && result.imageId && (
                          <p className="font-mono text-[11px] text-neutral-500">
                            Image ID: {result.imageId} (dari decal{" "}
                            {result.id})
                          </p>
                        )}
                        {snippet && (
                          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#171717] px-3 py-2">
                            <code className="min-w-0 truncate font-mono text-[11px] text-[#faf6ee]">
                              {snippet}
                            </code>
                            <button
                              type="button"
                              onClick={() =>
                                copyText(`snippet-${result.id}`, snippet)
                              }
                              className="shrink-0 rounded-lg bg-white/10 p-1.5 text-[#faf6ee] transition-colors hover:bg-white/20"
                              title="Salin snippet Luau"
                              aria-label={`Salin snippet Luau untuk ${result.id}`}
                            >
                              {copiedKey === `snippet-${result.id}` ? (
                                <Check className="h-3.5 w-3.5 text-emerald-300" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {result.message && (
                      <p className="mt-3 text-xs leading-relaxed text-neutral-600">
                        {result.message}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

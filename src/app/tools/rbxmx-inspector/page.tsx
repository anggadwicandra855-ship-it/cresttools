"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Download,
  Eraser,
  FileSearch,
  FileUp,
  ListTree,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  X,
} from "lucide-react";
import {
  formatRbxmx,
  looksLikeBinaryRbxm,
  parseRbxmx,
  removeFlaggedScripts,
  scanRbxmx,
  SCRIPT_CLASSES,
  SAMPLE_RBXMX_NAME,
  SAMPLE_RBXMX_XML,
  type RbxmxDocument,
  type RbxmxInstance,
  type Severity,
  type Verdict,
} from "@/lib/rbxmx";

const MAX_FILE_BYTES = 15 * 1024 * 1024;

const VERDICT_CONFIG: Record<
  Verdict,
  { label: string; chip: string; panel: string; text: string }
> = {
  aman: {
    label: "Tidak ada pola mencurigakan",
    chip: "bg-emerald-300 text-neutral-950",
    panel: "border-emerald-700/50 bg-emerald-50",
    text: "Scanner tidak menemukan pola backdoor yang dikenal di script model ini. Tetap bukan jaminan 100% aman ya — scanner ini berbasis pola.",
  },
  "hati-hati": {
    label: "Ada yang perlu dicek manual",
    chip: "bg-amber-300 text-neutral-950",
    panel: "border-amber-700/50 bg-amber-50",
    text: "Ada pola yang bisa sah tapi juga sering dipakai backdoor. Baca temuan di bawah dan putuskan sendiri sebelum model ini masuk game kamu.",
  },
  bahaya: {
    label: "Pola backdoor terdeteksi",
    chip: "bg-rose-300 text-neutral-950",
    panel: "border-rose-700/50 bg-rose-50",
    text: "Ada pola khas backdoor (mis. require ke asset luar / loadstring). Jangan masukkan model ini ke game sebelum script ter-flag dibuang atau kamu paham betul isinya.",
  },
};

const SEVERITY_LABEL: Record<Severity, string> = {
  bahaya: "BAHAYA",
  "hati-hati": "HATI-HATI",
  info: "INFO",
};

const SEVERITY_CHIP: Record<Severity, string> = {
  bahaya: "bg-rose-300 text-neutral-950",
  "hati-hati": "bg-amber-300 text-neutral-950",
  info: "bg-[#38bdf8] text-neutral-950",
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: "application/xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface TreeNodeProps {
  instance: RbxmxInstance;
  depth: number;
  expanded: Set<number>;
  selectedId: number | null;
  flagged: Set<number>;
  onToggle: (id: number) => void;
  onSelect: (id: number) => void;
}

function TreeNode({
  instance,
  depth,
  expanded,
  selectedId,
  flagged,
  onToggle,
  onSelect,
}: TreeNodeProps) {
  const hasChildren = instance.children.length > 0;
  const isOpen = expanded.has(instance.id);
  const isScript = SCRIPT_CLASSES.has(instance.className);
  const isFlagged = flagged.has(instance.id);
  const displayName = instance.name.trim() ? instance.name : instance.className;

  return (
    <div>
      <div
        className={`flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[13px] ${
          selectedId === instance.id
            ? "bg-[#38bdf8]/25 outline outline-2 outline-[#0369a1]/50"
            : "hover:bg-[#e8e2d4]/70"
        }`}
        style={{ marginLeft: depth * 16 }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => onToggle(instance.id)}
            className="shrink-0 rounded p-0.5 text-neutral-500 hover:text-neutral-950"
            aria-label={isOpen ? `Tutup ${displayName}` : `Buka ${displayName}`}
          >
            {isOpen ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>
        ) : (
          <span className="w-[18px] shrink-0" />
        )}
        <button
          type="button"
          onClick={() => onSelect(instance.id)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <span
            className={`min-w-0 truncate font-bold ${
              isFlagged ? "text-rose-700" : "text-neutral-900"
            }`}
          >
            {displayName}
          </span>
          <span
            className={`shrink-0 rounded border px-1.5 py-px font-mono text-[10px] font-bold ${
              isScript
                ? "border-[#171717] bg-[#171717] text-[#faf6ee]"
                : "border-neutral-300 bg-white text-neutral-500"
            }`}
          >
            {instance.className}
          </span>
          {isFlagged && (
            <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-rose-700" />
          )}
        </button>
      </div>
      {hasChildren && isOpen && (
        <div>
          {instance.children.map((child) => (
            <TreeNode
              key={child.id}
              instance={child}
              depth={depth + 1}
              expanded={expanded}
              selectedId={selectedId}
              flagged={flagged}
              onToggle={onToggle}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function RbxmxInspectorPage() {
  const [doc, setDoc] = useState<RbxmxDocument | null>(null);
  const [fileMeta, setFileMeta] = useState<{ name: string; size: number } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);

  const report = useMemo(() => (doc ? scanRbxmx(doc) : null), [doc]);
  const flaggedSet = useMemo(
    () => new Set(report?.flaggedInstanceIds ?? []),
    [report],
  );

  const parentById = useMemo(() => {
    const map = new Map<number, number>();
    if (!doc) return map;
    const walk = (instances: RbxmxInstance[], parentId: number | null) => {
      for (const inst of instances) {
        if (parentId !== null) map.set(inst.id, parentId);
        walk(inst.children, inst.id);
      }
    };
    walk(doc.instances, null);
    return map;
  }, [doc]);

  const selected = useMemo(
    () => doc?.allInstances.find((i) => i.id === selectedId) ?? null,
    [doc, selectedId],
  );

  const searchResults = useMemo(() => {
    if (!doc || query.trim() === "") return null;
    const q = query.trim().toLowerCase();
    return doc.allInstances
      .filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.className.toLowerCase().includes(q) ||
          i.path.toLowerCase().includes(q),
      )
      .slice(0, 200);
  }, [doc, query]);

  const loadXml = (xml: string, name: string, size: number) => {
    try {
      const parsed = parseRbxmx(xml);
      setDoc(parsed);
      setFileMeta({ name, size });
      setError(null);
      setQuery("");
      setSelectedId(parsed.instances[0]?.id ?? null);
      const initial = new Set<number>();
      const openShallow = (instances: RbxmxInstance[], depth: number) => {
        if (depth > 1) return;
        for (const inst of instances) {
          initial.add(inst.id);
          openShallow(inst.children, depth + 1);
        }
      };
      openShallow(parsed.instances, 0);
      setExpanded(initial);
    } catch (err) {
      setDoc(null);
      setFileMeta(null);
      setError(
        err instanceof Error
          ? err.message
          : "File tidak bisa dibaca sebagai RBXMX.",
      );
    }
  };

  const loadFile = async (file: File) => {
    setError(null);
    if (file.size > MAX_FILE_BYTES) {
      setError(
        `File kegedean (${formatBytes(file.size)}). Batas tool ini ${formatBytes(MAX_FILE_BYTES)} biar browser kamu nggak keberatan.`,
      );
      return;
    }
    if (!/\.(rbxmx|rbxm|xml)$/i.test(file.name)) {
      setError(
        "Ekstensi file harus .rbxmx (atau .xml hasil export Studio). File lain tidak bisa dibedah di sini.",
      );
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      const head = new TextDecoder("iso-8859-1").decode(buffer.slice(0, 64));
      if (looksLikeBinaryRbxm(head)) {
        setError(
          "Ini file .rbxm biner, belum didukung. Di Roblox Studio: klik kanan model di Explorer → Save to File, lalu pilih format .rbxmx (XML). File hasil export itu yang dibuka di sini.",
        );
        return;
      }
      let text: string;
      try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
      } catch {
        setError(
          "Isi file bukan teks UTF-8, kemungkinan file biner. Export ulang dari Studio sebagai .rbxmx (XML) ya: klik kanan model → Save to File → pilih .rbxmx.",
        );
        return;
      }
      loadXml(text, file.name, file.size);
    } catch {
      setError("Browser gagal membaca file itu. Coba pilih ulang filenya ya.");
    }
  };

  const loadSample = () => {
    loadXml(
      SAMPLE_RBXMX_XML,
      SAMPLE_RBXMX_NAME,
      new Blob([SAMPLE_RBXMX_XML]).size,
    );
  };

  const clearAll = () => {
    setDoc(null);
    setFileMeta(null);
    setError(null);
    setQuery("");
    setSelectedId(null);
    setExpanded(new Set());
  };

  const toggleExpand = (id: number) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAndReveal = (id: number) => {
    setSelectedId(id);
    setExpanded((prev) => {
      const next = new Set(prev);
      let current = parentById.get(id);
      while (current !== undefined) {
        next.add(current);
        current = parentById.get(current);
      }
      return next;
    });
  };

  const baseName = (fileMeta?.name ?? "model").replace(/\.(rbxmx|rbxm|xml)$/i, "");
  const verdict = report ? VERDICT_CONFIG[report.verdict] : null;

  return (
    <div className="min-h-screen bg-[#faf6ee] text-neutral-900 selection:bg-[#38bdf8] selection:text-neutral-950">
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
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
            <FileSearch className="h-8 w-8 text-[#171717]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black tracking-tight text-[#0369a1] sm:text-3xl">
                RBXMX Inspector
              </h1>
              <span className="rounded-md border border-[#0284c7]/30 bg-[#38bdf8]/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#0369a1]">
                BACKDOOR SCANNER · 100% CLIENT-SIDE
              </span>
            </div>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-neutral-600 sm:text-sm">
              Bedah model <code>.rbxmx</code> sebelum masuk game: lihat tree
              instance + property-nya, dan scan semua script dari pola
              backdoor. File kamu diproses full di browser,{" "}
              <strong>tidak naik server</strong>.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Upload */}
          <section className="crest-panel p-6 lg:col-span-7">
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void loadFile(file);
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
                dragging
                  ? "border-[#0369a1] bg-[#38bdf8]/15"
                  : "border-neutral-400 bg-white hover:border-[#0369a1]"
              }`}
            >
              <FileUp className="h-10 w-10 text-[#0369a1]" />
              <p className="mt-3 text-sm font-extrabold text-neutral-950">
                Tarik file .rbxmx ke sini, atau klik buat pilih
              </p>
              <p className="mt-1 font-mono text-[11px] text-neutral-500">
                Maks {formatBytes(MAX_FILE_BYTES)} · diproses lokal di browser
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".rbxmx,.rbxm,.xml"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void loadFile(file);
                  e.target.value = "";
                }}
              />
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={loadSample}
                className="crest-btn crest-btn-primary px-4 py-2.5 text-xs"
              >
                <Sparkles className="h-4 w-4" />
                Coba contoh model mencurigakan
              </button>
              {doc && (
                <button
                  type="button"
                  onClick={clearAll}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-500 transition-colors hover:text-rose-700"
                >
                  <X className="h-3.5 w-3.5" />
                  Bersihkan
                </button>
              )}
              {fileMeta && (
                <span className="font-mono text-[11px] text-neutral-500">
                  {fileMeta.name} · {formatBytes(fileMeta.size)}
                </span>
              )}
            </div>

            {error && (
              <p className="mt-4 flex items-start gap-2 rounded-xl border-2 border-rose-700/40 bg-rose-50 p-3 text-xs leading-relaxed text-rose-800">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                {error}
              </p>
            )}
          </section>

          {/* Penjelasan */}
          <aside className="crest-panel h-fit p-6 lg:col-span-5">
            <h2 className="font-mono text-xs font-bold uppercase tracking-widest text-neutral-600">
              Cara dapat file .rbxmx
            </h2>
            <div className="mt-3 space-y-3 text-[13px] leading-relaxed text-neutral-700">
              <p>
                Di Roblox Studio, klik kanan model di Explorer →{" "}
                <strong>Save to File</strong> → pilih format{" "}
                <code className="font-mono text-[#0369a1]">.rbxmx</code>{" "}
                (XML). Format <code className="font-mono">.rbxm</code> biner
                belum didukung tool ini.
              </p>
              <p>
                Scanner menandai pola khas backdoor:{" "}
                <code className="font-mono text-[#0369a1]">require(assetId)</code>{" "}
                ke luar model, <code className="font-mono text-[#0369a1]">loadstring</code>,
                HttpService, prompt pembelian, script tersembunyi, sampai kode
                ter-obfuscate.
              </p>
              <p className="rounded-xl border border-neutral-300 bg-[#faf6ee] p-3 text-xs text-neutral-600">
                Jujur-jujuran: ini scanner pola, bukan jaminan aman. False
                positive mungkin (HttpService bisa sah buat webhook), dan kode
                yang dimuat dari asset luar tidak ikut ter-scan karena memang
                tidak ada di file ini. Source script tidak pernah dijalankan
                di sini.
              </p>
            </div>
          </aside>
        </div>

        {doc && report && verdict && (
          <>
            {/* Verdict + statistik */}
            <section
              className={`mt-10 rounded-2xl border-2 p-6 shadow-[6px_6px_0_#171717] ${verdict.panel}`}
            >
              <div className="flex flex-wrap items-center gap-3">
                {report.verdict === "aman" ? (
                  <ShieldCheck className="h-7 w-7 text-emerald-700" />
                ) : (
                  <ShieldAlert
                    className={`h-7 w-7 ${
                      report.verdict === "bahaya"
                        ? "text-rose-700"
                        : "text-amber-700"
                    }`}
                  />
                )}
                <h2 className="text-xl font-black tracking-tight text-neutral-950">
                  {verdict.label}
                </h2>
                <span
                  className={`rounded-full border-2 border-[#171717] px-2.5 py-0.5 font-mono text-[10px] font-bold ${verdict.chip}`}
                >
                  {report.counts.bahaya} BAHAYA · {report.counts["hati-hati"]}{" "}
                  HATI-HATI · {report.counts.info} INFO
                </span>
              </div>
              <p className="mt-2 max-w-3xl text-[13px] leading-relaxed text-neutral-700">
                {verdict.text}
              </p>
              <div className="mt-4 flex flex-wrap gap-2 font-mono text-[11px] font-bold text-neutral-700">
                <span className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1">
                  {doc.allInstances.length} instance
                </span>
                <span className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1">
                  {doc.scriptCount} script
                </span>
                <span className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1">
                  {doc.classCounts.length} class berbeda
                </span>
                {doc.classCounts.slice(0, 8).map((entry) => (
                  <button
                    key={entry.className}
                    type="button"
                    onClick={() => setQuery(entry.className)}
                    className="rounded-lg border border-neutral-300 bg-[#faf6ee] px-2.5 py-1 transition-colors hover:border-[#0369a1] hover:text-[#0369a1]"
                    title={`Cari semua ${entry.className}`}
                  >
                    {entry.className} ×{entry.count}
                  </button>
                ))}
              </div>
            </section>

            {/* Temuan + inventaris script */}
            <section className="crest-panel mt-8 p-6">
              <h2 className="flex items-center gap-2 text-lg font-black tracking-tight text-[#0369a1]">
                <ShieldAlert className="h-5 w-5" />
                Temuan Scanner ({report.findings.length})
              </h2>
              {report.findings.length === 0 ? (
                <p className="mt-3 text-[13px] leading-relaxed text-neutral-600">
                  Tidak ada pola mencurigakan yang dikenal di{" "}
                  {doc.scriptCount} script model ini.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {report.findings.map((finding, idx) => (
                    <button
                      key={`${finding.instanceId}-${finding.patternId}-${idx}`}
                      type="button"
                      onClick={() => selectAndReveal(finding.instanceId)}
                      className="block w-full rounded-xl border-2 border-neutral-300 bg-white p-4 text-left transition-colors hover:border-[#0369a1]"
                    >
                      <span className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border-2 border-[#171717] px-2 py-px font-mono text-[10px] font-bold ${SEVERITY_CHIP[finding.severity]}`}
                        >
                          {SEVERITY_LABEL[finding.severity]}
                        </span>
                        <span className="text-sm font-extrabold text-neutral-950">
                          {finding.title}
                        </span>
                      </span>
                      <span className="mt-1 block break-all font-mono text-[11px] text-neutral-500">
                        {finding.path} [{finding.className}]
                        {finding.line !== null && ` · baris ${finding.line}`}
                      </span>
                      {finding.excerpt && (
                        <code className="mt-2 block overflow-x-auto whitespace-pre rounded-lg bg-[#171717] px-3 py-2 font-mono text-[11px] text-[#faf6ee]">
                          {finding.excerpt}
                        </code>
                      )}
                      <span className="mt-2 block text-xs leading-relaxed text-neutral-600">
                        {finding.explanation}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <h3 className="mt-6 font-mono text-xs font-bold uppercase tracking-widest text-neutral-600">
                Inventaris script ({report.scripts.length})
              </h3>
              {report.scripts.length === 0 ? (
                <p className="mt-2 text-[13px] text-neutral-600">
                  Model ini tidak punya Script/LocalScript/ModuleScript sama
                  sekali.
                </p>
              ) : (
                <ul className="mt-2 divide-y divide-neutral-200">
                  {report.scripts.map((script) => (
                    <li key={script.instanceId}>
                      <button
                        type="button"
                        onClick={() => selectAndReveal(script.instanceId)}
                        className="flex w-full flex-wrap items-center gap-2 py-2 text-left text-[13px] hover:text-[#0369a1]"
                      >
                        <span className="rounded border border-[#171717] bg-[#171717] px-1.5 py-px font-mono text-[10px] font-bold text-[#faf6ee]">
                          {script.className}
                        </span>
                        <span className="min-w-0 flex-1 truncate font-bold text-neutral-900">
                          {script.path}
                        </span>
                        <span className="font-mono text-[11px] text-neutral-500">
                          {script.sourceLines} baris
                        </span>
                        {script.worstSeverity ? (
                          <span
                            className={`rounded-full border-2 border-[#171717] px-2 py-px font-mono text-[10px] font-bold ${SEVERITY_CHIP[script.worstSeverity]}`}
                          >
                            {script.findingCount} temuan
                          </span>
                        ) : (
                          <span className="rounded-full border-2 border-[#171717] bg-emerald-300 px-2 py-px font-mono text-[10px] font-bold text-neutral-950">
                            bersih
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Inspector: tree + detail */}
            <section className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="crest-panel p-6 lg:col-span-7">
                <h2 className="flex items-center gap-2 text-lg font-black tracking-tight text-[#0369a1]">
                  <ListTree className="h-5 w-5" />
                  Tree Instance
                </h2>
                <div className="relative mt-4">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Cari nama atau class, mis. Script / Meja"
                    className="w-full rounded-xl border-2 border-[#171717] bg-white py-2.5 pl-9 pr-4 text-[13px] text-neutral-950 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#38bdf8]"
                  />
                </div>
                <div className="mt-4 max-h-[560px] overflow-auto pr-1">
                  {searchResults ? (
                    searchResults.length === 0 ? (
                      <p className="py-6 text-center text-[13px] text-neutral-500">
                        Tidak ada instance yang cocok dengan “{query}”.
                      </p>
                    ) : (
                      <div>
                        <p className="mb-2 font-mono text-[11px] text-neutral-500">
                          {searchResults.length} hasil
                          {searchResults.length === 200 && " (dibatasi 200)"} —
                          klik buat lihat detail di tree
                        </p>
                        {searchResults.map((inst) => (
                          <button
                            key={inst.id}
                            type="button"
                            onClick={() => {
                              selectAndReveal(inst.id);
                              setQuery("");
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] hover:bg-[#e8e2d4]/70"
                          >
                            <span className="min-w-0 flex-1 truncate">
                              <span className="font-bold text-neutral-900">
                                {inst.name.trim() ? inst.name : inst.className}
                              </span>{" "}
                              <span className="font-mono text-[11px] text-neutral-500">
                                {inst.path}
                              </span>
                            </span>
                            <span className="shrink-0 rounded border border-neutral-300 bg-white px-1.5 py-px font-mono text-[10px] font-bold text-neutral-500">
                              {inst.className}
                            </span>
                            {flaggedSet.has(inst.id) && (
                              <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-rose-700" />
                            )}
                          </button>
                        ))}
                      </div>
                    )
                  ) : (
                    doc.instances.map((inst) => (
                      <TreeNode
                        key={inst.id}
                        instance={inst}
                        depth={0}
                        expanded={expanded}
                        selectedId={selectedId}
                        flagged={flaggedSet}
                        onToggle={toggleExpand}
                        onSelect={setSelectedId}
                      />
                    ))
                  )}
                </div>
              </div>

              <div className="crest-panel h-fit p-6 lg:col-span-5">
                <h2 className="text-lg font-black tracking-tight text-[#0369a1]">
                  Detail Instance
                </h2>
                {selected ? (
                  <div className="mt-4">
                    <p className="break-all text-base font-extrabold text-neutral-950">
                      {selected.name.trim() ? selected.name : selected.className}
                    </p>
                    <p className="mt-1 break-all font-mono text-[11px] leading-relaxed text-neutral-500">
                      Class: {selected.className}
                      {selected.referent && ` · referent: ${selected.referent}`}
                      <br />
                      {selected.path}
                    </p>

                    <h3 className="mt-5 font-mono text-xs font-bold uppercase tracking-widest text-neutral-600">
                      Properties ({selected.properties.length})
                    </h3>
                    {selected.properties.length === 0 ? (
                      <p className="mt-2 text-[13px] text-neutral-600">
                        Tidak ada property tersimpan (semua default).
                      </p>
                    ) : (
                      <div className="mt-2 max-h-72 overflow-auto rounded-xl border border-neutral-300">
                        <table className="w-full text-left text-xs">
                          <tbody className="divide-y divide-neutral-200">
                            {selected.properties
                              .filter((prop) => prop.name !== "Source")
                              .map((prop, idx) => (
                                <tr key={`${prop.name}-${idx}`} className="bg-white">
                                  <td className="px-3 py-2 align-top font-mono font-bold text-neutral-800">
                                    {prop.name}
                                    <span className="block font-normal text-neutral-400">
                                      {prop.type}
                                    </span>
                                  </td>
                                  <td className="break-all px-3 py-2 align-top font-mono text-neutral-700">
                                    {prop.value.length > 300
                                      ? `${prop.value.slice(0, 300)}… (${prop.value.length} karakter)`
                                      : prop.value || "—"}
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {selected.scriptSource !== null && (
                      <>
                        <h3 className="mt-5 font-mono text-xs font-bold uppercase tracking-widest text-neutral-600">
                          Source (tidak dijalankan, cuma ditampilkan)
                        </h3>
                        <pre className="mt-2 max-h-80 overflow-auto whitespace-pre rounded-xl bg-[#171717] p-4 font-mono text-[11px] leading-relaxed text-[#faf6ee]">
                          {selected.scriptSource || "-- (source kosong)"}
                        </pre>
                      </>
                    )}
                  </div>
                ) : (
                  <p className="mt-3 text-[13px] text-neutral-600">
                    Klik instance di tree buat lihat property-nya.
                  </p>
                )}
              </div>
            </section>

            {/* Export */}
            <section className="crest-panel mt-8 p-6">
              <h2 className="flex items-center gap-2 text-lg font-black tracking-tight text-[#0369a1]">
                <Download className="h-5 w-5" />
                Export
              </h2>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() =>
                    downloadText(`${baseName}.formatted.rbxmx`, formatRbxmx(doc))
                  }
                  className="crest-btn px-4 py-2.5 text-xs"
                >
                  <Download className="h-4 w-4" />
                  Download terformat rapi
                </button>
                <button
                  type="button"
                  disabled={report.flaggedInstanceIds.length === 0}
                  onClick={() => {
                    const cleaned = removeFlaggedScripts(
                      doc,
                      report.flaggedInstanceIds,
                    );
                    downloadText(`${baseName}.cleaned.rbxmx`, cleaned.xml);
                  }}
                  className="crest-btn crest-btn-dark px-4 py-2.5 text-xs"
                >
                  <Eraser className="h-4 w-4" />
                  Download dibersihkan ({report.flaggedInstanceIds.length}{" "}
                  script ter-flag dibuang)
                </button>
              </div>
              <div className="mt-4 space-y-2 text-xs leading-relaxed text-neutral-600">
                <p>
                  <strong>Terformat rapi:</strong> indentasi XML dirapikan,
                  isi teks dan Source script tidak berubah satu byte pun.
                </p>
                <p>
                  <strong>Dibersihkan:</strong> salinan tanpa script yang
                  punya temuan BAHAYA/HATI-HATI. Uji dulu di Studio sebelum
                  dipakai beneran — model bisa saja bergantung pada script itu,
                  dan property Ref yang menunjuk script terbuang akan
                  menggantung apa adanya.
                </p>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Code2,
  ArrowLeft,
  Copy,
  Check,
  RotateCcw,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Wand2,
  FileCode,
  Trash2,
} from "lucide-react";

const DEFAULT_SCRIPT = `-- Contoh Script Luau Kotor
local player = game.Players.LocalPlayer
local character=player.Character or player.CharacterAdded:Wait()

function checkHealth(humanoid)
if humanoid.Health < 20 then
print("Darah tipis bree!")
end
end

checkHealth(character:WaitForChild("Humanoid"))`;

export default function LuaFormatterPage() {
  const [inputScript, setInputScript] = useState<string>(DEFAULT_SCRIPT);
  const [outputScript, setOutputScript] = useState<string>("");
  const [removeComments, setRemoveComments] = useState<boolean>(false);
  const [removeBlankLines, setRemoveBlankLines] = useState<boolean>(true);
  const [autoIndent, setAutoIndent] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);
  const [syntaxStatus, setSyntaxStatus] = useState<{
    valid: boolean;
    message: string;
  } | null>(null);

  const analyzeSyntax = (code: string) => {
    if (!code.trim()) {
      setSyntaxStatus(null);
      return;
    }
    // Hapus string & komentar biar gak kehitung false
    const cleanForCheck = code.replace(/--.*|\".*?\"|'.*?'|\[\[.*?\]\]/gs, "");

    const blockOpeners = (cleanForCheck.match(/\b(function|then|do|repeat)\b/g) || []).length;
    const blockClosers = (cleanForCheck.match(/\b(end|until)\b/g) || []).length;
    const openParen = (cleanForCheck.match(/\(/g) || []).length;
    const closeParen = (cleanForCheck.match(/\)/g) || []).length;
    const openBrace = (cleanForCheck.match(/\{/g) || []).length;
    const closeBrace = (cleanForCheck.match(/\}/g) || []).length;

    const errors: string[] = [];
    if (blockOpeners > blockClosers) errors.push(`Kurang ${blockOpeners - blockClosers} 'end'`);
    if (blockClosers > blockOpeners) errors.push(`Kelebihan ${blockClosers - blockOpeners} 'end'`);
    if (openParen!== closeParen) errors.push(`Kurung '(' dan ')' tidak seimbang`);
    if (openBrace!== closeBrace) errors.push(`Kurung '{' dan '}' tidak seimbang`);

    if (errors.length > 0) {
      setSyntaxStatus({ valid: false, message: `Peringatan: ${errors.join(" | ")}` });
    } else {
      setSyntaxStatus({ valid: true, message: "Struktur Luau Aman & Seimbang!" });
    }
  };

  const processScript = () => {
    analyzeSyntax(inputScript);
    let lines = inputScript.split("\n");
    let indentLevel = 0;
    const processedLines: string[] = [];

    for (let line of lines) {
      let originalTrimmed = line.trim();
      let trimmed = originalTrimmed;

      if (removeComments) {
        // Hapus komen full line & inline
        if (trimmed.startsWith("--")) continue;
        trimmed = trimmed.split("--")[0].trimEnd();
      }

      if (removeBlankLines && trimmed === "") continue;

      if (autoIndent) {
        if (/^(end|until|\}|else|elseif)\b/.test(trimmed)) {
          indentLevel = Math.max(0, indentLevel - 1);
        }
        const indentSpaces = " ".repeat(indentLevel);
        processedLines.push(indentSpaces + trimmed);

        // Deteksi pembuka blok yang lebih akurat
        const isBlockOpener =
          /^(local\s+)?function\b/.test(trimmed) ||
          /\bthen\s*$/.test(trimmed) ||
          /\bdo\s*$/.test(trimmed) ||
          trimmed.endsWith("{") ||
          /\brepeat\s*$/.test(trimmed);

        if (isBlockOpener &&!trimmed.includes("end")) {
          indentLevel++;
        }
      } else {
        processedLines.push(trimmed);
      }
    }
    setOutputScript(processedLines.join("\n"));
  };

  // Live format biar gak perlu klik terus
  useEffect(() => {
    processScript();
  }, [inputScript, removeComments, removeBlankLines, autoIndent]);

  const handleCopy = () => {
    if (!outputScript) return;
    navigator.clipboard.writeText(outputScript);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const rawLines = inputScript? inputScript.split("\n").length : 0;
  const cleanLines = outputScript? outputScript.split("\n").length : 0;
  const savedChars = Math.max(0, inputScript.length - outputScript.length);

  return (
    <div className="min-h-screen bg-[#faf6ee] text-neutral-900 selection:bg-[#38bdf8] selection:text-neutral-950">
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Link href="/tools" className="inline-flex items-center gap-2 text-xs font-mono text-neutral-600 hover:text-[#0369a1] transition-colors mb-8 group">
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          Kembali ke Katalog Tools
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-4">
            <div className="p-3.5 rounded-2xl bg-white border border-neutral-400/80 shadow-lg">
              <Code2 className="w-8 h-8 text-[#0369a1]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0369a1]">Lua Cleaner & Formatter</h1>
                <span className="px-2.5 py-0.5 text-[10px] font-bold font-mono text-[#0369a1] bg-[#38bdf8]/10 border border-[#0284c7]/20 rounded-md">LUAU READY v2</span>
              </div>
              <p className="text-xs sm:text-sm text-neutral-600 mt-1">Bersihkan spasi acak-acakan, atur indentasi otomatis, dan cek potensi error kode Luau kamu.</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setInputScript(DEFAULT_SCRIPT)} className="px-4 py-3 rounded-xl bg-[#e8e2d4] hover:bg-[#d8d0bd] text-neutral-950 font-bold text-xs flex items-center gap-2 transition-all">
              <RotateCcw className="w-4 h-4" /> Reset
            </button>
            <button onClick={processScript} className="px-5 py-3 rounded-xl bg-[#38bdf8] border-2 border-[#171717] shadow-[4px_4px_0_#171717] hover:opacity-90 text-neutral-950 font-bold text-xs flex items-center gap-2 shadow-lg active:scale-95">
              <Wand2 className="w-4 h-4" /> Format
            </button>
          </div>
        </div>

        <div className="crest-panel p-4 mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-neutral-700">
            <label className="flex items-center gap-2 cursor-pointer hover:text-neutral-950"><input type="checkbox" checked={autoIndent} onChange={(e) => setAutoIndent(e.target.checked)} className="rounded bg-white border-neutral-400 text-[#0369a1]" />Auto Indentasi</label>
            <label className="flex items-center gap-2 cursor-pointer hover:text-neutral-950"><input type="checkbox" checked={removeBlankLines} onChange={(e) => setRemoveBlankLines(e.target.checked)} className="rounded bg-white border-neutral-400 text-[#0369a1]" />Hapus Baris Kosong</label>
            <label className="flex items-center gap-2 cursor-pointer hover:text-neutral-950"><input type="checkbox" checked={removeComments} onChange={(e) => setRemoveComments(e.target.checked)} className="rounded bg-white border-neutral-400 text-[#0369a1]" />Hapus Komentar (--)</label>
          </div>
          <button onClick={() => { setInputScript(""); setOutputScript(""); setSyntaxStatus(null); }} className="text-xs font-mono text-neutral-600 hover:text-rose-400 flex items-center gap-1">
            <Trash2 className="w-3.5 h-3.5" /> Kosongkan Panel
          </button>
        </div>

        {syntaxStatus && (
          <div className={`p-4 rounded-xl mb-6 border flex items-center gap-3 text-xs font-mono ${syntaxStatus.valid? "bg-emerald-950/40 border-emerald-800/80 text-emerald-700" : "bg-amber-950/40 border-amber-800/80 text-amber-700"}`}>
            {syntaxStatus.valid? <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" /> : <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />}
            <span>{syntaxStatus.message}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          <div className="crest-panel p-4 flex flex-col">
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-neutral-300">
              <span className="text-xs font-mono font-bold text-neutral-700 flex items-center gap-2"><FileCode className="w-4 h-4 text-[#0369a1]" />Input</span>
              <span className="text-[10px] font-mono text-neutral-500">{rawLines} Baris</span>
            </div>
            <textarea value={inputScript} onChange={(e) => setInputScript(e.target.value)} className="w-full h-80 bg-[#faf6ee] border border-neutral-300 rounded-xl p-3.5 font-mono text-xs text-neutral-800 focus:outline-none focus:border-[#0284c7] resize-none leading-relaxed" />
          </div>
          <div className="crest-panel p-4 flex flex-col">
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-neutral-300">
              <span className="text-xs font-mono font-bold text-[#0369a1] flex items-center gap-2"><Sparkles className="w-4 h-4 text-[#0369a1]" />Output</span>
              <button onClick={handleCopy} disabled={!outputScript} className="px-3 py-1 rounded-lg bg-[#e8e2d4] hover:bg-[#d8d0bd] text-neutral-800 flex items-center gap-1 text-[11px] font-mono disabled:opacity-50">
                {copied? <><Check className="w-3.5 h-3.5 text-emerald-700" /> Tersalin</> : <><Copy className="w-3.5 h-3.5" /> Salin</>}
              </button>
            </div>
            <textarea readOnly value={outputScript} className="w-full h-80 bg-[#faf6ee] border border-neutral-300 rounded-xl p-3.5 font-mono text-xs text-emerald-700 resize-none leading-relaxed" />
          </div>
        </div>

        {outputScript && (
          <div className="p-4 rounded-xl bg-white/60 border border-neutral-300 flex flex-wrap items-center justify-around gap-4 text-xs font-mono text-neutral-600 text-center">
            <div>Baris Sebelum: <strong className="text-neutral-950">{rawLines}</strong></div>
            <div>Baris Sesudah: <strong className="text-[#0369a1]">{cleanLines}</strong></div>
            <div>Ukuran Hemat: <strong className="text-[#0369a1]">{savedChars} Karakter</strong></div>
          </div>
        )}
      </main>
    </div>
  );
}
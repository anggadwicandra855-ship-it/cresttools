"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Calculator,
  ArrowLeft,
  Copy,
  Check,
  TrendingUp,
  Percent,
  Coins,
  ShieldAlert,
  RotateCcw,
} from "lucide-react";

// Helper Pemformat Angka Konsisten (Mencegah Hydration Mismatch)
const formatNumber = (num: number) => {
  return new Intl.NumberFormat("en-US").format(num);
};

export default function RobuxCalculatorPage() {
  const [mode, setMode] = useState<"earn" | "target">("earn");
  const [amount, setAmount] = useState<string>("1000");
  const [copied, setCopied] = useState(false);

  const numAmount = Math.max(0, parseInt(amount) || 0);

  // Perhitungan Pajak Roblox (30% Tax, 70% Revenue)
  let userEarns = 0;
  let taxAmount = 0;
  let requiredPrice = 0;

  if (mode === "earn") {
    userEarns = Math.floor(numAmount * 0.7);
    taxAmount = numAmount - userEarns;
  } else {
    requiredPrice = Math.ceil(numAmount / 0.7);
    taxAmount = requiredPrice - numAmount;
  }

  const handleCopy = (textToCopy: string) => {
    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const setPreset = (val: number) => {
    setAmount(val.toString());
  };

  return (
    <div className="min-h-screen bg-[#faf6ee] text-neutral-900 selection:bg-[#38bdf8] selection:text-neutral-950">

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {/* Back Button */}
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-mono text-neutral-600 hover:text-[#0369a1] transition-colors mb-8 group"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          Kembali ke Dashboard Tools
        </Link>

        {/* Tool Header */}
        <div className="flex items-center gap-4 mb-8">
          <div className="p-3.5 rounded-2xl bg-white border border-neutral-400/80 shadow-lg">
            <Calculator className="w-8 h-8 text-[#0369a1]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0369a1]">
                Robux Tax Calculator
              </h1>
              <span className="px-2.5 py-0.5 text-[10px] font-bold font-mono text-[#0369a1] bg-[#38bdf8]/10 border border-[#0284c7]/20 rounded-md">
                ROBLOX 30% TAX
              </span>
            </div>
            <p className="text-xs sm:text-sm text-neutral-600 mt-1">
              Kalkulator presisi untuk menghitung potongan pajak marketplace Roblox 30% pada Gamepass dan Developer Product.
            </p>
          </div>
        </div>

        {/* Calculator Main Box */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Input Panel */}
          <div className="lg:col-span-7 crest-panel p-6">
            {/* Mode Switcher Tabs */}
            <div className="grid grid-cols-2 gap-2 p-1.5 bg-white/90 rounded-xl border border-neutral-300 mb-6">
              <button
                onClick={() => setMode("earn")}
                className={`py-2.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                  mode === "earn"
                    ? "bg-[#38bdf8] border-2 border-[#171717] shadow-[4px_4px_0_#171717] text-neutral-950 shadow-md"
                    : "text-neutral-600 hover:text-neutral-950"
                }`}
              >
                <Coins className="w-3.5 h-3.5" />
                Hitung Pendapatan
              </button>
              <button
                onClick={() => setMode("target")}
                className={`py-2.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                  mode === "target"
                    ? "bg-[#38bdf8] border-2 border-[#171717] shadow-[4px_4px_0_#171717] text-neutral-950 shadow-md"
                    : "text-neutral-600 hover:text-neutral-950"
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5" />
                Hitung Target Jual
              </button>
            </div>

            {/* Input Label & Field */}
            <div className="mb-6">
              <label className="block text-xs font-mono text-neutral-700 mb-2">
                {mode === "earn"
                  ? "Harga Jual Gamepass / DevProduct (R$):"
                  : "Jumlah Robux Bersih yang Diharapkan (R$):"}
              </label>
              <div className="relative flex items-center">
                <span className="absolute left-4 font-bold text-sm text-[#0369a1]">
                  R$
                </span>
                <input
                  type="number"
                  min="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                  className="w-full pl-12 pr-12 py-3.5 bg-white border border-neutral-400 rounded-xl text-lg font-bold text-neutral-950 focus:outline-none focus:border-[#0284c7] focus:ring-1 focus:ring-[#0ea5e9] transition-all"
                />
                {amount && (
                  <button
                    onClick={() => setAmount("")}
                    className="absolute right-4 text-neutral-500 hover:text-neutral-700"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Quick Presets */}
            <div>
              <span className="block text-[11px] font-mono text-neutral-600 mb-2">
                Pilih Preset Cepat:
              </span>
              <div className="flex flex-wrap gap-2">
                {[100, 500, 1000, 5000, 10000].map((val) => (
                  <button
                    key={val}
                    onClick={() => setPreset(val)}
                    className="px-3 py-1.5 rounded-lg text-xs font-mono font-semibold bg-white hover:bg-[#e8e2d4] border border-neutral-400/60 text-neutral-700 hover:text-neutral-950 transition-all"
                  >
                    {formatNumber(val)} R$
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Result Panel */}
          <div className="lg:col-span-5 crest-panel p-6 flex flex-col justify-between">
            <div>
              <span className="text-xs font-mono uppercase tracking-widest text-neutral-600 block mb-4">
                Ringkasan Perhitungan
              </span>

              {mode === "earn" ? (
                <>
                  <div className="mb-6 p-4 rounded-xl bg-[#faf6ee] border border-neutral-300">
                    <span className="text-xs text-neutral-600 block mb-1">
                      Robux Bersih Diterima (70%)
                    </span>
                    <div className="flex items-baseline justify-between">
                      <span className="text-3xl font-black text-[#0369a1]">
                        R$ {formatNumber(userEarns)}
                      </span>
                      <button
                        onClick={() => handleCopy(userEarns.toString())}
                        className="p-2 rounded-lg bg-[#e8e2d4] hover:bg-[#d8d0bd] text-neutral-700 hover:text-neutral-950 transition-colors"
                        title="Salin Angka"
                      >
                        {copied ? (
                          <Check className="w-4 h-4 text-emerald-700" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3 font-mono text-xs text-neutral-700">
                    <div className="flex justify-between py-2 border-b border-neutral-300">
                      <span className="text-neutral-600 flex items-center gap-1.5">
                        <Coins className="w-3.5 h-3.5 text-neutral-500" /> Harga Kotor:
                      </span>
                      <span className="font-bold text-neutral-950">R$ {formatNumber(numAmount)}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-neutral-300">
                      <span className="text-neutral-600 flex items-center gap-1.5">
                        <Percent className="w-3.5 h-3.5 text-[#0369a1]" /> Pajak Roblox (30%):
                      </span>
                      <span className="font-bold text-[#0369a1]">- R$ {formatNumber(taxAmount)}</span>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="mb-6 p-4 rounded-xl bg-[#faf6ee] border border-neutral-300">
                    <span className="text-xs text-neutral-600 block mb-1">
                      Harga Jual Minimal (R$)
                    </span>
                    <div className="flex items-baseline justify-between">
                      <span className="text-3xl font-black text-[#0369a1]">
                        R$ {formatNumber(requiredPrice)}
                      </span>
                      <button
                        onClick={() => handleCopy(requiredPrice.toString())}
                        className="p-2 rounded-lg bg-[#e8e2d4] hover:bg-[#d8d0bd] text-neutral-700 hover:text-neutral-950 transition-colors"
                        title="Salin Angka"
                      >
                        {copied ? (
                          <Check className="w-4 h-4 text-emerald-700" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3 font-mono text-xs text-neutral-700">
                    <div className="flex justify-between py-2 border-b border-neutral-300">
                      <span className="text-neutral-600 flex items-center gap-1.5">
                        <Coins className="w-3.5 h-3.5 text-[#0369a1]" /> Target Bersih:
                      </span>
                      <span className="font-bold text-neutral-950">R$ {formatNumber(numAmount)}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-neutral-300">
                      <span className="text-neutral-600 flex items-center gap-1.5">
                        <Percent className="w-3.5 h-3.5 text-[#0369a1]" /> Estimasi Pajak:
                      </span>
                      <span className="font-bold text-[#0369a1]">+ R$ {formatNumber(taxAmount)}</span>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Information Footnote */}
            <div className="mt-6 p-3 rounded-xl bg-[#f3eee3]/60 border border-neutral-300/80 flex items-start gap-2 text-[11px] text-neutral-600 leading-relaxed">
              <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <span>
                Roblox memotong 30% dari setiap transaksi. Hasil dibulatkan ke bawah (*floor*) sesuai sistem pembayaran resmi Roblox.
              </span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

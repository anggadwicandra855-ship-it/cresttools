"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Key,
  User,
  Users,
  Save,
  Check,
  ShieldCheck,
  Trash2,
  Eye,
  EyeOff,
  Info,
  ExternalLink,
  AlertTriangle,
} from "lucide-react";
import {
  clearRobloxCredentials,
  loadRobloxCredentials,
  saveRobloxCredentials,
} from "@/lib/robloxCredentials";

export default function SettingsPage() {
  const [apiKey, setApiKey] = useState("");
  const [creatorType, setCreatorType] = useState<"User" | "Group">("User");
  const [creatorId, setCreatorId] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const saved = loadRobloxCredentials();
    if (saved) {
      setApiKey(saved.apiKey);
      setCreatorType(saved.creatorType);
      setCreatorId(saved.creatorId);
    }
  }, []);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const id = creatorId.trim();

    if (!/^\d+$/.test(id)) {
      setError("ID harus berupa angka saja (bukan username).");
      return;
    }
    setError(null);

    saveRobloxCredentials({ apiKey: apiKey.trim(), creatorType, creatorId: id });
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2500);
  };

  const handleClear = () => {
    if (confirm("Yakin mau hapus credential Roblox dari browser ini?")) {
      clearRobloxCredentials();
      setApiKey("");
      setCreatorType("User");
      setCreatorId("");
      setError(null);
    }
  };

  return (
    <div className="flex-1 bg-[#faf6ee] text-neutral-900 selection:bg-[#38bdf8] selection:text-neutral-950">
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Link
          href="/tools"
          className="inline-flex items-center gap-2 text-xs font-mono text-neutral-600 hover:text-[#0369a1] transition-colors mb-8 group"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          Kembali ke Katalog Tools
        </Link>

        <div className="flex items-center gap-4 mb-8">
          <div className="p-3.5 rounded-2xl bg-white border border-neutral-300">
            <Key className="w-8 h-8 text-[#0369a1]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0369a1]">Pengaturan API Roblox</h1>
              <span className="px-2.5 py-0.5 text-[10px] font-bold font-mono text-amber-700 bg-amber-500/10 border border-amber-500/20 rounded-md">
                BETA
              </span>
            </div>
            <p className="text-xs sm:text-sm text-neutral-600 mt-1">
              Isi Open Cloud API Key untuk auto-upload ke Roblox Creator Dashboard. Demi keamanan, key hanya disimpan selama tab ini terbuka.
            </p>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-6">
          <div className="crest-panel p-6 space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-300">
              <span className="text-xs font-mono uppercase tracking-widest text-neutral-600 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700" /> Hanya selama tab ini terbuka
              </span>
              <span className="text-[11px] font-mono text-neutral-500">sessionStorage</span>
            </div>

            {/* Tipe kreator */}
            <div>
              <label className="block text-xs font-bold text-neutral-700 mb-2">Tipe Kreator Target</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setCreatorType("User")}
                  className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                    creatorType === "User"
                      ? "bg-[#38bdf8]/10 border-[#0284c7] text-[#0369a1] shadow-lg shadow-[#0ea5e9]/10"
                      : "bg-[#f3eee3]/60 border-neutral-300 text-neutral-600 hover:border-neutral-400"
                  }`}
                >
                  <User className="w-4 h-4" /> Akun Pribadi (User)
                </button>
                <button
                  type="button"
                  onClick={() => setCreatorType("Group")}
                  className={`p-3.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                    creatorType === "Group"
                      ? "bg-[#38bdf8]/10 border-[#0284c7] text-[#0369a1] shadow-lg shadow-[#f97316]/10"
                      : "bg-[#f3eee3]/60 border-neutral-300 text-neutral-600 hover:border-neutral-400"
                  }`}
                >
                  <Users className="w-4 h-4" /> Komunitas / Group
                </button>
              </div>
            </div>

            {/* Creator ID */}
            <div>
              <label htmlFor="creator-id" className="block text-xs font-bold text-neutral-700 mb-1">
                {creatorType === "User" ? "User ID Roblox" : "Group ID Roblox"}
              </label>
              <input
                id="creator-id"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={creatorId}
                onChange={(e) => setCreatorId(e.target.value)}
                placeholder={creatorType === "User" ? "Contoh: 123456789 (User ID)" : "Contoh: 987654321 (Group ID)"}
                className="w-full px-4 py-3 rounded-xl bg-[#f3eee3] border border-neutral-300 text-xs text-neutral-950 placeholder:text-neutral-500 focus:outline-none focus:border-[#0284c7] transition-colors font-mono"
                required
              />
              {error && <p className="mt-2 text-[11px] text-red-700">{error}</p>}
            </div>

            {/* API key */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="api-key" className="block text-xs font-bold text-neutral-700">
                  Roblox Open Cloud API Key
                </label>
                <a
                  href="https://create.roblox.com/dashboard/credentials"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-mono text-[#0369a1] hover:underline flex items-center gap-1"
                >
                  Ambil API Key di Creator Dashboard <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <div className="relative">
                <input
                  id="api-key"
                  type={showApiKey ? "text" : "password"}
                  autoComplete="off"
                  spellCheck={false}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Tempel API key kamu di sini"
                  className="w-full px-4 py-3 pr-12 rounded-xl bg-[#f3eee3] border border-neutral-300 text-xs text-neutral-950 placeholder:text-neutral-500 focus:outline-none focus:border-[#0284c7] transition-colors font-mono"
                  required
                />
                <button
                  type="button"
                  aria-label={showApiKey ? "Sembunyikan API key" : "Tampilkan API key"}
                  onClick={() => setShowApiKey(!showApiKey)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-700 p-1"
                >
                  {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Syarat */}
            <div className="p-4 rounded-xl bg-[#f3eee3]/80 border border-neutral-300 space-y-2">
              <p className="text-xs font-bold text-neutral-700 flex items-center gap-1.5">
                <Info className="w-4 h-4 text-[#0369a1]" /> Syarat API Key Roblox:
              </p>
              <ul className="text-[11px] text-neutral-600 space-y-1 list-disc list-inside font-mono">
                <li>
                  Izin API: tambahkan <span className="text-emerald-700">Assets API</span> dengan akses{" "}
                  <span className="text-emerald-700">Read dan Write</span> (Read dipakai buat cek hasil upload).
                </li>
                <li>
                  IP Restriction: <span className="text-amber-700">0.0.0.0/0</span> supaya bisa dipakai dari HP/Vercel.
                  Karena itu, set tanggal kedaluwarsa key dan ganti kalau merasa bocor.
                </li>
              </ul>
            </div>

            <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-200 leading-relaxed">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>
                API key disimpan di browser ini dan dikirim lewat server CrestTools hanya saat upload, lalu diteruskan
                ke Roblox (tidak disimpan di server). Metode ini bersifat sementara dan akan diganti login Roblox
                (OAuth). Jangan dipakai di perangkat bersama.
              </span>
            </div>
          </div>

          {/* Tombol */}
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={handleClear}
              className="px-4 py-3 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-700 text-xs font-bold flex items-center gap-2 transition-all"
            >
              <Trash2 className="w-4 h-4" /> Hapus Credentials
            </button>

            <button
              type="submit"
              className="px-6 py-3 rounded-xl bg-[#38bdf8] border-2 border-[#171717] shadow-[4px_4px_0_#171717] hover:opacity-90 text-neutral-950 text-xs font-bold flex items-center gap-2 shadow-lg transition-all active:scale-95"
            >
              {isSaved ? (
                <>
                  <Check className="w-4 h-4 text-emerald-700" /> Tersimpan!
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" /> Simpan Pengaturan
                </>
              )}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}

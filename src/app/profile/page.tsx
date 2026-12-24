"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { User, Mail, Shield, Key, LogOut, Sparkles } from "lucide-react";

export default function ProfilePage() {
    const router = useRouter();
    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchUser = async () => {
            const { data } = await supabase.auth.getUser();
            if (!data.user) {
                router.push("/login");
            } else {
                setUser(data.user);
            }
            setLoading(false);
        };

        fetchUser();
    }, [router]);

    const handleLogout = async () => {
        await supabase.auth.signOut();
        router.push("/login");
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-[#faf6ee]">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-sky-500 border-t-transparent" />
            </div>
        );
    }

    if (!user) return null;

    const metadata = user.user_metadata || {};
    const provider = user.app_metadata?.provider || "OAuth";

    return (
        <main className="min-h-screen bg-[#faf6ee] pt-10 pb-16 px-4 sm:px-6">
            <div className="max-w-3xl mx-auto space-y-6">
                {/* Header Profile Card */}
                <div className="crest-panel relative overflow-hidden p-6 sm:p-8">

                    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 relative z-10">
                        {/* Avatar */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={metadata.avatar_url || "https://api.dicebear.com/7.x/avataaars/svg?seed=fallback"}
                            alt="Profile Avatar"
                            className="h-24 w-24 rounded-full border-2 border-sky-500/40 object-cover shadow-lg shadow-sky-500/10"
                        />

                        {/* Info User */}
                        <div className="flex-1 text-center sm:text-left space-y-2">
                            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                                <h1 className="text-2xl font-bold text-neutral-950 font-sans">
                                    {metadata.full_name || "Developer"}
                                </h1>
                                <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 border border-sky-500/30 px-3 py-0.5 text-xs font-mono font-bold text-[#0369a1]">
                                    <Sparkles className="h-3 w-3" /> FREE TIER
                                </span>
                            </div>
                            <p className="text-neutral-600 text-sm flex items-center justify-center sm:justify-start gap-2">
                                <Mail className="h-4 w-4 text-neutral-500" /> {user.email}
                            </p>
                            <p className="text-xs text-neutral-500 font-mono">
                                Provider Login: <span className="text-neutral-700 capitalize">{provider}</span>
                            </p>
                        </div>

                        {/* Tombol Logout */}
                        <button
                            onClick={handleLogout}
                            className="flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-500/20 hover:border-red-500/40"
                        >
                            <LogOut className="h-4 w-4" /> Keluar
                        </button>
                    </div>
                </div>

                {/* Grid Stats & Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="crest-panel p-5 space-y-3">
                        <div className="flex items-center gap-2 text-neutral-700 font-semibold text-sm">
                            <Shield className="h-4 w-4 text-[#0369a1]" /> Status Akun
                        </div>
                        <div className="space-y-1">
                            <p className="text-xs text-neutral-600">Akses Platform</p>
                            <p className="text-sm font-bold text-emerald-700 font-mono">AKTIF & TERVERIFIKASI</p>
                        </div>
                        <div className="space-y-1 pt-2 border-t border-neutral-300">
                            <p className="text-xs text-neutral-600">ID Pengguna</p>
                            <p className="text-[11px] font-mono text-neutral-600 truncate">{user.id}</p>
                        </div>
                    </div>

                    <div className="crest-panel p-5 space-y-3">
                        <div className="flex items-center gap-2 text-neutral-700 font-semibold text-sm">
                            <Key className="h-4 w-4 text-[#0369a1]" /> Kuota AI & API Tools
                        </div>
                        <div className="space-y-1">
                            <p className="text-xs text-neutral-600">Penggunaan Token Harian</p>
                            <p className="text-sm font-bold text-neutral-950 font-mono">0 / 500 Token</p>
                        </div>
                        <div className="w-full bg-[#e8e2d4] rounded-full h-1.5 overflow-hidden">
                            <div className="bg-sky-500 h-full w-[0%]" />
                        </div>
                    </div>
                </div>

            </div>
        </main>
    );
}
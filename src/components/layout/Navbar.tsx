"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, Menu, X, ArrowRight, LogOut, User as UserIcon, Settings } from "lucide-react";
import Logo from "@/components/brand/Logo";
import { LIVE_TOOLS } from "@/lib/tools";
import { supabase } from "@/lib/supabase";

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const headerRef = useRef<HTMLElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const anchorY = useRef(0);

  // States untuk Menu
  const [toolsPath, setToolsPath] = useState<string | null>(null);
  const [mobilePath, setMobilePath] = useState<string | null>(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  
  const toolsOpen = toolsPath === pathname;
  const mobileOpen = mobilePath === pathname;

  // States untuk User Session
  const [user, setUser] = useState<any>(null);
  const [loadingUser, setLoadingUser] = useState(true);

  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);

  // ---------- Cek Sesi User (Supabase) ----------
  useEffect(() => {
    const getUser = async () => {
      const { data } = await supabase.auth.getUser();
      setUser(data.user);
      setLoadingUser(false);
    };
    getUser();

    // Listener kalau ada perubahan login/logout
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setUserMenuOpen(false);
    setUser(null);
    router.push("/login");
  };

  // ---------- Scroll Logic ----------
  useEffect(() => {
    anchorY.current = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 12);
      if (y <= 80) {
        setHidden(false);
        anchorY.current = y;
        return;
      }
      const diff = y - anchorY.current;
      if (Math.abs(diff) > 10) {
        setHidden(diff > 0);
        anchorY.current = y;
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // ---------- Tutup menu: tekan Escape atau klik di luar ----------
  useEffect(() => {
    const closeAll = () => {
      setToolsPath(null);
      setMobilePath(null);
      setUserMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAll();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) closeAll();
    };

    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, []);

  const openTools = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setToolsPath(pathname);
  };
  const scheduleCloseTools = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setToolsPath(null), 140);
  };

  const homeActive = pathname === "/";
  const toolsActive = pathname.startsWith("/tools");

  // Jangan ngumpet kalau ada menu yang lagi kebuka
  const hide = hidden && !toolsOpen && !mobileOpen && !userMenuOpen;

  const navLink = (active: boolean) =>
    `rounded-lg px-3 py-2 text-[13px] font-bold transition-colors ${
      active
        ? "bg-[#38bdf8] text-[#171717]"
        : "text-[#faf6ee] hover:bg-white/10"
    }`;

  return (
    <header
      ref={headerRef}
      className={`sticky top-3 z-50 mx-auto w-full max-w-6xl px-3 transition-transform duration-300 sm:px-6 ${
        hide ? "-translate-y-[140%]" : "translate-y-0"
      }`}
    >
      <nav
        aria-label="Navigasi utama"
        className={`relative flex items-center justify-between rounded-2xl border-2 border-[#171717] bg-[#171717] px-3 py-2 ${
          scrolled ? "shadow-[6px_6px_0_rgba(23,23,23,0.35)]" : "shadow-[6px_6px_0_rgba(23,23,23,0.18)]"
        }`}
      >
        {/* ---------- Brand ---------- */}
        <Link
          href="/"
          aria-label="CrestTools — Beranda"
          className="flex items-center rounded-lg py-1 pl-1 pr-2"
        >
          <Logo variant="full" priority />
        </Link>

        {/* ---------- Menu desktop ---------- */}
        <div className="hidden items-center gap-1 md:flex">
          <Link href="/" className={navLink(homeActive)} aria-current={homeActive ? "page" : undefined}>
            Beranda
          </Link>

          {/* Tools */}
          <div className="relative" onMouseEnter={openTools} onMouseLeave={scheduleCloseTools}>
            <button
              type="button"
              aria-expanded={toolsOpen}
              aria-haspopup="true"
              onClick={(e) => setToolsPath(toolsOpen && e.detail === 0 ? null : pathname)}
              className={`flex items-center gap-1 ${navLink(toolsActive || toolsOpen)}`}
            >
              Tools
              <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${toolsOpen ? "rotate-180" : ""}`} aria-hidden />
            </button>

            {toolsOpen && (
              <div className="nav-pop absolute left-1/2 top-full z-50 w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2 pt-3">
                <div className="crest-panel p-3">
                  <div className="grid grid-cols-2 gap-1">
                    {LIVE_TOOLS.map((tool, i) => {
                      const Icon = tool.icon;
                      const active = pathname.startsWith(tool.href);
                      return (
                        <Link
                          key={tool.id}
                          href={tool.href}
                          onClick={() => setToolsPath(null)}
                          className={`group flex items-start gap-3 rounded-xl border-2 p-3 transition-colors ${
                            active
                              ? "border-[#171717] bg-[#e0f2fe]"
                              : "border-transparent hover:border-[#171717] hover:bg-[#faf6ee]"
                          }`}
                        >
                          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#171717] bg-[#38bdf8]">
                            <Icon className="h-4 w-4 text-[#171717]" aria-hidden />
                          </span>
                          <span className="min-w-0">
                            <span className="crest-tag block text-neutral-500">
                              CREST-{String(i + 1).padStart(2, "0")}
                            </span>
                            <span className="block text-[13px] font-extrabold text-[#0369a1]">
                              {tool.title}
                            </span>
                            <span className="block truncate text-[11px] text-neutral-600">{tool.short}</span>
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                  <Link
                    href="/tools"
                    onClick={() => setToolsPath(null)}
                    className="mt-2 flex items-center justify-between rounded-xl border-2 border-[#171717] bg-[#171717] px-4 py-2.5 text-xs font-bold text-[#faf6ee] transition-colors hover:bg-[#262626]"
                  >
                    Lihat semua tools
                    <ArrowRight className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ---------- Kanan (Auth & Mobile Toggle) ---------- */}
        <div className="flex items-center gap-2">
          {!loadingUser &&
            (user ? (
              <div className="relative hidden md:block">
                <button
                  type="button"
                  aria-expanded={userMenuOpen}
                  aria-haspopup="true"
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  className="flex items-center gap-2 rounded-xl border-2 border-[#faf6ee]/25 p-1 pr-3 transition-colors hover:bg-white/10"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={user.user_metadata?.avatar_url || "https://api.dicebear.com/7.x/avataaars/svg?seed=fallback"}
                    alt=""
                    className="h-7 w-7 rounded-lg bg-[#262626] object-cover"
                  />
                  <span className="font-mono text-[11px] font-bold text-[#faf6ee]">
                    {user.user_metadata?.full_name?.split(" ")[0] || "Dev"}
                  </span>
                  <ChevronDown className="h-3 w-3 text-neutral-400" aria-hidden />
                </button>

                {userMenuOpen && (
                  <div className="crest-panel nav-pop absolute right-0 top-full mt-3 w-60 p-2">
                    <div className="mb-2 border-b-2 border-dashed border-neutral-300 px-3 py-3">
                      <p className="truncate text-[13px] font-extrabold text-[#171717]">
                        {user.user_metadata?.full_name || "Developer"}
                      </p>
                      <p className="truncate text-[11px] text-neutral-600">{user.email}</p>
                      <span className="crest-chip mt-3 bg-[#e0f2fe]">Free Tier</span>
                    </div>
                    <Link href="/profile" onClick={() => setUserMenuOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-neutral-700 hover:bg-[#faf6ee] hover:text-[#171717]">
                      <UserIcon className="h-4 w-4 text-[#0369a1]" aria-hidden /> Profil Saya
                    </Link>
                    <Link href="/settings" onClick={() => setUserMenuOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-neutral-700 hover:bg-[#faf6ee] hover:text-[#171717]">
                      <Settings className="h-4 w-4 text-neutral-500" aria-hidden /> Pengaturan
                    </Link>
                    <div className="my-1 border-t-2 border-dashed border-neutral-300" />
                    <button type="button" onClick={handleLogout} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-red-700 transition-colors hover:bg-red-50">
                      <LogOut className="h-4 w-4" aria-hidden /> Keluar
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href="/login"
                className="hidden items-center gap-2 rounded-xl border-2 border-[#171717] bg-[#38bdf8] px-4 py-2 text-xs font-extrabold text-[#171717] shadow-[3px_3px_0_rgba(250,246,238,0.9)] transition-transform hover:-translate-y-px md:flex"
              >
                Masuk
              </Link>
            ))}

          <button
            type="button"
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? "Tutup menu" : "Buka menu"}
            onClick={() => setMobilePath(mobileOpen ? null : pathname)}
            className="rounded-xl border-2 border-[#faf6ee]/25 p-2 text-[#faf6ee] transition-colors hover:bg-white/10 md:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" aria-hidden /> : <Menu className="h-4 w-4" aria-hidden />}
          </button>
        </div>
      </nav>

      {/* ---------- Drawer mobile ---------- */}
      {mobileOpen && (
        <div className="crest-panel nav-pop mt-3 max-h-[80vh] overflow-y-auto p-3 md:hidden">
          {user && (
            <div className="mb-2 flex items-center gap-3 rounded-xl border-2 border-[#171717] bg-[#faf6ee] p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={user.user_metadata?.avatar_url || "https://api.dicebear.com/7.x/avataaars/svg?seed=fallback"}
                alt=""
                className="h-10 w-10 rounded-lg object-cover"
              />
              <div className="min-w-0">
                <p className="truncate text-[13px] font-extrabold text-[#171717]">
                  {user.user_metadata?.full_name}
                </p>
                <span className="crest-chip mt-1 bg-[#e0f2fe]">Free Tier</span>
              </div>
            </div>
          )}

          <Link
            href="/"
            onClick={() => setMobilePath(null)}
            aria-current={homeActive ? "page" : undefined}
            className={`block rounded-xl px-4 py-3 text-[13px] font-extrabold ${
              homeActive ? "bg-[#38bdf8] text-[#171717]" : "text-neutral-700 hover:bg-[#faf6ee]"
            }`}
          >
            Beranda
          </Link>

          <p className="crest-tag px-4 pb-1 pt-4 text-neutral-500">Tools</p>
          {LIVE_TOOLS.map((tool) => {
            const Icon = tool.icon;
            const active = pathname.startsWith(tool.href);
            return (
              <Link
                key={tool.id}
                href={tool.href}
                onClick={() => setMobilePath(null)}
                className={`flex items-center gap-3 rounded-xl px-4 py-2.5 text-[13px] font-bold ${
                  active ? "bg-[#e0f2fe] text-[#0369a1]" : "text-neutral-700 hover:bg-[#faf6ee]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0 text-[#0369a1]" aria-hidden />
                {tool.title}
              </Link>
            );
          })}

          <Link
            href="/tools"
            onClick={() => setMobilePath(null)}
            className="mt-2 flex items-center justify-between rounded-xl border-2 border-[#171717] bg-[#171717] px-4 py-3 text-xs font-bold text-[#faf6ee]"
          >
            Lihat semua tools
            <ArrowRight className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden />
          </Link>

          <div className="my-2 border-t-2 border-dashed border-neutral-300" />

          {user ? (
            <>
              <Link href="/profile" onClick={() => setMobilePath(null)} className="flex items-center gap-3 rounded-xl px-4 py-3 text-[13px] font-bold text-neutral-700 hover:bg-[#faf6ee]">
                <UserIcon className="h-4 w-4 text-[#0369a1]" aria-hidden /> Profil Saya
              </Link>
              <Link href="/settings" onClick={() => setMobilePath(null)} className="flex items-center gap-3 rounded-xl px-4 py-3 text-[13px] font-bold text-neutral-700 hover:bg-[#faf6ee]">
                <Settings className="h-4 w-4 text-neutral-500" aria-hidden /> Pengaturan
              </Link>
              <button type="button" onClick={handleLogout} className="mt-1 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-[13px] font-bold text-red-700 hover:bg-red-50">
                <LogOut className="h-4 w-4" aria-hidden /> Keluar
              </button>
            </>
          ) : (
            <Link
              href="/login"
              onClick={() => setMobilePath(null)}
              className="crest-btn crest-btn-primary mt-2 flex px-4 py-3 text-center text-xs"
            >
              Masuk
            </Link>
          )}
        </div>
      )}
    </header>
  );
}

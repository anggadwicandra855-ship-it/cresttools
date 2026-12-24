import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";

/**
 * Hanya izinkan redirect ke path internal.
 * Menolak URL absolut, protocol-relative URL (//evil.example),
 * backslash trick, dan karakter kontrol.
 */
function safeNextPath(value: string | null): string {
  if (!value) return "/profile";
  if (!value.startsWith("/") || value.startsWith("//")) return "/profile";
  if (value.includes("\\") || /[\u0000-\u001f\u007f]/.test(value)) {
    return "/profile";
  }
  return value;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  // Provider (Google/Discord via Supabase) bisa mengembalikan error di query,
  // mis. user membatalkan consent. Jangan teruskan error_description ke user
  // atau log; cukup arahkan ke login dengan pesan generik.
  if (searchParams.get("error")) {
    return NextResponse.redirect(`${origin}/login?error=auth-failed`);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (code && supabaseUrl && supabaseAnonKey) {
    const cookieStore = await cookies();
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Middleware handles session refresh.
          }
        },
      },
    });

    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth-failed`);
}

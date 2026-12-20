import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

// Polling Roblox bisa makan waktu, kasih ruang napas (berlaku di hosting yang support).
export const maxDuration = 60;

const ASSETS_URL = "https://apis.roblox.com/assets/v1/assets";
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per sisi skybox
const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_UPLOADS = 18; // 6 sisi + ruang retry, per user per 10 menit

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type AssetKind = "Image" | "Decal";

// Best-effort rate limit per instance serverless. Untuk batas yang konsisten
// antar-instance, pindahkan ke Upstash/Redis atau Supabase di fase berikutnya.
const uploadAttempts = new Map<string, number[]>();

function isRateLimited(userId: string): boolean {
  const now = Date.now();
  const recent = (uploadAttempts.get(userId) ?? []).filter(
    (at) => now - at < RATE_LIMIT_WINDOW_MS,
  );
  if (recent.length >= RATE_LIMIT_MAX_UPLOADS) {
    uploadAttempts.set(userId, recent);
    return true;
  }
  recent.push(now);
  uploadAttempts.set(userId, recent);
  return false;
}

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

async function requireUser() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) return null;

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

  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

/** Cek magic bytes supaya file tidak bisa menyamar hanya lewat Content-Type. */
async function hasValidImageSignature(file: File): Promise<boolean> {
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const isPng =
    header.length >= 8 &&
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47;
  const isJpeg =
    header.length >= 3 &&
    header[0] === 0xff &&
    header[1] === 0xd8 &&
    header[2] === 0xff;
  const isWebp =
    header.length >= 12 &&
    String.fromCharCode(...header.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...header.slice(8, 12)) === "WEBP";
  return isPng || isJpeg || isWebp;
}

const createAsset = async (
  kind: AssetKind,
  apiKey: string,
  name: string,
  creatorType: "User" | "Group",
  creatorId: string,
  file: File,
) => {
  const payload = {
    assetType: kind,
    displayName: name || "CrestSkybox_Face",
    description: "Uploaded automatically via CrestTools",
    creationContext: {
      creator: {
        [creatorType === "Group" ? "groupId" : "userId"]: creatorId,
      },
    },
  };

  // FormData dibuat ulang tiap percobaan.
  const form = new FormData();
  form.append("request", JSON.stringify(payload));
  form.append("fileContent", file, file.name);

  const res = await fetch(ASSETS_URL, {
    method: "POST",
    headers: { "x-api-key": apiKey },
    body: form,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
};

// Cek status operation sampai selesai (max ±50 detik).
const pollOperation = async (path: string, apiKey: string) => {
  if (!/^operations\/[A-Za-z0-9._-]+$/.test(path)) return null;
  const url = `https://apis.roblox.com/assets/v1/${path}`;
  for (let i = 0; i < 40; i++) {
    await sleep(Math.min(500 + i * 150, 1500));
    const r = await fetch(url, {
      method: "GET",
      headers: { "x-api-key": apiKey },
      cache: "no-store",
    });

    if (r.status === 401 || r.status === 403) {
      return {
        error: {
          message:
            "API key ditolak saat cek status upload. Pastikan key punya izin asset:read DAN asset:write.",
        },
      };
    }
    if (!r.ok) continue;

    const d = await r.json().catch(() => null);
    if (d?.done) return d;
  }
  return null;
};

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    if (!user) {
      return jsonError(
        "Login dulu ya, Bree. Auto-upload Roblox sekarang wajib login supaya endpoint ini tidak disalahgunakan.",
        401,
      );
    }

    if (isRateLimited(user.id)) {
      return jsonError(
        "Terlalu banyak percobaan upload. Tunggu beberapa menit lalu coba lagi ya, Bree.",
        429,
      );
    }

    const formData = await req.formData();
    const apiKeyValue = formData.get("apiKey");
    const creatorTypeValue = formData.get("creatorType");
    const creatorIdValue = formData.get("creatorId");
    const nameValue = formData.get("name");
    const fileValue = formData.get("file");

    const apiKey = typeof apiKeyValue === "string" ? apiKeyValue.trim() : "";
    const creatorType =
      creatorTypeValue === "Group" ? "Group" : creatorTypeValue === "User" ? "User" : null;
    const creatorId =
      typeof creatorIdValue === "string" ? creatorIdValue.trim() : "";
    const name = (typeof nameValue === "string" ? nameValue : "")
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim()
      .slice(0, 80);
    const file = fileValue instanceof File ? fileValue : null;

    if (!apiKey || !creatorType || !creatorId || !file) {
      return jsonError("API Key, tipe kreator, Creator ID, dan file wajib diisi, Bree.", 400);
    }
    if (apiKey.length < 20 || apiKey.length > 512 || /\s/.test(apiKey)) {
      return jsonError("Format API Key Roblox tidak valid.", 400);
    }
    if (!/^\d{1,20}$/.test(creatorId)) {
      return jsonError("Creator ID harus berupa angka saja.", 400);
    }
    if (file.size === 0 || file.size > MAX_FILE_BYTES) {
      return jsonError("Ukuran file harus antara 1 byte dan 10 MB.", 413);
    }
    if (!ALLOWED_IMAGE_TYPES.has(file.type) || !(await hasValidImageSignature(file))) {
      return jsonError("File harus berupa gambar PNG, JPG, atau WebP yang valid.", 415);
    }

    // 1. Coba upload sebagai "Image" (ID langsung bisa dipakai Sky).
    //    Kalau Roblox menolak tipenya (400), fallback ke "Decal".
    let usedType: AssetKind = "Image";
    let { res, data } = await createAsset("Image", apiKey, name, creatorType, creatorId, file);

    if (!res.ok && res.status === 400) {
      usedType = "Decal";
      ({ res, data } = await createAsset("Decal", apiKey, name, creatorType, creatorId, file));
    }

    if (!res.ok) {
      const status = res.status >= 400 && res.status < 500 ? res.status : 502;
      return jsonError(
        typeof data?.message === "string" && data.message.length <= 300
          ? data.message
          : "Roblox menolak upload. Cek API key, izin, dan Creator ID kamu.",
        status,
      );
    }

    // 2. Ambil hasil operation (langsung selesai, atau polling).
    let op = data;
    const needsPolling = !(op?.done && op?.response);
    if (needsPolling && typeof op?.path === "string" && op.path.startsWith("operations/")) {
      op = await pollOperation(op.path, apiKey);
      if (!op) {
        return jsonError(
          "Roblox masih memproses asset ini (timeout cek status). Asset mungkin sudah ter-upload, cek di Creator Hub lalu coba lagi.",
          504,
        );
      }
    }

    if (op?.error) {
      return jsonError(
        typeof op.error.message === "string" && op.error.message.length <= 300
          ? op.error.message
          : "Roblox gagal memproses asset.",
        422,
      );
    }

    const resp = op?.response ?? data?.response ?? data;
    const finalAssetId = resp?.assetId || resp?.path?.split("/").pop();

    if (!finalAssetId) {
      return jsonError("Upload selesai tapi Asset ID tidak ditemukan di respons Roblox.", 502);
    }

    const moderationState: string | null =
      resp?.moderationResult?.moderationState?.replace("MODERATION_STATE_", "") ?? null;

    return NextResponse.json(
      {
        success: true,
        assetId: String(finalAssetId),
        assetType: usedType,
        moderationState,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err: unknown) {
    // Jangan bocorkan detail error internal (atau apa pun yang mirip kredensial) ke client.
    console.error(
      "[roblox/upload] gagal:",
      err instanceof Error ? err.name : "unknown error",
    );
    return jsonError("Server gagal memproses upload. Coba lagi sebentar lagi ya, Bree.", 500);
  }
}

import { NextRequest, NextResponse } from "next/server";

// Asset ID Extractor: cek tipe asset + konversi decal -> image ID lewat API
// publik Roblox. Thumbnail juga diambil dari sini karena endpoint thumbnail
// Roblox tidak mengirim header CORS, jadi browser tidak bisa fetch langsung.
//
// Alur per ID:
// 1. economy.roblox.com/v2/assets/{id}/details  -> nama + AssetTypeId
//    (404 = nggak ketemu / private / kena moderasi; tiga itu memang tidak
//    bisa dibedakan dari API publik, jadi statusnya digabung jujur).
// 2. Kalau tipe 13 (Decal): apis.roblox.com/toolbox-service/v1/items/details
//    -> textureId, yaitu image ID di dalam decal. Endpoint ini hanya
//    mengembalikan asset yang terdaftar di toolbox/Creator Store, jadi decal
//    yang tidak terdaftar akan berstatus error dengan pesan apa adanya.
// 3. thumbnails.roblox.com/v1/assets -> URL thumbnail (best-effort).

const MAX_IDS = 10;
const ID_PATTERN = /^\d{1,18}$/;
const UPSTREAM_TIMEOUT_MS = 6000;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 30; // per IP per 10 menit, maks 10 ID/request

const ASSET_TYPE_NAMES: Record<number, string> = {
  1: "Image",
  2: "T-Shirt",
  3: "Audio",
  4: "Mesh",
  5: "Lua",
  8: "Hat",
  9: "Place",
  10: "Model",
  11: "Shirt",
  12: "Pants",
  13: "Decal",
  17: "Head",
  18: "Face",
  19: "Gear",
  21: "Badge",
  24: "Animation",
  27: "Torso",
  28: "Right Arm",
  29: "Left Arm",
  30: "Left Leg",
  31: "Right Leg",
  32: "Package",
  34: "Game Pass",
  38: "Plugin",
  40: "Mesh Part",
  41: "Hair Accessory",
  42: "Face Accessory",
  43: "Neck Accessory",
  44: "Shoulder Accessory",
  45: "Front Accessory",
  46: "Back Accessory",
  47: "Waist Accessory",
  48: "Climb Animation",
  49: "Death Animation",
  50: "Fall Animation",
  51: "Idle Animation",
  52: "Jump Animation",
  53: "Run Animation",
  54: "Swim Animation",
  55: "Walk Animation",
  56: "Pose Animation",
  61: "Emote Animation",
  62: "Video",
  64: "T-Shirt Accessory",
  65: "Shirt Accessory",
  66: "Pants Accessory",
  67: "Jacket Accessory",
  68: "Sweater Accessory",
  69: "Shorts Accessory",
  70: "Left Shoe Accessory",
  71: "Right Shoe Accessory",
  72: "Dress Skirt Accessory",
  76: "Eyebrow Accessory",
  77: "Eyelash Accessory",
  78: "Mood Animation",
  79: "Dynamic Head",
};

export type DecalImageStatus =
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
  /** Image ID hasil konversi (hanya status converted). */
  imageId: string | null;
  /** ID yang siap dipakai sebagai rbxassetid:// (null kalau tidak ada). */
  usableId: string | null;
  thumbnailUrl: string | null;
  message: string | null;
}

// Best-effort rate limit per instance serverless, pola sama dengan upload
// route. Untuk batas konsisten antar-instance, pindah ke Redis/Supabase.
const requestAttempts = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  if (requestAttempts.size > 1000) {
    for (const [key, attempts] of requestAttempts) {
      if (attempts.every((at) => now - at >= RATE_LIMIT_WINDOW_MS)) {
        requestAttempts.delete(key);
      }
    }
  }
  const recent = (requestAttempts.get(ip) ?? []).filter(
    (at) => now - at < RATE_LIMIT_WINDOW_MS,
  );
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    requestAttempts.set(ip, recent);
    return true;
  }
  recent.push(now);
  requestAttempts.set(ip, recent);
  return false;
}

function clientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim() || "unknown";
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

async function fetchUpstream(url: string): Promise<Response> {
  return fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "CrestTools/1.0 (+https://cresttools.vercel.app)",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
}

async function fetchThumbnail(id: string): Promise<string | null> {
  try {
    const res = await fetchUpstream(
      `https://thumbnails.roblox.com/v1/assets?assetIds=${id}&size=420x420&format=Png&isCircular=false`,
    );
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as {
      data?: { state?: string; imageUrl?: string }[];
    } | null;
    const entry = data?.data?.[0];
    const url = entry?.state === "Completed" ? entry.imageUrl : null;
    if (!url) return null;
    // Hanya terima URL CDN Roblox, jangan teruskan URL sembarangan.
    const parsed = new URL(url);
    return parsed.protocol === "https:" &&
      (parsed.hostname === "rbxcdn.com" || parsed.hostname.endsWith(".rbxcdn.com"))
      ? url
      : null;
  } catch {
    return null;
  }
}

/**
 * Ambil textureId dari respons toolbox sebagai string digit mentah.
 * Sengaja tidak lewat JSON.parse untuk angka ini: ID Roblox bisa melebihi
 * Number.MAX_SAFE_INTEGER dan presisinya hilang kalau jadi number JS.
 */
async function fetchDecalTextureId(id: string): Promise<string | null> {
  const res = await fetchUpstream(
    `https://apis.roblox.com/toolbox-service/v1/items/details?assetIds=${id}`,
  );
  if (!res.ok) return null;
  const text = await res.text();
  const assetIdMatch = text.match(/"asset"\s*:\s*\{\s*"id"\s*:\s*(\d+)/);
  if (!assetIdMatch || assetIdMatch[1] !== id) return null;
  const textureMatch = text.match(/"textureId"\s*:\s*(\d+)/);
  if (!textureMatch) return null;
  const textureId = textureMatch[1].replace(/^0+/, "");
  return textureId.length > 0 ? textureId : null;
}

async function resolveAsset(id: string): Promise<AssetResult> {
  const base: AssetResult = {
    id,
    status: "error",
    name: null,
    assetTypeId: null,
    assetTypeName: null,
    imageId: null,
    usableId: null,
    thumbnailUrl: null,
    message: null,
  };

  let detailsRes: Response;
  try {
    detailsRes = await fetchUpstream(
      `https://economy.roblox.com/v2/assets/${id}/details`,
    );
  } catch {
    return {
      ...base,
      message: "Gagal menghubungi Roblox (timeout/jaringan). Coba lagi ya.",
    };
  }

  if (detailsRes.status === 404) {
    return {
      ...base,
      status: "not-found",
      message:
        "Nggak ketemu. ID ini mungkin salah, private, atau kena moderasi — dari API publik Roblox tiga itu nggak bisa dibedain.",
    };
  }
  if (!detailsRes.ok) {
    return {
      ...base,
      message: "Roblox lagi nggak bisa dihubungi. Coba lagi sebentar lagi ya.",
    };
  }

  const details = (await detailsRes.json().catch(() => null)) as {
    Name?: unknown;
    AssetTypeId?: unknown;
  } | null;
  const assetTypeId =
    typeof details?.AssetTypeId === "number" ? details.AssetTypeId : null;
  const name =
    typeof details?.Name === "string" && details.Name.trim()
      ? details.Name.trim().slice(0, 120)
      : null;
  const assetTypeName =
    assetTypeId !== null
      ? (ASSET_TYPE_NAMES[assetTypeId] ?? `Tipe ${assetTypeId}`)
      : null;

  const thumbnailUrl = await fetchThumbnail(id);
  const found: AssetResult = {
    ...base,
    name,
    assetTypeId,
    assetTypeName,
    thumbnailUrl,
  };

  if (assetTypeId === 1) {
    return {
      ...found,
      status: "already-image",
      usableId: id,
      message: "Ini sudah Image, ID-nya bisa langsung dipakai.",
    };
  }

  if (assetTypeId !== 13) {
    return {
      ...found,
      status: "not-decal",
      usableId: id,
      message: assetTypeName
        ? `Ini asset tipe ${assetTypeName}, bukan Decal, jadi tidak ada image di dalamnya untuk dikonversi. ID aslinya tetap bisa dipakai sesuai tipenya.`
        : "Ini bukan Decal, jadi tidak ada image di dalamnya untuk dikonversi.",
    };
  }

  // Decal: ambil image ID di dalamnya.
  let textureId: string | null = null;
  try {
    textureId = await fetchDecalTextureId(id);
  } catch {
    textureId = null;
  }
  if (!textureId) {
    return {
      ...found,
      status: "error",
      usableId: id,
      message:
        "Decal-nya ketemu, tapi image ID di dalamnya nggak bisa diambil dari API publik Roblox (biasanya karena decal tidak terdaftar di Creator Store atau tidak publik). ID decal di atas tetap ID aslinya, tapi ditempel ke ImageLabel kemungkinan blank.",
    };
  }

  return {
    ...found,
    status: "converted",
    imageId: textureId,
    usableId: textureId,
    message:
      "Decal berhasil dikonversi. Pakai Image ID hasil konversi ini di ImageLabel/SurfaceGui/Sky, bukan ID decal-nya.",
  };
}

export async function POST(req: NextRequest) {
  try {
    if (isRateLimited(clientIp(req))) {
      return json(
        {
          error:
            "Terlalu banyak permintaan. Tunggu beberapa menit lalu coba lagi ya, Bree.",
        },
        429,
      );
    }

    const contentLength = Number(req.headers.get("content-length") ?? 0);
    if (contentLength > 4096) {
      return json({ error: "Permintaan terlalu besar." }, 413);
    }

    const body = (await req.json().catch(() => null)) as {
      ids?: unknown;
    } | null;
    const rawIds = body?.ids;
    if (!Array.isArray(rawIds) || rawIds.length === 0 || rawIds.length > MAX_IDS) {
      return json(
        { error: `Kirim 1 sampai ${MAX_IDS} ID asset dalam sekali permintaan.` },
        400,
      );
    }

    const ids: string[] = [];
    for (const raw of rawIds) {
      // ID wajib string: angka JSON bisa kehilangan presisi untuk ID besar.
      if (typeof raw !== "string" || !ID_PATTERN.test(raw)) {
        return json(
          { error: "Setiap ID harus berupa string angka 1-18 digit." },
          400,
        );
      }
      const normalized = raw.replace(/^0+/, "");
      if (!normalized) {
        return json({ error: "ID 0 bukan ID asset yang valid." }, 400);
      }
      if (!ids.includes(normalized)) ids.push(normalized);
    }

    const results = await Promise.all(ids.map(resolveAsset));
    return json({ results });
  } catch (err: unknown) {
    console.error(
      "[roblox/decal-image] gagal:",
      err instanceof Error ? err.name : "unknown error",
    );
    return json(
      { error: "Server gagal memproses permintaan. Coba lagi sebentar lagi ya, Bree." },
      500,
    );
  }
}

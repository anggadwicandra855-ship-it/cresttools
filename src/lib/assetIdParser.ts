// Parser input Asset ID Extractor.
// Menerima satu entri per baris: link Creator Store, catalog/library lama,
// rbxassetid://, atau ID angka mentah. Baris yang tidak dikenali dilaporkan
// apa adanya (tidak dibuang diam-diam), duplikat ditandai, dan kelebihan dari
// batas maksimum dipisahkan sebagai overflow.

export const MAX_ASSET_IDS = 10;

export type AssetIdSource =
  | "creator-store"
  | "catalog"
  | "rbxassetid"
  | "raw";

export interface ParsedAssetId {
  id: string;
  /** Nomor baris asal (1-based). */
  line: number;
  raw: string;
  source: AssetIdSource;
}

export interface RejectedLine {
  line: number;
  raw: string;
  reason: string;
}

export interface ParseAssetInputResult {
  /** ID unik yang siap diproses, urutan sesuai input, maks `max`. */
  items: ParsedAssetId[];
  /** Baris yang tidak bisa diekstrak ID-nya. */
  invalid: RejectedLine[];
  /** Baris valid tapi ID-nya sudah muncul sebelumnya. */
  duplicates: RejectedLine[];
  /** ID unik valid yang melebihi batas maksimum. */
  overflow: ParsedAssetId[];
}

const PATTERNS: { source: AssetIdSource; regex: RegExp }[] = [
  // rbxassetid://123456 — juga menangkap di dalam snippet Luau.
  { source: "rbxassetid", regex: /rbxassetid:\/\/(\d{1,18})/i },
  // Creator Store / Creator Hub marketplace:
  // create.roblox.com/store/asset/123456/nama-asset
  {
    source: "creator-store",
    regex: /create\.roblox\.com\/(?:store|marketplace)\/asset\/(\d{1,18})/i,
  },
  // Catalog & library lama, game pass:
  // roblox.com/catalog/123456/... , roblox.com/library/123456/...
  {
    source: "catalog",
    regex: /roblox\.com\/(?:catalog|library|game-pass)\/(\d{1,18})/i,
  },
  // Link asset lama dengan query: roblox.com/asset/?id=123456
  { source: "catalog", regex: /roblox\.com\/asset\/?\?[^ \s]*\bid=(\d{1,18})/i },
];

function normalizeId(digits: string): string | null {
  const normalized = digits.replace(/^0+/, "");
  return normalized.length > 0 ? normalized : null;
}

function extractFromLine(
  raw: string,
): { id: string; source: AssetIdSource } | { error: string } {
  const line = raw.trim();

  if (/^\d+$/.test(line)) {
    if (line.length > 18) {
      return { error: "ID kepanjangan, maksimal 18 digit." };
    }
    const id = normalizeId(line);
    return id
      ? { id, source: "raw" }
      : { error: "ID 0 bukan ID asset yang valid." };
  }

  for (const { source, regex } of PATTERNS) {
    const match = line.match(regex);
    if (match) {
      const id = normalizeId(match[1]);
      return id
        ? { id, source }
        : { error: "ID 0 bukan ID asset yang valid." };
    }
  }

  if (/roblox\.com/i.test(line)) {
    return {
      error:
        "Link Roblox ini tidak dikenali. Pakai link Creator Store, catalog, atau library yang memuat ID asset.",
    };
  }
  return {
    error:
      "Tidak ketemu ID di baris ini. Tempel link asset, rbxassetid://, atau ID angka mentah.",
  };
}

export function parseAssetInput(
  input: string,
  max: number = MAX_ASSET_IDS,
): ParseAssetInputResult {
  const items: ParsedAssetId[] = [];
  const invalid: RejectedLine[] = [];
  const duplicates: RejectedLine[] = [];
  const overflow: ParsedAssetId[] = [];
  const seen = new Set<string>();

  input.split(/\r?\n/).forEach((rawLine, index) => {
    const raw = rawLine.trim();
    if (!raw) return;
    const line = index + 1;

    const extracted = extractFromLine(raw);
    if ("error" in extracted) {
      invalid.push({ line, raw, reason: extracted.error });
      return;
    }

    if (seen.has(extracted.id)) {
      duplicates.push({
        line,
        raw,
        reason: `ID ${extracted.id} sudah ada di daftar, dilewati.`,
      });
      return;
    }
    seen.add(extracted.id);

    const entry: ParsedAssetId = {
      id: extracted.id,
      line,
      raw,
      source: extracted.source,
    };
    if (items.length < max) {
      items.push(entry);
    } else {
      overflow.push(entry);
    }
  });

  return { items, invalid, duplicates, overflow };
}

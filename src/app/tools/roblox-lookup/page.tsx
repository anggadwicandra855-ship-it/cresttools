import { redirect } from "next/navigation";

// Tool Roblox User & Group Lookup sudah dihapus dari katalog (Fase 0 brief v2):
// bukan workflow creator. Route lama dipertahankan sebagai redirect supaya
// link/bookmark lama tidak 404, diarahkan ke penggantinya.
export default function RobloxLookupRedirectPage() {
  redirect("/tools/asset-id-extractor");
}

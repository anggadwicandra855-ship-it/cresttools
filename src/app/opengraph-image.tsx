import { ImageResponse } from "next/og";

// Gambar share (Discord/X/WhatsApp) gaya Anime Streetwear Vero:
// bone-white, panel hitam sticker, aksen sky-blue. 1200x630 standar OG.
export const alt = "CrestTools — Tools Roblox, tanpa ribet";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const TOOLS = [
  "SKYBOX 360°",
  "BACKDOOR SCANNER",
  "DECAL → IMAGE ID",
  "AUDIO EDITOR",
  "ASSET ID",
  "ROBUX TAX",
  "LUA FORMATTER",
  "COLOR3",
];

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#faf6ee",
          padding: "56px 64px",
          fontFamily: "sans-serif",
          border: "14px solid #171717",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div
            style={{
              display: "flex",
              backgroundColor: "#38bdf8",
              border: "4px solid #171717",
              borderRadius: 999,
              padding: "10px 26px",
              fontSize: 28,
              fontWeight: 800,
              letterSpacing: 2,
              color: "#171717",
            }}
          >
            CREST TEAM — TOOLS DEVELOPER ROBLOX
          </div>
          <div style={{ fontSize: 30, fontWeight: 800, color: "#0369a1" }}>
            cresttools.my.id
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 118, fontWeight: 900, lineHeight: 1, color: "#171717" }}>
            CrestTools
          </div>
          <div style={{ fontSize: 64, fontWeight: 900, lineHeight: 1.1, color: "#0284c7" }}>
            Tools Roblox, tanpa ribet.
          </div>
          <div style={{ fontSize: 32, color: "#404040", marginTop: 18 }}>
            8 tools langsung dari browser — tanpa instalasi.
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
          {TOOLS.map((tool) => (
            <div
              key={tool}
              style={{
                display: "flex",
                backgroundColor: "#171717",
                color: "#faf6ee",
                borderRadius: 14,
                padding: "12px 22px",
                fontSize: 26,
                fontWeight: 800,
                letterSpacing: 1,
              }}
            >
              {tool}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}

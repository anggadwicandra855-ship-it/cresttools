/**
 * Maskot Vero — anime cowok kalem: rambut hitam berantakan, kacamata bulat,
 * headphone putih, hoodie putih oversized, cargo hitam, sneakers putih.
 * Digambar sebagai SVG biar ringan dan tajam di semua ukuran.
 * Dipakai hemat: hero, login, dan empty state.
 */
export default function VeroMascot({
  className = "",
  title = "Vero, maskot CrestTools",
}: {
  className?: string;
  title?: string;
}) {
  const ink = "#171717";
  return (
    <svg
      viewBox="0 0 240 300"
      role="img"
      aria-label={title}
      className={className}
      fill="none"
      stroke={ink}
      strokeWidth={3.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* backpack di belakang badan */}
      <rect x="42" y="128" width="156" height="104" rx="26" fill="#262626" />
      <rect x="42" y="128" width="156" height="104" rx="26" fill="none" />

      {/* kaki cargo hitam */}
      <path d="M84 218 L78 268 L112 268 L116 226 L124 226 L128 268 L162 268 L156 218 Z" fill="#262626" />
      {/* kantong cargo */}
      <rect x="80" y="232" width="24" height="20" rx="4" fill="#171717" />
      <rect x="136" y="232" width="24" height="20" rx="4" fill="#171717" />
      {/* sneakers putih */}
      <path d="M70 268 h48 v10 a6 6 0 0 1 -6 6 H76 a6 6 0 0 1 -6 -6 Z" fill="#ffffff" />
      <path d="M122 268 h48 v10 a6 6 0 0 1 -6 6 h-36 a6 6 0 0 1 -6 -6 Z" fill="#ffffff" />
      <path d="M70 276 h48 M122 276 h48" stroke="#38bdf8" />

      {/* hoodie putih oversized */}
      <path
        d="M66 138 Q66 116 92 110 L148 110 Q174 116 174 138 L178 214 Q178 226 166 226 L74 226 Q62 226 62 214 Z"
        fill="#fffdf8"
      />
      {/* lengan hoodie */}
      <path d="M66 140 Q48 150 50 196 L52 214 Q53 224 63 223 L72 222 L70 160 Z" fill="#fffdf8" />
      <path d="M174 140 Q192 150 190 196 L188 214 Q187 224 177 223 L168 222 L170 160 Z" fill="#fffdf8" />
      {/* tangan */}
      <circle cx="60" cy="226" r="8" fill="#ffd9c0" />
      <circle cx="180" cy="226" r="8" fill="#ffd9c0" />
      {/* kantong kangaroo + tali hoodie */}
      <path d="M92 196 h56 l-8 26 H100 Z" fill="#faf6ee" />
      <path d="M108 122 v18 M132 122 v18" />
      <circle cx="108" cy="144" r="3" fill="#38bdf8" stroke="none" />
      <circle cx="132" cy="144" r="3" fill="#38bdf8" stroke="none" />
      {/* strap backpack */}
      <path d="M84 112 L78 168 M156 112 L162 168" stroke="#262626" strokeWidth={7} />

      {/* leher + kepala */}
      <rect x="110" y="96" width="20" height="20" rx="6" fill="#ffd9c0" />
      <ellipse cx="120" cy="66" rx="42" ry="40" fill="#ffe3cf" />

      {/* rambut hitam berantakan */}
      <path
        d="M78 62 Q72 22 104 14 L98 28 L116 12 L118 27 L136 13 L134 28 L152 20 Q166 34 162 62 L152 44 L146 60 L134 42 L126 58 L114 40 L104 57 L94 42 L88 60 L82 46 Z"
        fill={ink}
      />

      {/* headphone putih */}
      <path d="M76 58 Q78 16 120 14 Q162 16 164 58" strokeWidth={7} stroke="#e8e2d4" />
      <rect x="62" y="52" width="24" height="40" rx="11" fill="#fffdf8" />
      <rect x="154" y="52" width="24" height="40" rx="11" fill="#fffdf8" />
      <circle cx="74" cy="72" r="5" fill="#38bdf8" stroke="none" />
      <circle cx="166" cy="72" r="5" fill="#38bdf8" stroke="none" />

      {/* kacamata bulat */}
      <circle cx="101" cy="70" r="15" fill="rgba(56,189,248,0.10)" />
      <circle cx="139" cy="70" r="15" fill="rgba(56,189,248,0.10)" />
      <path d="M116 70 h8" />
      {/* mata kalem + mulut kecil */}
      <path d="M95 70 h12 M133 70 h12" strokeWidth={4} />
      <path d="M114 90 Q120 94 126 90" />
      {/* blush halus */}
      <ellipse cx="90" cy="86" rx="7" ry="4" fill="#fda4af" stroke="none" opacity="0.65" />
      <ellipse cx="150" cy="86" rx="7" ry="4" fill="#fda4af" stroke="none" opacity="0.65" />
    </svg>
  );
}

// Pemetaan posisi playback Audio Editor.
//
// Posisi dengar disimpan dalam detik timeline ASLI (sebelum trim/speed),
// bukan fraksi durasi hasil. Jadi pas speed diubah di tengah lagu, titik
// musikalnya tetap sama: yang berubah cuma offset di buffer hasil render.
// Contoh: posisi asli 30 dtk, trim mulai 10 dtk -> offset hasil 20 dtk di
// speed 1x, dan 10 dtk di speed 2x. Lagunya tetap di titik yang sama.

export interface PlaybackMapping {
  trimStartSec: number;
  trimEndSec: number;
  speed: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Jepit posisi asli supaya tetap di dalam region trim. */
export function clampOriginalPositionSec(
  originalPosSec: number,
  mapping: Pick<PlaybackMapping, "trimStartSec" | "trimEndSec">,
): number {
  return clamp(originalPosSec, mapping.trimStartSec, mapping.trimEndSec);
}

/** Posisi asli (detik file) -> offset di buffer hasil render (detik). */
export function processedOffsetSec(
  originalPosSec: number,
  mapping: PlaybackMapping,
): number {
  const speed = clamp(mapping.speed, 0.5, 2);
  const maxOffset = Math.max(0, (mapping.trimEndSec - mapping.trimStartSec) / speed);
  return clamp((originalPosSec - mapping.trimStartSec) / speed, 0, maxOffset);
}

/** Offset buffer hasil render (detik) -> posisi asli (detik file). */
export function originalPositionSec(
  offsetSec: number,
  mapping: PlaybackMapping,
): number {
  const speed = clamp(mapping.speed, 0.5, 2);
  return clampOriginalPositionSec(mapping.trimStartSec + offsetSec * speed, mapping);
}

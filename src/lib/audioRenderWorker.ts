// Web Worker render Audio Editor.
//
// processAudio (WSOLA pitch/speed) itu kerja berat: lagu 3 menit bisa
// beberapa detik. Dulu dia jalan sinkron di main thread, jadi halaman
// freeze dan slider terasa "visual doang". Sekarang render jalan di sini,
// UI tetap responsif, dan buffer lama tetap bunyi selama render baru jalan.
//
// File ini hanya dimuat sebagai worker (new Worker(new URL(...))) plus
// import type dari page — jangan import nilai runtime dari sini di page.

import {
  processAudio,
  type ProcessOptions,
  type ProcessResult,
} from "./audioEditor";

export interface AudioRenderRequest {
  id: number;
  sampleRate: number;
  channels: Float32Array[];
  options: ProcessOptions;
}

export type AudioRenderResponse =
  | { id: number; ok: true; result: ProcessResult }
  | { id: number; ok: false; error: string };

interface WorkerScope {
  onmessage: ((event: MessageEvent<AudioRenderRequest>) => void) | null;
  postMessage: (message: AudioRenderResponse, transfer?: Transferable[]) => void;
}

const scope = self as unknown as WorkerScope;

scope.onmessage = (event) => {
  const { id, sampleRate, channels, options } = event.data;
  try {
    // Channel yang sampai sini adalah salinan region trim yang di-transfer
    // khusus buat render ini, jadi aman dimutasi di tempat (hemat salinan).
    const result = processAudio({ sampleRate, channels }, options, {
      inputOwned: true,
    });
    // Transfer buffer hasil biar tidak disalin ulang ke main thread.
    scope.postMessage(
      { id, ok: true, result },
      result.channels.map((ch) => ch.buffer as ArrayBuffer),
    );
  } catch (err) {
    scope.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : "Render gagal di worker.",
    });
  }
};

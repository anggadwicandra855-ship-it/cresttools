"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  AudioLines,
  Download,
  FileUp,
  Music,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Scissors,
  TriangleAlert,
  Volume2,
} from "lucide-react";
import {
  computePeaks,
  downmixToStereo,
  encodeWavPcm16,
  estimateOutputDurationSec,
  processAudio,
  resampleChannels,
  type AudioDataLike,
  type ProcessOptions,
  type ProcessResult,
  type WaveformPeak,
} from "@/lib/audioEditor";
import {
  clampOriginalPositionSec,
  originalPositionSec,
  processedOffsetSec,
} from "@/lib/audioPlayback";
import type {
  AudioRenderRequest,
  AudioRenderResponse,
} from "@/lib/audioRenderWorker";

const MAX_FILE_BYTES = 25 * 1024 * 1024;
// Di atas ini decode mentahnya saja sudah >200 MiB dan tab rawan crash,
// jadi ditolak jujur di depan daripada crash pas play.
const MAX_DURATION_SEC = 600;
// Render sebesar ini worker-nya di-terminate setelah selesai biar heap
// worker (bekas intermediate WSOLA) benar-benar dilepas browser.
const LARGE_RENDER_BYTES = 32 * 1024 * 1024;
const MP3_SAMPLE_RATES = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];
// Slider digeser terus-menerus; tunggu sebentar setelah berhenti baru render.
const LIVE_APPLY_DEBOUNCE_MS = 400;

type ExportFormat = "wav" | "mp3" | "ogg";
type Mp3Bitrate = 128 | 192 | 320;

// Kualitas Vorbis yang kira-kira setara bitrate MP3-nya (stereo).
const OGG_QUALITY: Record<Mp3Bitrate, number> = { 128: 4, 192: 6, 320: 9 };

interface LoadedAudio extends AudioDataLike {
  name: string;
  sizeBytes: number;
  durationSec: number;
  originalChannels: number;
}

const DEFAULT_SETTINGS: ProcessOptions = {
  trimStartSec: 0,
  trimEndSec: 0,
  fadeInSec: 0,
  fadeOutSec: 0,
  gainDb: 0,
  normalize: false,
  speed: 1,
  pitchSemitones: 0,
};

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function settingsKey(audio: LoadedAudio, settings: ProcessOptions): string {
  return `${audio.name}|${audio.sizeBytes}|${audio.sampleRate}|${audio.durationSec.toFixed(3)}|${JSON.stringify(settings)}`;
}

export default function AudioEditorPage() {
  const [audio, setAudio] = useState<LoadedAudio | null>(null);
  const [settings, setSettings] = useState<ProcessOptions>(DEFAULT_SETTINGS);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  // Render dan export state-nya terpisah. Dulu satu state "busy" dipakai
  // berdua dan render mengosongkannya di tengah encode, jadi tombol export
  // aktif lagi dan bisa download dobel.
  const [rendering, setRendering] = useState(false);
  const [exporting, setExporting] = useState(false);
  // "pending" = setting berubah, belum diterapkan ke preview.
  // "applying" = render live-apply lagi jalan di worker.
  const [applyState, setApplyState] = useState<"pending" | "applying" | null>(null);
  const [exportFormat, setExportFormat] = useState<ExportFormat>("mp3");
  const [bitrate, setBitrate] = useState<Mp3Bitrate>(192);
  // Statistik saja, JANGAN simpan ProcessResult-nya: itu menahan satu
  // salinan penuh lagu di memori cuma buat label.
  const [renderStats, setRenderStats] = useState<{
    durationSec: number;
    peak: number;
    clippedSamples: number;
  } | null>(null);
  const [positionSec, setPositionSec] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const startedAtRef = useRef(0);
  const startOffsetRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  // Posisi dengar dalam detik timeline ASLI (pre-trim/pre-speed).
  const originalPosRef = useRef(0);
  const playingRef = useRef(false);
  const loopRef = useRef(false);
  const settingsRef = useRef(settings);
  const audioRef = useRef<LoadedAudio | null>(null);
  // Buffer yang sedang/terakhir diputar + setting yang dipakai me-render-nya,
  // buat memetakan jam playback balik ke posisi asli.
  // Durasi + setting saja, bukan result-nya (alasan memori yang sama).
  const currentBufferRef = useRef<{ durationSec: number; settings: ProcessOptions } | null>(null);
  const renderCacheRef = useRef<{ key: string; result: ProcessResult } | null>(null);
  const renderedKeyRef = useRef<string | null>(null);
  const hasPreviewRef = useRef(false);
  const userChangedRef = useRef(false);
  // Token anti-basi: render/apply lama tidak boleh menimpa yang lebih baru,
  // dan pause/seek/play manual membatalkan restart dari live-apply.
  const renderSeqRef = useRef(0);
  const applySeqRef = useRef(0);
  const intentSeqRef = useRef(0);
  const playInFlightRef = useRef(false);
  const exportingRef = useRef(false);
  const workerRef = useRef<Worker | null>(null);
  const workerBrokenRef = useRef(false);
  const workerPendingRef = useRef(
    new Map<
      number,
      { resolve: (r: ProcessResult) => void; reject: (e: Error) => void; large: boolean }
    >(),
  );
  const workerSeqRef = useRef(0);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    audioRef.current = audio;
  }, [audio]);

  const peaks = useMemo<WaveformPeak[]>(
    () => (audio ? computePeaks(audio.channels, 240) : []),
    [audio],
  );
  const peaksRef = useRef(peaks);
  const trimRef = useRef({ start: 0, end: 0, duration: 0 });
  useEffect(() => {
    peaksRef.current = peaks;
    trimRef.current = {
      start: settings.trimStartSec,
      end: settings.trimEndSec,
      duration: audio?.durationSec ?? 0,
    };
  }, [peaks, settings.trimStartSec, settings.trimEndSec, audio]);

  const outputDuration = audio
    ? estimateOutputDurationSec(audio.durationSec, settings)
    : 0;

  const drawWaveform = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const data = peaksRef.current;
    const { start, end, duration } = trimRef.current;
    const mid = height / 2;
    const barWidth = width / Math.max(1, data.length);

    // Latar region trim
    if (duration > 0) {
      const x1 = (start / duration) * width;
      const x2 = (end / duration) * width;
      ctx.fillStyle = "rgba(56, 189, 248, 0.18)";
      ctx.fillRect(x1, 0, Math.max(0, x2 - x1), height);
    }
    // Garis tengah
    ctx.fillStyle = "rgba(23, 23, 23, 0.25)";
    ctx.fillRect(0, mid - 0.5, width, 1);

    data.forEach((peak, i) => {
      const x = i * barWidth;
      const t = duration > 0 ? ((i + 0.5) / data.length) * duration : 0;
      const inTrim = t >= start && t <= end;
      ctx.fillStyle = inTrim ? "#0369a1" : "rgba(23, 23, 23, 0.28)";
      const top = mid + peak.min * (mid - 4);
      const bottom = mid + peak.max * (mid - 4);
      ctx.fillRect(x, top, Math.max(1, barWidth - 1), Math.max(1, bottom - top));
    });

    // Playhead di posisi asli, langsung dipetakan ke waveform file asli.
    if (duration > 0) {
      const x = (originalPosRef.current / duration) * width;
      ctx.fillStyle = "#e11d48";
      ctx.fillRect(x - 1, 0, 2, height);
    }
  }, []);

  useEffect(() => {
    drawWaveform();
  }, [drawWaveform, peaks, settings.trimStartSec, settings.trimEndSec, audio]);

  useEffect(() => {
    const onResize = () => drawWaveform();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [drawWaveform]);

  /** Posisi asli saat ini; kalau lagi jalan, dihitung dari jam playback. */
  const currentOriginalPos = useCallback((): number => {
    const ctx = audioCtxRef.current;
    const current = currentBufferRef.current;
    if (playingRef.current && ctx && current && current.durationSec > 0) {
      let elapsed = startOffsetRef.current + (ctx.currentTime - startedAtRef.current);
      if (loopRef.current) {
        elapsed = elapsed % current.durationSec;
      } else {
        elapsed = Math.min(elapsed, current.durationSec);
      }
      return originalPositionSec(Math.max(0, elapsed), current.settings);
    }
    return originalPosRef.current;
  }, []);

  /** Label posisi selalu dari sumber yang sama: posisi asli dipetakan
   *  memakai setting TERKINI, denominatornya estimasi setting terkini. */
  const syncPositionLabel = useCallback((originalPos: number) => {
    setPositionSec(processedOffsetSec(originalPos, settingsRef.current));
  }, []);

  const stopSource = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (sourceRef.current) {
      try {
        sourceRef.current.onended = null;
        sourceRef.current.stop();
      } catch {
        // Sudah berhenti, abaikan.
      }
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }
    playingRef.current = false;
    setPlaying(false);
  }, []);

  const startSource = useCallback(
    (result: ProcessResult, usedSettings: ProcessOptions, originalPos: number) => {
      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new AudioContext();
      }
      const ctx = audioCtxRef.current;
      void ctx.resume();
      stopSource();

      const buffer = ctx.createBuffer(
        result.channels.length,
        Math.max(1, result.channels[0].length),
        result.sampleRate,
      );
      // copyToChannel menyalin nilainya ke AudioBuffer; slice() di sini dulu
      // bikin satu salinan penuh lagu lagi yang langsung jadi sampah.
      result.channels.forEach((ch, i) =>
        buffer.copyToChannel(ch as Float32Array<ArrayBuffer>, i),
      );

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = loopRef.current;
      source.connect(ctx.destination);

      const clampedPos = clampOriginalPositionSec(originalPos, usedSettings);
      const offsetSec = Math.min(
        processedOffsetSec(clampedPos, usedSettings),
        Math.max(0, result.durationSec - 0.01),
      );
      startedAtRef.current = ctx.currentTime;
      startOffsetRef.current = offsetSec;
      originalPosRef.current = clampedPos;
      currentBufferRef.current = { durationSec: result.durationSec, settings: usedSettings };
      sourceRef.current = source;
      playingRef.current = true;
      setPlaying(true);
      hasPreviewRef.current = true;
      syncPositionLabel(clampedPos);

      source.onended = () => {
        if (sourceRef.current !== source || loopRef.current) return;
        // Selesai natural: balik ke awal region trim.
        stopSource();
        originalPosRef.current = settingsRef.current.trimStartSec;
        syncPositionLabel(originalPosRef.current);
        drawWaveform();
      };
      source.start(0, offsetSec);

      let lastTextUpdate = 0;
      const tick = () => {
        if (sourceRef.current !== source) return;
        const pos = currentOriginalPos();
        originalPosRef.current = pos;
        drawWaveform();
        if (ctx.currentTime - lastTextUpdate > 0.25) {
          lastTextUpdate = ctx.currentTime;
          syncPositionLabel(pos);
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [currentOriginalPos, drawWaveform, stopSource, syncPositionLabel],
  );

  // Bersihkan worker + context pas halaman ditinggal.
  useEffect(
    () => () => {
      stopSource();
      workerRef.current?.terminate();
      workerRef.current = null;
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        void audioCtxRef.current.close().catch(() => undefined);
      }
    },
    [stopSource],
  );

  const loadDecoded = useCallback(
    (name: string, sizeBytes: number, sampleRate: number, rawChannels: Float32Array[]) => {
      stopSource();
      renderSeqRef.current++;
      applySeqRef.current++;
      intentSeqRef.current++;
      const channels = downmixToStereo(rawChannels);
      const durationSec = (channels[0]?.length ?? 0) / sampleRate;
      renderCacheRef.current = null;
      renderedKeyRef.current = null;
      currentBufferRef.current = null;
      hasPreviewRef.current = false;
      userChangedRef.current = false;
      originalPosRef.current = 0;
      setRenderStats(null);
      setApplyState(null);
      setPositionSec(0);
      setAudio({
        name,
        sizeBytes,
        sampleRate,
        channels,
        durationSec,
        originalChannels: rawChannels.length,
      });
      setSettings({ ...DEFAULT_SETTINGS, trimStartSec: 0, trimEndSec: durationSec });
      setError(null);
      setNotice(
        durationSec > 180
          ? `Durasi file ${formatTime(durationSec)} — lagu panjang. Preview/export tetap jalan, tapi memotong trim ke bagian yang kepakai bikin prosesnya jauh lebih ringan.`
          : rawChannels.length > 2
            ? `File aslinya ${rawChannels.length} channel, diringkas ke stereo buat diedit.`
            : null,
      );
    },
    [stopSource],
  );

  const handleFile = useCallback(
    async (file: File) => {
      setError(null);
      if (file.size > MAX_FILE_BYTES) {
        setError(
          `File-nya ${formatBytes(file.size)}, lewat batas 25 MB. Potong/kompres dulu di luar, atau pakai file yang lebih kecil ya.`,
        );
        return;
      }
      let ctx: AudioContext | null = null;
      try {
        const arrayBuffer = await file.arrayBuffer();
        ctx = new AudioContext();
        const decoded = await ctx.decodeAudioData(arrayBuffer);
        if (decoded.duration > MAX_DURATION_SEC) {
          setError(
            `Durasinya ${formatTime(decoded.duration)}, lewat batas 10 menit. Audio mentah sepanjang itu rawan bikin tab crash, jadi potong dulu di luar ke bagian yang kepakai ya.`,
          );
          return;
        }
        // Pakai view channel hasil decode apa adanya, jangan di-slice:
        // slice itu satu salinan penuh lagu (~88 MiB buat 4 menit stereo).
        // Buffer-nya tetap hidup lewat view ini walau context ditutup.
        const channels: Float32Array[] = [];
        for (let c = 0; c < decoded.numberOfChannels; c++) {
          channels.push(decoded.getChannelData(c));
        }
        loadDecoded(file.name, file.size, decoded.sampleRate, channels);
      } catch {
        setError(
          "Browser kamu tidak bisa membaca file ini. Format yang umumnya didukung: MP3, WAV, OGG, M4A/AAC, FLAC (tergantung browser). Coba convert dulu ke MP3/WAV, atau pakai browser lain.",
        );
      } finally {
        // Tutup juga kalau decode gagal, browser membatasi jumlah context.
        if (ctx) void ctx.close().catch(() => undefined);
      }
    },
    [loadDecoded],
  );

  const loadSample = useCallback(() => {
    // Melodi contoh 3 detik biar bisa langsung nyoba tanpa file.
    const sampleRate = 44100;
    const notes = [440, 523.25, 659.25, 880, 659.25, 523.25];
    const noteSec = 0.5;
    const total = Math.round(sampleRate * noteSec * notes.length);
    const ch = new Float32Array(total);
    notes.forEach((freq, idx) => {
      const start = Math.round(idx * noteSec * sampleRate);
      const len = Math.round(noteSec * sampleRate);
      for (let i = 0; i < len; i++) {
        const env = Math.min(1, i / (sampleRate * 0.02)) *
          Math.min(1, (len - i) / (sampleRate * 0.05));
        ch[start + i] = 0.5 * env * Math.sin((2 * Math.PI * freq * i) / sampleRate);
      }
    });
    loadDecoded("nada-contoh.wav", total * 2, sampleRate, [ch, ch.slice()]);
  }, [loadDecoded]);

  /**
   * Siapkan salinan HANYA region trim buat di-render. Dulu seluruh lagu
   * disalin ke worker lalu di-trim di sana; sekarang yang berpindah cuma
   * region yang kepakai, dan salinan ini milik render (boleh dimutasi
   * di tempat oleh mesin, tanpa salinan pipeline tambahan).
   */
  const prepareTrimmed = useCallback(
    (target: LoadedAudio, snapshot: ProcessOptions) => {
      const totalSec = target.durationSec;
      const trimStart = Math.min(Math.max(0, snapshot.trimStartSec), totalSec);
      const trimEnd = Math.min(Math.max(trimStart, snapshot.trimEndSec), totalSec);
      const startSample = Math.round(trimStart * target.sampleRate);
      const endSample = Math.round(trimEnd * target.sampleRate);
      const copies = target.channels.map((ch) => ch.slice(startSample, endSample));
      const options: ProcessOptions = {
        ...snapshot,
        trimStartSec: 0,
        trimEndSec: trimEnd - trimStart,
      };
      const bytes = copies.reduce((sum, ch) => sum + ch.byteLength, 0);
      return { copies, options, bytes };
    },
    [],
  );

  /** Render di Web Worker. Salinan region trim di-transfer biar buffer
   *  asli di halaman tidak ikut ter-detach. */
  const renderInWorker = useCallback(
    (
      target: LoadedAudio,
      copies: Float32Array[],
      options: ProcessOptions,
      bytes: number,
    ): Promise<ProcessResult> =>
      new Promise<ProcessResult>((resolve, reject) => {
        if (!workerRef.current) {
          const worker = new Worker(
            new URL("../../../lib/audioRenderWorker.ts", import.meta.url),
            { type: "module" },
          );
          worker.onmessage = (event: MessageEvent<AudioRenderResponse>) => {
            const pending = workerPendingRef.current.get(event.data.id);
            if (!pending) return;
            workerPendingRef.current.delete(event.data.id);
            if (event.data.ok) pending.resolve(event.data.result);
            else pending.reject(new Error(event.data.error));
            // Render besar: matikan worker biar heap bekas intermediate
            // WSOLA dilepas. Render berikutnya bikin worker baru (chunk-nya
            // sudah ke-cache browser, jadi murah).
            if (pending.large && workerPendingRef.current.size === 0) {
              worker.terminate();
              if (workerRef.current === worker) workerRef.current = null;
            }
          };
          worker.onerror = () => {
            workerBrokenRef.current = true;
            workerPendingRef.current.forEach((pending) =>
              pending.reject(new Error("Worker render error.")),
            );
            workerPendingRef.current.clear();
            worker.terminate();
            if (workerRef.current === worker) workerRef.current = null;
          };
          workerRef.current = worker;
        }
        const id = ++workerSeqRef.current;
        workerPendingRef.current.set(id, {
          resolve,
          reject,
          large: bytes > LARGE_RENDER_BYTES,
        });
        const request: AudioRenderRequest = {
          id,
          sampleRate: target.sampleRate,
          channels: copies,
          options,
        };
        workerRef.current.postMessage(
          request,
          copies.map((ch) => ch.buffer as ArrayBuffer),
        );
      }),
    [],
  );

  /**
   * Render setting tertentu (snapshot, bukan state yang bisa berubah di
   * tengah jalan). Tidak menyentuh state export sama sekali.
   */
  const renderProcessed = useCallback(
    async (
      target: LoadedAudio,
      snapshot: ProcessOptions,
    ): Promise<ProcessResult | null> => {
      const key = settingsKey(target, snapshot);
      if (renderCacheRef.current?.key === key) return renderCacheRef.current.result;
      // Lepas hasil render lama SEBELUM render baru mulai. Dulu cache lama
      // + hasil baru + buffer yang lagi bunyi hidup bersamaan, dan tumpukan
      // salinan lagu penuh itulah yang bikin tab crash pas play/live-apply.
      renderCacheRef.current = null;
      const seq = ++renderSeqRef.current;
      setRendering(true);
      const renderOnMainThread = async (): Promise<ProcessResult> => {
        await new Promise((resolve) => setTimeout(resolve, 30));
        const prepared = prepareTrimmed(target, snapshot);
        return processAudio(
          { sampleRate: target.sampleRate, channels: prepared.copies },
          prepared.options,
          { inputOwned: true },
        );
      };
      try {
        let result: ProcessResult;
        if (workerBrokenRef.current) {
          // Fallback jujur: worker tidak jalan di browser ini.
          result = await renderOnMainThread();
        } else {
          try {
            const prepared = prepareTrimmed(target, snapshot);
            result = await renderInWorker(
              target,
              prepared.copies,
              prepared.options,
              prepared.bytes,
            );
          } catch {
            workerBrokenRef.current = true;
            setNotice(
              "Worker render tidak jalan di browser ini, jadi prosesnya jalan di halaman utama. Buat file panjang halaman bisa terasa berat sebentar ya.",
            );
            result = await renderOnMainThread();
          }
        }
        // Hanya render terbaru yang boleh mengisi cache/statistik. Render
        // basi tetap dikembalikan ke pemanggilnya, tapi pemanggil wajib
        // cek tokennya sendiri sebelum memakai buat playback.
        if (renderSeqRef.current === seq && audioRef.current === target) {
          renderCacheRef.current = { key, result };
          renderedKeyRef.current = key;
          setRenderStats({
            durationSec: result.durationSec,
            peak: result.peak,
            clippedSamples: result.clippedSamples,
          });
        }
        return result;
      } finally {
        if (renderSeqRef.current === seq) setRendering(false);
      }
    },
    [prepareTrimmed, renderInWorker],
  );

  const play = useCallback(
    async (fromOriginalPos?: number) => {
      const target = audioRef.current;
      if (!target || playInFlightRef.current || exportingRef.current) return;
      playInFlightRef.current = true;
      const intent = ++intentSeqRef.current;
      try {
        const snapshot = settingsRef.current;
        const result = await renderProcessed(target, snapshot);
        if (!result || result.durationSec <= 0) return;
        // User pause/ganti file/seek selama render: jangan maksa bunyi.
        if (intentSeqRef.current !== intent || audioRef.current !== target) return;
        const pos = fromOriginalPos ?? currentOriginalPos();
        startSource(result, snapshot, pos);
        setApplyState(null);
      } finally {
        playInFlightRef.current = false;
      }
    },
    [currentOriginalPos, renderProcessed, startSource],
  );

  const pause = useCallback(() => {
    intentSeqRef.current++;
    originalPosRef.current = currentOriginalPos();
    stopSource();
    syncPositionLabel(originalPosRef.current);
    drawWaveform();
  }, [currentOriginalPos, drawWaveform, stopSource, syncPositionLabel]);

  /** "Dari awal" = restart beneran dari awal region trim, bukan stop. */
  const restartFromStart = useCallback(() => {
    void play(settingsRef.current.trimStartSec);
  }, [play]);

  const toggleLoop = useCallback(() => {
    setLoop((prev) => {
      const next = !prev;
      loopRef.current = next;
      // Berlaku langsung ke source yang lagi jalan, bukan play berikutnya.
      if (sourceRef.current) sourceRef.current.loop = next;
      return next;
    });
  }, []);

  const seekToOriginalPos = useCallback(
    (originalPos: number) => {
      const target = audioRef.current;
      if (!target) return;
      const clamped = clampOriginalPositionSec(originalPos, settingsRef.current);
      originalPosRef.current = clamped;
      syncPositionLabel(clamped);
      drawWaveform();
      if (playingRef.current) void play(clamped);
    },
    [drawWaveform, play, syncPositionLabel],
  );

  const seekFromCanvas = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!audio) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    seekToOriginalPos(frac * audio.durationSec);
  };

  const seekFromKeyboard = (event: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (!audio) return;
    const step = event.shiftKey ? 1 : 5;
    const pos = currentOriginalPos();
    if (event.key === "ArrowRight") {
      event.preventDefault();
      seekToOriginalPos(pos + step);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      seekToOriginalPos(pos - step);
    } else if (event.key === "Home") {
      event.preventDefault();
      seekToOriginalPos(settingsRef.current.trimStartSec);
    } else if (event.key === "End") {
      event.preventDefault();
      seekToOriginalPos(settingsRef.current.trimEndSec);
    }
  };

  // Live-apply: setting berubah saat preview sudah pernah bunyi (lagi jalan
  // atau pause di tengah) -> debounce, render ulang di worker, lalu restart
  // dari posisi musikal yang sama. Buffer lama tetap bunyi selama render,
  // jadi tidak ada jeda/freeze. Ini perbaikan inti bug "slider visual doang".
  useEffect(() => {
    const target = audioRef.current;
    if (!target || !audio) return;
    const key = settingsKey(target, settings);
    if (renderedKeyRef.current === key) {
      setApplyState(null);
      return;
    }
    if (!userChangedRef.current) return;
    if (!hasPreviewRef.current) {
      // Belum pernah diputar: tidak perlu render, cukup tandai berubah.
      setApplyState("pending");
      return;
    }
    setApplyState("pending");
    const applySeq = ++applySeqRef.current;
    const intentAtSchedule = intentSeqRef.current;
    const timer = setTimeout(() => {
      void (async () => {
        setApplyState("applying");
        const snapshot = settingsRef.current;
        const result = await renderProcessed(target, snapshot);
        if (applySeqRef.current !== applySeq || audioRef.current !== target) return;
        setApplyState(null);
        if (!result || result.durationSec <= 0) return;
        if (playingRef.current && intentSeqRef.current === intentAtSchedule) {
          // Posisi diambil SEKARANG (bukan pas slider digeser) biar titik
          // musikalnya nyambung terus.
          startSource(result, snapshot, currentOriginalPos());
        } else if (!playingRef.current) {
          // Pause: cukup jepit posisi ke region baru, play berikutnya
          // langsung pakai render ini dari cache.
          originalPosRef.current = clampOriginalPositionSec(
            originalPosRef.current,
            snapshot,
          );
          syncPositionLabel(originalPosRef.current);
          drawWaveform();
        }
      })();
    }, LIVE_APPLY_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [audio, currentOriginalPos, drawWaveform, renderProcessed, settings, startSource, syncPositionLabel]);

  const exportAudio = async () => {
    const target = audioRef.current;
    // Guard sinkron: klik dobel tidak akan pernah menghasilkan dua download,
    // dan render di dalam export tidak bisa mengaktifkan tombol lagi.
    if (!target || exportingRef.current) return;
    exportingRef.current = true;
    setExporting(true);
    setError(null);
    try {
      const snapshot = settingsRef.current;
      const result = await renderProcessed(target, snapshot);
      if (!result || result.durationSec <= 0) {
        setError("Hasil proses kosong — cek lagi titik trim-nya ya.");
        return;
      }
      let blobParts: Uint8Array[];
      let mime: string;
      if (exportFormat === "wav") {
        blobParts = [encodeWavPcm16(result)];
        mime = "audio/wav";
      } else {
        // Encoder wasm (~783KB) dimuat malas, hanya saat export MP3/OGG.
        const encoders = await import("wasm-media-encoders");
        let { sampleRate, channels } = result;
        if (exportFormat === "mp3" && !MP3_SAMPLE_RATES.includes(sampleRate)) {
          channels = resampleChannels(channels, 44100 / sampleRate);
          sampleRate = 44100;
        }
        const encoder =
          exportFormat === "mp3"
            ? await encoders.createMp3Encoder()
            : await encoders.createOggEncoder();
        if (exportFormat === "mp3") {
          encoder.configure({
            channels: channels.length as 1 | 2,
            sampleRate,
            bitrate,
          });
        } else {
          encoder.configure({
            channels: channels.length as 1 | 2,
            sampleRate,
            vbrQuality: OGG_QUALITY[bitrate],
          });
        }
        const parts: Uint8Array[] = [];
        const chunkSize = 16384;
        for (let off = 0; off < channels[0].length; off += chunkSize) {
          // slice() wajib: hasil encode adalah view ke memory wasm yang
          // ketimpa panggilan encode berikutnya.
          parts.push(encoder.encode(channels.map((c) => c.slice(off, off + chunkSize))).slice());
        }
        parts.push(encoder.finalize().slice());
        // Langsung jadi Blob per bagian, jangan digabung ke Uint8Array baru:
        // gabungan itu satu salinan penuh file hasil lagi.
        blobParts = parts;
        mime = exportFormat === "mp3" ? "audio/mpeg" : "audio/ogg";
      }

      const baseName = target.name.replace(/\.[^.]+$/, "").replace(/[^\w\- ]+/g, "").trim() || "audio";
      const totalBytes = blobParts.reduce((sum, part) => sum + part.length, 0);
      const blob = new Blob(blobParts as BlobPart[], { type: mime });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${baseName}-cresttools.${exportFormat}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setNotice(
        `Export ${exportFormat.toUpperCase()} beres: ${link.download} (${formatBytes(totalBytes)}, durasi ${formatTime(result.durationSec)}).`,
      );
    } catch {
      setError("Export gagal di browser ini. Coba format WAV, atau file yang lebih pendek.");
    } finally {
      exportingRef.current = false;
      setExporting(false);
    }
  };

  const update = (patch: Partial<ProcessOptions>) => {
    userChangedRef.current = true;
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      if (audio) {
        next.trimStartSec = Math.min(Math.max(0, next.trimStartSec), audio.durationSec);
        next.trimEndSec = Math.min(Math.max(0, next.trimEndSec), audio.durationSec);
        if (next.trimEndSec - next.trimStartSec < 0.05) {
          if (patch.trimStartSec !== undefined) {
            next.trimStartSec = Math.max(0, next.trimEndSec - 0.05);
          } else {
            next.trimEndSec = Math.min(audio.durationSec, next.trimStartSec + 0.05);
          }
        }
      }
      return next;
    });
  };

  const resetSettings = () => {
    if (!audio) return;
    // Kalau lagi bunyi, live-apply yang menerapkan reset-nya; posisi tetap.
    userChangedRef.current = true;
    setSettings({ ...DEFAULT_SETTINGS, trimStartSec: 0, trimEndSec: audio.durationSec });
    if (!hasPreviewRef.current) {
      originalPosRef.current = 0;
      setPositionSec(0);
      setApplyState(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#faf6ee] text-neutral-900 selection:bg-[#38bdf8] selection:text-neutral-950">
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <Link
          href="/tools"
          className="group mb-8 inline-flex items-center gap-2 text-xs font-mono text-neutral-600 transition-colors hover:text-[#0369a1]"
        >
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
          Kembali ke Katalog Tools
        </Link>

        <div className="mb-8 flex items-center gap-4">
          <div className="rounded-2xl border-2 border-[#171717] bg-[#38bdf8] p-3.5 shadow-[4px_4px_0_#171717]">
            <AudioLines className="h-8 w-8 text-[#171717]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black tracking-tight text-[#0369a1] sm:text-3xl">
                Audio Editor
              </h1>
              <span className="rounded-md border border-[#0284c7]/30 bg-[#38bdf8]/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-[#0369a1]">
                TRIM · PITCH · SPEED · 100% CLIENT-SIDE
              </span>
            </div>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-neutral-600 sm:text-sm">
              Potong, fade, atur volume, ubah kecepatan dan pitch (terpisah,
              bukan cuma PlaybackSpeed), lalu export WAV/MP3/OGG buat SFX atau
              musik game kamu. Semua diproses full di browser,{" "}
              <strong>file tidak naik server</strong>. Geser slider pas lagi
              bunyi juga langsung kedengeran, tidak perlu play ulang.
            </p>
          </div>
        </div>

        {error && (
          <p className="mb-6 flex items-start gap-2 rounded-xl border-2 border-rose-700/40 bg-rose-50 p-3 text-xs leading-relaxed text-rose-800">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </p>
        )}
        {notice && !error && (
          <p className="mb-6 rounded-xl border-2 border-amber-700/40 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
            {notice}
          </p>
        )}

        {!audio ? (
          <div className="grid gap-6 lg:grid-cols-12">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const file = e.dataTransfer.files[0];
                if (file) void handleFile(file);
              }}
              className={`crest-panel flex flex-col items-center justify-center p-10 text-center lg:col-span-7 ${
                dragging ? "outline outline-2 outline-[#0369a1]" : ""
              }`}
            >
              <FileUp className="h-10 w-10 text-[#0369a1]" />
              <p className="mt-4 text-sm font-extrabold text-neutral-950">
                Tarik file audio ke sini
              </p>
              <p className="mt-2 max-w-md text-xs leading-relaxed text-neutral-600">
                MP3, WAV, OGG, M4A, FLAC sejauh browser kamu bisa membacanya.
                Maks 25 MB, diproses lokal di browser.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="crest-btn crest-btn-primary px-4 py-2.5 text-xs"
                >
                  <FileUp className="h-4 w-4" />
                  Pilih file audio
                </button>
                <button
                  type="button"
                  onClick={loadSample}
                  className="crest-btn px-4 py-2.5 text-xs"
                >
                  <Music className="h-4 w-4" />
                  Belum punya file? Coba nada contoh
                </button>
              </div>
            </div>
            <div className="crest-panel h-fit p-6 lg:col-span-5">
              <h2 className="text-sm font-extrabold text-neutral-950">Bisa ngapain aja?</h2>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-neutral-700">
                <li><strong>Trim</strong> — potong bagian yang kepakai aja.</li>
                <li><strong>Fade in/out</strong> — masuk dan keluarnya halus.</li>
                <li><strong>Speed 0.5–2x</strong> — tempo berubah, pitch tetap.</li>
                <li><strong>Pitch ±12 semitone</strong> — nada naik/turun, durasi tetap.</li>
                <li><strong>Gain + normalize</strong> — volume pas, peak aman di -1 dB.</li>
                <li><strong>Preview live</strong> — geser slider pas bunyi, langsung berubah.</li>
                <li><strong>Export WAV/MP3/OGG</strong> — OGG-nya Vorbis beneran.</li>
              </ul>
              <p className="mt-4 rounded-xl border-2 border-amber-700/40 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
                Ingat ya: upload audio ke Roblox tetap lewat moderasi dan hak
                cipta isinya tanggung jawab kamu. Pakai audio yang memang
                boleh kamu pakai.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="crest-panel p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-neutral-950">{audio.name}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-neutral-500">
                      {formatBytes(audio.sizeBytes)} · durasi {formatTime(audio.durationSec)} ·{" "}
                      {audio.sampleRate} Hz · {audio.channels.length === 1 ? "mono" : "stereo"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="crest-btn px-3 py-2 text-xs"
                  >
                    <FileUp className="h-4 w-4" />
                    Ganti file
                  </button>
                </div>

                <canvas
                  ref={canvasRef}
                  tabIndex={0}
                  onClick={seekFromCanvas}
                  onKeyDown={seekFromKeyboard}
                  role="slider"
                  aria-label="Waveform audio. Klik buat lompat posisi, atau pakai tombol panah kiri dan kanan."
                  aria-valuemin={0}
                  aria-valuemax={Math.round(outputDuration)}
                  aria-valuenow={Math.round(positionSec)}
                  aria-valuetext={`${formatTime(positionSec)} dari ${formatTime(outputDuration)} hasil`}
                  className="mt-5 h-40 w-full cursor-pointer rounded-xl border-2 border-[#171717] bg-white focus:outline focus:outline-2 focus:outline-[#0369a1]"
                />
                <div className="mt-2 flex justify-between font-mono text-[11px] text-neutral-500">
                  <span>0:00.0</span>
                  <span>
                    region biru = yang di-export · klik waveform / tombol panah buat seek
                  </span>
                  <span>{formatTime(audio.durationSec)}</span>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => (playing ? pause() : void play())}
                    disabled={exporting}
                    className="crest-btn crest-btn-primary px-5 py-3 text-xs"
                  >
                    {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    {playing
                      ? "Pause"
                      : rendering
                        ? "Memproses…"
                        : "Putar hasil edit"}
                  </button>
                  <button
                    type="button"
                    onClick={restartFromStart}
                    disabled={exporting}
                    className="crest-btn px-4 py-3 text-xs"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Dari awal
                  </button>
                  <button
                    type="button"
                    aria-pressed={loop}
                    onClick={toggleLoop}
                    className={`crest-btn px-4 py-3 text-xs ${
                      loop ? "crest-btn-dark" : ""
                    }`}
                  >
                    <Repeat className="h-4 w-4" />
                    Loop
                  </button>
                  <span className="font-mono text-xs text-neutral-600">
                    {formatTime(Math.min(positionSec, outputDuration))} / {formatTime(outputDuration)} hasil
                  </span>
                </div>
                {applyState && (
                  <p
                    role="status"
                    className="mt-3 inline-flex items-center gap-2 rounded-lg border-2 border-[#0284c7]/40 bg-[#38bdf8]/15 px-3 py-1.5 font-mono text-[11px] font-bold text-[#0369a1]"
                  >
                    <span className="h-2 w-2 animate-pulse rounded-full bg-[#0369a1]" />
                    {applyState === "applying"
                      ? "Menerapkan setting baru… render jalan di worker, halaman tetap responsif."
                      : playing
                        ? "Setting berubah — menerapkan sebentar lagi…"
                        : "Setting berubah — pencet Putar hasil edit buat dengar, atau geser lagi."}
                  </p>
                )}
                {renderStats && (
                  <p className="mt-3 font-mono text-[11px] text-neutral-500">
                    render terakhir: durasi {formatTime(renderStats.durationSec)} · peak{" "}
                    {renderStats.peak.toFixed(3)}
                    {renderStats.clippedSamples > 0 &&
                      ` · ⚠ ${renderStats.clippedSamples.toLocaleString("id-ID")} sampel clipping, turunkan gain atau nyalakan normalize`}
                  </p>
                )}
              </div>

              <div className="crest-panel p-6">
                <h2 className="flex items-center gap-2 text-lg font-black tracking-tight text-[#0369a1]">
                  <Download className="h-5 w-5" />
                  Export
                </h2>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <div className="inline-flex rounded-xl border-2 border-[#171717] bg-white p-1">
                    {(["wav", "mp3", "ogg"] as ExportFormat[]).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        aria-pressed={exportFormat === fmt}
                        onClick={() => setExportFormat(fmt)}
                        className={`rounded-lg px-4 py-2 font-mono text-xs font-extrabold uppercase transition-colors ${
                          exportFormat === fmt
                            ? "bg-[#171717] text-[#faf6ee]"
                            : "text-neutral-600 hover:text-[#0369a1]"
                        }`}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>
                  {exportFormat !== "wav" && (
                    <label className="flex items-center gap-2 text-xs font-bold text-neutral-700">
                      Bitrate
                      <select
                        value={bitrate}
                        onChange={(e) => setBitrate(Number(e.target.value) as Mp3Bitrate)}
                        className="rounded-lg border-2 border-[#171717] bg-white px-2.5 py-2 font-mono text-xs font-bold"
                      >
                        <option value={128}>128 kbps</option>
                        <option value={192}>192 kbps</option>
                        <option value={320}>320 kbps</option>
                      </select>
                      {exportFormat === "ogg" && (
                        <span className="font-normal text-neutral-500">
                          (Vorbis, setara ±{bitrate} kbps)
                        </span>
                      )}
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={() => void exportAudio()}
                    disabled={exporting}
                    className="crest-btn crest-btn-primary px-5 py-3 text-xs"
                  >
                    <Download className="h-4 w-4" />
                    {exporting ? "Meng-export…" : `Download ${exportFormat.toUpperCase()}`}
                  </button>
                </div>
                <p className="mt-4 rounded-xl border-2 border-amber-700/40 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
                  Upload ke Roblox tetap lewat moderasi, dan hak cipta audio
                  tanggung jawab kamu — pakai yang memang boleh dipakai ya.
                  Pitch/speed ekstrem juga bisa terdengar artefak atau
                  &ldquo;robot&rdquo;, itu batas wajar proses di browser.
                </p>
              </div>
            </div>

            <div className="crest-panel h-fit p-6 lg:col-span-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-lg font-black tracking-tight text-[#0369a1]">
                  <Scissors className="h-5 w-5" />
                  Edit
                </h2>
                <button type="button" onClick={resetSettings} className="crest-btn px-3 py-2 text-xs">
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              </div>

              <SliderField
                label="Trim mulai (detik)"
                value={settings.trimStartSec}
                min={0}
                max={audio.durationSec}
                step={0.01}
                display={formatTime(settings.trimStartSec)}
                onChange={(v) => update({ trimStartSec: v })}
              />
              <SliderField
                label="Trim selesai (detik)"
                value={settings.trimEndSec}
                min={0}
                max={audio.durationSec}
                step={0.01}
                display={formatTime(settings.trimEndSec)}
                onChange={(v) => update({ trimEndSec: v })}
              />
              <SliderField
                label="Fade in (detik)"
                value={settings.fadeInSec}
                min={0}
                max={5}
                step={0.05}
                display={`${settings.fadeInSec.toFixed(2)} dtk`}
                onChange={(v) => update({ fadeInSec: v })}
              />
              <SliderField
                label="Fade out (detik)"
                value={settings.fadeOutSec}
                min={0}
                max={5}
                step={0.05}
                display={`${settings.fadeOutSec.toFixed(2)} dtk`}
                onChange={(v) => update({ fadeOutSec: v })}
              />
              <SliderField
                label="Kecepatan (speed)"
                value={settings.speed}
                min={0.5}
                max={2}
                step={0.05}
                display={`${settings.speed.toFixed(2)}x`}
                onChange={(v) => update({ speed: v })}
              />
              <div className="mt-1 flex flex-wrap gap-1.5">
                {[0.5, 0.75, 1, 1.25, 1.5, 2].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => update({ speed: preset })}
                    className={`rounded-lg border-2 px-2.5 py-1 font-mono text-[11px] font-bold transition-colors ${
                      settings.speed === preset
                        ? "border-[#171717] bg-[#171717] text-[#faf6ee]"
                        : "border-neutral-300 bg-white text-neutral-600 hover:border-[#0369a1] hover:text-[#0369a1]"
                    }`}
                  >
                    {preset}x
                  </button>
                ))}
              </div>
              <SliderField
                label="Pitch (semitone)"
                value={settings.pitchSemitones}
                min={-12}
                max={12}
                step={1}
                display={
                  settings.pitchSemitones === 0
                    ? "0 (asli)"
                    : `${settings.pitchSemitones > 0 ? "+" : ""}${settings.pitchSemitones}`
                }
                onChange={(v) => update({ pitchSemitones: v })}
              />
              <SliderField
                label="Volume / gain (dB)"
                value={settings.gainDb}
                min={-24}
                max={24}
                step={0.5}
                display={`${settings.gainDb > 0 ? "+" : ""}${settings.gainDb.toFixed(1)} dB`}
                disabled={settings.normalize}
                onChange={(v) => update({ gainDb: v })}
              />
              {settings.normalize && (
                <p className="mt-1.5 text-[11px] leading-relaxed text-neutral-500">
                  Gain lagi ketimpa Normalize, jadi slider-nya dimatikan dulu.
                  Matikan Normalize di bawah buat atur volume manual.
                </p>
              )}
              <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border-2 border-neutral-300 bg-white p-3">
                <input
                  type="checkbox"
                  checked={settings.normalize}
                  onChange={(e) => update({ normalize: e.target.checked })}
                  className="mt-0.5 h-4 w-4 accent-[#0369a1]"
                />
                <span className="text-xs leading-relaxed text-neutral-700">
                  <strong className="flex items-center gap-1.5 text-neutral-950">
                    <Volume2 className="h-3.5 w-3.5" /> Normalize ke -1 dB
                  </strong>
                  Volume dinaikkan/diturunkan otomatis sampai peak-nya pas di
                  -1 dB. Kalau ini nyala, gain manual di atas ketimpa hasil
                  normalize.
                </span>
              </label>

              <p className="mt-5 font-mono text-[11px] leading-relaxed text-neutral-500">
                Perkiraan durasi hasil: {formatTime(outputDuration)} · pitch
                tidak mengubah durasi, speed mengubahnya.
              </p>
            </div>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
            e.target.value = "";
          }}
        />
      </main>
    </div>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  step,
  display,
  disabled = false,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <div className={`mt-5 ${disabled ? "opacity-45" : ""}`}>
      <div className="flex items-center justify-between gap-3">
        <label className="text-xs font-extrabold text-neutral-950">{label}</label>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-bold text-[#0369a1]">{display}</span>
          <input
            type="number"
            value={Number(value.toFixed(2))}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            aria-label={`${label} (angka)`}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v)));
            }}
            className="w-20 rounded-lg border border-neutral-300 bg-white px-2 py-1 font-mono text-[11px]"
          />
        </div>
      </div>
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 w-full accent-[#0369a1]"
      />
    </div>
  );
}

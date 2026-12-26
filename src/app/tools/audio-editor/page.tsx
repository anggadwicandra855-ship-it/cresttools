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

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const LONG_DURATION_SEC = 600;
const MP3_SAMPLE_RATES = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];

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

export default function AudioEditorPage() {
  const [audio, setAudio] = useState<LoadedAudio | null>(null);
  const [settings, setSettings] = useState<ProcessOptions>(DEFAULT_SETTINGS);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const [busy, setBusy] = useState<"render" | "export" | null>(null);
  const [exportFormat, setExportFormat] = useState<ExportFormat>("mp3");
  const [bitrate, setBitrate] = useState<Mp3Bitrate>(192);
  const [renderStats, setRenderStats] = useState<ProcessResult | null>(null);
  const [positionSec, setPositionSec] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const playTokenRef = useRef(0);
  const startedAtRef = useRef(0);
  const startOffsetRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const playheadFracRef = useRef(0);
  const renderCacheRef = useRef<{ key: string; result: ProcessResult } | null>(null);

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

    // Playhead: posisi hasil proses dipetakan linear ke region trim asli.
    if (duration > 0 && end > start) {
      const originalPos = start + playheadFracRef.current * (end - start);
      const x = (originalPos / duration) * width;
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

  const stopPlayback = useCallback((resetPosition: boolean) => {
    playTokenRef.current++;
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
    setPlaying(false);
    if (resetPosition) {
      playheadFracRef.current = 0;
      startOffsetRef.current = 0;
      setPositionSec(0);
      drawWaveform();
    }
  }, [drawWaveform]);

  useEffect(() => () => stopPlayback(false), [stopPlayback]);

  const loadDecoded = useCallback(
    (name: string, sizeBytes: number, sampleRate: number, rawChannels: Float32Array[]) => {
      stopPlayback(true);
      const channels = downmixToStereo(rawChannels);
      const durationSec = (channels[0]?.length ?? 0) / sampleRate;
      renderCacheRef.current = null;
      setRenderStats(null);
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
        durationSec > LONG_DURATION_SEC
          ? `Durasi file ${formatTime(durationSec)} — cukup panjang. Proses pitch/speed bisa makan waktu beberapa detik, dan file sebesar ini biasanya perlu dipotong dulu sebelum upload ke mana pun.`
          : rawChannels.length > 2
            ? `File aslinya ${rawChannels.length} channel, diringkas ke stereo buat diedit.`
            : null,
      );
    },
    [stopPlayback],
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
      try {
        const arrayBuffer = await file.arrayBuffer();
        const ctx = new AudioContext();
        const decoded = await ctx.decodeAudioData(arrayBuffer);
        await ctx.close();
        const channels: Float32Array[] = [];
        for (let c = 0; c < decoded.numberOfChannels; c++) {
          channels.push(decoded.getChannelData(c).slice());
        }
        loadDecoded(file.name, file.size, decoded.sampleRate, channels);
      } catch {
        setError(
          "Browser kamu tidak bisa membaca file ini. Format yang umumnya didukung: MP3, WAV, OGG, M4A/AAC, FLAC (tergantung browser). Coba convert dulu ke MP3/WAV, atau pakai browser lain.",
        );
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

  const renderProcessed = useCallback(async (): Promise<ProcessResult | null> => {
    if (!audio) return null;
    const key = `${audio.name}|${audio.sizeBytes}|${JSON.stringify(settings)}`;
    if (renderCacheRef.current?.key === key) return renderCacheRef.current.result;
    setBusy("render");
    // Kasih kesempatan UI menggambar status "memproses" sebelum kerja berat.
    await new Promise((resolve) => setTimeout(resolve, 30));
    try {
      const result = processAudio(
        { sampleRate: audio.sampleRate, channels: audio.channels },
        settings,
      );
      renderCacheRef.current = { key, result };
      setRenderStats(result);
      return result;
    } finally {
      setBusy(null);
    }
  }, [audio, settings]);

  const play = useCallback(
    async (fromFrac?: number) => {
      const result = await renderProcessed();
      if (!result || result.durationSec <= 0) return;
      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new AudioContext();
      }
      const ctx = audioCtxRef.current;
      await ctx.resume();
      stopPlayback(false);

      const buffer = ctx.createBuffer(
        result.channels.length,
        result.channels[0].length,
        result.sampleRate,
      );
      result.channels.forEach((ch, i) => buffer.copyToChannel(ch.slice(), i));

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = loop;
      source.connect(ctx.destination);

      const offsetFrac = fromFrac ?? playheadFracRef.current;
      const offsetSec = Math.min(offsetFrac, 0.999) * result.durationSec;
      const token = ++playTokenRef.current;
      startedAtRef.current = ctx.currentTime;
      startOffsetRef.current = offsetSec;
      sourceRef.current = source;
      setPlaying(true);
      source.onended = () => {
        if (playTokenRef.current === token && !loop) stopPlayback(true);
      };
      source.start(0, offsetSec);

      let lastTextUpdate = 0;
      const tick = () => {
        if (playTokenRef.current !== token) return;
        const elapsed = ctx.currentTime - startedAtRef.current + startOffsetRef.current;
        const frac = loop
          ? (elapsed / result.durationSec) % 1
          : Math.min(1, elapsed / result.durationSec);
        playheadFracRef.current = frac;
        drawWaveform();
        if (ctx.currentTime - lastTextUpdate > 0.25) {
          lastTextUpdate = ctx.currentTime;
          setPositionSec(frac * result.durationSec);
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [drawWaveform, loop, renderProcessed, stopPlayback],
  );

  const pause = useCallback(() => {
    const ctx = audioCtxRef.current;
    if (ctx && renderCacheRef.current) {
      const elapsed = ctx.currentTime - startedAtRef.current + startOffsetRef.current;
      const duration = renderCacheRef.current.result.durationSec;
      const frac = loop ? (elapsed / duration) % 1 : Math.min(1, elapsed / duration);
      playheadFracRef.current = frac;
      setPositionSec(frac * duration);
    }
    stopPlayback(false);
    drawWaveform();
  }, [drawWaveform, loop, stopPlayback]);

  const seekFromCanvas = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!audio) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const originalPos = frac * audio.durationSec;
    const trimDur = settings.trimEndSec - settings.trimStartSec;
    if (trimDur <= 0) return;
    const processedFrac = Math.min(
      1,
      Math.max(0, (originalPos - settings.trimStartSec) / trimDur),
    );
    playheadFracRef.current = processedFrac;
    setPositionSec(processedFrac * outputDuration);
    drawWaveform();
    if (playing) void play(processedFrac);
  };

  const exportAudio = async () => {
    if (!audio || busy) return;
    setBusy("export");
    setError(null);
    try {
      const result = await renderProcessed();
      if (!result || result.durationSec <= 0) {
        setError("Hasil proses kosong — cek lagi titik trim-nya ya.");
        return;
      }
      let bytes: Uint8Array;
      let mime: string;
      if (exportFormat === "wav") {
        bytes = encodeWavPcm16(result);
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
        const total = parts.reduce((sum, p) => sum + p.length, 0);
        bytes = new Uint8Array(total);
        let offset = 0;
        for (const part of parts) {
          bytes.set(part, offset);
          offset += part.length;
        }
        mime = exportFormat === "mp3" ? "audio/mpeg" : "audio/ogg";
      }

      const baseName = audio.name.replace(/\.[^.]+$/, "").replace(/[^\w\- ]+/g, "").trim() || "audio";
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mime });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${baseName}-cresttools.${exportFormat}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setNotice(
        `Export ${exportFormat.toUpperCase()} beres: ${link.download} (${formatBytes(bytes.length)}, durasi ${formatTime(result.durationSec)}).`,
      );
    } catch {
      setError("Export gagal di browser ini. Coba format WAV, atau file yang lebih pendek.");
    } finally {
      setBusy(null);
    }
  };

  const update = (patch: Partial<ProcessOptions>) => {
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
    stopPlayback(true);
    setSettings({ ...DEFAULT_SETTINGS, trimStartSec: 0, trimEndSec: audio.durationSec });
    setRenderStats(null);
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
              <strong>file tidak naik server</strong>.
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
              role="button"
              tabIndex={0}
              aria-label="Upload file audio"
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") fileInputRef.current?.click();
              }}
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
              className={`crest-panel flex cursor-pointer flex-col items-center justify-center p-10 text-center lg:col-span-7 ${
                dragging ? "outline outline-2 outline-[#0369a1]" : ""
              }`}
            >
              <FileUp className="h-10 w-10 text-[#0369a1]" />
              <p className="mt-4 text-sm font-extrabold text-neutral-950">
                Tarik file audio ke sini, atau klik buat pilih
              </p>
              <p className="mt-2 max-w-md text-xs leading-relaxed text-neutral-600">
                MP3, WAV, OGG, M4A, FLAC sejauh browser kamu bisa membacanya.
                Maks 25 MB, diproses lokal di browser.
              </p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  loadSample();
                }}
                className="crest-btn mt-6 px-4 py-2.5 text-xs"
              >
                <Music className="h-4 w-4" />
                Belum punya file? Coba nada contoh
              </button>
            </div>
            <div className="crest-panel h-fit p-6 lg:col-span-5">
              <h2 className="text-sm font-extrabold text-neutral-950">Bisa ngapain aja?</h2>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-neutral-700">
                <li><strong>Trim</strong> — potong bagian yang kepakai aja.</li>
                <li><strong>Fade in/out</strong> — masuk dan keluarnya halus.</li>
                <li><strong>Speed 0.5–2x</strong> — tempo berubah, pitch tetap.</li>
                <li><strong>Pitch ±12 semitone</strong> — nada naik/turun, durasi tetap.</li>
                <li><strong>Gain + normalize</strong> — volume pas, peak aman di -1 dB.</li>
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
                  onClick={seekFromCanvas}
                  aria-label="Waveform audio, klik buat lompat posisi"
                  className="mt-5 h-40 w-full cursor-pointer rounded-xl border-2 border-[#171717] bg-white"
                />
                <div className="mt-2 flex justify-between font-mono text-[11px] text-neutral-500">
                  <span>0:00.0</span>
                  <span>
                    region biru = yang di-export · klik waveform buat seek
                  </span>
                  <span>{formatTime(audio.durationSec)}</span>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => (playing ? pause() : void play())}
                    disabled={busy !== null}
                    className="crest-btn crest-btn-primary px-5 py-3 text-xs"
                  >
                    {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    {busy === "render"
                      ? "Memproses…"
                      : playing
                        ? "Pause"
                        : "Putar hasil edit"}
                  </button>
                  <button
                    type="button"
                    onClick={() => stopPlayback(true)}
                    className="crest-btn px-4 py-3 text-xs"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Dari awal
                  </button>
                  <button
                    type="button"
                    aria-pressed={loop}
                    onClick={() => setLoop((v) => !v)}
                    className={`crest-btn px-4 py-3 text-xs ${
                      loop ? "crest-btn-dark" : ""
                    }`}
                  >
                    <Repeat className="h-4 w-4" />
                    Loop
                  </button>
                  <span className="font-mono text-xs text-neutral-600">
                    {formatTime(positionSec)} / {formatTime(outputDuration)} hasil
                  </span>
                </div>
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
                    disabled={busy !== null}
                    className="crest-btn crest-btn-primary px-5 py-3 text-xs"
                  >
                    <Download className="h-4 w-4" />
                    {busy === "export" ? "Meng-export…" : `Download ${exportFormat.toUpperCase()}`}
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
                onChange={(v) => update({ gainDb: v })}
              />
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
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="mt-5">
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
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 w-full accent-[#0369a1]"
      />
    </div>
  );
}

// Mesin Audio Editor CrestTools — fungsi murni atas Float32Array per channel.
//
// Semua proses jalan 100% di browser user (file tidak naik server), dan karena
// fungsinya murni tanpa Web Audio API, mesin ini bisa diuji di Node pakai
// sinyal sintetis.
//
// Urutan pipeline processAudio:
//   trim -> pitch (resample + time-stretch balik) -> speed (time-stretch)
//        -> fade -> gain -> normalize (kalau aktif, paling akhir)
// Fade diterapkan setelah stretch supaya durasi fade dihitung dalam waktu
// hasil akhir, bukan waktu file asli. Normalize terakhir supaya peak akhir
// persis di target walau gain dinaikkan.

export interface AudioDataLike {
  sampleRate: number;
  channels: Float32Array[];
}

export interface ProcessOptions {
  trimStartSec: number;
  trimEndSec: number;
  fadeInSec: number;
  fadeOutSec: number;
  gainDb: number;
  normalize: boolean;
  /** 0.5 = setengah kecepatan (durasi 2x), 2 = dua kali kecepatan. */
  speed: number;
  /** Semitone, -12..+12. Terpisah dari speed. */
  pitchSemitones: number;
}

export interface ProcessResult extends AudioDataLike {
  durationSec: number;
  peak: number;
  /** Sampel yang melewati ±1.0 (bakal clipping saat export). */
  clippedSamples: number;
}

export const NORMALIZE_TARGET_DB = -1;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function channelLength(channels: Float32Array[]): number {
  return channels[0]?.length ?? 0;
}

export function peakOf(channels: Float32Array[]): number {
  let peak = 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      const v = Math.abs(ch[i]);
      if (v > peak) peak = v;
    }
  }
  return peak;
}

export function countClipped(channels: Float32Array[]): number {
  let count = 0;
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      if (Math.abs(ch[i]) > 1) count++;
    }
  }
  return count;
}

/** Potong semua channel ke rentang sampel [start, end). Rentang penuh
 *  mengembalikan channel apa adanya dan rentang sebagian mengembalikan
 *  view (subarray), BUKAN salinan — pemanggil tidak boleh memutasi hasilnya
 *  kecuali dia pemilik buffer aslinya. Ini disengaja buat hemat memori. */
export function trimChannels(
  channels: Float32Array[],
  startSample: number,
  endSample: number,
): Float32Array[] {
  const len = channelLength(channels);
  const start = clamp(Math.floor(startSample), 0, len);
  const end = clamp(Math.floor(endSample), start, len);
  if (start === 0 && end === len) return channels;
  return channels.map((ch) => ch.subarray(start, end));
}

/** Fade linear di awal/akhir. Mengubah salinan, input tidak disentuh. */
export function applyFade(
  channels: Float32Array[],
  fadeInSamples: number,
  fadeOutSamples: number,
): Float32Array[] {
  const len = channelLength(channels);
  const fadeIn = clamp(Math.floor(fadeInSamples), 0, len);
  const fadeOut = clamp(Math.floor(fadeOutSamples), 0, len);
  // Identitas: jangan salin. Lagu penuh satu salinan bisa ~88 MiB, dan
  // salinan sia-sia bertumpuk itu yang bikin tab Chrome crash (OOM).
  if (fadeIn === 0 && fadeOut === 0) return channels;
  return channels.map((ch) => {
    const out = ch.slice();
    for (let i = 0; i < fadeIn; i++) {
      out[i] *= fadeIn <= 1 ? 1 : i / (fadeIn - 1);
    }
    for (let i = 0; i < fadeOut; i++) {
      const idx = len - 1 - i;
      out[idx] *= fadeOut <= 1 ? 1 : i / (fadeOut - 1);
    }
    return out;
  });
}

export function applyGainDb(channels: Float32Array[], gainDb: number): Float32Array[] {
  const factor = Math.pow(10, gainDb / 20);
  if (factor === 1) return channels;
  return channels.map((ch) => {
    const out = new Float32Array(ch.length);
    for (let i = 0; i < ch.length; i++) out[i] = ch[i] * factor;
    return out;
  });
}

/** Naik/turunkan volume supaya peak persis di targetDb (default -1 dB). */
export function normalizeChannels(
  channels: Float32Array[],
  targetDb: number = NORMALIZE_TARGET_DB,
): Float32Array[] {
  const peak = peakOf(channels);
  if (peak === 0) return channels;
  const target = Math.pow(10, targetDb / 20);
  const factor = target / peak;
  if (factor === 1) return channels;
  return channels.map((ch) => {
    const out = new Float32Array(ch.length);
    for (let i = 0; i < ch.length; i++) out[i] = ch[i] * factor;
    return out;
  });
}

/**
 * Resample linear: panjang hasil = panjang input * lengthFactor.
 * lengthFactor < 1 menaikkan frekuensi (pitch naik), > 1 menurunkannya.
 * Interpolasi linear sederhana — cukup buat SFX/voice, pitch ekstrem bisa
 * terdengar artefak (disebut apa adanya di UI).
 */
export function resampleChannels(
  channels: Float32Array[],
  lengthFactor: number,
): Float32Array[] {
  const inLen = channelLength(channels);
  if (inLen === 0 || lengthFactor <= 0) return channels.map(() => new Float32Array(0));
  if (Math.abs(lengthFactor - 1) < 0.0001) return channels;
  const outLen = Math.max(1, Math.round(inLen * lengthFactor));
  const step = inLen / outLen;
  return channels.map((ch) => {
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const pos = i * step;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const a = ch[idx] ?? 0;
      const b = ch[idx + 1] ?? a;
      out[i] = a + (b - a) * frac;
    }
    return out;
  });
}

/**
 * Time-stretch WSOLA: ubah durasi tanpa mengubah pitch.
 * factor = rasio durasi hasil / durasi input (2 = dua kali lebih panjang).
 * Pencarian offset terbaik memakai korelasi terdesimasi supaya file panjang
 * tetap masuk akal dihitung di browser; offset yang sama dipakai semua
 * channel biar stereo image tidak bergeser.
 */
export function timeStretchChannels(
  channels: Float32Array[],
  factor: number,
): Float32Array[] {
  const inLen = channelLength(channels);
  if (inLen === 0 || factor <= 0) return channels.map(() => new Float32Array(0));
  const ratio = clamp(factor, 0.25, 4);
  if (Math.abs(ratio - 1) < 0.001) return channels;

  const windowSize = 1024;
  const synthHop = 256;
  const overlap = windowSize - synthHop;
  const searchRange = 384;
  const candidateStep = 8;
  const pointStep = 16;

  const outLen = Math.max(1, Math.round(inLen * ratio));
  const out = channels.map(() => new Float32Array(outLen + windowSize));
  const windowSum = new Float32Array(outLen + windowSize);
  const hann = new Float32Array(windowSize);
  for (let i = 0; i < windowSize; i++) {
    hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (windowSize - 1));
  }

  for (let outPos = 0; outPos < outLen; outPos += synthHop) {
    const nominal = Math.round(outPos / ratio);
    let bestStart = clamp(nominal, 0, Math.max(0, inLen - 1));

    if (outPos > 0) {
      // Cari kandidat frame yang paling nyambung dengan overlap yang sudah
      // tersintesis (dinormalisasi windowSum), diukur terdesimasi.
      let bestScore = -Infinity;
      const compareLen = Math.min(overlap, outLen - outPos);
      const from = Math.max(0, nominal - searchRange);
      const to = Math.min(inLen - 1, nominal + searchRange);
      for (let cand = from; cand <= to; cand += candidateStep) {
        let dot = 0;
        let candEnergy = 0;
        let refEnergy = 0;
        for (let c = 0; c < channels.length; c++) {
          const input = channels[c];
          const output = out[c];
          for (let i = 0; i < compareLen; i += pointStep) {
            const w = windowSum[outPos + i];
            if (w < 0.2) continue;
            const ref = output[outPos + i] / w;
            const sample = input[cand + i] ?? 0;
            dot += ref * sample;
            candEnergy += sample * sample;
            refEnergy += ref * ref;
          }
        }
        const denom = Math.sqrt(candEnergy * refEnergy);
        const score = denom > 0 ? dot / denom : 0;
        if (score > bestScore) {
          bestScore = score;
          bestStart = cand;
        }
      }
    }

    for (let c = 0; c < channels.length; c++) {
      const input = channels[c];
      const output = out[c];
      for (let i = 0; i < windowSize; i++) {
        output[outPos + i] += (input[bestStart + i] ?? 0) * hann[i];
      }
    }
    for (let i = 0; i < windowSize; i++) {
      windowSum[outPos + i] += hann[i];
    }
  }

  return out.map((ch) => {
    const result = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      result[i] = windowSum[i] > 0.0001 ? ch[i] / windowSum[i] : 0;
    }
    return result;
  });
}

/** Pitch shift independen: resample lalu time-stretch balik ke durasi semula. */
export function pitchShiftChannels(
  channels: Float32Array[],
  semitones: number,
): Float32Array[] {
  const semi = clamp(semitones, -12, 12);
  if (Math.abs(semi) < 0.01) return channels;
  const freqRatio = Math.pow(2, semi / 12);
  const resampled = resampleChannels(channels, 1 / freqRatio);
  return timeStretchChannels(resampled, freqRatio);
}

/** Ubah kecepatan tanpa mengubah pitch. speed 2 = durasi setengah. */
export function speedChannels(channels: Float32Array[], speed: number): Float32Array[] {
  const s = clamp(speed, 0.5, 2);
  if (Math.abs(s - 1) < 0.001) return channels;
  return timeStretchChannels(channels, 1 / s);
}

/** Channel > 2 diringkas ke stereo (rata-rata genap/ganjil), mono tetap mono. */
export function downmixToStereo(channels: Float32Array[]): Float32Array[] {
  if (channels.length <= 2) return channels;
  const len = channelLength(channels);
  const left = new Float32Array(len);
  const right = new Float32Array(len);
  let leftCount = 0;
  let rightCount = 0;
  channels.forEach((ch, idx) => {
    const target = idx % 2 === 0 ? left : right;
    if (idx % 2 === 0) leftCount++;
    else rightCount++;
    for (let i = 0; i < len; i++) target[i] += ch[i];
  });
  for (let i = 0; i < len; i++) {
    left[i] /= Math.max(1, leftCount);
    right[i] /= Math.max(1, rightCount);
  }
  return [left, right];
}

export function processAudio(
  data: AudioDataLike,
  options: ProcessOptions,
  // inputOwned=true berarti buffer input milik pemanggil khusus buat render
  // ini (mis. salinan region trim yang di-transfer ke worker), jadi fade/
  // gain/normalize boleh memutasi di tempat tanpa salinan baru. Tanpa flag
  // ini input tidak pernah dimutasi: langkah yang mengubah sampel menyalin.
  opts?: { inputOwned?: boolean },
): ProcessResult {
  const { sampleRate } = data;
  const totalSec = channelLength(data.channels) / sampleRate;
  const trimStart = clamp(options.trimStartSec, 0, totalSec);
  const trimEnd = clamp(options.trimEndSec, trimStart, totalSec);
  let owned = opts?.inputOwned ?? false;

  let channels = trimChannels(
    data.channels,
    Math.round(trimStart * sampleRate),
    Math.round(trimEnd * sampleRate),
  );
  if (Math.abs(options.pitchSemitones) >= 0.01) {
    channels = pitchShiftChannels(channels, options.pitchSemitones);
    owned = true; // hasil resample/stretch adalah buffer baru milik kita
  }
  if (Math.abs(clamp(options.speed, 0.5, 2) - 1) >= 0.001) {
    channels = speedChannels(channels, options.speed);
    owned = true;
  }

  const fadeIn = Math.round(Math.max(0, options.fadeInSec) * sampleRate);
  const fadeOut = Math.round(Math.max(0, options.fadeOutSec) * sampleRate);
  if (fadeIn > 0 || fadeOut > 0) {
    if (owned) {
      const len = channelLength(channels);
      const fi = clamp(fadeIn, 0, len);
      const fo = clamp(fadeOut, 0, len);
      for (const ch of channels) {
        for (let i = 0; i < fi; i++) ch[i] *= fi <= 1 ? 1 : i / (fi - 1);
        for (let i = 0; i < fo; i++) {
          ch[len - 1 - i] *= fo <= 1 ? 1 : i / (fo - 1);
        }
      }
    } else {
      channels = applyFade(channels, fadeIn, fadeOut);
      owned = true;
    }
  }

  const gainDb = clamp(options.gainDb, -24, 24);
  if (gainDb !== 0) {
    if (owned) {
      const factor = Math.pow(10, gainDb / 20);
      for (const ch of channels) {
        for (let i = 0; i < ch.length; i++) ch[i] *= factor;
      }
    } else {
      channels = applyGainDb(channels, gainDb);
      owned = true;
    }
  }
  if (options.normalize) {
    if (owned) {
      const peak = peakOf(channels);
      if (peak > 0) {
        const factor = Math.pow(10, NORMALIZE_TARGET_DB / 20) / peak;
        if (factor !== 1) {
          for (const ch of channels) {
            for (let i = 0; i < ch.length; i++) ch[i] *= factor;
          }
        }
      }
    } else {
      channels = normalizeChannels(channels, NORMALIZE_TARGET_DB);
    }
  }

  return {
    sampleRate,
    channels,
    durationSec: channelLength(channels) / sampleRate,
    peak: peakOf(channels),
    clippedSamples: countClipped(channels),
  };
}

/** Perkiraan durasi hasil tanpa benar-benar memproses (buat label UI). */
export function estimateOutputDurationSec(
  inputDurationSec: number,
  options: Pick<ProcessOptions, "trimStartSec" | "trimEndSec" | "speed">,
): number {
  const trimmed = Math.max(
    0,
    Math.min(options.trimEndSec, inputDurationSec) - Math.max(0, options.trimStartSec),
  );
  return trimmed / clamp(options.speed, 0.5, 2);
}

export interface WaveformPeak {
  min: number;
  max: number;
}

/** Min/max per bucket lintas channel, buat gambar waveform di canvas. */
export function computePeaks(channels: Float32Array[], buckets: number): WaveformPeak[] {
  const len = channelLength(channels);
  const result: WaveformPeak[] = [];
  if (len === 0 || buckets <= 0) return result;
  const perBucket = len / buckets;
  for (let b = 0; b < buckets; b++) {
    const start = Math.floor(b * perBucket);
    const end = Math.max(start + 1, Math.floor((b + 1) * perBucket));
    let min = Infinity;
    let max = -Infinity;
    for (const ch of channels) {
      for (let i = start; i < end && i < len; i++) {
        if (ch[i] < min) min = ch[i];
        if (ch[i] > max) max = ch[i];
      }
    }
    result.push({
      min: Number.isFinite(min) ? min : 0,
      max: Number.isFinite(max) ? max : 0,
    });
  }
  return result;
}

/** Encode WAV PCM 16-bit interleaved. Sampel di luar ±1 di-clamp. */
export function encodeWavPcm16(data: AudioDataLike): Uint8Array {
  const channels = data.channels.length > 0 ? data.channels : [new Float32Array(0)];
  const numChannels = channels.length;
  const len = channelLength(channels);
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = len * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true); // ukuran chunk fmt
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, data.sampleRate, true);
  view.setUint32(28, data.sampleRate * blockAlign, true); // byte rate
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = clamp(channels[c][i] ?? 0, -1, 1);
      view.setInt16(offset, Math.round(sample * 32767), true);
      offset += 2;
    }
  }
  return new Uint8Array(buffer);
}

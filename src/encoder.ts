import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';

export type PlatformId = 'tiktok' | 'instagram_story' | 'instagram_reels' | 'instagram_feed';
export type FrameRateCap = 30 | 60;

export interface PlatformPreset {
  id: PlatformId;
  label: string;
  shortTag: string;
  maxRateMbps: Record<FrameRateCap, number>;
  audioBitrate: string;
  audioSampleRate: number;
}

export interface SourceProbe {
  width: number;
  height: number;
  durationSec: number;
  fps: number | null;
  hasAudio: boolean;
}

export interface EncodeOptions {
  platform: PlatformId;
  maxFps: FrameRateCap;
  hasAudio?: boolean;
  inputName: string;
  outputName: string;
  /** Cap encoder threads in WASM multi-thread mode to avoid pthread deadlocks. */
  threads?: number;
}

export interface EncodeResult {
  blob: Blob;
  url: string;
  outputName: string;
  sizeBytes: number;
  multiThreaded: boolean;
}

export const LARGE_FILE_BYTES = 100 * 1024 * 1024; // 100 MB warning threshold

export const PLATFORM_PRESETS: Record<PlatformId, PlatformPreset> = {
  tiktok: {
    id: 'tiktok',
    label: 'TikTok',
    shortTag: 'tiktok',
    maxRateMbps: { 30: 16, 60: 20 },
    audioBitrate: '192k',
    audioSampleRate: 48000,
  },
  instagram_story: {
    id: 'instagram_story',
    label: 'Instagram Story',
    shortTag: 'ig-story',
    maxRateMbps: { 30: 14, 60: 18 },
    audioBitrate: '192k',
    audioSampleRate: 48000,
  },
  instagram_reels: {
    id: 'instagram_reels',
    label: 'Instagram Reels',
    shortTag: 'ig-reels',
    maxRateMbps: { 30: 14, 60: 18 },
    audioBitrate: '192k',
    audioSampleRate: 48000,
  },
  instagram_feed: {
    id: 'instagram_feed',
    label: 'Instagram Feed',
    shortTag: 'ig-feed',
    maxRateMbps: { 30: 14, 60: 18 },
    audioBitrate: '192k',
    audioSampleRate: 48000,
  },
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${mb.toFixed(1)} MB`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function buildOutputFileName(
  originalName: string,
  platform: PlatformId,
  maxFps: FrameRateCap,
): string {
  const base = originalName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'video';
  return `${base}-${PLATFORM_PRESETS[platform].shortTag}-${maxFps}fps.mp4`;
}

export function parseProbeLog(logText: string): { fps: number | null; hasAudio: boolean } {
  const videoLine = logText.split('\n').find((line) => line.includes('Video:'));
  let fps: number | null = null;
  if (videoLine) {
    const fpsMatch = videoLine.match(/(\d+(?:\.\d+)?)\s*fps/i);
    if (fpsMatch) {
      const parsed = Number.parseFloat(fpsMatch[1]);
      if (Number.isFinite(parsed) && parsed > 0) fps = parsed;
    }
  }
  const hasAudio = /Stream\s+#\d+:\d+.*Audio:/i.test(logText);
  return { fps, hasAudio };
}

export function parseProgressTime(logLine: string): number | null {
  const match = logLine.match(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const hours = Number.parseInt(match[1], 10);
  const mins = Number.parseInt(match[2], 10);
  const secs = Number.parseFloat(match[3]);
  const total = hours * 3600 + mins * 60 + secs;
  return Number.isFinite(total) ? total : null;
}

export function buildEncodeArgs(opts: EncodeOptions): string[] {
  const preset = PLATFORM_PRESETS[opts.platform];
  const maxRate = preset.maxRateMbps[opts.maxFps];
  const bufSize = maxRate * 2;

  const args: string[] = [
    '-i', opts.inputName,
    '-map', '0:v:0',
    // Normalize to a Full HD canvas while preserving aspect ratio; this upscales
    // smaller sources and downscales larger ones for consistent playback delivery.
    '-vf', 'scale=1920:1920:force_original_aspect_ratio=decrease:force_divisible_by=2',
    '-c:v', 'libx264',
    '-profile:v', 'high',
    '-level:v', '4.2',
    '-pix_fmt', 'yuv420p',
    // Keep encoding responsive while giving detailed footage more bitrate headroom.
    '-preset', 'fast',
    '-crf', '14',
    '-maxrate', `${maxRate}M`,
    '-bufsize', `${bufSize}M`,
    // Cap frame rate downward only; lower-fps sources keep their original rate.
    '-fpsmax', String(opts.maxFps),
    '-color_primaries', 'bt709',
    '-color_trc', 'bt709',
    '-colorspace', 'bt709',
    '-movflags', '+faststart',
    '-metadata', 'comment=@y7viez on tiktok',
  ];

  if (opts.threads && opts.threads > 0) {
    args.push('-threads', String(opts.threads));
  }

  if (opts.hasAudio === false) {
    args.push('-an');
  } else {
    // Trailing '?' keeps silent videos working in a single exec() without a separate probe.
    args.push(
      '-map', '0:a:0?',
      '-c:a', 'aac',
      '-b:a', preset.audioBitrate,
      '-ar', String(preset.audioSampleRate),
      '-ac', '2',
    );
  }

  args.push('-y', opts.outputName);
  return args;
}

export async function readVideoDimensions(file: File): Promise<{
  width: number;
  height: number;
  durationSec: number;
  fps: number | null;
}> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.onloadedmetadata = () => {
        const result: { width: number; height: number; durationSec: number; fps: number | null } = {
          width: video.videoWidth || 0,
          height: video.videoHeight || 0,
          durationSec: Number.isFinite(video.duration) ? video.duration : 0,
          fps: null,
        };
        const frameVideo = video as HTMLVideoElement & {
          requestVideoFrameCallback?: (callback: (now: number) => void) => number;
          cancelVideoFrameCallback?: (id: number) => void;
        };
        if (!frameVideo.requestVideoFrameCallback) { resolve(result); return; }
        let frames = 0;
        let first = 0;
        let last = 0;
        let callbackId = 0;
        let finished = false;
        const finish = () => {
          if (finished) return;
          finished = true;
          if (callbackId) frameVideo.cancelVideoFrameCallback?.(callbackId);
          frameVideo.pause();
          result.fps = frames > 1 && last > first ? (frames - 1) * 1000 / (last - first) : null;
          resolve(result);
        };
        const sample = (now: number) => {
          if (!first) first = now;
          last = now;
          frames += 1;
          if (now - first >= 650) { finish(); return; }
          callbackId = frameVideo.requestVideoFrameCallback!(sample);
        };
        void video.play().then(() => {
          callbackId = frameVideo.requestVideoFrameCallback!(sample);
          setTimeout(() => {
            finish();
          }, 1400);
        }).catch(() => resolve(result));
      };
      video.onerror = () => reject(new Error('Could not read video metadata. Try an MP4, MOV, or WebM file.'));
      video.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

const CORE_VERSION = '0.12.6';
const CORE_ST_BASE = `https://unpkg.com/@ffmpeg/core@${CORE_VERSION}/dist/esm`;
const CORE_MT_BASE = `https://unpkg.com/@ffmpeg/core-mt@${CORE_VERSION}/dist/esm`;

let cachedFfmpeg: FFmpeg | null = null;
let cachedMultiThreaded = false;

export function isMultiThreadSupported(): boolean {
  return typeof window !== 'undefined' && window.crossOriginIsolated === true && typeof SharedArrayBuffer !== 'undefined';
}

export function cancelActiveEncode(): void {
  if (!cachedFfmpeg) return;
  try { cachedFfmpeg.terminate(); } catch { /* encoder may already be stopped */ }
  cachedFfmpeg = null;
  cachedMultiThreaded = false;
}

export async function loadFfmpeg(
  onStatus?: (message: string) => void,
  forceSingleThread = false,
): Promise<{ ffmpeg: FFmpeg; multiThreaded: boolean }> {
  if (cachedFfmpeg && cachedFfmpeg.loaded && !(forceSingleThread && cachedMultiThreaded)) {
    return { ffmpeg: cachedFfmpeg, multiThreaded: cachedMultiThreaded };
  }

  if (forceSingleThread && cachedFfmpeg) {
    try { cachedFfmpeg.terminate(); } catch { /* ignore */ }
    cachedFfmpeg = null;
    cachedMultiThreaded = false;
  }

  const ffmpeg = new FFmpeg();
  const tryMt = !forceSingleThread && isMultiThreadSupported();

  if (tryMt) {
    try {
      onStatus?.('Loading encoder (multi-thread)…');
      await ffmpeg.load({
        coreURL: await toBlobURL(`${CORE_MT_BASE}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${CORE_MT_BASE}/ffmpeg-core.wasm`, 'application/wasm'),
        workerURL: await toBlobURL(`${CORE_MT_BASE}/ffmpeg-core.worker.js`, 'text/javascript'),
      });
      cachedFfmpeg = ffmpeg;
      cachedMultiThreaded = true;
      return { ffmpeg, multiThreaded: true };
    } catch {
      onStatus?.('Multi-thread unavailable — switching to single-thread…');
    }
  } else {
    onStatus?.('Loading encoder (single-thread)…');
  }

  const fallback = new FFmpeg();
  await fallback.load({
    coreURL: await toBlobURL(`${CORE_ST_BASE}/ffmpeg-core.js`, 'text/javascript'),
    wasmURL: await toBlobURL(`${CORE_ST_BASE}/ffmpeg-core.wasm`, 'application/wasm'),
  });
  cachedFfmpeg = fallback;
  cachedMultiThreaded = false;
  return { ffmpeg: fallback, multiThreaded: false };
}

const MT_STALL_TIMEOUT_MS = 10_000;

async function runEncodePass(
  file: File,
  platform: PlatformId,
  maxFps: FrameRateCap,
  durationSec: number,
  forceSingleThread: boolean,
  onProgress: (ratio: number, status: string) => void,
): Promise<EncodeResult> {
  const { ffmpeg, multiThreaded } = await loadFfmpeg(
    (msg) => onProgress(0, msg),
    forceSingleThread,
  );

  const ext = file.name.match(/\.[^.]+$/)?.[0]?.toLowerCase() || '.mp4';
  const inputName = `input${ext}`;
  const outputName = buildOutputFileName(file.name, platform, maxFps);
  const modeLabel = multiThreaded ? 'multi-thread' : 'single-thread';

  let bestRatio = 0.05;
  let sawFrameProgress = false;
  const emitProgress = (ratio: number, status: string) => {
    const clamped = Math.max(bestRatio, Math.min(0.99, ratio));
    bestRatio = clamped;
    onProgress(clamped, status);
  };

  const logHandler = ({ message }: { message: string }) => {
    const trimmed = message.trim();
    const timeSec = parseProgressTime(trimmed);
    if (timeSec !== null) {
      sawFrameProgress = true;
      if (durationSec > 0) {
        emitProgress(
          0.05 + (timeSec / durationSec) * 0.94,
          `Encoding (${modeLabel}) · ${formatDuration(timeSec)} / ${formatDuration(durationSec)}`,
        );
      } else {
        onProgress(bestRatio, `Encoding (${modeLabel}) · ${formatDuration(timeSec)}`);
      }
      return;
    }
    if (!sawFrameProgress && trimmed.length > 0 && !trimmed.startsWith('configuration:')) {
      onProgress(bestRatio, `${modeLabel}: ${trimmed.slice(0, 64)}`);
    }
  };
  const progressHandler = ({ progress }: { progress: number }) => {
    if (Number.isFinite(progress) && progress > 0) {
      sawFrameProgress = true;
      emitProgress(0.05 + progress * 0.94, `Encoding (${modeLabel})…`);
    }
  };

  ffmpeg.on('log', logHandler);
  ffmpeg.on('progress', progressHandler);

  let stallTimer: ReturnType<typeof setTimeout> | undefined;
  let stalled = false;
  try {
    onProgress(0.02, 'Reading source file…');
    await ffmpeg.writeFile(inputName, await fetchFile(file));

    const args = buildEncodeArgs({
      platform,
      maxFps,
      inputName,
      outputName,
      threads: multiThreaded ? 2 : undefined,
    });

    onProgress(0.05, `Encoding (${modeLabel})…`);

    const execPromise = ffmpeg.exec(args);
    let exitCode: number;

    if (multiThreaded) {
      const stallPromise = new Promise<never>((_, reject) => {
        stallTimer = setTimeout(() => {
          if (!sawFrameProgress) {
            stalled = true;
            reject(new Error('MT_STALL'));
          }
        }, MT_STALL_TIMEOUT_MS);
      });
      exitCode = await Promise.race([execPromise, stallPromise]);
    } else {
      exitCode = await execPromise;
    }

    if (exitCode !== 0) {
      throw new Error(`Encoder exited with code ${exitCode}. Please try another video file.`);
    }

    const data = await ffmpeg.readFile(outputName);
    if (!(data instanceof Uint8Array)) {
      throw new Error('Encoder produced an unexpected output format.');
    }

    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    const blob = new Blob([copy], { type: 'video/mp4' });
    const url = URL.createObjectURL(blob);
    onProgress(1, 'Ready');

    return {
      blob,
      url,
      outputName,
      sizeBytes: blob.size,
      multiThreaded,
    };
  } finally {
    if (stallTimer !== undefined) clearTimeout(stallTimer);
    ffmpeg.off('log', logHandler);
    ffmpeg.off('progress', progressHandler);
    if (!stalled) {
      try { await ffmpeg.deleteFile(inputName); } catch { /* ignore cleanup errors */ }
      try { await ffmpeg.deleteFile(outputName); } catch { /* ignore cleanup errors */ }
    }
  }
}

export async function encodeVideo(
  file: File,
  platform: PlatformId,
  maxFps: FrameRateCap,
  durationSec: number,
  onProgress: (ratio: number, status: string) => void,
): Promise<EncodeResult> {
  try {
    return await runEncodePass(file, platform, maxFps, durationSec, false, onProgress);
  } catch (err) {
    if (err instanceof Error && err.message === 'MT_STALL') {
      onProgress(0.05, 'Multi-thread stalled — switching to single-thread…');
      return await runEncodePass(file, platform, maxFps, durationSec, true, onProgress);
    }
    throw err;
  }
}

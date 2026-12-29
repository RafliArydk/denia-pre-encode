import './style.css';
import {
  LARGE_FILE_BYTES,
  PLATFORM_PRESETS,
  encodeVideo,
  cancelActiveEncode,
  formatBytes,
  formatDuration,
  isMultiThreadSupported,
  readVideoDimensions,
  type EncodeResult,
  type FrameRateCap,
  type PlatformId,
} from './encoder';

// Enable :active states on iOS Safari (transitions-dev 39-button-press-and-hover)
document.addEventListener('touchstart', () => {}, { passive: true });

interface AppState {
  file: File | null;
  width: number;
  height: number;
  durationSec: number;
  fps: number | null;
  platform: PlatformId;
  maxFps: FrameRateCap;
  busy: boolean;
  error: string | null;
  result: EncodeResult | null;
}

const state: AppState = {
  file: null,
  width: 0,
  height: 0,
  durationSec: 0,
  fps: null,
  platform: 'tiktok',
  maxFps: 30,
  busy: false,
  error: null,
  result: null,
};

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <main class="page">
    <aside class="rail">
      <div>
        <div class="brand-row">
          <h1 class="wordmark">denia</h1>
          <span class="seal" title="Prepare · Order" aria-hidden="true">整</span>
        </div>
        <p class="tagline">
          Quiet local pre-encoding for TikTok and Instagram. Your file never leaves this device.
        </p>
      </div>

      <footer class="colophon">
        <p>Original dimensions preserved.</p>
        <p>H.264 High · BT.709 · AAC 192 kbps</p>
        <p class="colophon-jp" aria-hidden="true">静かに整える</p>
      </footer>
    </aside>

    <section class="workspace" aria-label="Video preparation">
      <div class="workspace-top">
        <button
          type="button"
          class="theme-toggle t-press"
          id="theme-toggle"
          aria-label="Switch to dark mode"
          aria-pressed="false"
          title="Toggle theme"
        >
          <svg class="icon-moon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
          </svg>
          <svg class="icon-sun" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </svg>
        </button>
        <a
          class="creator-link t-press"
          href="https://www.tiktok.com/@y7vies"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open y7viez on Tiktok"
        >
          <img class="creator-avatar" id="creator-avatar" src="/logo.jpg" alt="" width="28" height="28" />
          <span>y7viez on Tiktok</span>
        </a>
      </div>
      <div class="section-header">
        <span class="eyebrow">Optimal Pre-Encode</span>
        <span class="mode-indicator" id="mode-indicator"></span>
      </div>

      <div class="t-dropzone" id="dropzone" role="button" tabindex="0" aria-label="Select or drop a video file">
        <input class="file-input" id="file-input" type="file" accept="video/*" />
        <span class="t-dropzone-icon" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 16V4" />
            <path d="m7 9 5-5 5 5" />
            <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
          </svg>
        </span>
        <span class="drop-title">Drop a video here</span>
        <span class="drop-hint">or click to choose MP4, MOV, or WebM</span>
      </div>

      <div class="source-card hidden" id="source-card">
        <div>
          <div class="source-name" id="source-name"></div>
          <div class="source-meta" id="source-meta"></div>
        </div>
        <button type="button" class="text-action" id="change-file">Change</button>
      </div>

      <div class="notice hidden" id="size-warning" role="status">
        <strong>Large file.</strong> Processing in the browser may take a while and use extra memory. You can still continue.
      </div>

      <div class="notice hidden" id="error-banner" role="alert"></div>

      <div class="controls">
        <div class="control-row">
          <span class="control-label" id="platform-label">Platform Preset</span>
          <div class="t-tabs" id="platform-tabs" role="tablist" aria-labelledby="platform-label">
            <span class="t-tabs-pill" aria-hidden="true"></span>
            <button type="button" class="t-tab" role="tab" data-platform-group="tiktok" aria-selected="true">TikTok</button>
            <button type="button" class="t-tab" role="tab" data-platform-group="instagram" aria-selected="false">Instagram</button>
          </div>
        </div>

        <div class="control-row hidden" id="format-row">
          <span class="control-label" id="format-label">Instagram Format</span>
          <div class="t-tabs" id="format-tabs" role="tablist" aria-labelledby="format-label">
            <span class="t-tabs-pill" aria-hidden="true"></span>
            <button type="button" class="t-tab" role="tab" data-platform="instagram_story" aria-selected="false">Story</button>
            <button type="button" class="t-tab" role="tab" data-platform="instagram_reels" aria-selected="true">Reels</button>
            <button type="button" class="t-tab" role="tab" data-platform="instagram_feed" aria-selected="false">Feed</button>
          </div>
        </div>

        <div class="control-row">
          <span class="control-label" id="fps-label">Frame-Rate Cap</span>
          <div class="t-tabs" id="fps-tabs" role="tablist" aria-labelledby="fps-label">
            <span class="t-tabs-pill" aria-hidden="true"></span>
            <button type="button" class="t-tab" role="tab" data-fps="30" aria-selected="true">30 fps</button>
            <button type="button" class="t-tab" role="tab" data-fps="60" aria-selected="false">60 fps</button>
          </div>
        </div>

        <p class="spec-line" id="spec-line"></p>
        <p class="spec-line" id="size-estimate">Estimated output size appears after selecting a video.</p>
      </div>

      <div class="action-row">
        <button type="button" class="btn t-press" id="encode-btn" disabled>Prepare Video</button>
        <button type="button" class="btn btn-ghost t-press hidden" id="cancel-btn">Cancel</button>
      </div>

      <div class="progress-block hidden" id="progress-block">
        <div class="progress-meta">
          <span id="progress-status">Preparing…</span>
          <span class="progress-pct" id="progress-pct">0%</span>
        </div>
        <div class="t-progress" id="progress-bar" role="progressbar" aria-label="Encoding progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
          <div class="t-progress-fill" id="progress-fill" style="--value: 0"></div>
          <div class="t-progress-sweep hidden" id="progress-sweep"></div>
        </div>
      </div>

      <div class="result-block hidden" id="result-block">
        <div class="result-heading">
          <span class="t-success-check" id="success-check" data-state="out" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </span>
          <h2 class="result-title">Prepared Output</h2>
        </div>

        <div class="comparison">
          <div>
            <div class="stat-label">Original</div>
            <div class="stat-value" id="stat-before"></div>
          </div>
          <div>
            <div class="stat-label">Prepared</div>
            <div class="stat-value" id="stat-after"></div>
          </div>
          <div>
            <div class="stat-label">Dimensions</div>
            <div class="stat-value" id="stat-dims"></div>
          </div>
          <div>
            <div class="stat-label">Bitrate · FPS</div>
            <div class="stat-value" id="stat-technical"></div>
          </div>
        </div>

        <video class="preview-video" id="preview-video" controls playsinline></video>
        <div class="compare-wrap">
          <div class="compare-grid">
            <div class="compare-panel">
              <span class="compare-panel-label">Original</span>
              <video class="compare-video" id="compare-before" muted playsinline controls></video>
            </div>
            <div class="compare-panel">
              <span class="compare-panel-label">Prepared</span>
              <video class="compare-video" id="compare-after" muted playsinline controls></video>
            </div>
          </div>
        </div>
        <details class="upload-guide">
          <summary>After download: enable HD upload</summary>
          <p><strong>TikTok:</strong> On the post screen, open More options and turn on Allow high-quality uploads / Upload HD if shown.</p>
          <p><strong>Instagram:</strong> Profile → menu → Settings and privacy → Data usage and media quality → turn on Upload at highest quality.</p>
          <p>Menu names can vary by app version and region.</p>
        </details>

        <div class="action-row" style="margin-top: 0;">
          <a class="btn t-press" id="download-link" download>Download MP4</a>
          <button type="button" class="btn btn-ghost t-press" id="reset-btn">Prepare Another</button>
        </div>
      </div>
    </section>
  </main>
`;

const themeToggle = document.querySelector<HTMLButtonElement>('#theme-toggle')!;
const syncThemeButton = () => {
  const isDark = document.documentElement.dataset.theme === 'dark';
  themeToggle.setAttribute('aria-pressed', String(isDark));
  themeToggle.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
};
syncThemeButton();
themeToggle.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('denia-theme', next);
  syncThemeButton();
});

const creatorAvatar = document.querySelector<HTMLImageElement>('#creator-avatar')!;
const showAvatarFallback = () => {
  const fallback = document.createElement('span');
  fallback.className = 'creator-avatar creator-avatar-fallback';
  fallback.setAttribute('aria-hidden', 'true');
  fallback.textContent = 'Y';
  creatorAvatar.replaceWith(fallback);
};
if (creatorAvatar.complete && creatorAvatar.naturalWidth === 0) {
  showAvatarFallback();
} else {
  creatorAvatar.addEventListener('error', showAvatarFallback, { once: true });
}

const dropzone = document.querySelector<HTMLDivElement>('#dropzone')!;
const fileInput = document.querySelector<HTMLInputElement>('#file-input')!;
const sourceCard = document.querySelector<HTMLDivElement>('#source-card')!;
const sourceName = document.querySelector<HTMLDivElement>('#source-name')!;
const sourceMeta = document.querySelector<HTMLDivElement>('#source-meta')!;
const changeFileBtn = document.querySelector<HTMLButtonElement>('#change-file')!;
const sizeWarning = document.querySelector<HTMLDivElement>('#size-warning')!;
const errorBanner = document.querySelector<HTMLDivElement>('#error-banner')!;
const specLine = document.querySelector<HTMLParagraphElement>('#spec-line')!;
const formatRow = document.querySelector<HTMLDivElement>('#format-row')!;
const modeIndicator = document.querySelector<HTMLSpanElement>('#mode-indicator')!;
const encodeBtn = document.querySelector<HTMLButtonElement>('#encode-btn')!;
const cancelBtn = document.querySelector<HTMLButtonElement>('#cancel-btn')!;
const progressBlock = document.querySelector<HTMLDivElement>('#progress-block')!;
const progressStatus = document.querySelector<HTMLSpanElement>('#progress-status')!;
const progressPct = document.querySelector<HTMLSpanElement>('#progress-pct')!;
const progressBar = document.querySelector<HTMLDivElement>('#progress-bar')!;
const progressFill = document.querySelector<HTMLDivElement>('#progress-fill')!;
const progressSweep = document.querySelector<HTMLDivElement>('#progress-sweep')!;
const resultBlock = document.querySelector<HTMLDivElement>('#result-block')!;
const successCheck = document.querySelector<HTMLSpanElement>('#success-check')!;
const statBefore = document.querySelector<HTMLDivElement>('#stat-before')!;
const statAfter = document.querySelector<HTMLDivElement>('#stat-after')!;
const statDims = document.querySelector<HTMLDivElement>('#stat-dims')!;
const statTechnical = document.querySelector<HTMLDivElement>('#stat-technical')!;
const previewVideo = document.querySelector<HTMLVideoElement>('#preview-video')!;
const compareBefore = document.querySelector<HTMLVideoElement>('#compare-before')!;
const compareAfter = document.querySelector<HTMLVideoElement>('#compare-after')!;
const downloadLink = document.querySelector<HTMLAnchorElement>('#download-link')!;
const resetBtn = document.querySelector<HTMLButtonElement>('#reset-btn')!;

// Calibrate success check SVG stroke length (transitions-dev 10-success-check)
const checkPath = successCheck.querySelector<SVGPathElement>('svg path')!;
const checkLen = Math.ceil(checkPath.getTotalLength()) + 1;
checkPath.style.strokeDasharray = String(checkLen);
checkPath.style.strokeDashoffset = String(checkLen);

modeIndicator.textContent = isMultiThreadSupported() ? 'multi-thread ready' : 'single-thread mode';

function updateSpecLine(): void {
  const preset = PLATFORM_PRESETS[state.platform];
  const maxRate = preset.maxRateMbps[state.maxFps];
  specLine.textContent =
    `${preset.label} · max ${maxRate} Mbps · up to ${state.maxFps} fps (lower fps kept) · H.264 High · BT.709 · AAC ${preset.audioBitrate}`;
}

function setError(message: string | null): void {
  state.error = message;
  if (message) {
    errorBanner.innerHTML = '';
    const strong = document.createElement('strong');
    strong.textContent = 'Notice. ';
    errorBanner.append(strong, document.createTextNode(message));
    errorBanner.classList.remove('hidden');
  } else {
    errorBanner.classList.add('hidden');
  }
}

function revokePreviousResult(): void {
  if (state.result) {
    URL.revokeObjectURL(state.result.url);
    state.result = null;
  }
  previewVideo.removeAttribute('src');
  previewVideo.load();
  resultBlock.classList.add('hidden');
  successCheck.setAttribute('data-state', 'out');
}

function setProgress(ratio: number, status: string, indeterminate = false): void {
  progressStatus.textContent = status;
  if (indeterminate) {
    progressPct.textContent = '…';
    progressFill.classList.add('hidden');
    progressSweep.classList.remove('hidden');
    progressBar.removeAttribute('aria-valuenow');
  } else {
    const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
    progressPct.textContent = `${pct}%`;
    progressSweep.classList.add('hidden');
    progressFill.classList.remove('hidden');
    progressFill.style.setProperty('--value', String(ratio));
    progressBar.setAttribute('aria-valuenow', String(pct));
  }
}

function resetProgress(): void {
  progressFill.classList.add('is-reset');
  setProgress(0, 'Preparing…');
  void progressFill.offsetWidth;
  progressFill.classList.remove('is-reset');
}

async function selectFile(file: File): Promise<void> {
  if (state.busy) return;
  if (!file.type.startsWith('video/') && !/\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(file.name)) {
    setError('Please choose a video file (MP4, MOV, WebM, or MKV).');
    return;
  }

  setError(null);
  revokePreviousResult();
  progressBlock.classList.add('hidden');

  state.file = file;
  sizeWarning.classList.toggle('hidden', file.size <= LARGE_FILE_BYTES);
  sourceName.textContent = file.name;
  sourceMeta.textContent = `${formatBytes(file.size)} · reading details…`;
  sourceCard.classList.remove('hidden');
  dropzone.classList.add('hidden');
  encodeBtn.disabled = false;

  try {
    const meta = await readVideoDimensions(file);
    state.width = meta.width;
    state.height = meta.height;
    state.durationSec = meta.durationSec;
    state.fps = meta.fps;
    const dims = meta.width && meta.height ? `${meta.width}×${meta.height}` : 'original size';
    const dur = meta.durationSec > 0 ? formatDuration(meta.durationSec) : 'unknown length';
    sourceMeta.textContent = `${dims} · ${meta.fps ? `${meta.fps.toFixed(1)} fps` : 'FPS unavailable'} · ${dur} · ${formatBytes(file.size)}`;
    const preset = PLATFORM_PRESETS[state.platform];
    const estimateMb = meta.durationSec * (preset.maxRateMbps[state.maxFps] + 0.192) / 8;
    document.querySelector<HTMLParagraphElement>('#size-estimate')!.textContent =
      `Rough size estimate: up to about ${estimateMb.toFixed(0)} MB · actual size varies with content.`;
  } catch (err) {
    state.width = 0;
    state.height = 0;
    state.durationSec = 0;
    state.fps = null;
    sourceMeta.textContent = formatBytes(file.size);
    setError(err instanceof Error ? err.message : 'Could not read video metadata.');
  }
}

function wireSlidingTabs(
  containerId: string,
  onSelect: (tab: HTMLButtonElement) => void,
): void {
  const bar = document.querySelector<HTMLDivElement>(`#${containerId}`)!;
  const pill = bar.querySelector<HTMLSpanElement>('.t-tabs-pill')!;
  const tabs = [...bar.querySelectorAll<HTMLButtonElement>('.t-tab')];

  const moveTo = (tab: HTMLButtonElement, animate: boolean) => {
    if (!animate) {
      const prev = pill.style.transition;
      pill.style.transition = 'none';
      pill.style.transform = `translateX(${tab.offsetLeft}px)`;
      pill.style.width = `${tab.offsetWidth}px`;
      void pill.offsetWidth;
      pill.style.transition = prev;
    } else {
      pill.style.transform = `translateX(${tab.offsetLeft}px)`;
      pill.style.width = `${tab.offsetWidth}px`;
    }
  };

  const active = () => tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0];

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      if (state.busy) return;
      tabs.forEach((t) => t.setAttribute('aria-selected', t === tab ? 'true' : 'false'));
      moveTo(tab, true);
      onSelect(tab);
    });
  });

  requestAnimationFrame(() => moveTo(active(), false));
  window.addEventListener('resize', () => moveTo(active(), false));
}

wireSlidingTabs('platform-tabs', (tab) => {
  const instagram = tab.dataset.platformGroup === 'instagram';
  formatRow.classList.toggle('hidden', !instagram);
  if (instagram && !state.platform.startsWith('instagram_')) state.platform = 'instagram_reels';
  if (!instagram) state.platform = 'tiktok';
  updateSpecLine();
});

wireSlidingTabs('format-tabs', (tab) => {
  state.platform = tab.dataset.platform as PlatformId;
  updateSpecLine();
});

wireSlidingTabs('fps-tabs', (tab) => {
  state.maxFps = Number(tab.dataset.fps) as FrameRateCap;
  updateSpecLine();
});

updateSpecLine();

// Dropzone wiring
const setDragOver = (on: boolean) => dropzone.toggleAttribute('data-drag-over', on);
dropzone.addEventListener('dragenter', (e) => { e.preventDefault(); setDragOver(true); });
dropzone.addEventListener('dragover', (e) => e.preventDefault());
dropzone.addEventListener('dragleave', (e) => {
  if (!dropzone.contains(e.relatedTarget as Node | null)) setDragOver(false);
});
dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  setDragOver(false);
  const dropped = e.dataTransfer?.files?.[0];
  if (dropped) void selectFile(dropped);
});
dropzone.addEventListener('click', () => fileInput.click());
dropzone.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  fileInput.click();
});

fileInput.addEventListener('change', () => {
  const chosen = fileInput.files?.[0];
  if (chosen) void selectFile(chosen);
  fileInput.value = '';
});

changeFileBtn.addEventListener('click', () => {
  if (state.busy) return;
  fileInput.click();
});

encodeBtn.addEventListener('click', async () => {
  if (!state.file || state.busy) return;
  state.busy = true;
  encodeBtn.disabled = true;
  encodeBtn.textContent = 'Processing…';
  cancelBtn.classList.remove('hidden');
  changeFileBtn.disabled = true;
  setError(null);
  revokePreviousResult();
  progressBlock.classList.remove('hidden');
  resetProgress();
  setProgress(0, 'Loading encoder…', true);

  try {
    const result = await encodeVideo(
      state.file,
      state.platform,
      state.maxFps,
      state.durationSec,
      (ratio, status) => {
        const loading = status.toLowerCase().startsWith('loading') || status.toLowerCase().startsWith('multi-thread');
        setProgress(ratio, status, loading);
      },
    );
    state.result = result;
    modeIndicator.textContent = result.multiThreaded ? 'multi-thread active' : 'single-thread active';

    statBefore.textContent = formatBytes(state.file.size);
    statAfter.textContent = formatBytes(result.sizeBytes);
    statDims.textContent =
      state.width && state.height ? `${state.width}×${state.height}` : 'Preserved';
    const outputMbps = state.durationSec > 0 ? (result.sizeBytes * 8 / state.durationSec / 1_000_000) : 0;
    statTechnical.textContent = `${outputMbps.toFixed(1)} Mbps · ${Math.min(state.fps ?? state.maxFps, state.maxFps).toFixed(1)} fps`;

    previewVideo.src = result.url;
    compareBefore.src = URL.createObjectURL(state.file);
    compareAfter.src = result.url;
    downloadLink.href = result.url;
    downloadLink.download = result.outputName;

    resultBlock.classList.remove('hidden');
    successCheck.setAttribute('data-state', 'out');
    void successCheck.offsetWidth;
    successCheck.setAttribute('data-state', 'in');
  } catch (err) {
    setError(err instanceof Error && /terminated|abort/i.test(err.message)
      ? 'Encoding cancelled.'
      : err instanceof Error ? err.message : 'Encoding failed. Please try again.');
    progressBlock.classList.add('hidden');
  } finally {
    state.busy = false;
    encodeBtn.disabled = !state.file;
    encodeBtn.textContent = 'Prepare Video';
    cancelBtn.classList.add('hidden');
    changeFileBtn.disabled = false;
  }
});

cancelBtn.addEventListener('click', () => {
  if (!state.busy) return;
  cancelActiveEncode();
});

resetBtn.addEventListener('click', () => {
  if (state.busy) return;
  revokePreviousResult();
  progressBlock.classList.add('hidden');
  sizeWarning.classList.add('hidden');
  sourceCard.classList.add('hidden');
  dropzone.classList.remove('hidden');
  setError(null);
  state.file = null;
  compareBefore.removeAttribute('src');
  compareAfter.removeAttribute('src');
  compareBefore.load();
  compareAfter.load();
  encodeBtn.disabled = true;
});

compareBefore.addEventListener('play', () => { compareAfter.currentTime = compareBefore.currentTime; void compareAfter.play(); });
compareAfter.addEventListener('play', () => { compareBefore.currentTime = compareAfter.currentTime; void compareBefore.play(); });
compareBefore.addEventListener('pause', () => compareAfter.pause());
compareAfter.addEventListener('pause', () => compareBefore.pause());
compareBefore.addEventListener('timeupdate', () => {
  if (Math.abs(compareAfter.currentTime - compareBefore.currentTime) > 0.25) compareAfter.currentTime = compareBefore.currentTime;
});
compareAfter.addEventListener('timeupdate', () => {
  if (Math.abs(compareBefore.currentTime - compareAfter.currentTime) > 0.25) compareBefore.currentTime = compareAfter.currentTime;
});

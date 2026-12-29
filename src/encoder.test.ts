import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEncodeArgs,
  buildOutputFileName,
  formatBytes,
  formatDuration,
  parseProbeLog,
  parseProgressTime,
} from './encoder.ts';

describe('buildEncodeArgs', () => {
  it('normalizes output to a Full HD canvas and uses -fpsmax without forcing -r', () => {
    const args = buildEncodeArgs({
      platform: 'tiktok',
      maxFps: 60,
      inputName: 'input.mp4',
      outputName: 'out.mp4',
    });

    assert.ok(args.includes('scale=1920:1920:force_original_aspect_ratio=decrease:force_divisible_by=2'));
    assert.ok(args.includes('fast'));
    assert.ok(args.includes('14'));
    assert.ok(!args.includes('-r'), 'must not force frame rate upward');
    const fpsMaxIndex = args.indexOf('-fpsmax');
    assert.ok(fpsMaxIndex !== -1, 'expected -fpsmax flag');
    assert.equal(args[fpsMaxIndex + 1], '60');
    assert.ok(args.includes('0:a:0?'), 'expected optional audio mapping');
    assert.ok(args.includes('aac'));
    assert.ok(args.includes('192k'));
    assert.ok(args.includes('48000'));
    assert.ok(args.includes('+faststart'));
    assert.ok(args.includes('comment=@y7viez on tiktok'));
    assert.ok(args.includes('bt709'));
    assert.ok(args.includes('20M'));
  });

  it('uses Instagram Reels bitrate cap and 30 fps ceiling', () => {
    const args = buildEncodeArgs({
      platform: 'instagram_reels',
      maxFps: 30,
      inputName: 'input.mov',
      outputName: 'out.mp4',
    });

    const fpsMaxIndex = args.indexOf('-fpsmax');
    assert.equal(args[fpsMaxIndex + 1], '30');
    assert.ok(args.includes('14M'));
  });

  it('keeps the source aspect ratio for Instagram Feed', () => {
    const args = buildEncodeArgs({
      platform: 'instagram_feed',
      maxFps: 30,
      inputName: 'input.mp4',
      outputName: 'out.mp4',
    });
    assert.ok(args.includes('scale=1920:1920:force_original_aspect_ratio=decrease:force_divisible_by=2'));
    assert.ok(!args.some((arg) => arg.includes('crop=')));
  });

  it('passes -threads when specified for WASM multi-thread mode', () => {
    const args = buildEncodeArgs({
      platform: 'tiktok',
      maxFps: 30,
      inputName: 'input.mp4',
      outputName: 'out.mp4',
      threads: 2,
    });

    const tIndex = args.indexOf('-threads');
    assert.ok(tIndex !== -1, 'expected -threads flag');
    assert.equal(args[tIndex + 1], '2');
  });

  it('uses -an when hasAudio is explicitly false', () => {
    const args = buildEncodeArgs({
      platform: 'tiktok',
      maxFps: 30,
      hasAudio: false,
      inputName: 'silent.mp4',
      outputName: 'out.mp4',
    });

    assert.ok(args.includes('-an'));
    assert.ok(!args.includes('-c:a'));
  });
});

describe('parseProgressTime', () => {
  it('extracts elapsed seconds from ffmpeg log lines', () => {
    assert.equal(parseProgressTime('frame=  120 fps= 24 q=23.0 size= 2048kB time=00:01:05.50 bitrate= 256.1kbits/s'), 65.5);
    assert.equal(parseProgressTime('nothing here'), null);
  });
});

describe('parseProbeLog', () => {
  it('extracts fps and audio stream presence', () => {
    const sample = `
      Stream #0:0[0x1](und): Video: h264 (High), yuv420p, 1080x1920, 12000 kb/s, 59.94 fps, 60 tbr
      Stream #0:1[0x2](und): Audio: aac (LC), 48000 Hz, stereo, fltp, 128 kb/s
    `;
    const result = parseProbeLog(sample);
    assert.equal(result.fps, 59.94);
    assert.equal(result.hasAudio, true);
  });

  it('handles silent video logs cleanly', () => {
    const sample = `Stream #0:0: Video: vp9, yuv420p, 1920x1080, 24 fps, 24 tbr`;
    const result = parseProbeLog(sample);
    assert.equal(result.fps, 24);
    assert.equal(result.hasAudio, false);
  });
});

describe('helpers', () => {
  it('builds safe output filenames', () => {
    assert.equal(buildOutputFileName('my summer clip.MOV', 'tiktok', 30), 'my-summer-clip-tiktok-30fps.mp4');
    assert.equal(buildOutputFileName('reel (final).mp4', 'instagram_reels', 60), 'reel-final-ig-reels-60fps.mp4');
  });

  it('formats bytes and durations', () => {
    assert.equal(formatBytes(512), '512 B');
    assert.equal(formatBytes(2048), '2.0 KB');
    assert.equal(formatBytes(10 * 1024 * 1024), '10.0 MB');
    assert.equal(formatDuration(65), '1:05');
    assert.equal(formatDuration(0), '0:00');
  });
});

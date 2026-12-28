# Optimal Pre-Encode Over MP4 Header Patching

TikTok and Instagram always re-encode uploaded videos on their servers, so claiming to skip server compression via MP4 atom/header patching (`mvhd`, `tkhd`, encoder tags) is fragile and can trigger upload rejections or account issues. We chose **Optimal Pre-Encode**—matching each platform's 9:16 H.264/AAC/BT.709 sweet spot locally—because it consistently minimizes re-compression loss without relying on undocumented ingest quirks.

## Considered Options

- **MP4 Metadata / Atom Patching**: Fragile across app updates, frequently fails silently or degrades playback, and risks rejected uploads.
- **Hybrid Mode**: Adds UI complexity and encourages users toward an unreliable experimental path; excluded from MVP.

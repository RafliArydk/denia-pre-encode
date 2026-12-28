# denia 整

Quiet, client-side video pre-encoding for **TikTok** and **Instagram Reels**.  
All processing runs locally in the browser with `ffmpeg.wasm` — your video never leaves your device.

## What it does

- **Optimal Pre-Encode**: Re-encodes video to H.264 High (`yuv420p`, `BT.709`, `+faststart`, `AAC 192 kbps @ 48 kHz`) tuned to each platform's ingest sweet spot.
- **Original Dimensions Preserved**: No resizing, cropping, or padding (only odd pixel counts are rounded down by 1 px for `yuv420p`).
- **Frame-Rate Cap**: Caps frame rate downward with `-fpsmax` (`30 fps` or `60 fps`); lower-fps sources keep their original frame rate.
- **Multi-Thread With Fallback**: Uses `@ffmpeg/core-mt` when cross-origin isolation (`COOP`/`COEP`) is available and falls back to single-thread automatically.
- **Large-File Notice**: Displays a non-blocking warning for files over `100 MB`.
- **Light / Dark Theme**: Toggle between *Soft Lilac Paper* (light) and *Twilight Indigo* (dark, violet highlights). Preference persists in `localStorage` (`denia-theme`) and falls back to `prefers-color-scheme`.

## Presets

| Platform | 30 fps Cap | 60 fps Cap | Audio |
| --- | --- | --- | --- |
| **TikTok** | max `12 Mbps` | max `16 Mbps` | AAC `192 kbps` · `48 kHz` |
| **Instagram Reels** | max `10 Mbps` | max `14 Mbps` | AAC `192 kbps` · `48 kHz` |

## Development

```bash
npm install
npm run dev      # starts local server with COOP/COEP headers
npm test         # runs encoder unit tests
npm run build    # typecheck + production build to dist/
```

> Do not open `index.html` directly via `file://`; Vite must serve it over HTTP.

## Hosting note

To enable multi-thread encoding in production, configure your static host to send:

```text
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Without those headers, denia automatically falls back to single-thread mode. On Cloudflare Pages (or Netlify), this repo includes [public/_headers](./public/_headers) to send them automatically.

## Docs

- [GLOSSARY.md](./GLOSSARY.md) — domain vocabulary
- [docs/adr/](./docs/adr/) — architecture decisions

## Privacy

- No backend, no analytics, no uploads.
- `ffmpeg.wasm` core files are loaded at runtime from `unpkg`.

## License

[MIT](./LICENSE) © 2026 Rafli Aryadika

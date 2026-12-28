# Client-Side ffmpeg.wasm With Multi-Thread Fallback

We chose to run video encoding strictly in the browser via `ffmpeg.wasm`, automatically using multi-threaded cores when the host provides cross-origin isolation (`COOP`/`COEP`) and falling back to single-threaded execution otherwise. This keeps user videos completely private on-device and allows static hosting with zero backend cost, trading off raw encoding speed on large files—which we mitigate with an explicit large-file warning rather than blocking uploads.

## Considered Options

- **Local Node Server + Native FFmpeg**: Much faster for 4K and large files, but prevents static web deployment and requires users to run a local backend.
- **Cloud Transcoding API**: Adds hosting cost, upload latency, and privacy exposure for user footage.

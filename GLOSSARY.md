# Video Prep for Short-Form Uploads

Prepares local videos to match the ingest sweet spot of short-form social platforms so server-side re-encoding preserves as much visual clarity as possible.

## Language

**Optimal Pre-Encode**:
Re-encoding a **Source Video** into a **Platform Preset**'s target bitrate profile, color tags, and **Frame-Rate Cap** before upload, instead of attempting to bypass platform servers via container tricks.
_Avoid_: Compression bypass hack, header spoofing, lossless passthrough

**Source Video**:
The original video file selected by the user in the browser before any transformation.
_Avoid_: Input blob, raw asset

**Platform Preset**:
A named target delivery profile for a short-form platform (**TikTok** or **Instagram Reels**) specifying target bitrate ceiling, audio profile, and **Frame-Rate Cap**, while keeping the **Source Video**'s original dimensions and aspect ratio intact.
_Avoid_: Export template, render config

**Frame-Rate Cap**:
The maximum frame rate (**30 fps** or **60 fps**) allowed for a **Prepared Output**. When a **Source Video** has a lower frame rate, its original rate is preserved rather than interpolated upward.
_Avoid_: Forced fps, target fps

**Original Dimensions**:
The rule that a **Prepared Output** preserves the **Source Video**'s width, height, and aspect ratio with no resizing, padding, or cropping. Only odd pixel dimensions are rounded down by one pixel when required by the output codec.
_Avoid_: Smart crop, letterbox pad, 9:16 resize

**Prepared Output**:
The finished MP4 video produced locally from a **Source Video** under a **Platform Preset**, ready for upload.
_Avoid_: Exported file, compressed video

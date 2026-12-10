import type { ReaderProfile } from "@/lib/reader/ReaderContext";
import { FLOOR_PX } from "@/lib/workspace/desk";

// First-paint reader-column estimate: column_width_ch glyphs at ~0.5em plus
// 1rem inline padding each side. It seeds the shell's column probe
// (AuthenticatedShell), so the server render and the first client paint agree.
export function estimatePrimaryWidthPx(profile: ReaderProfile): number {
  return Math.ceil(
    profile.column_width_ch * profile.font_size_px * 0.5 + 2 * 16,
  );
}

export function shortMeasurePx(profile: ReaderProfile): number {
  return Math.max(FLOOR_PX, estimatePrimaryWidthPx({ ...profile, column_width_ch: Math.min(45, profile.column_width_ch) }));
}

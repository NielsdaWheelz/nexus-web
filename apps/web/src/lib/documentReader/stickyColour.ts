import type { HighlightColor } from "./model";

export const HIGHLIGHT_COLOURS: readonly HighlightColor[] = ["yellow", "green", "blue", "pink", "purple"];

export function stickyColour(accountId: string): HighlightColor {
  try {
    const stored = localStorage.getItem("nexus:highlight-colour:" + accountId);
    return HIGHLIGHT_COLOURS.find(colour => colour === stored) ?? "yellow";
  } catch {
    return "yellow";
  }
}

export function keepColour(accountId: string, colour: HighlightColor): void {
  try {
    localStorage.setItem("nexus:highlight-colour:" + accountId, colour);
  } catch {
    // The highlight is already saved even when the device cannot keep a preference.
  }
}

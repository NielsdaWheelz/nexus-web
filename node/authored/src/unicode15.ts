import { UNASSIGNED_15 } from "./filterUnicode15.gen.ts";

const unassignedRuns = new RegExp(UNASSIGNED_15.source + "+", "gu");

/** Unicode 15 treats its unassigned scalars as opaque boundaries (UAX #15, §11.3). */
export function normalizeUnicode15(text: string, form: "NFC" | "NFD"): string {
  if (!UNASSIGNED_15.test(text)) return text.normalize(form);
  let result = "", start = 0;
  for (const match of text.matchAll(unassignedRuns)) {
    result += text.slice(start, match.index).normalize(form) + match[0];
    start = match.index + match[0].length;
  }
  return result + text.slice(start).normalize(form);
}

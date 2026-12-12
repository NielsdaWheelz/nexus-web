import { referenceStatus } from "@/components/chat/LiveReference";
import type { Schema } from "@/lib/api/wire";
import { creditName } from "@/lib/contributors/credits";
import { formatClock } from "@/lib/formatClock";
import { mediaBibliographyMetadata, resourceMetadata } from "@/lib/resources/metadata";

type Citation = Schema<"ChatCitationOut">;
type Door = { reference: Extract<Citation["target"], { kind: "resource" }>["reference"]; item: NonNullable<Citation["item"]> };

export type SourceEntry =
  | { kind: "Work"; ordinal: number; author: string | null; title: string; place: string | null; ibid: boolean; door: Door }
  | { kind: "Web"; ordinal: number; host: string; url: string }
  | { kind: "Gone"; ordinal: number; status: string };

export function sourceEntries(citations: readonly Citation[]): readonly SourceEntry[] {
  let previous: string | null = null;
  return citations.map(({ target, source, item, ordinal, location_available }): SourceEntry => {
    if (target.kind === "url") {
      previous = null;
      return { kind: "Web", ordinal, host: new URL(target.url).hostname, url: target.url };
    }
    if (item === null || item.missing) {
      previous = null;
      const status = referenceStatus({ reference: target.reference, item, locationAvailable: location_available });
      if (status === null) throw new Error("missing citation needs a reference status");
      return { kind: "Gone", ordinal, status };
    }
    const { body, source: attribution } = item.preview;
    const work = source ? `media:${source.media_id}` : attribution?.ref ?? null;
    const ibid = work !== null && work === previous;
    previous = work;
    const { bibliography, identity } = resourceMetadata({ item });
    const credits = (source ? mediaBibliographyMetadata(source) : bibliography).find(part => part.kind === "credits")?.credits;
    const author = credits?.[0] ? creditName(credits[0])?.label ?? null : null;
    const summary = body.kind === "media" ? body.media_summary : source;
    const title = summary?.title || (body.kind === "named" ? body.title : null) || attribution?.title || identity;
    const locator = target.reference.locator;
    const place = attribution?.location_label?.trim() ||
      (locator?.kind === "PdfPage" || locator?.kind === "PdfPageGeometry" ? `page ${locator.page_number}`
        : locator?.kind === "TimeRange" ? `${formatClock(locator.start_ms / 1000)}–${formatClock(locator.end_ms / 1000)}` : null);
    return { kind: "Work", ordinal, author, title, place, ibid, door: { reference: target.reference, item } };
  });
}

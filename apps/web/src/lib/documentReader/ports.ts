// What a host plugs into the reader: where the publication comes from, where
// the cursor persists, and what the host holds while the reader positions.
import type { CursorSnapshot, Locator, PdfFile, ReaderDocument } from "./model";
import type { OpenIntent } from "@/lib/ui/targetActivation";
import type { ReaderDestination } from "./location";

export interface ReaderSource {
  /** One immutable source publication with its current title and embedded-child presentation. */
  load(signal: AbortSignal): Promise<ReaderDocument>;
  /** pdf: a fresh file after a failed fetch (the connected source may re-sign its url). */
  refreshPdf(signal: AbortSignal): Promise<PdfFile>;
  /** An optional dom pass over each unit once mounted (public: token-authorised images). */
  hydrate?(unit: HTMLElement, signal: AbortSignal): void;
}

export type ProgressView =
  | { readonly kind:"DeviceUnresolved"; readonly baseline:CursorSnapshot; readonly device:Locator; readonly excerpt:string; readonly adoptUnresolved:false; }
  | { readonly kind: "Canonical"; readonly snapshot: CursorSnapshot }
  | {
      readonly kind: "Pending" | "ContentChanged" | "SourceUnavailable";
      readonly baseline: CursorSnapshot;
      readonly device: Locator;
      readonly adoptUnresolved: boolean;
    }
  | {
      readonly kind: "Conflict";
      readonly canonical: CursorSnapshot;
      readonly device: Locator;
      readonly adoptUnresolved: boolean;
    };
/** A sent device write whose resulting view could not be read. Acceptance never implies a
 * fabricated view. The next load must reread the index covering that write before returning. */
export type ProgressUnobserved = {
  readonly kind: "Unobserved";
  readonly acceptance: "Accepted" | "Unknown";
  readonly error: unknown;
};
export type ProgressSaveResult =
  | ProgressUnobserved
  | { readonly kind: "ContentChanged" }
  | { readonly kind: "Canonical"; readonly snapshot: CursorSnapshot }
  /** Refused: canonical moved past the base (hosted 409). The reader offers the newer spot. */
  | { readonly kind: "Stale"; readonly canonical: CursorSnapshot }
  /** Kept by a device store, which never refuses: its view after the write. */
  | { readonly kind: "Device"; readonly view: ProgressView };

/** Bound to one media at construction. The sync owns the base revision; ports hold no baselines. */
export interface ReaderProgressPort {
  bindDocument?(document:Promise<ReaderDocument>):void;
  load(signal?: AbortSignal): Promise<ProgressView>;
  save(
    locator: Locator,
    base: { readonly revision: number; readonly keepalive: boolean; readonly expectedReaderGeneration: number | null; readonly adoptUnresolved: boolean },
  ): Promise<ProgressSaveResult>;
  /** Settles a Conflict view (only a device store has one), keeping `device` on "Device". */
  resolve(
    choice: "Canonical" | "Device",
    conflict: { readonly canonical: CursorSnapshot; readonly device: Locator },
  ): Promise<ProgressView | ProgressUnobserved>;
}

export interface ReaderHost {
  readonly navigation: ReaderNavigationPort | null;
  /** The host binds input and reports shell geometry after publishing local insets. */
  readonly scrollport: ((element: HTMLElement,
    geometryChanged: (reason: "Occlusion" | "Layout") => void) => () => void) | null;
  readonly onIntent?: (intent:
    | { readonly kind: "Navigate"; readonly signal: AbortSignal | null }
    | { readonly kind: "Read" }) => void;
}

export interface ReaderNavigationPort {
  href(destination: ReaderDestination): string | null;
  /** Synchronous host admission; local asynchronous inspection keeps its own outcome. */
  activate(destination: ReaderDestination, intent: OpenIntent, onDefault: () => void): "Accepted" | "Refused";
}

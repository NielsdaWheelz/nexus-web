// The Nexus vocabulary: what a row is, where it leads, how the list holds, and which page the launcher shows.
import type * as Icon from "@/lib/ui/icons";
import type { RecentEntry } from "@/lib/recent/model";
import type { Line } from "@/components/feedback/stage";
import type { ApiError } from "@/lib/api/client";
import type { LocalMatch } from "@/lib/search/localSearch";
import type { Schema } from "@/lib/api/wire";
import type { LibraryDestination } from "@/lib/libraries/api";
import type { WorkspaceSecondaryActivation } from "@/lib/panes/paneSecondaryModel";
import type { CanonicalResourceRef } from "@/lib/sharing/types";
import type { PanePresentation } from "@/lib/workspace/presentations";
import type {
  WorkspacePaneEntry,
  WorkspaceTargetDisposition,
} from "@/lib/workspace/targetActivation";

export type NexusTextCommandId = `Nexus.Quick.${"Note" | "Page" | "Chat"}`;
export type NexusCommandId = NexusTextCommandId | `Nexus.Quick.${"Library" | "Import" | "Browse"}`;


export type DailyPageLocator = { readonly kind: "Today" } | { readonly kind: "LocalDate"; readonly value: string };

/** A day opened as is, with a new empty row, or at the note a capture just added. */
export type MaterializedOpenDailyPageTarget = {
  readonly kind: "OpenDailyPage";
  readonly date: { readonly kind: "LocalDate"; readonly value: string };
  readonly entry:
    | { readonly kind: "View" }
    | { readonly kind: "AppendNote" }
    | { readonly kind: "FocusNote"; readonly noteBlockId: string };
};

/** Every navigation is an InternalHref; the rest open a pane, Today, or a page. */
export type NexusTarget =
  | { readonly kind: "Resource"; readonly activation: Schema<"ResourceActivationOut">; readonly label: string }
  | {
      readonly kind: "InternalHref";
      readonly href: string;
      readonly labelHint?: string;
      readonly secondaryActivation?: WorkspaceSecondaryActivation;
      readonly entry?: WorkspacePaneEntry;
    }
  | { readonly kind: "PaneOpen"; readonly paneId: string }
  | { readonly kind: "RestorePane"; readonly paneId: string }
  | {
      readonly kind: "OpenDailyPage";
      readonly date: DailyPageLocator;
      readonly entry:
        | { readonly kind: "View" }
        | { readonly kind: "AppendNote"; readonly initialText: string };
    }
  /** The import page, with `text` in its field when given; it sends nothing. */
  | { readonly kind: "OpenImport"; readonly text: string }
  /** Sends the links, then shows their lines on the import page. */
  | { readonly kind: "ImportLinks"; readonly links: readonly string[] }
  | { readonly kind: "CreateTitledPage"; readonly title: string }
  | { readonly kind: "CreateLibrary"; readonly nameDraft: string }
  | { readonly kind: "ChooseCreate"; readonly initialDraft: string }
  | { readonly kind: "ChooseBrowse"; readonly query: string }
  | { readonly kind: "UseText"; readonly text: string };

export interface NexusTargetActivation {
  readonly disposition: WorkspaceTargetDisposition;
}

export const PROGRAMMATIC_NEXUS_TARGET_ACTIVATION: NexusTargetActivation = {
  disposition: { kind: "Follow" },
};

export type NexusAction =
  | { readonly kind: "Available"; readonly target: NexusTarget }
  | { readonly kind: "Unavailable"; readonly reason: string };

/** Law 4's tiers, strongest first. */
export type RankTier = "ExplicitIntent" | "Latched" | "Exact" | "PrefixOrToken" | "Abbreviation" | "Substring" | "Lexical" | "Semantic";
export type NexusStream = "Navigation" | "Local" | "Recent" | "Resources" | "Saved" | "Passages";
/** `usages[query_normalized][canonical href]`; the untyped aggregate is `""`. */
export type UsageMap = Schema<"NexusUsageMapOut">["usages"];

export interface NexusRow {
  /** "Pane:<id>", "Destination:<id>", "Resource:<ref>", "QuickAction:<id>", "Recent:<target>", "Continuation:<id>", …: identity and last tie-break. */
  readonly key: string;
  readonly class: "Do" | "Place" | "Resource" | "Passage";
  readonly localMatch: LocalMatch | null;
  readonly label: string;
  /** The spoken name, where it is not the label's words. */
  readonly name?: string;
  readonly icon: Icon.Glyph;
  /** The facts line's byline or reason: contributors, a source, a state word. */
  readonly detail?: string | null;
  /** Bylines a query may match as Substring. */
  readonly keywords?: readonly string[];
  readonly state?: "Current" | "Minimized";
  readonly item?: Schema<"ResourceItemOut">;
  readonly match?: Schema<"SearchMatchOut"> | null;
  readonly matchMethod?: "lexical" | "semantic" | null;
  readonly matchingPassage?: Schema<"SearchOccurrenceOut"> | null;
  readonly action: NexusAction;
  readonly secondary?:
    | { readonly kind: "TargetMenu"; readonly resourceRef: CanonicalResourceRef | null }
    | { readonly kind: "ClosePane"; readonly paneId: string };
  /** Whether an accepted selection of this row contributes to server selection ranking. */
  readonly learns_selection?: boolean;
  readonly recentEntry?: RecentEntry;
  /** The raw destination; `rank.canonicalHref` derives the identity the latch and frecency key on. */
  readonly href: string | null;
  /** Matched by content only; released on keystroke. */
  readonly evidence: boolean;
  readonly frecency: number;
  /** Newer is larger; the comparator's second tie-break. */
  readonly recency: number;
  readonly rank: { readonly tier: RankTier; readonly stream: NexusStream };
}

export interface NexusGroup {
  readonly id: "Open" | "Recent" | "Results" | "Continuations" | "Closed";
  readonly label: string;
  readonly rows: readonly NexusRow[];
}

export type NexusSelection =
  | { readonly kind: "None" }
  | { readonly kind: "Automatic"; readonly key: string }
  | { readonly kind: "Deliberate"; readonly key: string }
  | { readonly kind: "Withdrawn" };

/** A query's stable bands and the current selection. */
export interface NexusList {
  readonly identity: string;
  readonly rows: readonly NexusRow[];
  readonly first: string | null;
  /** Keys painted at the keystroke; arrivals keep their landing position. */
  readonly held: readonly string[];
  readonly selection: NexusSelection;
  readonly paintedAt: number;
}

export type NexusSource = "Direct" | "Lexical" | "Hybrid" | "Reference";

export interface NexusPane {
  readonly id: string;
  readonly href: string;
  readonly resourceRef: string | null;
  readonly visibility: "visible" | "minimized";
  readonly presentation: PanePresentation;
  readonly current: boolean;
}

export type NexusRootMode = "Blank" | "Typed";
export interface NexusRootOrigin {
  readonly mode: NexusRootMode;
  readonly control: string;
  readonly query: string;
}

export type UseTextPage = { readonly kind: "UseText"; readonly text: string; readonly origin: NexusRootOrigin; readonly activation: NexusTargetActivation };
export type ChoiceReturn = { readonly kind: "Root"; readonly origin: NexusRootOrigin } | UseTextPage;
type CreateChoice = { readonly kind: "ChooseCreate"; readonly draft: string; readonly returnTo: ChoiceReturn; readonly activation: NexusTargetActivation };

/** Why a submit stopped. `Unknown`: the server may have it, so submitting replays it. `Refused`:
 * the server's own reason. `Transport`: the transport's line after `fact`. `AtRisk`: words not
 * yet saved on this device. */
export type SubmitFailure =
  | { readonly kind: "Unknown" }
  | { readonly kind: "Refused"; readonly line: Line }
  | { readonly kind: "Transport"; readonly fact: string; readonly error: ApiError }
  | { readonly kind: "AtRisk"; readonly retry: () => Promise<unknown>; readonly completion: Promise<unknown> | null };

/** A running submit keeps the failure it is retrying, so its report stands until it settles.
 * `failures` counts this submit's failed attempts, so a report that stands spoken speaks again. */
export type ReplayableSubmitState =
  | { readonly kind: "Ready" }
  | { readonly kind: "Acknowledged" }
  | { readonly kind: "Running"; readonly unconfirmed: boolean; readonly failure?: SubmitFailure; readonly failures: number }
  | { readonly kind: "Retryable"; readonly unconfirmed: boolean; readonly failure: SubmitFailure; readonly failures: number };

/** The create command strips browser whitespace (including BOM) and Python str.strip() separators. */
export function trimLibraryName(name: string): string {
  const space = /[\s\u001c-\u001f\u0085]/u;
  let start = 0, end = name.length;
  while (start < end && space.test(name.charAt(start))) start++;
  while (end > start && space.test(name.charAt(end - 1))) end--;
  return name.slice(start, end);
}

export type NexusPage =
  | { readonly kind: "Root" }
  | UseTextPage
  | CreateChoice
  | { readonly kind: "ChooseBrowse"; readonly query: string; readonly returnTo: ChoiceReturn; readonly activation: NexusTargetActivation }
  | {
      readonly kind: "CreateLibrary";
      readonly returnTo: CreateChoice | ChoiceReturn;
      readonly libraryId: string;
      readonly name: string;
      readonly activation: NexusTargetActivation;
      readonly submit: ReplayableSubmitState;
    }
  | {
      readonly kind: "CaptureWriting";
      readonly destination: { readonly kind: "Today"; readonly localDate: string } | { readonly kind: "Page" };
      readonly id: string;
      readonly text: string;
      readonly origin: NexusRootOrigin;
      readonly activation: NexusTargetActivation;
      readonly submit: ReplayableSubmitState;
    }
  /** `select` is the link whose line is selected first: what root just sent or re-sent. */
  | { readonly kind: "Import"; readonly origin: NexusRootOrigin | null; readonly select: string | null };

export type NexusOpenIntent =
  /** `query` opens root on that text, in search on phones. */
  | { readonly kind: "Root"; readonly query?: string }
  /** The import page from outside the palette, filing into `into` beside All. */
  | { readonly kind: "Import"; readonly into: readonly LibraryDestination[] }
  | { readonly kind: "QuickAction"; readonly actionId: NexusCommandId };

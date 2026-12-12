import type { Line } from "@/components/feedback/stage";
import type { ActionId, Confirmation } from "./catalog";
import type { ReturnFocusTarget } from "@/lib/ui/overlay";

/** One chosen verb. The provider confirms it, tracks it busy and reports failure. */
export interface ActionCommand {
  readonly ref: string;
  readonly id: ActionId;
  readonly label: string;
  /** Lowercase product prose for feedback; interpolated user text keeps its case. */
  readonly feedbackLabel: string;
  /** The resource's label, for `{title}` in the confirmation. */
  readonly title: string;
  readonly confirmation: Confirmation | null;
  /** A removal confirmation falls back here only when its opener disappeared. */
  readonly afterRemoval?: ReturnFocusTarget;
  /** Opening an overlay, navigating or handing a pane an entry is untracked. */
  readonly tracked: boolean;
  /** A raw, repeatable remote write whose outcome this execution owner retains. */
  readonly rawWrite?: true;
  /** Only an accepted raw write calls this, before later reads or navigation. Void proves nothing. */
  readonly execute: (acknowledged: () => void) => unknown;
}

/** A modeled local refusal, in its owner's words; the runtime says it where the verb was invoked. */
export class ResourceActionFailure extends Error {
  constructor(readonly line: Line) { super(line.fact); }
}

/** The native command left without a receipt; only its surviving account owner holds it. */
export class ResourceActionUnknown extends Error {
  constructor(readonly line: Line) { super(line.fact); }
}

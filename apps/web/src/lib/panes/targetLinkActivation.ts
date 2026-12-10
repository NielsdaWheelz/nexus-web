"use client";

// The browser-gesture adapter: a plain click or Enter on an in-app link
// follows in its pane, shift-click/Enter forks a pane; everything else (modified
// clicks, other buttons, _blank, downloads, fragments, browser-owned paths)
// stays the browser's.
import {
  suppressSelectionActivation,
  workspaceTargetActivationIntent,
  type TargetActivationEvent,
} from "@/lib/ui/targetActivation";
import type {
  WorkspacePaneEntry,
  WorkspaceTarget,
  WorkspaceTargetDisposition,
  WorkspaceTargetActivationResult,
} from "@/lib/workspace/targetActivation";
import { normalizeWorkspaceHref } from "@/lib/workspace/workspaceHref";

// `/` (the workspace entry) and what Next serves outside the catch-all (app/
// pages and handlers, metadata, public/, _next). Any other path is a pane's:
// a stale link follows in place to the unsupported pane, never a reload.
const BROWSER_OWNED_PATH =
  /^\/(?:_next|\.well-known|account|android|api|apple-icon|auth|brand|extension|forgot-password|icon\.svg|login|manifest\.webmanifest|opengraph-image|oracle-plates|pdfjs|privacy|robots\.txt|s|share|terms|version)?(?:[/?#]|$)/;

export type TargetLinkActivationResult =
  | "unhandled" | "consumed" | "handled-default" | "handled-new-pane";
export type AppNavActivationResult =
  | "unhandled"
  | "consumed"
  | "handled-source-focus"
  | "handled-destination-focus";
export interface TargetLinkActivationRuntime {
  activateTarget(input: {
    target: WorkspaceTarget;
    disposition: WorkspaceTargetDisposition;
    entry?: WorkspacePaneEntry;
    discardOwnerIds?: readonly string[];
  }): WorkspaceTargetActivationResult | null | undefined;
}

export function workspaceTargetHref(href: string | null): string | null {
  const route = href && !href.startsWith("#") ? normalizeWorkspaceHref(href) : null;
  return route !== null && !BROWSER_OWNED_PATH.test(route) ? route : null;
}

export function activateTargetLink(input: {
  event: TargetActivationEvent;
  runtime: TargetLinkActivationRuntime | null;
  target: WorkspaceTarget | null;
  entry?: WorkspacePaneEntry;
  discardOwnerIds?: readonly string[];
  /** Same-source local inspection; destination placement belongs to the workspace. */
  onDefault?: () => WorkspaceTargetActivationResult | null | void;
}): TargetLinkActivationResult {
  const { event, runtime } = input;
  const href = workspaceTargetHref(input.target?.href ?? null);
  if (!runtime || !href) {
    return "unhandled";
  }
  const activation = workspaceTargetActivationIntent(event);
  if (activation.kind === "Unowned") return "unhandled";
  event.preventDefault();
  if (activation.kind === "Consume") return "consumed";
  const local = activation.intent === "default" ? input.onDefault : undefined;
  const result = local ? local() : runtime.activateTarget({
    target: { ...input.target, href },
    disposition: { kind: activation.intent === "new_pane" ? "Fork" : "Follow" },
    entry: input.entry,
    discardOwnerIds: input.discardOwnerIds,
  });
  if (result === null || (!local && result === undefined) || result?.kind === "Cancelled") return "consumed";
  return activation.intent === "new_pane" ? "handled-new-pane" : "handled-default";
}

/** An anchor's own opt-outs and label hint, then `activateTargetLink`. */
export function activateTargetAnchor(input: {
  event: TargetActivationEvent;
  runtime: TargetLinkActivationRuntime | null;
  anchor: HTMLAnchorElement;
  onDefault?: () => WorkspaceTargetActivationResult | null | void;
}): TargetLinkActivationResult {
  const { anchor } = input;
  if (!anchor.closest("[data-note-doors]") && suppressSelectionActivation(input.event)) return "consumed";
  if (
    anchor.hasAttribute("data-workspace-rich-target") ||
    anchor.getAttribute("aria-disabled") === "true" ||
    (anchor.target && anchor.target !== "_self") ||
    anchor.hasAttribute("download")
  ) {
    return "unhandled";
  }
  const href = anchor.getAttribute("href");
  return activateTargetLink({
    event: input.event,
    runtime: input.runtime,
    target: href ? { href, labelHint: anchor.dataset.paneLabelHint || undefined } : null,
    onDefault: input.onDefault,
  });
}

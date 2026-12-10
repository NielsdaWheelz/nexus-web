"use client";

import { useOutcome } from "@/components/feedback/Feedback";
import MetadataResearchActions from "@/components/media/MetadataResearchActions";
import { useThingMenu } from "@/components/menus/useThingMenu";
import Button from "@/components/ui/Button";
import OverflowMenuButton from "@/components/ui/OverflowMenuButton";
import { BLOCKED_COPY } from "@/lib/actions/catalog";
import type { ActionCommand } from "@/lib/actions/command";
import { useActionRuntime, useBusyActionIds } from "@/lib/actions/ResourceActionsProvider";
import { assertNever } from "@/lib/assertNever";
import { dismissImports, recoverMedia, type ImportItem, type MediaRecoveryOffer } from "@/lib/imports/api";
import { uploadSubject, useImportCommands } from "@/lib/imports/commands";
import { verbDefinition, type VerbId } from "@/lib/menus/catalog";
import type { HereRow } from "@/lib/menus/subject";
import { usePaneRuntime } from "@/lib/panes/paneRuntime";
import { directLinkSource } from "@/lib/resourceGraph/links";
import { findPaneLandmarkFocusTarget } from "@/lib/workspace/paneDom";

type ImportAction = { readonly verb: VerbId; readonly reason?: string; run(): void | Promise<void> };
const row = ({ verb, reason, run }: ImportAction): HereRow => reason === undefined
  ? { kind: "Available", verb, run } : { kind: "Blocked", verb, reason };

/** The speaking slot alone offers a row recovery, and only while raised. */
export function importRecovery(item: ImportItem): MediaRecoveryOffer | null {
  if (item.classification !== "NeedsAttention" || item.media_id === null) return null;
  switch (item.primary) {
    case null: case "metadata": return null;
    case "source": case "search": {
      const offer = item.obligations[item.primary]?.recovery ?? null;
      return offer?.kind === "RetryUpload" ? null : offer;
    }
    default: return assertNever(item.primary);
  }
}

/** Exact source-owner expectation, used by both row and bulk recovery. */
export function recoveryCommand(mediaId: string, offer: MediaRecoveryOffer): ActionCommand {
  const { word } = verbDefinition(offer.kind);
  return { ref: `media:${mediaId}`, id: offer.kind, label: word, feedbackLabel: word, title: "",
    confirmation: null, tracked: true, execute: () => recoverMedia(mediaId, offer) };
}

function useRecoveryAction(mediaId: string | null, offer: MediaRecoveryOffer | null): ImportAction | null {
  const { run } = useActionRuntime();
  const busy = useBusyActionIds(mediaId === null ? null : `media:${mediaId}`);
  return mediaId === null || offer === null ? null : {
    verb: offer.kind, reason: busy.has(offer.kind) ? BLOCKED_COPY.Busy : undefined,
    run: () => run(recoveryCommand(mediaId, offer)),
  };
}

export function useDismissAction(item: ImportItem): ImportAction | null {
  const { run } = useActionRuntime();
  const outcome = useOutcome();
  const { ref, dismissal, media_id, title } = item;
  const resource = media_id === null ? null : `media:${media_id}`;
  const busy = useBusyActionIds(resource).has("Dismiss");
  if (resource === null || dismissal === null) return null;
  const { through } = dismissal;
  return { verb: "Dismiss", reason: busy ? BLOCKED_COPY.Busy : undefined,
    run: () => run({ ref: resource, id: "Dismiss", label: "dismiss", feedbackLabel: "dismiss", title,
      confirmation: null, tracked: true, execute: async () => {
        await dismissImports([{ ref, through }]);
        outcome.say({ fact: "dismissed." });
      } }) };
}

export function ImportCommandControl({ action, revalidate }: {
  readonly action: ImportAction; readonly revalidate: () => void;
}) {
  const blocked = action.reason !== undefined || undefined;
  return <Button aria-disabled={blocked} aria-busy={blocked} aria-description={action.reason}
    onClick={() => { if (!blocked) void action.run()?.finally(revalidate); }}>
    {verbDefinition(action.verb).word}
  </Button>;
}

export function importDetails(ref: string, select: (ref: string, trigger: HTMLElement | null) => void): HereRow {
  return { kind: "Available", verb: "ImportDetails", run: ({ returnFocus }) => {
    const target = returnFocus();
    select(ref, target instanceof HTMLElement ? target : target?.element ?? null);
  } };
}

/** The visit owns both the retained retry and the synchronous file picker. */
function useUploadActions(item: ImportItem, revalidate: () => void): { retry: ImportAction | null; remove: ImportAction | null } {
  const commands = useImportCommands();
  const busy = useBusyActionIds(item.ref);
  const subject = uploadSubject(item);
  if (subject === null) return { retry: null, remove: null };
  const upload = { ...subject, revalidate };
  const reason = busy.has("RemoveUpload") || busy.has("RetryUpload") ? BLOCKED_COPY.Busy : undefined;
  const retry = item.classification === "NeedsAttention" && item.obligations.source?.recovery?.kind === "RetryUpload"
    ? { ...commands.retryUpload(upload), reason } : null;
  return { retry, remove: { verb: "RemoveUpload", reason, run: () => commands.removeUpload(upload) } };
}

export function useImportActions({ item, title, onSelect, returnFocus, revalidate }: {
  readonly item: ImportItem;
  readonly title: string;
  readonly onSelect: (ref: string, trigger: HTMLElement | null) => void;
  readonly returnFocus: () => HTMLElement | null;
  readonly revalidate: () => void;
}) {
  const pane = usePaneRuntime();
  const recovery = useRecoveryAction(item.media_id, importRecovery(item));
  const dismiss = useDismissAction(item);
  const { retry, remove } = useUploadActions(item, revalidate);
  const { summary } = item;
  const href = item.media_id === null ? null : `/media/${item.media_id}`;
  const menu = useThingMenu(() => {
    const here = [importDetails(item.ref, onSelect)];
    if (retry) here.push(row(retry));
    if (remove) here.push(row(remove));
    if (dismiss) here.push(row(dismiss));
    return {
      head: { title }, here, revalidate,
      thing: summary && href ? { kind: "Media", summary, href, playbackSource: null, knownDescriptor: null } : { kind: "Ref" },
      open: pane && href && (item.can_read || item.can_play) ? { originPaneId: pane.paneId, target: { href, labelHint: item.title } } : null,
      link: summary ? directLinkSource(`media:${summary.media_id}`, title) : null,
    };
  }, { returnFocus: () => returnFocus() ?? findPaneLandmarkFocusTarget(pane?.paneId) });
  const metadata = item.obligations.metadata;
  const shortcut = item.classification !== "NeedsAttention" ? null
    : item.primary === "metadata" && item.media_id !== null && metadata !== null
      ? <MetadataResearchActions mediaId={item.media_id} title={item.title} view={metadata} />
      : retry ? <ImportCommandControl action={retry} revalidate={revalidate} />
      : recovery ? <ImportCommandControl action={recovery} revalidate={revalidate} />
      : dismiss ? <ImportCommandControl action={dismiss} revalidate={revalidate} /> : null;
  return { ...menu, shortcut };
}

export function ImportRemovalMenu({ title, action, revalidate }: {
  readonly title: string;
  readonly action: ImportAction;
  readonly revalidate: () => void;
}) {
  const pane = usePaneRuntime();
  const { more } = useThingMenu(() => ({ head: { title }, thing: { kind: "Ref" }, here: [row(action)], open: null, link: null, revalidate }),
    { returnFocus: () => findPaneLandmarkFocusTarget(pane?.paneId) });
  return <OverflowMenuButton {...more} aria-label={`more import actions for ${title}`} />;
}

/** Each detail fact invokes its own slot's recovery, even when another slot speaks. */
export function ImportObligationActions({ item, obligation, revalidate }: {
  readonly item: ImportItem;
  readonly obligation: "source" | "search";
  readonly revalidate: () => void;
}) {
  const offer = item.obligations[obligation]?.recovery ?? null;
  const action = useRecoveryAction(item.media_id, offer?.kind === "RetryUpload" ? null : offer);
  const { retry, remove } = useUploadActions(item, revalidate);
  if (remove && obligation === "source") return <>
    {retry ? <ImportCommandControl action={retry} revalidate={revalidate} /> : null}
    <ImportRemovalMenu title={item.pointer ?? item.title} action={remove} revalidate={revalidate} />
  </>;
  return action ? <ImportCommandControl action={action} revalidate={revalidate} /> : null;
}

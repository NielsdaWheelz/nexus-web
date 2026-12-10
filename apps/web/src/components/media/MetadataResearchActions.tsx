"use client";

import { useId, useSyncExternalStore } from "react";
import { useOutcome, useResendFeedback } from "@/components/feedback/Feedback";
import { useTransportVerbs } from "@/components/feedback/stage";
import { Fact, Failed, VerbControl } from "@/components/feedback/Fact";
import { sentence } from "@/components/feedback/stage";
import { deviceFor } from "@/components/menus/MenuHost";
import Button from "@/components/ui/Button";
import { BLOCKED_COPY } from "@/lib/actions/catalog";
import { useActionRuntime } from "@/lib/actions/ResourceActionsProvider";
import { admissionTransport, TRANSPORT_LINES } from "@/lib/api/failure";
import type { Schema } from "@/lib/api/wire";
import {
  metadataResearchLabel,
  metadataOperationName,
} from "@/lib/media/mediaMetadataCopy";
import { useMediaAdmissions } from "@/lib/media/admissions";
import { useMediaSummaryIds } from "@/lib/media/MediaSummaryProvider";
import { runChoice } from "@/lib/menus/perform";
import { verbs } from "@/lib/menus/verbs";
import { useRemoteAdmission } from "@/lib/native/admissionHooks";
import { findPaneLandmarkFocusTarget } from "@/lib/workspace/paneDom";
import { getModalForTarget } from "@/lib/ui/overlay";

/** Repair focus only when the control owning it actually left the document. */
async function landing(control: HTMLElement, work: () => Promise<void>) {
  const held = document.activeElement === control;
  const paneId = control.closest<HTMLElement>("[data-pane-id]")?.dataset.paneId;
  const dialog = control.closest<HTMLElement>("[role=dialog]");
  await work();
  const active = document.activeElement;
  const target = findPaneLandmarkFocusTarget(paneId) ?? dialog;
  if (held && !control.isConnected && active === document.body && target?.isConnected)
    target.focus({ preventScroll: true });
}

/**
 * Research from what this view shows (its `retry`), run as the menu's verb. A title
 * blocked on missing x source context offers the media's own source remedy (refresh,
 * retry or repair), read from its verbs while it is needed.
 * Hosts promote data-metadata-action controls; data-metadata-feedback stays visible.
 */
export default function MetadataResearchActions({
  mediaId,
  title,
  view,
}: {
  readonly mediaId: string;
  readonly title: string;
  readonly view: Schema<"MetadataEnrichmentView">;
}) {
  const { ctx, run } = useActionRuntime();
  const reasonId = useId();
  const admissions = useMediaAdmissions();
  const pending = admissions.pending("MetadataResearch", mediaId);
  const feedback = useOutcome();
  const resendFeedback = useResendFeedback();
  const ref = `media:${mediaId}`;
  const { operation, retry } = view;
  const remedyNeeded = pending === null && retry.status === "blocked" && retry.reason === "source_context_missing";
  const research = (
    trigger: HTMLButtonElement,
    retry: Schema<"MetadataRetryAllowed">,
  ) => {
    const originModal = getModalForTarget(trigger);
    const { say, fail } = feedback.at(originModal);
    run({
      ref,
      id: "RetryMetadata",
      label: metadataResearchLabel(null, retry.purpose),
      feedbackLabel: metadataResearchLabel(null, retry.purpose).toLowerCase(),
      title: "",
      confirmation: null,
      tracked: false,
      execute: () => landing(trigger, async () => {
        const result = await admissions.admit({ kind: "MetadataResearch", mediaId, title, purpose: retry.purpose,
          originPaneId: trigger.closest<HTMLElement>("[data-pane-id]")?.dataset.paneId ?? ctx.workspace().state.active_primary_pane_id,
          originModal,
          request: { expected_job_id: retry.expected_job_id } });
        if (result.kind !== "LocalFailure") return;
        if (result.error) fail(result.error, result.line.fact);
        else say(result.line, result.verbs ?? undefined);
      }),
    });
  };
  const pendingFeedback = pending === null ? null : resendFeedback({ line: { fact: metadataOperationName(retry.purpose) },
    resend: { label: "retry", commandKey: `RetryMetadata:${pending.key}`, busy: pending.kind === "sending",
      run: () => run({ ref, id: "RetryMetadata", label: "retry", feedbackLabel: "retry", title: "", confirmation: null, tracked: false,
        execute: () => admissions.retry(pending) }) } });
  return (
    <>
      <span id={reasonId} className="sr-only">{pendingFeedback !== null ? sentence(pendingFeedback.line) : ctx.online ? metadataOperationName(retry.purpose) : BLOCKED_COPY.RequiresOnline}</span>
      {pendingFeedback !== null ? (
        pendingFeedback.verbs === null ? null : <span data-metadata-action=""><VerbControl contextId={reasonId} verb={pendingFeedback.verbs[0]} /></span>
      ) : retry.status === "allowed" ? (
        <Button
          data-metadata-action=""
          aria-disabled={!ctx.online || undefined}
          aria-describedby={!ctx.online ? reasonId : undefined}
          tooltip={ctx.online ? undefined : { text: BLOCKED_COPY.RequiresOnline }}
          onClick={(event) => { if (ctx.online) research(event.currentTarget, retry); }}
        >
          {metadataResearchLabel(operation, retry.purpose)}
        </Button>
      ) : null}
      {remedyNeeded ? <SourceRemedy mediaId={mediaId} /> : null}
    </>
  );
}

function SourceRemedy({ mediaId }: { readonly mediaId: string }) {
  const summaries = useMediaSummaryIds([mediaId]);
  const runtime = useActionRuntime();
  const activity = useSyncExternalStore(runtime.busy.subscribe, runtime.busy.keys, runtime.busy.keys);
  const heldBack = admissionTransport(useRemoteAdmission());
  const transportVerbs = useTransportVerbs();
  const summary = summaries.resolve(mediaId);
  if (summaries.error) return <Failed error={summaries.error} noun="source actions"
    retry={{ busy: summaries.retrying, run: summaries.retry }} />;
  if (summary === null) return heldBack === null ? null
    : <Fact line={TRANSPORT_LINES[heldBack].read("source actions")} verbs={transportVerbs(heldBack) ?? undefined} />;
  const thing = { kind: "Media", summary, href: `/media/${mediaId}`, playbackSource: null, knownDescriptor: null } as const;
  const menu = verbs({ head: { title: summary.title }, thing, here: [], open: null, link: null, revalidate: summaries.retry },
    deviceFor(runtime, thing, activity));
  const remedy = menu?.rows.find(row => row.kind === "Act" &&
    (row.verb === "RefreshSource" || row.verb === "RetrySource" || row.verb === "RepairSource"));
  if (remedy?.kind !== "Act") return null;
  return <Button data-metadata-action="" onClick={({ currentTarget: opener }) => {
    void runChoice(remedy, { opener, paneId: opener.closest<HTMLElement>("[data-pane-id]")?.dataset.paneId ?? null,
      returnFocus: () => opener, menuRect: null, word: remedy.word }, runtime.ctx, runtime.run, summaries.retry);
  }}>{remedy.word}</Button>;
}

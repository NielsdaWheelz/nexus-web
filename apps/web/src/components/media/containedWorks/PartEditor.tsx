"use client";
import { UNKNOWN_OUTCOME_REASON } from "@/lib/api/failure";

// The draft owns its baseline/version and exact unconfirmed command. Preparation
// changes available geometry, never the user's title or a reviewed generation.
// A confirmed save stays busy until refresh and close settle together.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Hold, useResendFeedback, useOutcome, type Outcome } from "@/components/feedback/Feedback";
import { Fact, Failed, Field } from "@/components/feedback/Fact";
import { Ruling } from "@/components/feedback/Ruling";
import Dialog from "@/components/ui/Dialog";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import SelectField from "@/components/ui/SelectField";
import { captureApiAccount, isCurrentApiAccount, isApiError, type ApiError } from "@/lib/api/client";
import type { Schema } from "@/lib/api/wire";
import type { Layer, ReturnFocusTarget } from "@/lib/ui/overlay";
import { useResourceDraft } from "@/lib/resourceGraph/useResourceDraft";
import { useWorkGuard } from "@/lib/unsavedWork";
import { prepareParts, savePart } from "@/lib/media/parts";
import { outcomeUnknown } from "@/lib/api/client";
import PartPreview, { usePartPreview } from "./PartPreview";
import styles from "./parts.module.css";

type Request = { kind: "prepare"; body: Schema<"PartPrepare"> }
  | { kind: "save"; id: string | null; body: Schema<"PartCreate"> | Schema<"PartUpdate"> };
type Draft = {
  title: string; first: string | null; last: string | null; generation: number | null; navigationKey: string | null;
  baseline: string; version: number | null; baselineSelection: Schema<"SectionSelection"> | null; request: Request | null;
  busy: boolean; failed: boolean; attempt: number; conflict: boolean; retired: boolean;
};
/** A part command that didn't land says so once, by `fact`. One the server may have taken says
 * nothing here: its owner keeps the request and holds `unsure(...)` until a resend settles it. */
export function partFailure(outcome: Outcome, error: unknown, fact: string): "Said" | "Unknown" {
  if (isApiError(error) && error.status === 409) outcome.say({ fact });
  else if (isApiError(error) && (error.code === "E_FORBIDDEN" || error.code === "E_OWNER_REQUIRED" || error.code === "E_MEDIA_NOT_FOUND" || error.code === "E_NOT_FOUND")) outcome.say({ fact, reason: "this work isn’t available to change." });
  else if (outcomeUnknown(error)) return "Unknown";
  else outcome.fail(error, fact);
  return "Said";
}
/** An unknown outcome, by what the command does: `saved`, `started`. */
export const unsure = (fact: string) => ({ fact, reason: UNKNOWN_OUTCOME_REASON });
export const UNSURE = unsure("not sure that saved.");
export function partBlockMessage(reason: Schema<"PartAction">["reason"]): string {
  switch (reason) {
    case "unknown_end": return "this section’s end hasn’t been identified.";
    case "unproved_structure": return "this section can’t be extracted without losing content.";
    case "navigation_changed": return "the sections changed. choose from the current contents.";
    case "missing_title": return "choose a title before extracting.";
    case "existing_piece": return "this range already belongs to an extracted work.";
    case "bound_candidate": return "this range already belongs to a work whose sections changed.";
    case "preparing_structure": return "prepare sections before extracting this work.";
    case "not_creator": return "only the source creator can extract works.";
    case "unsupported_source": return "independent works aren’t available for this source.";
    case "not_ready": return "the source text isn’t ready yet.";
    case "active": return "extraction is already in progress.";
    case null: return "this section isn’t available.";
  }
}

export default function PartEditor({ source, initialSection, initialTitle, initialSelection = null, page, definition, navigationReady, onClose, onSaved, onRefresh, readError, readPending, returnFocusTo }: {
  readonly source: string; readonly initialSection: string | null; readonly initialTitle: string;
  readonly initialSelection?: Schema<"SectionSelection"> | null;
  readonly page: Schema<"SourceContentsOut"> | null; readonly definition: Schema<"PartDefinition"> | null;
  readonly navigationReady: boolean;
  readonly onClose: () => void; readonly onSaved: (id: string) => Promise<void>;
  readonly onRefresh: () => Promise<void>;
  /** The sections' failed read, if it failed. */
  readonly readError: ApiError | null; readonly readPending: boolean; readonly returnFocusTo: ReturnFocusTarget;
}) {
  const feedback = useOutcome();
  const interactionLayer = useRef<Layer | null>(null);
  const resendFeedback = useResendFeedback();
  const fieldId = useId();
  const blockedId = useId();
  const navigation = page?.navigation ?? null;
  const navigationKey = page?.navigation_key ?? null;
  const initial = useMemo(() => ({ title: definition?.title ?? initialTitle,
    first: definition?.selection?.section_ids[0] ?? initialSelection?.section_ids[0] ?? initialSection,
    last: definition?.selection?.section_ids.at(-1) ?? initialSelection?.section_ids.at(-1) ?? initialSection }), [definition, initialTitle, initialSection, initialSelection]);
  const state = useResourceDraft<Draft>(definition === null ? `extract:${source}:${initialSection}` : `work:${definition.media_id}`, () => ({
    ...initial, generation: definition?.selection?.source_generation ?? initialSelection?.source_generation ?? navigation?.generation ?? null,
    navigationKey: definition?.selection?.navigation_key ?? initialSelection?.navigation_key ?? navigationKey,
    baseline: JSON.stringify(initial), version: definition?.version ?? null, baselineSelection: definition?.selection ?? null, request: null, busy: false, failed: false, attempt: 0, conflict: false, retired: false,
  }), value => ({ changed: JSON.stringify({ title: value.title, first: value.first, last: value.last }) !== value.baseline,
    unconfirmed: value.request !== null, stopsBrowserWork: false }));
  useEffect(() => {
    if (!state.read().retired) return;
    state.set({ ...initial, generation: definition?.selection?.source_generation ?? initialSelection?.source_generation ?? navigation?.generation ?? null,
      navigationKey: definition?.selection?.navigation_key ?? initialSelection?.navigation_key ?? navigationKey,
      baseline: JSON.stringify(initial), version: definition?.version ?? null, baselineSelection: definition?.selection ?? null, request: null, busy: false, failed: false, attempt: 0, conflict: false, retired: false });
  }, [state, initial, definition, initialSelection, navigation, navigationKey]);
  const { title, first, last, busy, request, failed, conflict } = state.value;
  const [adjacent, setAdjacent] = useState(first !== last);
  const guard = useWorkGuard();
  const canBounds = definition === null || definition.capabilities.edit_bounds.allowed;
  const choices = page?.section_choices ?? [];
  const eligible = (id: string) => choices.some(choice => choice.section_id === id && choice.eligible);
  const start = navigation?.sections.find(section => section.section_id === first) ?? null;
  const ends: Schema<"MediaNavigationOut">["sections"] = [];
  if (start && navigation && eligible(start.section_id)) {
    let previous = start;
    ends.push(start);
    const siblings = navigation.sections.filter(section => section.parent_section_id === start.parent_section_id);
    for (const candidate of siblings.slice(siblings.indexOf(start) + 1)) {
      const end = previous.extent?.end;
      const at = candidate.extent?.start;
      if (!eligible(candidate.section_id) || !end || !at) break;
      const endIndex = navigation.fragments.findIndex(fragment => fragment.fragment_id === end.fragment_id);
      const atIndex = navigation.fragments.findIndex(fragment => fragment.fragment_id === at.fragment_id);
      if (!(end.fragment_id === at.fragment_id && end.offset === at.offset || endIndex >= 0 && atIndex === endIndex + 1 && end.offset === navigation.fragments[endIndex].char_count && at.offset === 0)) break;
      ends.push(candidate);
      previous = candidate;
    }
  }
  const canPrepare = canBounds || definition?.capabilities.edit_bounds.reason === "preparing_structure";
  const needsPreparation = canPrepare && page?.capabilities.create.reason === "preparing_structure";
  const preparing = needsPreparation && page?.preparation?.classification === "Active";
  const preparationFailed = needsPreparation && (page?.preparation?.classification === "NeedsAttention" || failed && request === null);
  const endIndex = ends.findIndex(section => section.section_id === last);
  const selectionCurrent = navigation !== null && state.value.generation === navigation.generation
    && state.value.navigationKey === navigationKey;
  const selector: Schema<"SectionSelection"> | null = navigationReady && navigationKey !== null && selectionCurrent
    && endIndex >= 0 && !needsPreparation
    ? { source_generation: navigation.generation, navigation_key: navigationKey, section_ids: ends.slice(0, endIndex + 1).map(section => section.section_id) } : null;
  const preview = usePartPreview(source, canBounds ? selector : null);
  const previewConflict = preview.status === "ready" ? preview.data.creation_conflict : null;
  const blockedPreview = previewConflict !== null && !(definition !== null && (previewConflict.reason === "bound_candidate" || previewConflict.media_id === definition.media_id));
  const blocking = busy || request !== null;
  const run = async (sent: Request, retry = false) => {
    if (state.read().busy || state.read().request !== null && !retry) return;
    const outcome = feedback.at(interactionLayer.current);
    const account = captureApiAccount();
    state.set(value => ({ ...value, request: sent, busy: true, failed: retry && value.failed }));
    let receipt: Schema<"PartReceipt"> | null = null;
    try {
      if (sent.kind === "prepare") await prepareParts(source, sent.body);
      else receipt = await savePart(source, sent.id, sent.body);
    } catch (failure) {
      if (!isCurrentApiAccount(account)) return;
      const said = partFailure(outcome, failure, sent.kind === "prepare" ? "couldn’t prepare the text." : "couldn’t save this work.") === "Said";
      state.set(value => ({ ...value, busy: false, request: said && !retry ? null : sent, failed: true, attempt: value.attempt + 1,
        conflict: value.conflict || sent.kind === "save" && sent.id !== null && isApiError(failure) && failure.status === 409 }));
      if (said) { void onRefresh(); preview.revalidate(); }
      return;
    }
    if (!isCurrentApiAccount(account)) return;
    state.set(value => ({ ...value, request: null, busy: true, failed: false,
      version: receipt?.version ?? value.version,
      baselineSelection: sent.kind === "save" ? sent.body.selection ?? value.baselineSelection : value.baselineSelection,
      baseline: receipt === null ? value.baseline : JSON.stringify({ title: value.title, first: value.first, last: value.last }) }));
    if (receipt === null) { try { await onRefresh(); } finally { state.set(value => ({ ...value, busy: false })); } }
    else { try { await onSaved(receipt.media_id); } finally { if (isCurrentApiAccount(account)) { state.set(value => ({ ...value, busy: false, retired: true })); onClose(); } } }
  };
  const chooseFirst = (id: string) => state.set(value => ({
    ...value, first: id, last: id, generation: navigation?.generation ?? null, navigationKey, failed: false,
  }));
  const save = () => {
    const current = state.read();
    if (current.busy || current.request !== null || conflict || title.trim() === "" || canBounds && (selector === null || preview.status !== "ready" || preview.error !== null || blockedPreview)) return;
    const unchangedBounds = current.baselineSelection !== null && current.baselineSelection.source_generation === selector?.source_generation &&
      current.baselineSelection.navigation_key === selector?.navigation_key &&
      JSON.stringify(current.baselineSelection.section_ids) === JSON.stringify(selector?.section_ids);
    void run({ kind: "save", id: definition?.media_id ?? null, body: definition === null
      ? { id: crypto.randomUUID(), title: current.title, selection: selector! }
      : { expected_version: current.version!, title: current.title, selection: unchangedBounds || !canBounds ? null : selector } });
  };
  const freshChoice = canBounds && (!start || !selectionCurrent);
  const savedLabels = definition?.selection?.section_ids.map(id => navigation?.sections.find(section => section.section_id === id)?.label ?? null) ?? null;
  return <Dialog open interactionLayer={interactionLayer} title={definition === null ? "extract work" : "edit work"} onClose={onClose} returnFocusTo={returnFocusTo}
    onDismissRequest={() => {
      if (state.read().busy && state.read().request === null) return "blocked";
      if (!guard.confirmLoss({ scopes: [], ownerIds: [state.owner] })) return "blocked";
      if (state.read().request === null) state.set(value => ({ ...value, retired: true, baseline: JSON.stringify({ title: value.title, first: value.first, last: value.last }) }));
      return "accepted";
    }}>
    <div className={styles.editor}>
      <label>title<Input value={title} disabled={blocking} onChange={event => state.set(value => ({ ...value, title: event.target.value }))} /></label>
      {canPrepare && (readError ? <Failed error={readError} noun="sections" retry={{ run: () => void onRefresh(), busy: readPending }} /> : page === null ? <Ruling /> : null)}
      {preparing ? <Fact line={{ fact: page?.preparation?.waiting_reason === "RetryBackoff" ? "waiting to retry preparation." : "preparing sections." }} /> : null}
      {needsPreparation && !preparing && navigation ? <Fact line={{ fact: preparationFailed ? "couldn’t prepare sections." : "prepare sections before choosing a range." }}
        verbs={[{ label: preparationFailed ? "retry" : "prepare sections", commandKey: "RetryPreparePart", busy: blocking || !navigationReady,
          run: () => { if (navigationReady && !blocking) void run({ kind: "prepare", body: { id: crypto.randomUUID(), expected_source_generation: navigation.generation } }); } }]} /> : null}
      {canBounds ? <>
        {freshChoice ? <Field id={fieldId} line={{ fact: "the sections changed. choose again." }} /> : null}
        {navigation && (definition !== null || freshChoice) ? <SelectField aria-describedby={[freshChoice ? fieldId : null, blockedPreview ? blockedId : null].filter(Boolean).join(" ") || undefined} label="first section" value={freshChoice ? "" : first ?? ""} disabled={blocking} onChange={event => chooseFirst(event.target.value)}>
          {freshChoice ? <option value="" disabled>choose a section</option> : null}
          {navigation.sections.map(section => <option key={section.section_id} value={section.section_id} disabled={!eligible(section.section_id)}>{section.label}</option>)}
        </SelectField> : start ? <p>{start.label}</p> : null}
        {definition === null ? <details open={adjacent} onToggle={event => setAdjacent(event.currentTarget.open)}><summary>include adjacent sections</summary>
          <SelectField aria-describedby={[freshChoice ? fieldId : null, blockedPreview ? blockedId : null].filter(Boolean).join(" ") || undefined} label="last section" value={last ?? ""} disabled={blocking} onChange={event => state.set(value => ({ ...value, last: event.target.value }))}>
            {ends.map(section => <option key={section.section_id} value={section.section_id}>{section.label}</option>)}
          </SelectField>
        </details> : <><SelectField aria-describedby={[freshChoice ? fieldId : null, blockedPreview ? blockedId : null].filter(Boolean).join(" ") || undefined} label="last section" value={last ?? ""} disabled={blocking} onChange={event => state.set(value => ({ ...value, last: event.target.value }))}>
          {ends.map(section => <option key={section.section_id} value={section.section_id}>{section.label}</option>)}
        </SelectField><p>changing these sections also changes this work’s shared links.</p></>}
        {selector ? <PartPreview preview={preview} /> : null}
        {blockedPreview ? <Field id={blockedId} line={{ fact: partBlockMessage(previewConflict?.reason ?? null) }} /> : null}
      </> : null}
      {conflict && definition ? <section aria-label="current saved work"><p>currently saved: {definition.title}</p>
        <p>{savedLabels !== null && savedLabels.length > 0 && savedLabels.every(label => label !== null) ? savedLabels.join(" through ") : "saved range"}</p>
        <Button disabled={blocking || readError !== null || readPending || canBounds && (selector === null || preview.status !== "ready" || preview.error !== null || blockedPreview)} onClick={() => state.set(value => ({ ...value, version: definition.version, baselineSelection: definition.selection, conflict: false, failed: false }))}>keep my changes</Button>
      </section> : null}
      {request !== null && failed ? <Hold id={`part-editor:${source}`} attempt={state.value.attempt} {...resendFeedback({ line: request.kind === "prepare" ? unsure("not sure preparation started.") : UNSURE,
          resend: { label: "retry", commandKey: "RetryPartCommand", busy, run: () => void run(request, true) } })} /> : null}
      <Button emphasis="strong" disabled={blocking || conflict || title.trim() === "" || canBounds && (selector === null || preview.status !== "ready" || preview.error !== null || blockedPreview)} aria-busy={busy}
        aria-describedby={[freshChoice ? fieldId : null, canBounds && blockedPreview ? blockedId : null].filter(Boolean).join(" ") || undefined} onClick={save}>{definition === null ? "extract" : "save"}</Button>
    </div>
  </Dialog>;
}

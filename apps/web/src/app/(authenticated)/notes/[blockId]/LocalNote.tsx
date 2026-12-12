"use client";
/** A note's canonical body and relationships always read the device corpus. Source
 * arrivals inspect exact canonical text; whole-note arrival admits the loaded
 * resource locally. Neither arrival edits or replaces writing. */
import { Sources } from "@nexus/authored/rules";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { isAuthoredStorageFailure, LocalCommitError } from "@/lib/notes/runtime";
import ConnectionsSurface from "@/components/connections/ConnectionsSurface";
import {useLocalOutlineRoot, type LocalOutlineHandle} from "@/components/notes/LocalOutline";
import {useOutcome} from "@/components/feedback/Feedback";
import {Fact} from "@/components/feedback/Fact";
import {Ruling} from "@/components/feedback/Ruling";
import AuthoredReadFailure from "@/components/notes/AuthoredReadFailure";
import {Leaf} from "@/components/notes/Leaf";
import type { NoteInspection } from "@/components/notes/NoteEditor";
import { useResourceInspector } from "@/components/resource-inspector/useResourceInspector";
import { useAuthoredPaneMenu } from "@/lib/menus/useAuthoredThing";
import { usePaneChrome } from "@/lib/panes/paneChrome";
import { usePaneEntryDelivery, usePaneParam } from "@/lib/panes/paneRuntime";
import { useSourceArrival } from "@/lib/reader/sourceArrival";
import { canonicalResourceRef } from "@/lib/sharing/targets";
export default function LocalNote({ onUsable }: { onUsable(find: (occurrence: string) => HTMLElement | null): void }) {
  const element = useRef<HTMLDivElement>(null);
  const blockId = usePaneParam("blockId");
  if (!blockId) throw new Error("note route requires a block id");
  const ref = `note_block:${blockId}`;
  const outline = useRef<LocalOutlineHandle | null>(null);
  const [inspection, setInspection] = useState<{ text: string; view: NoteInspection } | null>(null);
  const rootField = useMemo(() => ({label: "note body", inspection: inspection?.view ?? null}), [inspection]);
  const read = useLocalOutlineRoot({rootRef: ref, rootMode: "canonical-note", apiRef: outline, rootField, primaryWriting: true, initialRows: 1});
  const resource = read.rootRead.resource;
  const {say} = useOutcome();
  const gone = read.rootRead.known && resource === null;
  const [defect, setDefect] = useState<{error: unknown} | null>(null);
  const { delivery, claim } = usePaneEntryDelivery();
  useEffect(() => {
    const handle = outline.current;
    if (delivery?.entry.kind === "EditNoteBody" && gone) {claim(delivery); return;}
    if (delivery?.entry.kind !== "EditNoteBody" || !resource || !read.rootReady || !handle || !claim(delivery)) return;
    void handle.focusRoot().catch(error => {
      if (isAuthoredStorageFailure(error)) say({fact: "couldn’t start writing in this note."});
      else if (!(error instanceof LocalCommitError)) setDefect({error});
    });
  }, [resource, gone, read.rootReady, delivery, claim, say]);
  useLayoutEffect(() => {
    if (read.error === null && !(read.ready && read.rootReady) && !gone) return;
    onUsable(occurrence => {
      if (!element.current) return null;
      if (occurrence === ref) return element.current.querySelector<HTMLElement>('[data-local-note-body] .ProseMirror, [data-local-note-body] [data-note-body-preview]');
      const row = [...(read.controller?.rows.values() ?? [])].find(row => row.link?.link_id === occurrence);
      return row ? element.current.querySelector<HTMLElement>(`[data-outline-field="${CSS.escape(row.row_id)}"]`) : null;
    });
  }, [read.error, read.ready, read.rootReady, gone, read.controller, ref, onUsable]);
  const arrival = useSourceArrival({
    ready: resource !== null && read.rootReady,
    sourceIdentity: resource?.body_text ?? null,
    apply: async (arrival, context) => {
      if (!resource || context.signal.aborted) return "Unavailable";
      const restored = context.purpose === "RestoreVisit" || context.restored;
      if (arrival.kind === "resource") {
        if (arrival.resource_ref !== resource.ref) return "Unavailable";
        if (!restored && context.mayFocus()) await outline.current?.focusRoot(() => ({anchor: 1, head: 1}), () => !context.signal.aborted && context.mayFocus());
        return "Applied";
      }
      const text = resource.body_text ?? "";
      let range: { startOffset: number; endOffset: number } | null;
      if (arrival.kind === "passage") {
        const passage = arrival.passage;
        if (passage.source_ref !== ref) return "Unavailable";
        const hit = Sources.literal(text).place(null, passage.normalized_exact, passage.prefix, passage.suffix);
        if (hit.kind !== "one") return "Unavailable";
        range = {startOffset:hit.span.start, endOffset:hit.span.end};
      } else {
        if (arrival.kind !== "source") return "Unavailable";
        const location = arrival.source.location;
        if (location.kind === "resource") {
          if (!restored && context.mayFocus()) await outline.current?.focusRoot(() => ({anchor: 1, head: 1}), () => !context.signal.aborted && context.mayFocus());
          return "Applied";
        }
        if (location.kind === "live") {
          if (location.locator.kind !== "TextOffsets" || location.locator.end_offset > Array.from(text).length) return "Unavailable";
          range = { startOffset: location.locator.start_offset, endOffset: location.locator.end_offset };
        } else {
          if (location.kind !== "located" || location.locator.type !== "note_block_offsets" || location.locator.block_id !== blockId) return "Unavailable";
          const locator = location.locator;
          const selector = locator.text_quote_selector;
          if (!selector) return "Unavailable";
          const hint = {fragment: 0, start: locator.start_offset, end: locator.end_offset};
          const hit = Sources.literal(text).place(hint, selector.exact, selector.prefix ?? "", selector.suffix ?? "");
          if (hit.kind !== "one") return "Unavailable";
          range = {startOffset:hit.span.start, endOffset:hit.span.end};
        }
      }
      if (context.signal.aborted) return "Unavailable";
      setInspection({ text, view: { text, ...range, activationId: context.activationId, signal: context.signal, mayFocus: context.mayFocus, restored } });
      context.signal.addEventListener("abort", () => setInspection(current => current?.view.activationId === context.activationId ? null : current), { once: true });
      return "Applied";
    },
  });
  const connections = useMemo(() => <ConnectionsSurface owner={{ kind: "Authored", scheme: "note_block", id: blockId }} resourceLabel={read.rootTitle} />, [blockId, read.rootTitle]);
  useResourceInspector({ scheme: "note_block", handle: resource ? blockId : null, bodies: { linkedItems: connections } });
  const resourceRef = resource ? canonicalResourceRef({ scheme: "note_block", id: blockId }) : undefined;
  const headerMenu = useAuthoredPaneMenu(resource, read.rootTitle ?? "note", read.controller?.history ?? null);
  usePaneChrome(resource ? {workHistory: read.controller?.history, resourceRef, headerMenu, displayTitle: read.rootTitle ?? undefined} : null);
  // An arrival's failure is its command's outcome: one slip, retracted when it clears.
  const arrivalFailure = arrival.failure?.title ?? null;
  useEffect(() => arrivalFailure === null ? undefined : say({fact: arrivalFailure}), [arrivalFailure, say]);
  if (defect) throw defect.error;
  return <Leaf ref={element}>
    {gone ? <div data-leaf-prose=""><Fact line={{fact: "this note is no longer available."}}/></div>
      : read.opening !== "ready" ? <div data-leaf-prose="">{read.error === null ? <Ruling />
        : <AuthoredReadFailure error={read.error} pending={read.pending} retry={read.retry} noun="this note" />}</div> : null}
    <div data-local-note-body>{read.rootEditor}</div>
    {read.view}
  </Leaf>;
}

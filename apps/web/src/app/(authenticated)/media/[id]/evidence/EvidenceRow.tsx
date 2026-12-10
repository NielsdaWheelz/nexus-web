"use client";

// One reader evidence row. Local highlights and whole-document links render from the
// held local projections; remote roots keep their server presentation. Membership
// only selects facets and reveal targets; the shared row owns resource commands.
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import type { HighlightColor } from "@nexus/authored/types";
import Button from "@/components/ui/Button";
import * as Icon from "@/lib/ui/icons";
import MachineText from "@/components/ui/MachineText";
import {PreparedResourcesContext} from "@/lib/resources/preparedResources";
import { ResourceOutlineContext } from "@/components/resources/ResourceOutlineList";
import ResourceOutlineRow, { ResourceOutlineNoteRow } from "@/components/resources/ResourceOutlineRow";
import { lemma } from "@/components/resources/Passage";
import type { MarkAnchor } from "@/lib/documentReader/DocumentReader";
import type { TargetActivationEvent } from "@/lib/ui/targetActivation";
import { ACTION_CATALOG } from "@/lib/actions/catalog";
import { PlacementNote } from "@/lib/documentReader/chrome/ReaderAnnotation";
import type { ReaderAnnotation } from "@/lib/documentReader/annotations";
import type { ReaderDestination } from "@/lib/documentReader/location";
import { localPoint, sourceTarget, sourceUnit } from "@/lib/documentReader/model";
import type { Reader } from "@/lib/documentReader/runtime";
import { useInteractionOwner } from "@/lib/ui/overlay";
import type { AnnotationVerbs } from "../useAnnotationVerbs";
import type { LocalLink, MediaAnnotations, MediaAnnotationsState } from "../annotations";
import { targetOfResolution, type Resolution } from "../hostedReader";
import Note from "./Note";
import styles from "./EvidencePane.module.css";
import { evidenceRootKey, factFacet, type EvidenceRoot } from "./model";
import type { useEvidenceWindow } from "./useEvidenceWindow";

export interface EvidenceOpenRequest {
  readonly id: string;
  readonly isCurrent: () => boolean;
  readonly onResolved: (element: HTMLElement | null) => void;
}

export interface EvidenceActions extends Pick<MediaAnnotations, "wantNotes" | "pressNote"> {
  readonly sourceContext: boolean;
  /** The media every whole-document link attaches to. */
  readonly mediaLabel: string;
  readonly mediaLanguage: string | undefined;
  readonly show: (anchor: MarkAnchor, event: TargetActivationEvent) => void;
  readonly verbs: Pick<AnnotationVerbs, "noteEdit" | "annotate" | "hover" | "closeNoteEdit" | "relocate">;
  readonly refresh: () => void;
}

export type EvidenceEntry =
  | { readonly kind: "highlight"; readonly key: string; readonly annotation: ReaderAnnotation }
  | { readonly kind: "link"; readonly key: string; readonly link: LocalLink }
  | { readonly kind: "remote"; readonly key: string; readonly root: EvidenceRoot };

/** Turn an admitted note place into a link the mounted or saved reader can open directly. */
function noteHref(reader: Reader, resolution: Resolution | null): string | null {
  const current = reader.getState().document;
  if (current.status !== "ready" || resolution?.kind !== "Resolved" || !reader.navigation) return null;
  const { doc } = current;
  const { locator } = resolution.anchor;
  if ("fragment_id" in locator && "start_offset" in locator) {
    const unit = sourceUnit(doc, locator.fragment_id);
    const start = localPoint(unit, locator.start_offset);
    // A piece may show the note's start while clipping its last line.
    const target = unit && start && start.point.offset < unit.length ? sourceTarget(doc, start) : null;
    return target ? reader.navigation.href({ source_identity: doc.identity, target }) : null;
  }
  const local = targetOfResolution(resolution, doc);
  const target: ReaderDestination["target"] | null = local?.kind === "quads" ? local
    : local?.kind === "point" && local.point.kind === "pdf" ? { kind: "pdf", page: local.point.page, view: { kind: "page_top", zoom: null } }
    : null;
  return target ? reader.navigation.href({ source_identity: doc.identity, target }) : null;
}

export interface EvidenceLead {
  readonly anchor: MarkAnchor;
  readonly text: string;
  readonly language: string | undefined;
  readonly direction: "ltr" | "rtl" | "auto";
  readonly color: HighlightColor | null;
  readonly repeated: boolean;
}

function Lead({ lead, entry, show }: {
  readonly lead: EvidenceLead;
  readonly entry: EvidenceEntry;
  readonly show: EvidenceActions["show"];
}) {
  const { head, tail } = lemma(lead.text, lead.language, 2, 2);
  const words = <bdi className={styles.lemma} dir={lead.direction} lang={lead.language}>
    <span className={styles.lemmaHead} data-color={lead.color ?? undefined}>{head}{tail === null ? null : "\u00a0…"}</span>
    {tail === null ? null : <span className={styles.lemmaTail} data-color={lead.color ?? undefined}>{tail}</span>}
  </bdi>;
  const activate = (event: TargetActivationEvent) => show(lead.anchor, event);
  return <div className={styles.lead}>
    <div className={styles.lemmaKey} data-resource-primary>
      {lead.repeated ? null : lead.color !== null ? words : <button className={styles.showLemma} type="button"
        aria-label={`${head}${tail === null ? "" : ` … ${tail}`}, show in text`} onClick={activate} onKeyDown={activate}>{words}</button>}
      <span className={styles.bracket} aria-hidden="true">]</span>
      {lead.repeated ? <bdi className="sr-only" dir={lead.direction} lang={lead.language}>
        {head}{tail === null ? null : ` … ${tail}`}
      </bdi> : null}
    </div>
    {entry.kind === "remote" ? entry.root.direct_facts.map(fact => factFacet(fact) === "citations"
      ? <div className={styles.gloss} key={fact.edge_id}>cited in</div>
      : fact.rationale === null ? null : <div className={styles.gloss} key={fact.edge_id} dir="auto">
        <MachineText variant="inline" origin={{label: "librarian"}}>{fact.rationale}</MachineText>
      </div>) : null}
  </div>;
}

export default function EvidenceRow({ entry, lead, actions, active, presence, placed, unresolvedText, openRequest, reader, revealInSidebar, onUnlink, style, className, position, count, rowWindow, notes }: {
  readonly rowWindow: Pick<ReturnType<typeof useEvidenceWindow>, "observeRow" | "reserve" | "moving" | "canReadNotes">;
  readonly position: number | null;
  readonly notes: MediaAnnotationsState["notes"];
  readonly count: number;
  readonly entry: EvidenceEntry;
  readonly lead: EvidenceLead | null;
  readonly actions: EvidenceActions;
  readonly active: boolean;
  /** A measuring row is laid out for the margin to read, and no request reaches it until it is shown. */
  readonly presence: "hidden" | "measuring" | "shown";
  /** This entry has an extent in the mounted publication. */
  readonly placed: boolean;
  readonly unresolvedText: boolean;
  readonly openRequest: EvidenceOpenRequest | null;
  readonly reader: Reader;
  readonly revealInSidebar: (element: HTMLElement) => void;
  /** The pane owns an unlink's commit, failure, retry and focus; the row only asks. */
  readonly onUnlink: (linkId: string, row: HTMLElement | null) => void;
  readonly style?: CSSProperties;
  readonly className?: string;
}) {
  const row = useRef<HTMLLIElement | null>(null);
  const { observeRow, canReadNotes } = rowWindow;
  const attachRow = useCallback((node: HTMLLIElement | null) => {
    row.current = node;
    observeRow(entry.key, node);
  }, [entry.key, observeRow]);
  const interactionOwner = useInteractionOwner();
  const occurrenceKey = `evidence/${entry.key}`;
  const outline = useContext(ResourceOutlineContext);
  const { wantNotes, pressNote } = actions;
  const owner = entry.kind === "remote" && entry.root.content.kind === "SourceReference" ? entry.root.ref : null;
  const note = owner === null ? undefined : notes.get(owner);
  useEffect(() => {
    if (owner !== null && note === undefined && presence === "shown" && canReadNotes() && outline?.settled(occurrenceKey)) wantNotes([owner]);
  }, [canReadNotes, note, occurrenceKey, outline, owner, presence, wantNotes]);
  useLayoutEffect(() => {
    if (presence !== "shown" || !openRequest?.isCurrent()) return;
    const element = row.current;
    if (!element?.isConnected || element.closest("[hidden], [inert]") || !element.getClientRects().length) return;
    revealInSidebar(element);
    if (openRequest.isCurrent()) openRequest.onResolved(element);
  }, [openRequest, interactionOwner, presence, occurrenceKey, revealInSidebar]);
  const { verbs } = actions;
  const presentationLead = lead === null ? undefined : {
    content: <Lead lead={lead} entry={entry} show={actions.show} />,
    replacesQuote: lead.color !== null,
  };
  const highlightId = entry.kind === "highlight" ? entry.annotation.id
    : entry.kind === "remote" && entry.root.content.kind === "Highlight" ? entry.root.content.highlight_id : null;
  const markId = highlightId ?? (entry.kind === "remote" ? evidenceRootKey(entry.root) : null);
  const rootProps = { hidden: presence === "hidden", style: { ...style, ...rowWindow.reserve(entry.key) }, className, "data-active": active || openRequest !== null, "data-group": entry.key, "data-margin-key": entry.key, "data-window-key": entry.key,
    "aria-posinset": position ?? undefined, "aria-setsize": count,
    // a row passing under a still pointer is no hover.
    onPointerEnter: (event: React.PointerEvent) => {
      if (event.pointerType !== "touch" && markId && !rowWindow.moving()) verbs.hover(markId);
    },
    onPointerMove: (event: React.PointerEvent) => {
      if (event.isTrusted && event.pointerType !== "touch" && event.buttons === 0 && markId) verbs.hover(markId);
    },
    onPointerLeave: (event: React.PointerEvent) => {
      if (event.pointerType !== "touch" && markId) verbs.hover(null);
    },
  };
  if (entry.kind === "highlight") {
    const { annotation } = entry;
    const placement = annotation.placement.kind;
    if (annotation.display === null) return null;
    return <PreparedResourcesContext value={annotation.display.resources}><ResourceOutlineRow resource={annotation.display.projection} readingRef={annotation.readingRef} incoming={null} occurrenceKey={occurrenceKey} rowRef={attachRow} rootProps={rootProps} lead={presentationLead} inSource={placed}
      omitResourceActions={actions.sourceContext ? ["EditHighlightAnnotation"] : ["EditHighlightAnnotation", "Share"]}
      rowActions={[{ kind: "command", id: "EditHighlightAnnotation", label: annotation.body === null ? "annotate" : "edit annotation",
        icon: <ACTION_CATALOG.EditHighlightAnnotation.icon aria-hidden="true" />, restoreFocusOnClose: false, onSelect: () => verbs.annotate(annotation.id) }]}
      annotationFocusRequest={presence === "shown" && verbs.noteEdit?.id === annotation.id ? verbs.noteEdit.request : null}
      onAnnotationClose={verbs.closeNoteEdit} onChanged={actions.refresh}
      resourceDetails={<>
        {placement !== "placed" ? <PlacementNote kind={placement} /> : null}
        {placement === "unlocated" && unresolvedText ? <Button onClick={() => verbs.relocate(annotation.id)}>relocate</Button> : null}
      </>} /></PreparedResourcesContext>;
  }
  if (entry.kind === "link") {
    const { resource, link } = entry.link;
    return <ResourceOutlineRow resource={resource} occurrenceKey={occurrenceKey} rowRef={attachRow} rootProps={rootProps} onChanged={actions.refresh}
      incoming={link ? { kind: "link", linkId: link.link_id, parentLabel: actions.mediaLabel, unlink: () => onUnlink(link.link_id, row.current) } : null}
      occurrenceLabel={link ? undefined : "mentions this document"} />;
  }
  const { root } = entry;
  const content = root.content;
  if (content.kind === "SourceReference") {
    const { mark } = content;
    const marker = mark !== null && [...mark].length <= 3 ? mark : null;
    const href = placed ? noteHref(reader, root.resolution) : null;
    const first = note?.status === "ready" ? note.data[0] : undefined;
    const home = first && first.item.ref !== root.ref ? noteHref(reader, first.resolution) : null;
    return <ResourceOutlineNoteRow incoming={null} reference={content} marker={marker} href={href}
      occurrenceKey={occurrenceKey} rowRef={attachRow} rootProps={rootProps} onChanged={actions.refresh}
      linkSource={{ref: root.ref, label: content.label, passage: {revision: content.link_revision, readingMediaId: root.source.media_id}}}
      rowActions={home && home !== href ? [{ kind: "link", id: "Resource.NoteHome", href: home, label: "go to note", icon: <Icon.Locate size={16} aria-hidden="true" /> }] : undefined}>
      <Note mark={marker} mediaId={root.source.media_id} identity={root.source.identity} reader={reader} note={note} onRetry={() => pressNote(root.ref)} />
    </ResourceOutlineNoteRow>;
  }
  return <ResourceOutlineRow incoming={null} item={content.item} occurrenceKey={occurrenceKey} rowRef={attachRow} rootProps={rootProps} lead={presentationLead} inSource={placed && content.kind === "Highlight"}
    historical={root.direct_facts.some(fact => factFacet(fact) === "citations")}
    omitResourceActions={!actions.sourceContext && content.kind === "Highlight" ? ["Share"] : undefined}
    onChanged={actions.refresh}
    resourceDetails={<>
      {root.resolution?.kind === "Unavailable" ? <span className={styles.quiet}>location unavailable</span> : null}
      {lead ? null : root.direct_facts.map(fact => fact.rationale === null ? null : <div key={fact.edge_id}>
        <MachineText variant="inline" origin={{label: "librarian"}}>{fact.rationale}</MachineText>
      </div>)}
    </>}
  />;
}

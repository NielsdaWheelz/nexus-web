/** Retained occurrence metadata and literal copy text. Canonical documents own
 * every accepted edit; the runtime owns command order and exact retry bytes.
 * Receipts acknowledge only their admission, never a later placement or body. */
import * as Y from "yjs";
import {readBody} from "@nexus/authored/documents";
import {bodyText, emptyBody, type NoteBody} from "@nexus/authored/body";
import {isVisible} from "@nexus/authored/merge";
import type {LinkState, PageCredit, ResourceProjection} from "@nexus/authored/types";
import type {DisplayedSplit, NoteEdit, FocusSelection} from "./editorTypes";
import type {AdmittedNote, AdmittedStructure, DisplayedWriting, OccurrenceBookmark, OutlineHistory, OutlinePlacement, PreparedBirth, StagedNote, StagedNotes} from "./structure";
import {advanceRelationship, splitDisplayed} from "./structure";
import type {LocalCommit, WritingDocument} from "./runtime";
import {clipboardPlainText} from "./clipboard";
import {noteBodySchema} from "@nexus/authored/body";
import {positionedEdge, rangeEdges, type EdgeView, type InputBookmark, type PositionedEdge, type Placement, type PreparedRange, type RangePlan, type RangeReason, type RangeSnapshot} from "./outlineSelection";

export interface PendingOutlineField {
  row_id: string; parent_id: string | null; parent_ref: string; after_id: string | null; before_id?: string;
  ref: string | null; link: LinkState | null; kind: "body" | "title" | "reference";
  resource?: ResourceProjection | null; body: NoteBody; hidden: boolean; pending: boolean; origin: unknown;
  relocating?: string; previousParent?: string | null; previousParentRef?: string; settledRevision?: string;
  receiptOwner?: object; revision?: number;
  edge?: PositionedEdge;
  placementSequence?: string | null;
  visibilityOwner?: object;
}
interface BoundField {
  document: WritingDocument | null; link: LinkState | Promise<LinkState | null> | null;
  release(): void; settled: boolean; captureBytes: number;
  /** A newborn whose birth has written no link yet: whether that birth's first attempt failed. */
  birth?: {failed: boolean};
}
interface InputOwner {
  history: OutlineHistory; notify(): void; capture(): InputBookmark;
  rangeSnapshot(): RangeSnapshot;
  canRetain(): boolean;
  installRange(plan: RangePlan, mayFocus: () => boolean, action: "undo" | "redo" | null): void;
  indented(count: number): void;
  document(ref: string): WritingDocument | null;
  occurrence(row_id: string): PendingOutlineField | null;
  prepared(row: PendingOutlineField, document: WritingDocument): void;
  publish(documents: readonly WritingDocument[], committed: Promise<LocalCommit>): void;
  confirmed(row: PendingOutlineField, document: WritingDocument): boolean;
  identity(row: PendingOutlineField): void;
  displaced(row_id: string, ref: string, reason: string): void;
  focusedRow(): string | null;
  observeOrigins(ids: readonly string[], committed: Promise<LocalCommit | void>, when?: "applied" | "skipped"): void;
}
export class OutlinePendingInput {
  readonly root_id = crypto.randomUUID();
  readonly fields = new Map<string, PendingOutlineField>();
  order: readonly string[] = [];
  private readonly bound = new Map<string, BoundField>();
  private readonly bornRefs = new Map<string, Promise<LocalCommit>>();
  private readonly placements = new Map<string, Promise<LocalCommit>>();
  private readonly filed = new Map<string, Promise<{placement: Placement; edge: PositionedEdge} | null>>();
  private readonly effects = new Set<{edges: readonly EdgeView[]; assigned: string | null; committed: Promise<LocalCommit>; settled: boolean; skipped: boolean}>();
  private owner: InputOwner | null = null;
  private displacedCaret: string | null = null;
  private covered = "0";
  private notify = () => {};
  private inflight = 0;
  private finishing: Promise<void> | null = null;
  private resumeAgain = false;
  /** The latest failure. It stands through a retry, which clears it only if nothing fails meanwhile. */
  error: unknown | null = null;
  /** Failures so far; each is an onset its owner speaks. */
  failures = 0;
  /** From a retry's press until the resume it started settles. */
  retrying = false;
  connect(owner: InputOwner): () => void {
    if (this.owner?.history !== owner.history)
      for (const [id, field] of this.fields) this.fields.set(id, {...field, origin: owner.history.typingOrigin()});
    this.owner = owner; this.notify = owner.notify; this.resume();
    return () => {if (this.owner === owner) this.owner = null;};
  }
  private fail(error: unknown): void {this.error = error; this.failures++; this.notify();}
  private current(): InputOwner {if (!this.owner) throw new Error("outline input is not mounted"); return this.owner;}
  risk() {return {changed: [...this.fields.values()].some(field => field.pending), unconfirmed: this.inflight > 0, stopsBrowserWork: false};}
  retainedRefs(): ReadonlySet<string> {return new Set([...this.fields.values()].filter(field => (field.pending || field.relocating || this.rangeHeld(field.row_id)) && field.ref !== null).map(field => field.ref!));}
  provisionalCount(): number {return [...this.fields.values()].filter(field => field.pending && field.ref === null).length;}
  encodedBytes(): number {return [...this.bound.values()].reduce((bytes, bound) => bytes + bound.captureBytes, 0);}
  copyText(): string | null {
    const rows = this.order.flatMap(id => {const field = this.fields.get(id); return field?.pending && !field.hidden ? [field] : [];});
    return rows.length ? rows.map(field => clipboardPlainText(noteBodySchema.nodeFromJSON(field.body.body_pm_json).content)).join("\n") : null;
  }
  document(row_id: string): WritingDocument | null {return this.bound.get(row_id)?.document ?? null;}
  freeze(row: PendingOutlineField, document: WritingDocument): void {
    const previous = this.bound.get(row.row_id);
    if (previous && previous.document !== document) throw new Error("an occurrence cannot replace its canonical writing document");
    this.fields.set(row.row_id, {...this.fields.get(row.row_id), ...row, pending: true});
    if (!previous) this.bound.set(row.row_id, {document, link: row.link, release: document.retain(), settled: row.receiptOwner === undefined, captureBytes: 0});
  }
  private row(id: string): PendingOutlineField {
    const field = this.fields.get(id) ?? this.current().occurrence(id);
    if (!field) throw new Error("the outline occurrence is unavailable");
    return field;
  }
  private placement(parent_id: string | null, parent_ref: string, after_id: string | null, before_id?: string): OutlinePlacement {
    const owner = this.current(), parent = parent_id ? this.fields.get(parent_id) : null;
    const ref = parent?.ref ?? parent_ref;
    return {parent_ref: ref, parent: owner.document(ref), after_ref: after_id === null ? null : this.row(after_id).ref,
      before_ref: before_id ? this.row(before_id).ref : null};
  }
  /** A newborn's first-attempt outcome while its birth has written no link, else null. An accept captures
   * the record itself, so it reads the outcome after its wait whatever became of the row meanwhile. */
  birthAttempt(row_id: string): {readonly failed: boolean} | null {return this.bound.get(row_id)?.birth ?? null;}
  /** Binds a newborn's canonical document and its birth's relationship. */
  private bindBirth(row_id: string, admitted: Pick<StagedNote, "document" | "link" | "result">): void {
    const placement = this.currentPlacement(row_id);
    if (placement) this.bornRefs.set(admitted.document.ref, placement);
    const birth = {failed: false};
    const bound: BoundField = {document: admitted.document, link: admitted.link, release: admitted.document.retain(), settled: false, captureBytes: 0, birth};
    this.bound.set(row_id, bound);
    void admitted.result.catch(() => {birth.failed = true;});
    // Once the link is written the item is ordinary: a later accept replaces it.
    const written = () => {bound.birth = undefined;};
    void admitted.link.then(written, written);
  }
  observedLink(row_id: string): OccurrenceBookmark["link"] {
    const bound = this.bound.get(row_id);
    return bound?.link ?? this.fields.get(row_id)?.link ?? null;
  }
  restoreRelationship(row_id: string, link: NonNullable<OccurrenceBookmark["link"]>): void {
    const row = this.fields.get(row_id); if (!row) return;
    let bound = this.bound.get(row_id);
    if (!bound) {
      const document = row.ref && row.kind !== "reference" ? this.current().document(row.ref) : null;
      bound = {document, link, release: document?.retain() ?? (() => {}), settled: false, captureBytes: 0};
      this.bound.set(row_id, bound);
    }
    const retained = bound;
    bound.link = link;
    void Promise.resolve(link).then(value => {
      const field = this.fields.get(row_id);
      if (!value || this.bound.get(row_id) !== retained || retained.link !== link || !field ||
        field.ref !== row.ref || !(value.endpoint_a === field.ref && value.endpoint_b === field.parent_ref ||
          value.endpoint_b === field.ref && value.endpoint_a === field.parent_ref)) return;
      retained.link = value;
      const current = {...field, link: value}; this.fields.set(row_id, current); this.owner?.identity(current);
    }).catch(error => this.fail(error));
  }
  bookmark(row: PendingOutlineField, selection: FocusSelection | null): InputBookmark {
    if (row.ref === null) return null;
    if (selection === null) return {kind: "blocks", anchor_id: row.row_id, head_id: row.row_id, row_ids: [row.row_id]};
    return {kind: "text", row_id: row.row_id, ref: row.ref, range: selection, resolve: null};
  }
  placementBookmark(row: PendingOutlineField, placed = false, excluded?: string): OccurrenceBookmark | null {
    if (row.ref === null) return null;
    const siblings = this.order.flatMap(id => {
      const item = this.fields.get(id) ?? this.current().occurrence(id);
      return item && item.parent_id === row.parent_id && item.ref && !item.hidden && item.row_id !== excluded ? [item] : [];
    });
    const index = siblings.findIndex(item => item.row_id === row.row_id);
    const after_id = !placed && index >= 0 ? siblings[index - 1]?.row_id ?? null : row.after_id;
    const before_id = !placed && index >= 0 ? siblings[index + 1]?.row_id ?? null : row.before_id ?? null;
    return {row_id: row.row_id, ref: row.ref, link: this.observedLink(row.row_id) ?? row.link,
      placement: row.parent_id ? {row_id: row.row_id, ref: row.ref, parent_id: row.parent_id, parent_ref: row.parent_ref, after_id, before_id} : null};
  }
  place(row_id: string, after_id: string | null, before_id: string | null): void {
    const previous = this.order.indexOf(row_id), order = this.order.filter(id => id !== row_id);
    const anchor = before_id ?? after_id;
    if (anchor && !order.includes(anchor)) order.splice(Math.max(0, previous), 0, anchor);
    const before = before_id === null ? -1 : order.indexOf(before_id), after = after_id === null ? -1 : order.indexOf(after_id);
    order.splice(before >= 0 ? before : after >= 0 ? after + 1 : order.length, 0, row_id);
    this.order = order;
  }
  private watch(ids: readonly string[], admission: AdmittedStructure, links: ReadonlyMap<string, Promise<LinkState | null>> = new Map(), graph_revisions: ReadonlyMap<string, number | undefined> | null = null): object {
    const token = {};
    for (const id of ids) {
      const row = this.fields.get(id); if (row) this.fields.set(id, {...row, pending: true, receiptOwner: token, settledRevision: undefined});
      const bound = this.bound.get(id); if (bound) bound.settled = false;
    }
    for (const [id, link] of links) this.restoreRelationship(id, link);
    this.inflight++; this.notify();
    void admission.result.catch(error => this.fail(error));
    const relationships = Promise.all(links.values()); void relationships.catch(() => {});
    void admission.committed.then(async receipt => {
      await relationships;
      for (const id of ids) {
        const row = this.fields.get(id);
        if (row?.receiptOwner !== token) continue;
        const bound = this.bound.get(id);
        const graphOnly = graph_revisions !== null && graph_revisions.get(id) === row.revision;
        this.fields.set(id, {...row, settledRevision: receipt.store_revision, pending: !graphOnly && bound ? row.pending : false});
        if (bound) {
          bound.settled = true;
          if (graphOnly && !bound.captureBytes) {bound.release(); this.bound.delete(id);}
        } else this.owner?.identity(this.fields.get(id)!);
      }
    }).catch(error => this.fail(error)).finally(() => {
      this.inflight--; this.notify(); this.resume();
    });
    return token;
  }
  edit(row_id: string, edit: NoteEdit): void {
    const row = this.fields.get(row_id), document = this.document(row_id), owner = this.current();
    if (!row?.pending || !document) throw new Error("pending writing has no canonical document");
    this.fields.set(row_id, {...row, body: edit.after, revision: (row.revision ?? 0) + 1});
    owner.history.editor(document, row.origin).record(edit, undefined, this.bookmark(row, edit.selectionAfter) ?? undefined);
    owner.notify(); this.resume();
  }
  edge(row_id: string): PositionedEdge | null {
    if (row_id === this.displacedCaret) return null;
    const row = this.row(row_id);
    return row.edge ?? (row.link ? positionedEdge(row.link) : null);
  }
  get heldCaret(): string | null {return this.displacedCaret;}
  holdCaret(id: string | null): void {this.displacedCaret = id;}
  keepsCaret(id: string): boolean {
    return this.displacedCaret === id || this.bound.get(id)?.birth !== undefined && this.owner?.focusedRow() === id;
  }
  leaveDisplacedCaret(next: string | null): void {
    const id = this.displacedCaret;
    if (id === null || id === next) return;
    this.displacedCaret = null;
    const field = this.fields.get(id);
    if (field) this.fields.set(id, {...field, hidden: true});
    this.notify();
  }
  isNewborn(ref: string): boolean {return this.bornRefs.has(ref);}
  stagePlacements(rows: readonly string[], edges: readonly EdgeView[], admission: {assigned: Promise<string>; committed: Promise<LocalCommit>}, recoverSkipped = false): () => void {
    const effect = {edges, assigned: null as string | null, committed: admission.committed, settled: false, skipped: false};
    this.effects.add(effect);
    for (const id of rows) this.placements.set(id, admission.committed);
    void admission.assigned.then(seq => {
      effect.assigned = seq;
      for (const id of rows) {
        const field = this.fields.get(id);
        if (field && this.currentPlacement(id) === admission.committed) this.fields.set(id, {...field, placementSequence: seq});
      }
    });
    const settled = () => {effect.settled = true; this.observedThrough(this.covered);};
    void admission.committed.then(receipt => {
      effect.skipped = receipt.placement?.kind === "skipped";
      if (!recoverSkipped || !effect.skipped) settled();
    }).catch(error => {settled(); this.fail(error);});
    return settled;
  }
  currentPlacement(id: string): Promise<LocalCommit> | undefined {return this.placements.get(id);}
  lastEdge(id: string): PositionedEdge | null | undefined {
    let edge: PositionedEdge | null | undefined;
    for (const effect of this.effects) if (!effect.skipped) for (const item of effect.edges) if (item.link_id === id) edge = item.edge;
    return edge;
  }
  projectEdges(edges: Map<string, PositionedEdge>, endpoint: string, sequence: string): void {
    for (const effect of this.effects) {
      if (effect.skipped || effect.assigned !== null && BigInt(effect.assigned) <= BigInt(sequence)) continue;
      for (const {link_id, edge, endpoint: side} of effect.edges) {
        if (side !== undefined && side !== endpoint) continue;
        if (edge === null) edges.delete(link_id);
        else if (edge.endpoint_a === endpoint || edge.endpoint_b === endpoint) edges.set(link_id, edge);
      }
    }
  }
  observedThrough(sequence: string): void {
    this.covered = sequence;
    for (const effect of this.effects) if (effect.settled && effect.assigned !== null && BigInt(effect.assigned) <= BigInt(sequence)) {
      this.effects.delete(effect);
      for (const [ref, receipt] of this.bornRefs) if (receipt === effect.committed) this.bornRefs.delete(ref);
      for (const [id, receipt] of this.placements) if (receipt === effect.committed) {this.placements.delete(id); this.filed.delete(id);}
    }
  }
  placementDependencies(ids: readonly (string | null | undefined)[]): Promise<LocalCommit>[] {
    return [...new Set(ids.flatMap(id => id && this.placements.has(id) ? [this.placements.get(id)!] : []))];
  }
  split(row_id: string, source: WritingDocument, displayed: DisplayedSplit, site: PreparedBirth, admitBytes: (bytes: number) => boolean, credit: PageCredit): string | null {
    const owner = this.current(), original = this.row(row_id), {suffix, update} = splitDisplayed(displayed);
    const row: PendingOutlineField = {row_id: crypto.randomUUID(), parent_id: original.parent_id, parent_ref: original.parent_ref, after_id: row_id,
      ref: site.ref, link: null, edge: site.edge, kind: "body", body: suffix, hidden: false, pending: true, origin: owner.history.typingOrigin()};
    const admitted = owner.history.stageBirth(site, suffix, {document: source, update}, {
      before: this.bookmark(original, {anchor: displayed.from + 1, head: displayed.to + 1}), placements_before: [this.placementBookmark(original)!],
      after: () => this.bookmark(row, {anchor: 1, head: 1}), placements_after: () => [this.placementBookmark(row, true)!]}, credit, admitBytes);
    if (!admitted) return null;
    this.installStaged([row], {documents: [admitted.document], links: [admitted.link],
      assigned: admitted.assigned, committed: admitted.committed, result: admitted.result, edges: admitted.edges}, [source]);
    return row.row_id;
  }
  installStaged(rows: readonly PendingOutlineField[], admitted: StagedNotes, sources: readonly WritingDocument[]): void {
    const owner = this.current(), links = new Map<string, Promise<LinkState | null>>();
    const byId = new Map(admitted.edges.map(edge => [edge.link_id, edge]));
    this.stagePlacements(rows.map(row => row.row_id), admitted.edges.map(edge => ({link_id: edge.link_id, edge})), admitted);
    rows.forEach((row, index) => {
      const document = admitted.documents[index]!, link = admitted.links[index]!;
      const field = {...row, edge: byId.get(row.edge!.link_id)!, placementSequence: null};
      this.fields.set(row.row_id, field); this.place(row.row_id, row.after_id, row.before_id ?? null);
      this.bindBirth(row.row_id, {document, link, result: admitted.result});
      owner.prepared(field, document);
      links.set(row.row_id, link);
    });
    owner.publish(sources, admitted.committed);
    this.watch(rows.map(row => row.row_id), admitted, links);
    owner.observeOrigins(rows.map(row => row.row_id), admitted.committed, "applied");
    void admitted.committed.then(receipt => {
      if (receipt.placement?.kind !== "skipped") return;
      for (const row of rows) {
        const current = this.fields.get(row.row_id);
        const latest = this.currentPlacement(row.row_id);
        if (current && (latest === admitted.committed || latest === undefined && current.edge?.link_id === row.edge?.link_id)) {
          if (!current.hidden && this.owner === owner && owner.focusedRow() === row.row_id) this.displacedCaret = row.row_id;
          else this.fields.set(row.row_id, {...current, hidden: true});
        }
        owner.displaced(row.row_id, row.ref!, receipt.placement.reason);
      }
      this.owner?.notify();
    }).catch(error => this.fail(error));
  }
  replaceWithNote(row_id: string, before: InputBookmark, credit: PageCredit): {row_id: string; committed: Promise<LocalCommit>} {
    const owner = this.current(), original = this.row(row_id);
    if (!original.link || !original.ref) throw new Error("reference conversion needs its frozen relationship");
    const row: PendingOutlineField = {...original, row_id: crypto.randomUUID(), after_id: null, before_id: row_id, ref: null, link: null, kind: "body", resource: null,
      body: emptyBody(), hidden: false, pending: true, origin: owner.history.typingOrigin(), receiptOwner: undefined, settledRevision: undefined};
    const retiring = {...this.placementBookmark(original)!, link: original.link};
    const admitted = owner.history.replaceWithNote({placement: this.placement(row.parent_id, row.parent_ref, null, row_id), retiring,
      change: {before, placements_before: [retiring], after: document => this.bookmark({...row, ref: document.ref}, {anchor: 1, head: 1}),
        placements_after: document => [this.placementBookmark({...row, ref: document.ref}, true)!]}}, credit);
    this.fields.set(row_id, {...original, hidden: true});
    this.installNewborn({row, admitted, sources: [], retired: [row_id]});
    return {row_id: row.row_id, committed: admitted.committed};
  }
  private installNewborn(args: {row: PendingOutlineField; admitted: AdmittedNote | StagedNote; sources: readonly WritingDocument[]; retired: readonly string[]}): void {
    const {row, admitted, sources, retired} = args;
    const owner = this.current(), field = {...row, ref: admitted.document.ref, body: readBody(admitted.document.doc)};
    this.fields.set(row.row_id, field); this.place(row.row_id, row.after_id, row.before_id ?? null);
    this.bindBirth(row.row_id, admitted);
    owner.prepared(field, admitted.document); owner.publish(sources, admitted.committed);
    this.watch([...retired, row.row_id], admitted, new Map([[row.row_id, admitted.link]]));
  }
  replaceReference(args: {original: PendingOutlineField; replacement: PendingOutlineField; admission: AdmittedStructure; link: Promise<LinkState>; document: WritingDocument | null}): void {
    const {original, replacement, admission, link, document} = args;
    this.fields.set(original.row_id, {...original, hidden: true});
    this.fields.set(replacement.row_id, replacement); this.place(replacement.row_id, null, original.row_id);
    if (document) {
      this.bound.set(replacement.row_id, {document, link, release: document.retain(), settled: false, captureBytes: 0});
      this.current().prepared(replacement, document);
    }
    this.watch([original.row_id, replacement.row_id], admission, new Map([[replacement.row_id, link]]));
  }
  join(destination: string, source: string, before: InputBookmark, displayed: {source: DisplayedWriting; destination: DisplayedWriting},
    refused: (reason: string) => void, credit: PageCredit): ((document: WritingDocument) => FocusSelection) | null {
    const owner = this.current(), to = this.row(destination), from = this.row(source), sourceEdge = this.edge(source), destinationEdge = this.edge(destination);
    const a = to.ref ? owner.document(to.ref) : null, b = from.ref ? owner.document(from.ref) : null;
    if (!a || !b || !sourceEdge || !destinationEdge) {refused("load the adjacent notes and join again"); return null;}
    const visibilityOwner = {};
    const admitted = owner.history.join({source: b, destination: a, displayed, refused,
      sourceOccurrence: {...this.placementBookmark(from)!, visibilityOwner}, sourceLink: sourceEdge.link_id, destinationLink: destinationEdge.link_id,
      dependencies: this.placementDependencies([source, destination, from.parent_id, to.parent_id]),
      change: {before, after: this.bookmark(to, "end")},
      withdrawn: sourcePresent => {
        const field = this.fields.get(source);
        if (field?.visibilityOwner === visibilityOwner) this.fields.set(source, {...field, hidden: !sourcePresent});
        if (this.owner === owner) {owner.publish([a], admitted!.committed); refused("the note changed. the join was withdrawn."); owner.notify();}
      }}, credit);
    if (!admitted) return null;
    this.freeze(this.fields.get(destination) ?? to, a);
    this.freeze({...this.fields.get(source) ?? from, hidden: true, visibilityOwner}, b);
    owner.publish([a], admitted.committed); this.watch([destination, source], admitted);
    owner.observeOrigins([destination], admitted.committed);
    owner.observeOrigins([source], admitted.committed, "skipped");
    return admitted.selection;
  }
  rangeHeld(row_id: string): boolean {
    const receipt = this.currentPlacement(row_id);
    return receipt !== undefined && [...this.effects].some(effect => effect.committed === receipt && !effect.settled);
  }
  stageRange(prepared: PreparedRange, refused: (reason: RangeReason) => void, credit: PageCredit): void {
    const owner = this.current(), {plan, rows, edits} = prepared;
    const original = new Map(rows.map(row => [row.before.row_id, {...this.row(row.before.row_id)}]));
    const documents = [...new Set(rows.flatMap(row => {const doc = owner.document(row.before.ref); return doc ? [doc] : [];}))];
    const mirrors = new Map(rows.filter(row => row.mirror).map(row => [row.before.row_id, crypto.randomUUID()]));
    if (!owner.canRetain()) {refused("capacity"); return;}
    owner.history.stageRange(prepared, documents, credit, (forward, action, admission, mayFocus) => {
      const ids = rows.map(row => mirrors.get(row.before.row_id) ?? row.before.row_id);
      const locations = rows.map((row, at) => {
        const id = ids[at]!, before = this.filed.get(id) ?? Promise.resolve(row.mirror ? null : {placement: row.before, edge: row.original.edge});
        const placement = forward ? row.after : row.mirror ? null : row.before, edge = forward ? row.placed : row.original.edge;
        const location = admission.committed.then(receipt => receipt.placement?.kind === "skipped" ? before : placement && edge ? {placement, edge} : null, () => before);
        this.filed.set(id, location); return location;
      });
      const reconciled = this.stagePlacements(ids, edits.map(edit => rangeEdges(edit, forward)), admission, true);
      const links = new Map<string, Promise<LinkState | null>>();
      const changes = rows.map(row => {
        const id = mirrors.get(row.before.row_id) ?? row.before.row_id;
        const placement = forward ? row.after : row.mirror ? null : row.before;
        const field = this.fields.get(id) ?? original.get(row.before.row_id)!;
        const edge = forward ? row.placed : row.original.edge;
        const next: PendingOutlineField = {...field, row_id: id, hidden: placement === null, visibilityOwner: undefined, pending: true, placementSequence: null, settledRevision: undefined,
          relocating: crypto.randomUUID(), previousParent: field.relocating ? field.previousParent : row.mirror ? null : field.parent_id,
          previousParentRef: field.relocating ? field.previousParentRef : field.parent_ref, edge: edge ?? undefined};
        if (placement) {
          next.parent_id = placement.parent_id; next.parent_ref = placement.parent_ref; next.after_id = placement.after_id; next.before_id = placement.before_id ?? undefined;
          if (next.link?.link_id !== edge?.link_id) next.link = null;
          this.place(id, placement.after_id, placement.before_id);
        }
        this.fields.set(id, next);
        const document = next.ref ? owner.document(next.ref) : null;
        if (document) {
          this.freeze({...next, body: next.kind === "title" ? bodyText(document.doc.getText("title").toString()) : readBody(document.doc)}, document);
          owner.prepared(next, document);
        }
        const link = admission.links.get(row.before.row_id); if (link) links.set(id, link);
        return {before: forward ? row.before : row.after ?? row.before, after: placement && {...placement, row_id: id}};
      });
      this.watch(ids, admission, links, new Map(ids.map(id => [id, this.fields.get(id)?.revision])));
      owner.observeOrigins(ids.filter(id => !this.fields.get(id)?.hidden), admission.committed);
      owner.installRange({...plan, changes, selection_before: forward ? plan.selection_before : plan.selection_after,
        selection_after: forward ? plan.selection_after : plan.selection_before}, mayFocus, action);
      void admission.committed.then(async receipt => {
        if (receipt.placement?.kind !== "skipped") {
          if (receipt.placement?.kind === "applied" && action === null && plan.command === "indent" && this.owner === owner && mayFocus()) {
            owner.indented(plan.changes.length); owner.notify();
          }
          return;
        }
        const desired = await Promise.all(locations);
        const candidates = desired.flatMap((value, index) => value && this.currentPlacement(ids[index]!) === admission.committed ? [value] : []);
        const live = await admission.observed;
        const sealed = new Set([...prepared.required.map(item => item.edge.link_id), ...edits.map(edit => edit.kind === "unfile" ? edit.source.edge.link_id : edit.edge.link_id)]);
        const missing = candidates.filter(value => !sealed.has(value.edge.link_id));
        const prior = missing.length ? (await (await owner.history.runtime.store).readStates({refs: [], link_ids: missing.map(row => row.edge.link_id), anchor_ids: [], source_refs: []})).links : [];
        const recovered = new Map([...live, ...prior.filter(link => isVisible(link.add_vv, link.remove_vv)).map(link => [link.link_id, link] as const)]);
        for (const [index, id] of ids.entries()) {
          if (this.currentPlacement(id) !== admission.committed) continue;
          const current = this.fields.get(id), value = desired[index], source = value && recovered.get(value.edge.link_id);
          if (!current) continue;
          if (!value || !source) {this.fields.set(id, {...current, hidden: true, relocating: undefined}); continue;}
          const {placement} = value;
          this.fields.set(id, {...current, parent_id: placement.parent_id, parent_ref: placement.parent_ref, after_id: placement.after_id, before_id: placement.before_id ?? undefined,
            link: source, edge: positionedEdge(source), hidden: false, relocating: undefined});
          this.place(id, placement.after_id, placement.before_id); this.restoreRelationship(id, source);
          this.owner?.identity(this.fields.get(id)!);
        }
        if (this.owner === owner && ids.some(id => this.currentPlacement(id) === admission.committed))
          owner.installRange({...plan, changes: [], selection_after: forward ? plan.selection_before : plan.selection_after}, mayFocus, null);
        refused("changed"); this.owner?.notify();
      }).catch(error => this.fail(error)).finally(reconciled);
    }, refused);
  }
  resume(): void {
    if (this.finishing) {this.resumeAgain = true; return;}
    if (![...this.bound].some(([id, bound]) => bound.settled && this.fields.get(id)?.pending)) return;
    let changed = false;
    this.finishing = (async () => {
      for (const [id, bound] of this.bound) {
        const row = this.fields.get(id);
        if (!row?.pending || !bound.settled) continue;
        const revision = row.revision, token = row.receiptOwner, relationship = bound.link;
        const observed = await relationship;
        if (bound.document) {
          const bytes = Y.encodeStateAsUpdate(bound.document.doc).byteLength;
          bound.captureBytes += bytes;
          try {await bound.document.capture().then(() => {});} finally {bound.captureBytes -= bytes;}
        }
        const field = this.fields.get(id);
        if (!field || this.bound.get(id) !== bound || field.revision !== revision || field.receiptOwner !== token || !bound.settled ||
          bound.link !== relationship && bound.link !== observed) continue;
        if (!field.hidden && bound.document && this.owner && !this.owner.confirmed(field, bound.document)) continue;
        const body = bound.document ? field.kind === "title" ? bodyText(bound.document.doc.getText("title").toString()) : readBody(bound.document.doc) : field.body;
        this.fields.set(id, {...field, body, pending: false}); changed = true;
        if (!bound.captureBytes) {bound.release(); this.bound.delete(id);}
        this.owner?.identity(this.fields.get(id)!);
      }
    })().catch(error => {this.resumeAgain = false; this.fail(error);}).finally(() => {
      const again = this.resumeAgain; this.resumeAgain = false; this.finishing = null;
      if (changed) this.notify();
      if (again) this.resume();
    });
  }
  acknowledge(row_id: string, owner: object, committed: Promise<LocalCommit>): void {
    const row = this.fields.get(row_id); if (row?.receiptOwner !== owner) return;
    // Capture before replacement: a later command may already need this
    // future, even when a superseding owner suppresses its publication.
    const previous = this.observedLink(row_id);
    const link = previous ? Promise.all([previous, committed]).then(([observed, receipt]) => observed ? advanceRelationship(observed, receipt) : null) : null;
    if (link) this.restoreRelationship(row_id, link);
    const retained = this.bound.get(row_id); if (retained) retained.settled = false;
    void committed.then(async receipt => {
      await link;
      const field = this.fields.get(row_id);
      if (field?.receiptOwner !== owner || this.bound.get(row_id) !== retained || field.ref !== row.ref) return;
      this.fields.set(row_id, {...field, settledRevision: receipt.store_revision});
      const bound = this.bound.get(row_id); if (bound) bound.settled = true;
      else this.fields.set(row_id, {...this.fields.get(row_id)!, pending: false});
      this.resume(); this.notify();
    }).catch(error => this.fail(error));
  }
  /** Finishes what settled writing still owes; a failed commit is the runtime's to resend. */
  retry(): void {
    if (this.retrying) return;
    const failures = this.failures;
    this.retrying = true; this.notify();
    this.resume();
    void (async () => {while (this.finishing) await this.finishing;})().then(() => {
      this.retrying = false;
      if (this.failures === failures) this.error = null;
      this.notify();
    });
  }
}

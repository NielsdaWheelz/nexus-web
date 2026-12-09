/** Session-scoped outline chronology. Each gesture reserves its real documents,
 * Yjs inverse and graph command synchronously. Receipts extend only the groups
 * eligible at admission; graph inverses freeze that coverage at their own slot.
 * No clone survives a gesture and no receipt chooses which command to undo. */
import * as Y from "yjs";
import {applyBodyEdits, bodyInline, createNote, encodeBytes, hydrateNote, noteEncodingBound, readBody, sliceInline} from "@nexus/authored/documents";
import {bodyHasContent, emptyBody, parseBody, noteBodySchema, type NoteBody} from "@nexus/authored/body";
import {canonicalSerialization} from "@nexus/authored/canonical";
import {createNoteIntent, foldPageCredit, prepareChange, type Intent} from "@nexus/authored/commands";
import {linkId} from "@nexus/authored/identity";
import {advanceCoverage, isVisible, mergeChanges, mergeVector} from "@nexus/authored/merge";
import {HighlightCaptureRefusal, CommandTooLargeError, WorkConversionError, WorkUnavailableError, emptyCorpus, MAX_COMMAND_BYTES, MAX_PAGE_WORK_AT_MS, type AuthoredStore, type Corpus, type LinkState, type OutlineChildrenOccurrence, type PageCredit, type Stamp, type Vector} from "@nexus/authored/types";
import {preparePositions, prepareLink, prepareTarget} from "@/lib/resourceGraph/links";
import {lowerGraph, LocalCommitError, PageWritingOrigin, transactionUpdate, type GraphIntent, type LocalCommit, type WritingDocument, type WritingRuntime} from "./runtime";
import type {DisplayedSplit, FocusSelection, NoteEdit} from "./editorTypes";
import type {EdgeEdit, InputBookmark, Placement, PositionedEdge, PreparedRange, RangeReason} from "./outlineSelection";
import {OutlineHistoryAllowance} from "./outlineHistoryAllowance";
import type {WorkIntent} from "./work";
import {admitDisplayedText, checkTextReplay, cloneForUndo, TEXT_LIMIT, type DisplayedTextEdit} from "./textAdmission";

// Successive maximal-width dots make each reversible gesture take effect in the witness.
const forwardSeq = "9223372036854775805", undoSeq = "9223372036854775806", redoSeq = "9223372036854775807";
function reversibleStep(replica_id: string, credit: PageCredit) {
  const at = credit === null ? null : {...credit, at_ms: MAX_PAGE_WORK_AT_MS};
  return (command_seq: string, intents: Intent[], before: Corpus) => {
    const raw = prepareChange({replica_id, command_seq, lamport: command_seq}, {kind: "batch", intents}, before);
    const change = foldPageCredit(raw, before, at);
    return {change, states: mergeChanges(before, [change])};
  };
}
/** A structural command's fresh Yjs manager has one operation in its history.
 * Exercise all three directions on the observed document with the real writer id. */
function reversibleBody(document: WritingDocument, state: string, origin: symbol, write: (clone: Y.Doc) => void, measure?: (clone: Y.Doc) => void): Intent[][] {
  const clone = hydrateNote(state); clone.clientID = document.doc.clientID;
  const manager = new Y.UndoManager([clone.getXmlFragment("body"), bodyInline(clone)], {trackedOrigins: new Set([origin]), captureTimeout: 0});
  const updates: Uint8Array[] = [];
  clone.on("update", (update: Uint8Array) => updates.push(update));
  try {
    return [() => write(clone), () => manager.undo(), () => manager.redo()].map(mutate => {
      updates.length = 0; mutate(); measure?.(clone);
      return updates.length ? [{kind: "edit_body", ref: document.ref, body_update: encodeBytes(transactionUpdate(updates))}] : [];
    });
  } finally {manager.clear(); manager.destroy(); clone.destroy();}
}

/** Cut at the displayed selection. Only observed characters move to the successor. */
export function splitDisplayed(displayed: DisplayedSplit, first?: NoteBody): {suffix: NoteBody; update: Uint8Array | null} {
  const clone = hydrateNote(displayed.body_state);
  try {
    const inline = bodyInline(clone), from = Math.min(displayed.from, displayed.to), to = Math.max(displayed.from, displayed.to);
    const suffix = parseBody({type: "body", attrs: readBody(clone).body_pm_json.attrs, content: sliceInline(clone, to, inline.length)});
    let update: Uint8Array | null = null;
    clone.on("update", (bytes: Uint8Array) => {update = bytes;});
    applyBodyEdits(clone, [{kind: "replace", from, to: inline.length, content: first?.body_pm_json.content ?? []}]);
    return {suffix, update};
  } finally {clone.destroy();}
}

/** Only written registers own inverses. Each restore compares its own stamp. */
export function inverseWork(receipt: LocalCommit) {
  type Restore = Extract<Intent, {kind: "restore_work_designation" | "restore_todo_lifecycle" | "restore_todo_due_date" | "restore_habit_completion" | "restore_card_answer" | "restore_card_review"}>;
  const result: Restore[] = [];
  // Restore an answer while the designation still admits it, or after it does again.
  const answers = receipt.change.cards.flatMap(({ref, answer}): Extract<Restore, {kind: "restore_card_answer"}>[] => {
    const before = receipt.before.cards.find(row => row.ref === ref);
    return before ? [{kind: "restore_card_answer", ref, expected: answer.stamp, answer: before.answer.value}] : [];
  });
  const leavesCard = (ref: string) => receipt.change.work_selections.some(row => row.ref === ref && row.designation.value.kind === "card")
    && receipt.before.work_selections.some(row => row.ref === ref && row.designation.value.kind !== "card");
  result.push(...answers.filter(({ref}) => leavesCard(ref)));
  for (const {ref, designation} of receipt.change.work_selections) {
    const before = receipt.before.work_selections.find(row => row.ref === ref);
    result.push({kind: "restore_work_designation", ref, expected: designation.stamp,
      designation: before?.designation.value ?? {...designation.value, enabled: false}});
  }
  for (const {ref, lifecycle, due_date} of receipt.change.todos) {
    const before = receipt.before.todos.find(row => row.ref === ref);
    if (lifecycle) result.push({kind: "restore_todo_lifecycle", ref, expected: lifecycle.stamp,
      lifecycle: before?.lifecycle?.value ?? {state: "backlog", completed_on: null}});
    if (due_date) result.push({kind: "restore_todo_due_date", ref, expected: due_date.stamp,
      due_date: before?.due_date?.value ?? null});
  }
  for (const {ref, local_date, checked} of receipt.change.habit_checks) {
    const before = receipt.before.habit_checks.find(row => row.ref === ref && row.local_date === local_date);
    result.push({kind: "restore_habit_completion", ref, local_date, expected: checked.stamp,
      completed: before?.checked.value ?? false});
  }
  result.push(...answers.filter(({ref}) => !leavesCard(ref)));
  for (const {ref, id, grade} of receipt.change.card_reviews) {
    const before = receipt.before.card_reviews.find(row => row.ref === ref && row.id === id);
    result.push({kind: "restore_card_review", ref, review_id: id, expected: grade.stamp, grade: before?.grade.value ?? null});
  }
  return result;
}

export interface EditorHistory {
  origin: unknown;
  admitText(baseline: Y.Doc, edit: DisplayedTextEdit): void;
  retain(): () => void;
  undo(): void;
  redo(): void;
  boundary(): void;
  record(edit?: Pick<NoteEdit, "selectionBefore" | "selectionAfter">, admission?: number, bookmark?: InputBookmark): void;
  taskPrefix?(body_state: string): void;
}
export interface OccurrenceBookmark {
  row_id: string; ref: string; placement: Placement | null; link: LinkState | Promise<LinkState | null> | null;
  visibilityOwner?: object;
}
export interface OutlinePlacement {
  parent_ref: string; parent: WritingDocument | null;
  after_ref: string | null; before_ref: string | null;
}
export interface PreparedBirth {
  ref: string;
  edge: PositionedEdge;
  moves: readonly {edge: PositionedEdge; endpoint: string; value: string}[];
  requiredRefs: readonly string[];
  requiredLinks: readonly string[];
  dependencies: readonly Promise<LocalCommit>[];
}
export interface OutlineChange {before: InputBookmark; after: InputBookmark; placements_before?: readonly OccurrenceBookmark[]; placements_after?: readonly OccurrenceBookmark[]}
export interface OutlineVisibility {show: readonly OccurrenceBookmark[]; hide: readonly OccurrenceBookmark[]}
export interface OutlineBirthChange {
  before: InputBookmark; after(document: WritingDocument): InputBookmark;
  placements_before?: readonly OccurrenceBookmark[]; placements_after?(document: WritingDocument): readonly OccurrenceBookmark[];
}
export interface OutlineBirthsChange {before: InputBookmark; after(documents: readonly WritingDocument[]): InputBookmark; placements_before?: readonly OccurrenceBookmark[]; placements_after?(documents: readonly WritingDocument[], links: readonly Promise<LinkState>[]): readonly OccurrenceBookmark[]}
export interface DisplayedWriting {body_state: string; observed: Promise<Vector>}
export interface AdmittedStructure {result: Promise<LocalCommit>; committed: Promise<LocalCommit>}
export interface AdmittedLink extends AdmittedStructure {link: Promise<LinkState>}
export interface AdmittedNote extends AdmittedLink {document: WritingDocument}
export interface StagedNote extends AdmittedStructure {document: WritingDocument; assigned: Promise<string>; link: Promise<LinkState | null>; edges: readonly PositionedEdge[]}
export interface StagedNotes extends AdmittedStructure {documents: readonly WritingDocument[]; assigned: Promise<string>; links: readonly Promise<LinkState | null>[]; edges: readonly PositionedEdge[]}
/** `documents` are the newborns in birth order; `links` align with the births. */
export interface AdmittedNotes extends AdmittedStructure {documents: readonly WritingDocument[]; links: readonly Promise<LinkState>[]}
export interface AdmittedJoin extends AdmittedStructure {selection: (document: WritingDocument) => FocusSelection}
export interface StagedRange extends AdmittedStructure {assigned: Promise<string>; links: ReadonlyMap<string, Promise<LinkState | null>>; observed: Promise<ReadonlyMap<string, LinkState>>}
/** Extend only the membership this occurrence already observed. A command may
 * carry several patches for one pair; every extension uses its actual prestate. */
export function advanceRelationship(link: LinkState, receipt: LocalCommit): LinkState {
  const before = receipt.before.links.find(state => state.link_id === link.link_id);
  let covered = link.add_vv;
  for (const patch of receipt.change.links) if (patch.link_id === link.link_id)
    covered = advanceCoverage(covered, before ? {touch: before.add_vv, removed: before.remove_vv} : null, patch.add_vv);
  return {...link, add_vv: covered};
}
interface Coverage {resources: Map<string, Vector>; links: Map<string, Vector>}
interface Settlement {store_revision: string; links: readonly LinkState[]; skipped?: boolean}
interface Group {
  stamp: number;
  positions?: Map<string, Stamp>;
  refs: string[]; documents: WritingDocument[]; metadata(): unknown;
  before: InputBookmark; after: InputBookmark; placements_before: readonly OccurrenceBookmark[]; placements_after: readonly OccurrenceBookmark[]; coverage: Coverage;
  checking: boolean; suspended: number; range: {replay(redo: boolean, lower: Promise<Settlement | null>, mayFocus: () => boolean): boolean} | null;
  added: readonly OccurrenceBookmark[]; removed: readonly OccurrenceBookmark[];
  settled: Promise<Settlement | null>; receipt: Settlement | null; released: boolean;
  apply(redo: boolean, lower: Promise<Settlement | null>): AdmittedStructure;
  cleanup(): void;
}
interface TextHistory {
  document: WritingDocument; manager: Y.UndoManager; origin: PageWritingOrigin;
  lastOrigin: unknown; latest: object | null; latestGroup: Group | null; active: number; groups: number; unsubscribe(): void;
}
interface FocusOwner {
  capture(): InputBookmark;
  refused(message: string): void;
  lease(): () => boolean;
  prepare?(target: readonly OccurrenceBookmark[], mayFocus: () => boolean, visibility: OutlineVisibility): (committed: Promise<LocalCommit>) => void;
  publish(documents: readonly WritingDocument[], target: InputBookmark, source: InputBookmark, mayFocus: () => boolean, committed: Promise<LocalCommit>, action: "undo" | "redo"): void;
}

export type WorkReplay = {
  admitted?(redo: boolean, committed: Promise<LocalCommit>): void;
  settled?(receipt: LocalCommit): void;
};

type PageWork = {kind: "bound"; ref: string | null} | {kind: "await-root"; ref: string};

export class OutlineHistory {
  private readonly past: Group[] = [];
  private readonly future: Group[] = [];
  private readonly texts = new Map<string, TextHistory>();
  private readonly TypingOrigin = class extends PageWritingOrigin {};
  readonly origin: PageWritingOrigin;
  private focus: FocusOwner | null = null;
  private closed = false;
  private occurrenceRetention: (() => {documents: readonly WritingDocument[]; bytes: number}) | null = null;
  private readonly leaveAllowance: () => void;
  private readonly creditRef = () => {
    if (this.pageWork.kind === "await-root") throw new Error("page writing requires an admitted root");
    return this.pageWork.ref;
  };
  constructor(readonly runtime: WritingRuntime, private readonly failure: (error: unknown) => void,
    private readonly allowance: OutlineHistoryAllowance, changed: () => void, private pageWork: PageWork = {kind: "bound", ref: null}) {
    this.origin = this.typingOrigin();
    this.leaveAllowance = allowance.join({
      retention: () => {
        const occurrences = this.occurrenceRetention?.();
        return {documents: [...this.retainedHistoryDocuments(), ...(occurrences?.documents ?? [])], bytes: this.retainedBytes() + (occurrences?.bytes ?? 0)};
      },
      retiring: () => this.groups().some(group => group.released),
      oldest: () => this.groups().some(group => group.released) ? null : this.groups().reduce<number | null>((oldest, group) => oldest === null || group.stamp < oldest ? group.stamp : oldest, null),
      retire: () => this.releaseOldest(), changed: () => {if (!this.closed) changed();},
    });
  }
  trackOccurrences(read: () => {documents: readonly WritingDocument[]; bytes: number}): void {this.occurrenceRetention = read;}
  hasRetained(): boolean {return this.groups().length > 0;}
  bindPageCredit(ref: string, localDate: string | null): void {
    if (this.pageWork.kind === "bound") return;
    if (this.pageWork.ref !== ref) throw new Error("page work credit requires its own root proof");
    this.pageWork = {kind: "bound", ref: localDate === null ? ref : null};
  }
  typingOrigin(): PageWritingOrigin {return new this.TypingOrigin(this.creditRef);}
  boundary(): void {for (const history of this.texts.values()) history.manager.stopCapturing();}
  retainedHistoryDocuments(): readonly WritingDocument[] {return [...new Set(this.groups().flatMap(group => group.documents))];}
  retainedDocuments(): readonly WritingDocument[] {return [...new Set([...this.retainedHistoryDocuments(), ...[...this.texts.values()].filter(history => history.active).map(history => history.document)])];}
  retainedOccurrences(): ReadonlySet<string> {return new Set(this.groups().flatMap(group => [...inputRows(group.before), ...inputRows(group.after), ...group.added.map(row => row.row_id), ...group.removed.map(row => row.row_id)]));}
  retainedRows(): ReadonlySet<string> {return new Set(this.groups().flatMap(group => [...inputRows(group.before), ...inputRows(group.after), ...[...group.placements_before, ...group.placements_after, ...group.added, ...group.removed]
    .flatMap(row => [row.row_id, row.placement?.parent_id, row.placement?.after_id, row.placement?.before_id]).filter((key): key is string => typeof key === "string")]));}
  private retainedBytes(): number {return this.groups().reduce((bytes, group) => bytes + new TextEncoder().encode(JSON.stringify({
    refs: group.refs, before: group.before, after: group.after, placements_before: group.placements_before, placements_after: group.placements_after, added: group.added, removed: group.removed, receipt: group.receipt,
    resources: [...group.coverage.resources], links: [...group.coverage.links], metadata: group.metadata(),
  })).byteLength, 0);}
  private releaseOldest(): void {
    if (this.groups().some(group => group.released)) return;
    const oldest = this.groups().reduce<Group | null>((oldest, group) => oldest === null || group.stamp < oldest.stamp ? group : oldest, null);
    if (oldest && this.past.includes(oldest)) {this.release(oldest); return;}
    const future = this.future.filter(group => !group.released);
    if (!future.length) return;
    for (const group of future) this.release(group);
  }
  bindFocus(owner: FocusOwner): () => void {this.focus = owner; return () => {if (this.focus === owner) this.focus = null;};}
  private nextGroup(stack: readonly Group[]): Group | null {
    const group = stack.findLast(group => !group.released && (group.checking || group.suspended === 0));
    return group && !group.checking ? group : null;
  }
  canUndo(): boolean {return this.nextGroup(this.past) !== null;}
  canRedo(): boolean {return this.nextGroup(this.future) !== null;}
  undo = (): void => {this.replay(false);};
  redo = (): void => {this.replay(true);};
  private groups(): Group[] {return [...this.past, ...this.future];}
  private reserve(change: OutlineChange, provisional = false): Group {
    if (this.closed) throw new Error("outline history is closed");
    if (!provisional) for (const discarded of this.future) this.release(discarded);
    const group: Group = {stamp: this.allowance.stamp(), refs: [], documents: [], metadata: () => null, before: change.before, after: change.after, placements_before: change.placements_before ?? [], placements_after: change.placements_after ?? [], checking: false, suspended: 0, range: null,
      coverage: {resources: new Map(), links: new Map()}, added: [], removed: [], settled: Promise.resolve(null), receipt: null, released: false,
      apply: () => {throw new Error("outline command has not finished admission");}, cleanup: () => {}};
    this.past.push(group);
    return group;
  }
  /** Keep the gesture's chronological place while its read runs. Only the redo
   * branch present at the gesture can be retired by its eventual admission. */
  private reserveChecked(change: OutlineChange) {
    this.boundary();
    const future = this.future.filter(group => !group.released);
    for (const prior of future) prior.suspended++;
    const group = this.reserve(change, true), eligible = this.groups();
    group.checking = true;
    return {group, eligible, finish: (accepted: boolean) => {
      if (!group.checking) return;
      group.checking = false;
      for (const prior of future) {prior.suspended--; if (accepted) this.release(prior);}
      if (!accepted) this.release(group);
    }};
  }
  private hold(group: Group, documents: readonly (WritingDocument | null)[]): void {
    for (const document of documents) if (document && !group.documents.includes(document)) {
      const release = document.retain(), cleanup = group.cleanup;
      group.documents.push(document);
      if (!group.refs.includes(document.ref)) group.refs.push(document.ref);
      group.cleanup = () => {cleanup(); release();};
    }
  }
  private release(group: Group): void {
    if (group.released) return;
    group.released = true;
    for (const history of this.texts.values()) if (history.latestGroup === group) {
      history.manager.stopCapturing(); history.latest = null; history.latestGroup = null;
    }
    const finish = () => {
      group.cleanup();
      for (const stack of [this.past, this.future]) {
        const index = stack.indexOf(group); if (index >= 0) stack.splice(index, 1);
      }
      // Later receipt listeners can still hold this group as an eligible
      // recipient. Its last admitted inverse is now settled; retain no payload.
      group.refs = []; group.documents = []; group.before = null; group.after = null;
      group.added = []; group.removed = []; group.placements_before = []; group.placements_after = []; group.range = null; group.receipt = null;
      group.coverage.resources.clear(); group.coverage.links.clear();
      group.metadata = () => null; group.cleanup = () => {}; group.settled = Promise.resolve(null);
      group.apply = () => {throw new Error("outline command is retired");};
      this.allowance.trim();
    };
    void group.settled.then(finish, finish).catch(this.failure);
  }
  private trim(): void {this.allowance.trim();}
  private settle(result: Promise<LocalCommit>): Promise<LocalCommit> {
    return result.catch(error => {
      if (!(error instanceof HighlightCaptureRefusal)) this.failure(error);
      if (error instanceof LocalCommitError) return error.completion;
      throw error;
    });
  }
  private track(group: Group, result: Promise<LocalCommit>, eligible: readonly Group[], install?: (receipt: LocalCommit) => void): Promise<LocalCommit> {
    const settled = this.settle(result).then(receipt => {install?.(receipt); this.cover(receipt, eligible); return receipt;});
    const barrier = settled.then(receipt => {
      const value = {store_revision: receipt.store_revision, links: receipt.change.links, skipped: receipt.placement?.kind === "skipped"};
      if (group.settled === barrier) group.receipt = value;
      return value;
    });
    group.settled = barrier;
    void barrier.catch(() => {});
    void settled.catch(() => {});
    this.trim();
    return settled;
  }
  /** The lexical recipients survive an undo/new-edit branch change. Certificates
   * are folded one receipt at a time; maxima would erase same-replica holes. */
  private cover(receipt: LocalCommit, eligible: readonly Group[]): void {
    for (const group of eligible) {
      for (const patch of receipt.change.resources) {
        const covered = group.coverage.resources.get(patch.ref);
        if (!covered) continue;
        const before = receipt.before.resources.find(state => state.ref === patch.ref);
        group.coverage.resources.set(patch.ref, advanceCoverage(covered, before ? {touch: before.touch_vv, removed: before.delete_vv} : null, patch.touch_vv));
      }
      for (const patch of receipt.change.links) {
        const covered = group.coverage.links.get(patch.link_id);
        if (!covered) continue;
        const before = receipt.before.links.find(state => state.link_id === patch.link_id);
        group.coverage.links.set(patch.link_id, advanceCoverage(covered, before ? {touch: before.add_vv, removed: before.remove_vv} : null, patch.add_vv));
      }
    }
  }
  private replay(redo: boolean): void {
    if (this.closed) return;
    const from = redo ? this.future : this.past, to = redo ? this.past : this.future;
    const group = this.nextGroup(from); if (!group) return;
    this.boundary();
    const owner = this.focus, mayFocus = owner?.lease() ?? (() => true);
    const target = redo ? group.after : group.before, source = redo ? group.before : group.after;
    if (group.range) {
      const lower = group.settled;
      if (!group.range.replay(redo, lower, mayFocus)) return;
      from.splice(from.indexOf(group), 1); to.push(group);
      return;
    }
    const placements = redo ? group.placements_after : group.placements_before;
    const visibility = {show: redo ? group.added : group.removed, hide: redo ? group.removed : group.added};
    const acknowledge = placements.length || visibility.show.length || visibility.hide.length ? owner?.prepare?.(placements, mayFocus, visibility) : undefined;
    const lower = group.settled;
    try {
      const admission = group.apply(redo, lower);
      from.splice(from.indexOf(group), 1); to.push(group);
      acknowledge?.(admission.committed);
      owner?.publish(group.documents, target, source, mayFocus, admission.committed, redo ? "redo" : "undo");
      void admission.result.catch(() => {});
    } catch (error) {
      if (error instanceof CommandTooLargeError && owner) owner.refused(TEXT_LIMIT);
      else this.failure(error);
    }
  }
  private participants(documents: readonly (WritingDocument | null)[], origin: unknown): {document: WritingDocument; origin: unknown}[] {
    return [...new Set(documents.filter((document): document is WritingDocument => document !== null))].map(document => ({document, origin}));
  }
  private async identity(parent_ref: string, ref: string): Promise<string> {
    const store = await this.runtime.store;
    const [a, b] = parent_ref < ref ? [parent_ref, ref] : [ref, parent_ref];
    const binding = await store.query({kind: "binding", key: {kind: "link", endpoint_a: a!, endpoint_b: b!}});
    return binding.binding_id ?? linkId(this.runtime.accountId, parent_ref, ref);
  }
  private async placement(placement: OutlinePlacement): Promise<{after: string | null; before: string | null}> {
    return {after: placement.after_ref === null ? null : await this.identity(placement.parent_ref, placement.after_ref),
      before: placement.before_ref === null ? null : await this.identity(placement.parent_ref, placement.before_ref)};
  }
  private relationship(rows: readonly OccurrenceBookmark[], link: LinkState | Promise<LinkState>): readonly OccurrenceBookmark[] {
    return rows.map(row => ({...row, link}));
  }
  private createdLink(completion: Promise<LocalCommit>, id: () => string): Promise<LinkState> {
    const result = completion.then(receipt => {
      const link = receipt.change.links.find(link => link.link_id === id());
      if (!link) throw new Error("outline creation receipt has no relationship");
      return advanceRelationship({...link, add_vv: {}}, receipt);
    });
    void result.catch(() => {});
    return result;
  }

  /** One work gesture owns its exact conditional inverse, including any typed prefix. */
  work(command: WorkIntent | readonly WorkIntent[], prefix: {document: WritingDocument; body_state: string} | null = null,
    onReplay?: WorkReplay): AdmittedStructure {
    const intents = "kind" in command ? [command] : command;
    this.boundary();
    const bookmark = this.focus?.capture() ?? null;
    const group = this.reserve({before: bookmark, after: bookmark}), origin = Symbol("note work");
    const manager = prefix ? new Y.UndoManager(scope(prefix.document), {trackedOrigins: new Set([origin]), captureTimeout: 0}) : null;
    let update: Uint8Array | null = null;
    if (prefix) {
      const shown = hydrateNote(prefix.body_state);
      try {
        const body = noteBodySchema.nodeFromJSON(readBody(shown).body_pm_json);
        if (body.textBetween(0, Math.min(4,body.content.size), "", "\uFFFC") !== "[ ] ") throw new Error("task prefix is no longer present");
        const vector = Y.encodeStateVector(shown);
        applyBodyEdits(shown, [{kind:"replace",from:0,to:4,content:[]}]);
        update = Y.encodeStateAsUpdate(shown, vector);
      } finally {shown.destroy();}
    }
    group.refs.push(...new Set(intents.map(intent => intent.ref)));
    group.cleanup = () => {manager?.clear(); manager?.destroy();};
    this.hold(group, prefix ? [prefix.document] : []);
    let inverse: Intent[] = [];
    group.metadata = () => inverse;
    const eligible = this.groups();
    const admitted = this.runtime.admitWriting({credit: prefix ? this.origin.credit() : null, existing: this.participants(group.documents, origin), notes: [], task_prefix_ref: prefix?.document.ref,
      mutate: () => {if (prefix && update) Y.applyUpdate(prefix.document.doc, update, origin);}, prepare: async () => intents});
    group.apply = (redo, lower) => {
      const eligible = this.groups();
      const applied = this.runtime.admitWriting({credit: prefix ? this.origin.credit() : null, existing: this.participants(group.documents, manager ?? origin), notes: [],
        mutate: () => {if (manager) {if (redo) manager.redo(); else manager.undo();}},
        prepare: async () => {
          // An initially refused designation still owes its admitted text undo.
          try {await lower;} catch (error) {if (error instanceof WorkConversionError || error instanceof WorkUnavailableError) return []; throw error;}
          return inverse;
        }});
      const committed = this.track(group, applied.result, eligible, receipt => {
        inverse = inverseWork(receipt);
        if (!this.closed) onReplay?.settled?.(receipt);
      });
      if (!this.closed) onReplay?.admitted?.(redo, committed);
      return {result:applied.result, committed};
    };
    const committed = this.track(group, admitted.result, eligible, receipt => {inverse = inverseWork(receipt); if (!inverse.length && !manager?.undoStack.length && !manager?.redoStack.length) this.release(group);});
    void admitted.result.catch(error => {
      if (!(error instanceof WorkConversionError) && !(error instanceof WorkUnavailableError)) return;
      if (prefix && manager && manager.undoStack.length) {
        const rollback = this.runtime.admitWriting({credit:null,existing:[{document:prefix.document,origin:manager}],notes:[],
          mutate:() => {manager.undo();},prepare:async () => []});
        group.settled = this.settle(rollback.result).then(() => null);
      }
      this.release(group);
    });
    return {result: admitted.result, committed};
  }

  /** Undo covers only the new writing, its placement, and any newly created passage highlight. */
  captureLinkedNote(ref: string, link_id: string, intents: readonly Intent[]): {result: Promise<LocalCommit>; undo(): boolean} {
    this.boundary();
    const group = this.reserve({before: this.focus?.capture() ?? null, after: null});
    const created = [ref, ...intents.flatMap(intent => intent.kind === "create_highlight" ? [intent.ref] : [])];
    group.refs.push(...created);
    for (const id of created) group.coverage.resources.set(id, {});
    group.coverage.links.set(link_id, {});
    const eligible = this.groups(), result = this.runtime.runCapture(ref, intents);
    group.apply = (redo, lower) => {
      const eligible = this.groups();
      const admitted = this.runtime.admitWriting({credit: null, existing: [], notes: [], mutate: () => {}, prepare: async () => {
        await lower;
        return redo ? [...created.map(ref => ({kind:"restore_resource" as const,ref})),{kind:"restore_link",link_id}]
          : [...created.map(ref => ({kind:"delete_resource" as const,ref,observed_touch:{...group.coverage.resources.get(ref)!}})),
            {kind:"unlink",link_id,observed_add:{...group.coverage.links.get(link_id)!}}];
      }});
      return {result: admitted.result, committed: this.track(group, admitted.result, eligible)};
    };
    // Keep the retry barrier in history. The caller owns first-attempt feedback.
    void this.track(group, result, eligible).catch(() => this.release(group));
    return {result, undo: () => {
      if (group.receipt === null || this.nextGroup(this.past) !== group) return false;
      this.replay(false);
      return true;
    }};
  }

  editor(document: WritingDocument, suppliedOrigin?: unknown): EditorHistory {
    if (this.closed) return {origin: suppliedOrigin ?? Symbol("closed outline typing"), admitText: () => {throw new Error("outline history is closed");}, retain: () => () => {}, undo: () => {}, redo: () => {}, boundary: () => {}, record: () => {}, taskPrefix: () => {}};
    let entry = this.texts.get(document.ref);
    if (!entry) {
      const origin = this.typingOrigin();
      const manager = new Y.UndoManager(scope(document), {trackedOrigins: new Set<unknown>([this.TypingOrigin]), captureTimeout: 500});
      const history: TextHistory = {document, origin, manager, lastOrigin: null, latest: null, latestGroup: null, active: 0, groups: 0,
        unsubscribe: () => {document.doc.off("beforeTransaction", separate);}};
      const separate = (transaction: Y.Transaction) => {
        const source = transaction.origin;
        if (!(source instanceof this.TypingOrigin) && source !== manager) return;
        if (history.lastOrigin !== source) manager.stopCapturing();
        history.lastOrigin = source;
      };
      document.doc.on("beforeTransaction", separate);
      entry = history;
      this.texts.set(document.ref, entry);
    }
    if (entry.document !== document) throw new Error("outline history needs its retained canonical document");
    const history = entry, origin = suppliedOrigin ?? history.origin;
    return {origin, admitText: (baseline, edit) => admitDisplayedText(document, baseline, origin, edit, history.manager, history.lastOrigin === origin),
      retain: () => {history.active++; return () => {history.active--; this.pruneText(history);};},
      undo: this.undo, redo: this.redo, boundary: () => history.manager.stopCapturing(),
      taskPrefix: body_state => {void this.work({kind:"set_work_designation", ref:document.ref, designation:{kind:"todo",enabled:true}}, {document,body_state}).result.catch(() => {});},
      record: (edit, _admission, bookmark) => {
        const current = bookmark ?? this.focus?.capture() ?? null;
        // A resolver captured after an edit cannot describe its numeric before.
        const raw: InputBookmark = current?.kind === "text" ? {kind: "text", row_id: current.row_id, ref: current.ref,
          range: current.range, resolve: null, ...(current.root ? {root: current.root} : {}), ...(current.annotation ? {annotation: current.annotation} : {})} : current;
        const after = raw?.kind === "text" && edit ? {...raw, range: edit.selectionAfter,
          resolve: current?.kind === "text" && (current.root || current.annotation) ? current.resolve : null} : raw;
        const item = history.manager.undoStack.at(-1); if (!item) return;
        let group = history.latest === item ? history.latestGroup : null;
        if (!group) {
          group = this.reserve({before: raw?.kind === "text" && edit ? {...raw, range: edit.selectionBefore,
            resolve: current?.kind === "text" ? current.resolveBefore ?? null : null} : raw, after});
          this.hold(group, [document]); history.groups++;
          let owned = item;
          const cleanup = group.cleanup;
          group.cleanup = () => {
            const undo = history.manager.undoStack.filter(item => item !== owned), redo = history.manager.redoStack.filter(item => item !== owned);
            history.manager.undoStack = history.manager.undoStack.filter(item => item === owned);
            history.manager.redoStack = history.manager.redoStack.filter(item => item === owned);
            history.manager.clear(); history.manager.undoStack = undo; history.manager.redoStack = redo;
            if (history.latestGroup === group) {history.latest = null; history.latestGroup = null;}
            history.groups--; cleanup(); this.pruneText(history);
          };
          group.apply = (redo, lower) => {
            const eligible = this.groups(), target = group!;
            const credit = this.origin.credit();
            checkTextReplay(document, credit, redo ? [] : [owned], redo ? [owned] : [], redo);
            const admitted = this.runtime.admitWriting({credit, existing: [{document, origin: history.manager}], notes: [],
              mutate: () => {
                // Yjs skips exhausted items. Isolate this exact group's item so
                // remote deletion cannot make undo consume an older command.
                const undo = history.manager.undoStack.filter(item => item !== owned), future = history.manager.redoStack.filter(item => item !== owned);
                history.manager.undoStack = redo ? [] : [owned]; history.manager.redoStack = redo ? [owned] : [];
                if (redo) history.manager.redo(); else history.manager.undo();
                const next = (redo ? history.manager.undoStack : history.manager.redoStack).at(-1);
                owned = next ?? owned;
                history.manager.undoStack = [...undo, ...(redo && next ? [next] : [])];
                history.manager.redoStack = [...future, ...(!redo && next ? [next] : [])];
                history.latest = null; history.latestGroup = null;
              }, prepare: async () => {await lower; return [];}});
            return {result: admitted.result, committed: this.track(target, admitted.result, eligible)};
          };
          history.latest = item; history.latestGroup = group;
        } else group.after = after;
        const eligible = this.groups();
        const stop = document.onCommitted((receipt, source) => {if (source === origin) this.cover(receipt, eligible);});
        // The group pins its document through settlement. Only receipts
        // with eligible recipients extend its causal coverage.
        const barrier = document.editsSettled();
        const previous = group.settled;
        group.settled = Promise.all([previous, barrier]).then(([receipt]) => receipt);
        void barrier.then(stop, stop); void group.settled.catch(this.failure);
        this.trim();
      }};
  }
  private pruneText(history: TextHistory): void {
    if (history.active || history.groups || this.texts.get(history.document.ref) !== history) return;
    history.unsubscribe(); history.manager.clear(); history.manager.destroy(); this.texts.delete(history.document.ref);
  }

  async replaceWithNoteCharge({placement, retiring}: {placement: OutlinePlacement; retiring: LinkState}): Promise<number | null> {
    const body = emptyBody(), initializer = createNote(body), newborn = noteEncodingBound(body);
    const store = await this.runtime.store, replica = await store.readReplica(), ref = `note_block:${crypto.randomUUID()}`, position = await this.placement(placement);
    const id = this.runtime.firstNoteLink(placement.parent_ref, ref).link_id;
    const positions = await preparePositions(this.runtime, placement.parent_ref, [{link_id: id, ...position}]);
    if (positions.kind === "refusal") return null;
    const link = await prepareLink(this.runtime, {source_ref: placement.parent_ref, target_ref: ref, source_label: null, target_label: null, ...position}, {value: positions.values.get(id)!, moves: [...positions.moves]});
    const credit = this.origin.credit(MAX_PAGE_WORK_AT_MS);
    const states = await store.readStates({refs: credit ? [credit.ref] : [], link_ids: [...link.intents.flatMap(intent => "link_id" in intent ? [intent.link_id] : []), retiring.link_id], anchor_ids: [], source_refs: []});
    const step = reversibleStep(replica.replica_id, credit);
    try {
      const forward = step(forwardSeq, [{kind: "create_note", ref, body_update: initializer}, ...link.intents,
        {kind: "unlink", link_id: retiring.link_id, observed_add: retiring.add_vv}], states);
      if (new TextEncoder().encode(JSON.stringify(forward.change)).byteLength + Math.ceil(newborn * 4 / 3) - initializer.length > MAX_COMMAND_BYTES) return null;
      const undo = step(undoSeq, [{kind: "delete_resource", ref, observed_touch: {[replica.replica_id]: forwardSeq}},
        {kind: "unlink", link_id: link.link_id, observed_add: {[replica.replica_id]: forwardSeq}},
        {kind: "restore_link", link_id: retiring.link_id}], forward.states);
      step(redoSeq, [{kind: "restore_resource", ref}, {kind: "restore_link", link_id: link.link_id},
        {kind: "unlink", link_id: retiring.link_id, observed_add: {...retiring.add_vv, [replica.replica_id]: undoSeq}}], undo.states);
      return 3 * newborn;
    } catch (error) {if (error instanceof CommandTooLargeError) return null; throw error;}
  }
  replaceWithNote({placement, retiring, change}: {placement: OutlinePlacement; retiring: OccurrenceBookmark & {link: LinkState}; change: OutlineBirthChange}, credit: PageCredit): AdmittedNote {
    this.boundary();
    const group = this.reserve({before: change.before, after: null, placements_before: change.placements_before}), origin = Symbol("replace reference");
    this.hold(group, [placement.parent]);
    group.removed = [retiring];
    group.coverage.links.set(retiring.link.link_id, {...retiring.link.add_vv});
    let relationship = "";
    const eligible = this.groups();
    const admitted = this.runtime.admitWriting({credit, existing: this.participants(group.documents, origin), notes: [{body: emptyBody(), origin}],
      mutate: () => {}, prepare: async refs => {
        const prepared = await prepareLink(this.runtime,
          {source_ref: placement.parent_ref, target_ref: refs[0]!, source_label: null, target_label: null, ...await this.placement(placement)});
        relationship = prepared.link_id;
        group.coverage.links.set(relationship, {});
        return [...prepared.intents, {kind: "unlink", link_id: retiring.link.link_id, observed_add: {...retiring.link.add_vv}}];
      }});
    const document = admitted.created[0]!;
    this.hold(group, [document]);
    group.coverage.resources.set(document.ref, {});
    group.after = change.after(document);
    group.apply = (redo, lower) => {
      const eligible = this.groups();
      const inverse = this.runtime.admitWriting({credit: this.origin.credit(), existing: [], notes: [], mutate: () => {},
        prepare: async () => {
          await lower;
          return redo
            ? [{kind: "restore_resource", ref: document.ref}, {kind: "restore_link", link_id: relationship},
              {kind: "unlink", link_id: retiring.link.link_id, observed_add: {...group.coverage.links.get(retiring.link.link_id)!}}]
            : [{kind: "delete_resource", ref: document.ref, observed_touch: {...group.coverage.resources.get(document.ref)!}},
              {kind: "unlink", link_id: relationship, observed_add: {...group.coverage.links.get(relationship)!}},
              {kind: "restore_link", link_id: retiring.link.link_id}];
        }});
      return {result: inverse.result, committed: this.track(group, inverse.result, eligible)};
    };
    const completion = this.track(group, admitted.result, eligible), link = this.createdLink(completion, () => relationship);
    group.placements_after = this.relationship(change.placements_after?.(document) ?? [], link);
    group.added = group.placements_after;
    return {document, result: admitted.result, committed: completion, link};
  }
  /** The source mutation, newborn identity, order and inverse all exist before the account writer runs. */
  stageBirth(site: PreparedBirth, body: NoteBody, source: {document: WritingDocument; update: Uint8Array | null} | null,
    change: OutlineBirthChange, credit: PageCredit, admitBytes: (bytes: number) => boolean): StagedNote | null {
    const staged = this.stageBirths([{site, body}], [], source, {
      before: change.before, placements_before: change.placements_before,
      after: documents => change.after(documents[0]!),
      placements_after: documents => change.placements_after?.(documents[0]!) ?? [],
    }, credit, admitBytes);
    return staged && {document: staged.documents[0]!, assigned: staged.assigned, edges: staged.edges, result: staged.result,
      committed: staged.committed, link: staged.links[0]!};
  }
  stageBirths(births: readonly {site: PreparedBirth; body: NoteBody}[], parents: readonly (WritingDocument | null)[],
    source: {document: WritingDocument; update: Uint8Array | null} | null,
    change: Omit<OutlineBirthsChange, "placements_after"> & {placements_after?(documents: readonly WritingDocument[]): readonly OccurrenceBookmark[]},
    credit: PageCredit, admitBytes: (bytes: number) => boolean): StagedNotes | null {
    const origin = Symbol("outline birth"), sites = births.map(birth => birth.site);
    const refs = sites.map(site => site.ref);
    const newborn = new Map(sites.map(site => [site.edge.link_id, site.edge]));
    const rekeyed = new Map<string, PreparedBirth["moves"][number]>();
    const updateOrder = (edge: PositionedEdge, endpoint: string, position: string): PositionedEdge =>
      edge.endpoint_a === endpoint ? {...edge, position_a: position} : {...edge, position_b: position};
    for (const move of sites.flatMap(site => site.moves)) {
      const {edge, endpoint, value} = move, created = newborn.get(edge.link_id);
      if (created) newborn.set(edge.link_id, updateOrder(created, endpoint, value));
      else {
        const key = `${edge.link_id}:${endpoint}`;
        rekeyed.set(key, {...move, edge: rekeyed.get(key)?.edge ?? edge});
      }
    }
    const edges = [...newborn.values()], moves = [...rekeyed.values()];
    const changed = new Map<string, PositionedEdge>();
    for (const {edge, endpoint, value} of moves)
      changed.set(edge.link_id, updateOrder(changed.get(edge.link_id) ?? edge, endpoint, value));
    const requiredRefs = [...new Set(sites.flatMap(site => site.requiredRefs))];
    const requiredLinks = [...new Set(sites.flatMap(site => site.requiredLinks))];
    const dependencies = [...new Set(sites.flatMap(site => site.dependencies))];
    const initializers = births.map(({site, body}) => createNoteIntent(site.ref, body));
    const preludes = [...new Set(parents)].flatMap(document => document?.prelude ?? []);
    const creating = new Set([...refs, ...preludes.flatMap(intent => "ref" in intent ? [intent.ref] : [])]);
    const additions = edges.map((edge): GraphIntent => ({kind: "add_link", ...edge}));
    const move = (item: PreparedBirth["moves"][number]): GraphIntent => ({kind: "move_link", link_id: item.edge.link_id, endpoint_ref: item.endpoint, position: item.value});
    const intents = [...moves.map(move), ...additions];
    const maxReplica = "ffffffff-ffff-4fff-bfff-ffffffffffff", dot = {[maxReplica]: redoSeq};
    const stamp = {replica_id: maxReplica, lamport: forwardSeq};
    const witness = emptyCorpus();
    witness.links = moves.map(({edge}) => ({...edge, position_a: {value: edge.position_a, stamp}, position_b: {value: edge.position_b, stamp}, add_vv: dot, remove_vv: {}}));
    let retained = births.reduce((bytes, birth) => bytes + 3 * noteEncodingBound(birth.body), 0);
    const bodySource = source?.document.bodySource();
    let edits: Intent[][] = [[], [], []];
    if (source && bodySource) {
      const base = Y.encodeStateAsUpdate(source.document.doc), state = encodeBytes(base);
      const registers = {ref: source.document.ref, body_state: state, touch_vv: dot, delete_vv: {}};
      witness.resources.push(bodySource.kind === "note" ? {kind: "note", ...registers, wake_invalidation_vv: {}} : {...bodySource, ...registers});
      let growth = 0;
      edits = reversibleBody(source.document, state, origin, doc => {if (source.update) Y.applyUpdate(doc, source.update, origin);},
        doc => {growth = Math.max(growth, Y.encodeStateAsUpdate(doc).byteLength - base.byteLength);});
      retained += 2 * growth;
    }
    // A command may credit its page even when the read sample cannot see that page.
    const step = reversibleStep(maxReplica, null), encoder = new TextEncoder();
    const sized = (sequence: string, batch: Intent[], states: Corpus) => {
      const result = step(sequence, batch, states);
      if (credit) result.change.resources.push({kind: "page", ref: credit.ref, touch_vv: {}, delete_vv: {}, local_date: null, title_update: null, last_work_at_ms: MAX_PAGE_WORK_AT_MS});
      if (encoder.encode(JSON.stringify(result.change)).byteLength > MAX_COMMAND_BYTES) throw new CommandTooLargeError();
      return result.states;
    };
    const positions = (redo: boolean, written: readonly LinkState[]): GraphIntent[] => moves.flatMap(item => {
      const register = written.findLast(link => link.link_id === item.edge.link_id && positionAt(link, item.endpoint) !== null);
      const at = register && positionAt(register, item.endpoint);
      return at ? [{kind: "restore_position", link_id: item.edge.link_id, endpoint_ref: item.endpoint, expected: at.stamp,
        position: redo ? item.value : item.edge.endpoint_a === item.endpoint ? item.edge.position_a : item.edge.position_b}] : [];
    });
    // For fresh pairs the same compound envelope bounds creation, undo and redo.
    // A note or edge can contribute only this writer's own membership dot.
    const creation = preludes.flatMap(intent => intent.kind === "create_page" && intent.title === ""
      ? [{kind: "page" as const, ref: intent.ref, local_date: intent.local_date, title_update: null,
        touch_vv: dot, delete_vv: dot, last_work_at_ms: MAX_PAGE_WORK_AT_MS}] : []);
    const frame = {...emptyCorpus(), command_seq: redoSeq, lamport: redoSeq,
      resources: [...initializers.map(({ref, body_update}) => ({kind: "note" as const, ref, body_update,
        touch_vv: dot, delete_vv: dot, wake_invalidation_vv: dot})),
        ...edits.flat().map(intent => ({...intent, ...bodySource, touch_vv: dot, delete_vv: dot, wake_invalidation_vv: dot})), ...creation,
        ...(credit ? [{kind: "page", ref: credit.ref, touch_vv: dot, delete_vv: dot, local_date: null, title_update: null, last_work_at_ms: MAX_PAGE_WORK_AT_MS}] : [])],
      links: edges.map(edge => ({...edge, position_a: {value: edge.position_a, stamp}, position_b: {value: edge.position_b, stamp},
        add_vv: dot, remove_vv: dot}))};
    // A page's empty Y.Text initializer is smaller than the reserved causal lane.
    const bounded = moves.length === 0 && creation.length === preludes.length &&
      encoder.encode(JSON.stringify(frame)).byteLength + 64 * creation.length <= MAX_COMMAND_BYTES;
    if (!bounded) {
      const forward = sized(forwardSeq, [...preludes, ...initializers, ...edits[0]!, ...intents], witness);
      const remove: Intent[] = [...refs.map((ref): Intent => ({kind: "delete_resource", ref, observed_touch: dot})),
        ...edges.map(({link_id}): Intent => ({kind: "unlink", link_id, observed_add: dot}))];
      const restore: Intent[] = [...refs.map((ref): Intent => ({kind: "restore_resource", ref})),
        ...edges.map(({link_id}): Intent => ({kind: "restore_link", link_id}))];
      const backward = sized(undoSeq, [...edits[1]!, ...remove, ...positions(false, forward.links)], forward);
      sized(redoSeq, [...edits[2]!, ...restore, ...positions(true, backward.links)], backward);
    }
    if (!admitBytes(retained)) return null;
    this.boundary();
    const group = this.reserve({before: change.before, after: null, placements_before: change.placements_before});
    const manager = source ? new Y.UndoManager(scope(source.document), {trackedOrigins: new Set([origin]), captureTimeout: 0}) : null;
    group.cleanup = () => {manager?.clear(); manager?.destroy();};
    this.hold(group, [...parents, source?.document ?? null]);
    for (const ref of refs) group.coverage.resources.set(ref, {});
    for (const edge of edges) group.coverage.links.set(edge.link_id, {});
    const eligible = this.groups();
    let predecessors: PromiseSettledResult<LocalCommit>[] = [];
    const admitted = this.runtime.admitWriting({credit, existing: this.participants(group.documents, origin), notes: initializers.map(initializer => ({initializer, origin})),
      mutate: () => {if (source?.update) Y.applyUpdate(source.document.doc, source.update, origin);},
      placement: {selection: {refs: requiredRefs, link_ids: [...edges.map(edge => edge.link_id), ...requiredLinks, ...moves.map(item => item.edge.link_id)]},
        after: Promise.allSettled(dependencies).then(results => {predecessors = results;}),
        decide: states => {
          const placed = predecessors.every(outcome => outcome.status === "fulfilled" && outcome.value.placement?.kind !== "skipped") &&
            requiredRefs.every(ref => creating.has(ref) || !/^(note_block|page|highlight):/u.test(ref) || states.resources.some(row => row.ref === ref && isVisible(row.touch_vv, row.delete_vv))) &&
            requiredLinks.every(id => states.links.some(link => link.link_id === id && isVisible(link.add_vv, link.remove_vv)));
          const retainedMoves = moves.filter(({edge, endpoint}) => states.links.some(link =>
            link.link_id === edge.link_id && isVisible(link.add_vv, link.remove_vv) &&
            positionAt(link, endpoint)?.value === (edge.endpoint_a === endpoint ? edge.position_a : edge.position_b)));
          return placed ? {kind: "applied", intents: [...retainedMoves.map(move), ...additions]}
            : {kind: "skipped", reason: "the outline changed before the new note could be placed."};
        }}});
    this.hold(group, admitted.created);
    group.after = change.after(admitted.created);
    group.placements_after = change.placements_after?.(admitted.created) ?? [];
    group.added = group.placements_after;
    const committed = this.track(group, admitted.result, eligible, receipt => {
      if (receipt.placement?.kind === "skipped") {group.placements_after = []; group.added = [];}
    });
    group.apply = (redo, lower) => {
      const eligible = this.groups();
      const inverse = this.runtime.admitWriting({credit: this.origin.credit(), existing: this.participants(group.documents, manager ?? origin), notes: [],
        mutate: () => {if (redo) manager?.redo(); else manager?.undo();},
        prepare: async () => {
          const [applied, last] = await Promise.all([committed, lower]);
          const resources = refs.map((ref): Intent => redo ? {kind: "restore_resource", ref}
            : {kind: "delete_resource", ref, observed_touch: {...group.coverage.resources.get(ref)!}});
          if (applied.placement?.kind === "skipped") return resources;
          const relationships = edges.map(({link_id}): Intent => redo ? {kind: "restore_link", link_id}
            : {kind: "unlink", link_id, observed_add: {...group.coverage.links.get(link_id)!}});
          return [...resources, ...relationships, ...positions(redo, last?.links ?? [])];
        }});
      return {result: inverse.result, committed: this.track(group, inverse.result, eligible)};
    };
    const links = edges.map(edge => committed.then(receipt => {
      const applied = receipt.change.links.find(link => link.link_id === edge.link_id);
      return applied ? advanceRelationship({...applied, add_vv: {}}, receipt) : null;
    }));
    for (const link of links) void link.catch(() => {});
    return {documents: admitted.created, result: admitted.result, committed, links, assigned: admitted.assigned, edges: [...edges, ...changed.values()]};
  }
  /** A link paste resolves existing pair identities and both endpoint orders. */
  async linkMany(args: {refs(store: AuthoredStore): Promise<readonly string[]>; parent: OutlinePlacement;
    change: OutlineBirthsChange; active(): boolean; refused(reason: string): void}, credit = this.origin.credit()): Promise<AdmittedNotes | null> {
    const {parent} = args, origin = Symbol("outline link paste");
    const reservation = this.reserveChecked({before: args.change.before, after: null});
    const {group, eligible} = reservation;
    const refuse = (reason: string) => {if (!this.closed) args.refused(reason); return null;};
    const changed = "the outline changed; paste again", capacity = "this paste exceeds the local writing limit";
    return this.runtime.admitCheckedWriting(credit, async (store, admit) => {
      const replica = await store.readReplica(), refs = await args.refs(store);
      if (refs.length === 0 || this.closed) return null;
      const ids = await Promise.all(refs.map(ref => this.identity(parent.parent_ref, ref)));
      const anchors = await this.placement(parent);
      const insertion = await preparePositions(this.runtime, parent.parent_ref, ids.map((link_id, i) => ({link_id,
        after: i ? ids[i - 1]! : anchors.after, before: i ? null : anchors.before})));
      const targets = await Promise.all(refs.map((ref, i) => preparePositions(this.runtime, ref, [{link_id: ids[i]!, after: null, before: null}])));
      if (insertion.kind === "refusal" || targets.some(target => target.kind === "refusal")) return refuse(changed);
      const moves: GraphIntent[] = [...insertion.moves], adds: GraphIntent[] = [];
      for (const [index, ref] of refs.entries()) {
        const target = targets[index]!, id = ids[index]!;
        if (target.kind === "refusal") return refuse(changed);
        const parentPosition = insertion.values.get(id)!, position = target.values.get(id)!;
        const first = parent.parent_ref < ref;
        adds.push({kind: "add_link", link_id: id, endpoint_a: first ? parent.parent_ref : ref, endpoint_b: first ? ref : parent.parent_ref,
          position_a: first ? parentPosition : position, position_b: first ? position : parentPosition});
        moves.push(...target.moves);
      }
      const graph = [...moves, ...adds];
      const selection = {refs: [...refs, parent.parent_ref, ...(credit ? [credit.ref] : [])],
        link_ids: graph.flatMap(intent => "link_id" in intent ? [intent.link_id] : []), anchor_ids: [], source_refs: []};
      const snapshot = await store.readSnapshot(selection);
      if (this.closed || group.released || !args.active() || replica.store_revision !== snapshot.replica.store_revision) return refuse(changed);
      const prior = new Map(snapshot.states.links.map(link => [link.link_id, link]));
      if (ids.some(id => {const link = prior.get(id); return link && isVisible(link.add_vv, link.remove_vv);})) return refuse(changed);
      const inverse = (redo: boolean, coverage: Coverage, written: readonly LinkState[]): GraphIntent[] => {
        const links = ids.filter(id => coverage.links.has(id)).map((id): GraphIntent => redo
          ? {kind: "restore_link", link_id: id} : {kind: "unlink", link_id: id, observed_add: {...coverage.links.get(id)!}});
        for (const link of written) for (const endpoint of [link.endpoint_a, link.endpoint_b]) {
          const was = prior.get(link.link_id), latest = positionAt(link, endpoint);
          if (!was || !latest) continue;
          const old = positionAt(was, endpoint);
          const original = adds.find(intent => intent.kind === "add_link" && intent.link_id === link.link_id);
          const rekey = moves.find(intent => intent.kind === "move_link" && intent.link_id === link.link_id && intent.endpoint_ref === endpoint);
          const position = redo
            ? original?.kind === "add_link" ? endpoint === original.endpoint_a ? original.position_a : original.position_b
              : rekey?.kind === "move_link" ? rekey.position : null
            : old?.value;
          if (position && position !== latest.value) links.push({kind: "restore_position", link_id: link.link_id, endpoint_ref: endpoint,
            expected: latest.stamp, position});
        }
        return links;
      };
      const step = reversibleStep(replica.replica_id, credit);
      try {
        const forward = step(forwardSeq, [...(parent.parent?.prelude ?? []), ...graph], snapshot.states);
        const coverage = {links: new Map(ids.map(id => [id, {[replica.replica_id]: forwardSeq}])), resources: new Map()};
        const undo = step(undoSeq, inverse(false, coverage, forward.change.links), forward.states);
        step(redoSeq, inverse(true, coverage, undo.change.links), undo.states);
      } catch (error) {if (error instanceof CommandTooLargeError) return refuse(capacity); throw error;}
      this.hold(group, [parent.parent]);
      for (const id of ids) group.coverage.links.set(id, {});
      const parentPrelude = (parent.parent?.prelude.length ?? 0) > 0;
      const accepted = admit({existing: this.participants(group.documents, origin), notes: [], mutate: () => {},
        placement: {selection, decide: states => {
          const live = (ref: string) => !/^(note_block|page|highlight):/u.test(ref) ||
            states.resources.some(row => row.ref === ref && isVisible(row.touch_vv, row.delete_vv));
          const conflict = states.links.some(edge => ids.includes(edge.link_id) && isVisible(edge.add_vv, edge.remove_vv));
          return !conflict && (parentPrelude || live(parent.parent_ref)) && refs.every(live)
            ? {kind: "applied", intents: graph} : {kind: "skipped", reason: changed};
        }}}, {...snapshot, selection});
      const committed = this.track(group, accepted.result, eligible, receipt => {
        if (receipt.placement?.kind === "skipped") this.release(group);
      });
      const links = ids.map(id => this.createdLink(committed, () => id));
      group.after = args.change.after([]); group.placements_after = args.change.placements_after?.([], links) ?? [];
      group.added = group.placements_after;
      group.apply = (redo, lower) => {
        const eligible = this.groups();
        const accepted = this.runtime.admitWriting({credit, existing: [], notes: [], mutate: () => {},
          prepare: async () => inverse(redo, group.coverage, (await lower)?.links ?? [])});
        return {result: accepted.result, committed: this.track(group, accepted.result, eligible)};
      };
      reservation.finish(true);
      return {documents: [], result: accepted.result, committed, links};
    }).finally(() => reservation.finish(false));
  }
  join(args: {source: WritingDocument; destination: WritingDocument; displayed: {source: DisplayedWriting; destination: DisplayedWriting};
    sourceOccurrence: OccurrenceBookmark; sourceLink: string; destinationLink: string; dependencies: readonly Promise<LocalCommit>[];
    change: OutlineChange; refused(reason: string): void; withdrawn(sourcePresent: boolean): void}, credit: PageCredit): AdmittedJoin | null {
    const {source, destination, displayed, change, sourceOccurrence} = args;
    const origin = Symbol("outline join"), left = hydrateNote(displayed.destination.body_state), right = hydrateNote(displayed.source.body_state);
    let transfer: Uint8Array, seam: Y.RelativePosition;
    try {
      const inline = bodyInline(left), index = inline.length, vector = Y.encodeStateVector(left);
      const content = sliceInline(right, 0, bodyInline(right).length);
      applyBodyEdits(left, [{kind: "replace", from: index, to: index, content}]);
      seam = Y.createRelativePositionFromTypeIndex(inline, index, content.length ? 0 : -1);
      transfer = Y.encodeStateAsUpdate(left, vector);
    } finally {left.destroy(); right.destroy();}
    const selection = (document: WritingDocument): FocusSelection => {
      const offset = (Y.createAbsolutePositionFromRelativePosition(seam, document.doc)?.index ?? bodyInline(document.doc).length) + 1;
      return {anchor: offset, head: offset};
    };
    const manager = new Y.UndoManager(scope(destination), {trackedOrigins: new Set([origin]), captureTimeout: 0});
    const remove = (touch: Vector): GraphIntent => ({kind: "delete_joined_note", ref: source.ref, destination_ref: destination.ref, observed_touch: touch});
    const restore: GraphIntent = {kind: "restore_resource", ref: source.ref};
    const project = (mode: "apply" | "undo" | "redo", at: PageCredit): {compensation: Extract<Intent, {kind: "edit_body"}>[]} => {
      const doc = cloneForUndo(destination), managerCopy = new Y.UndoManager([doc.getXmlFragment("body"), bodyInline(doc)], {trackedOrigins: new Set([origin]), captureTimeout: 0});
      managerCopy.undoStack = manager.undoStack.map(item => ({...item})); managerCopy.redoStack = manager.redoStack.map(item => ({...item}));
      const changes: Uint8Array[] = [];
      doc.on("update", (update: Uint8Array) => changes.push(update));
      const edit = (write: () => void): Extract<Intent, {kind: "edit_body"}>[] => {
        changes.length = 0; write();
        return changes.length ? [{kind: "edit_body", ref: destination.ref, body_update: encodeBytes(transactionUpdate(changes))}] : [];
      };
      try {
        const replica = "ffffffff-ffff-4fff-bfff-ffffffffffff", stamp = {[replica]: redoSeq}, proof = emptyCorpus();
        for (const [ref, body_state] of [[source.ref, displayed.source.body_state], [destination.ref, encodeBytes(Y.encodeStateAsUpdate(doc))]] as const)
          proof.resources.push({kind: "note", ref, body_state, touch_vv: stamp, delete_vv: {}, wake_invalidation_vv: {}});
        const touch = {...source.touchVector(), ...stamp};
        const budget = (body: Intent[], graph: GraphIntent[]) => {
          const change = prepareChange({replica_id: replica, command_seq: redoSeq, lamport: redoSeq}, {kind: "batch", intents: [...body, ...graph]}, proof);
          if (at) change.resources.push({kind: "page", ref: at.ref, local_date: null, title_update: null, touch_vv: {}, delete_vv: {}, last_work_at_ms: MAX_PAGE_WORK_AT_MS});
          if (new TextEncoder().encode(JSON.stringify(change)).byteLength > MAX_COMMAND_BYTES) throw new CommandTooLargeError();
        };
        const forward = edit(() => {if (mode === "apply") Y.applyUpdate(doc, transfer, origin); else if (mode === "undo") managerCopy.undo(); else managerCopy.redo();});
        budget(forward, [mode === "undo" ? restore : remove(touch)]);
        if (mode === "undo") return {compensation: []};
        const compensate = edit(() => {managerCopy.undo();});
        budget([...forward, ...compensate], []);
        budget(compensate, [restore]);
        const again = edit(() => {managerCopy.redo();});
        budget(again, [remove(touch)]);
        budget([...again, ...edit(() => {managerCopy.undo();})], []);
        return {compensation: compensate};
      } finally {managerCopy.destroy(); doc.destroy();}
    };
    let initial;
    try {initial = project("apply", credit);}
    catch (error) {manager.destroy(); if (error instanceof CommandTooLargeError) {args.refused("this join exceeds the local writing limit"); return null;} throw error;}
    this.boundary();
    const group = this.reserve({...change, after: change.after?.kind === "text" ? {...change.after, resolve: selection} : change.after});
    group.cleanup = () => {manager.clear(); manager.destroy();};
    group.removed = [sourceOccurrence]; this.hold(group, [source, destination]);
    const observed = displayed.source.observed.then(touch => {group.coverage.resources.set(source.ref, touch);});
    let original: Promise<LocalCommit> | null = null;
    const write = (mode: "apply" | "undo" | "redo", lower: Promise<Settlement | null>,
      proof: ReturnType<typeof project>, at: PageCredit): AdmittedStructure => {
      const eligible = this.groups(), first = original;
      let skipped = false, sourcePresent = true;
      const after = Promise.all([observed, lower, first, ...args.dependencies]).then(([, , birth, ...preceding]) => {
        skipped = birth?.placement?.kind === "skipped" || preceding.some(receipt => receipt.placement?.kind === "skipped");
      }, () => {skipped = true;});
      const admitted = this.runtime.admitWriting({credit: at, existing: [{document: destination, origin: mode === "apply" ? origin : manager}], notes: [],
        mutate: () => {if (mode === "apply") Y.applyUpdate(destination.doc, transfer, origin); else if (mode === "undo") manager.undo(); else manager.redo();},
        placement: {after, selection: {refs: [source.ref, destination.ref], link_ids: [args.sourceLink, args.destinationLink], incident_refs: [source.ref]},
          decide: states => {
            sourcePresent = states.links.some(link => link.link_id === args.sourceLink && isVisible(link.add_vv, link.remove_vv));
            if (mode === "undo") return skipped ? {kind: "skipped", reason: "the join was already withdrawn"} : {kind: "applied", intents: [restore]};
            const incident = states.links.filter(link => (link.endpoint_a === source.ref || link.endpoint_b === source.ref) && isVisible(link.add_vv, link.remove_vv));
            const currentSource = states.resources.find(row => row.ref === source.ref), observed = group.coverage.resources.get(source.ref);
            const eligible = !skipped && incident.length === 1 && incident[0]!.link_id === args.sourceLink &&
              currentSource && observed && Object.entries(currentSource.touch_vv).every(([replica, sequence]) => BigInt(sequence) <= BigInt(observed[replica] ?? "0")) &&
              states.links.some(link => link.link_id === args.destinationLink && isVisible(link.add_vv, link.remove_vv)) &&
              [source.ref, destination.ref].every(ref => states.resources.some(row => row.ref === ref && isVisible(row.touch_vv, row.delete_vv))) &&
              !states.work_selections.some(row => row.ref === source.ref || row.ref === destination.ref && row.designation.value.kind === "card");
            return eligible ? {kind: "applied", intents: [remove({...group.coverage.resources.get(source.ref)!})]}
              : {kind: "skipped", reason: "the note changed. the join was withdrawn.", compensation: proof.compensation};
          }}});
      const committed = this.track(group, admitted.result, eligible, receipt => {
        if (receipt.placement?.kind === "skipped") {this.release(group); args.withdrawn(sourcePresent);}
      });
      return {result: admitted.result, committed};
    };
    group.apply = (redo, lower) => {const at = this.origin.credit(), mode = redo ? "redo" : "undo"; return write(mode, lower, project(mode, at), at);};
    const admitted = write("apply", group.settled, initial, credit); original = admitted.committed;
    return {...admitted, selection};
  }
  stageRange(prepared: PreparedRange, documents: readonly WritingDocument[], credit: PageCredit,
    publish: (forward: boolean, action: "undo" | "redo" | null, admission: StagedRange, mayFocus: () => boolean) => void, refused: (reason: RangeReason) => void): void {
    const {plan, edits, required} = prepared, replica = "ffffffff-ffff-4fff-bfff-ffffffffffff", dot = {[replica]: redoSeq};
    const observed = new Map<string, LinkState>();
    const edgeOf = (edit: EdgeEdit) => edit.kind === "unfile" ? edit.source.edge : edit.edge;
    const edges = new Map(edits.map(edit => [edgeOf(edit).link_id, edgeOf(edit)]));
    for (const item of required) edges.set(item.edge.link_id, item.edge);
    const previousOrders = new Map<string, PositionedEdge>();
    const intents = (mode: "apply" | "undo" | "redo", coverage: ReadonlyMap<string, Vector>, last: readonly LinkState[], guards?: ReadonlyMap<string, Stamp>, live?: ReadonlyMap<string, LinkState>): GraphIntent[] => {
      const result: GraphIntent[] = [];
      for (const edit of edits) {
        const edge = edgeOf(edit), id = edge.link_id;
        if (edit.kind !== "position") {
          const restoring = edit.kind === "unfile" ? mode === "undo" : mode === "redo", current = live?.get(id);
          if (edit.kind === "file" && mode === "apply") result.push({kind: "add_link", ...edge});
          else if (!restoring) result.push({kind: "unlink", link_id: id, observed_add: {...coverage.get(id)}});
          else if (!current || !isVisible(current.add_vv, current.remove_vv)) result.push({kind: "restore_link", link_id: id});
        }
        const restore = (endpoint: string, value: string) => {
          const written = last.findLast(link => link.link_id === id && positionAt(link, endpoint) !== null);
          const register = written && positionAt(written, endpoint);
          if (register) result.push({kind: "restore_position", link_id: id, endpoint_ref: endpoint, expected: guards?.get(id + "/" + endpoint) ?? register.stamp, position: value});
        };
        if (edit.kind === "position") {
          const neighbor = live?.get(id), prior = edit.endpoint === edge.endpoint_a ? edge.position_a : edge.position_b;
          if (mode === "apply" && edit.neighbor && live && (!neighbor || !isVisible(neighbor.add_vv, neighbor.remove_vv) || positionAt(neighbor, edit.endpoint)?.value !== prior)) continue;
          if (mode === "apply") result.push({kind: "move_link", link_id: id, endpoint_ref: edit.endpoint, position: edit.value});
          else {
            const previous = previousOrders.get(id) ?? edge;
            restore(edit.endpoint, mode === "redo" ? edit.value : edit.endpoint === edge.endpoint_a ? previous.position_a : previous.position_b);
          }
        } else if (edit.kind === "file" && (previousOrders.has(id) || edit.previous) && mode !== "apply") {
          const desired = mode === "undo" ? previousOrders.get(id) ?? edit.previous! : edge;
          restore(edge.endpoint_a, desired.position_a); restore(edge.endpoint_b, desired.position_b);
        }
      }
      return result;
    };
    const fits = () => {
      const base = emptyCorpus(), stamp = {replica_id: replica, lamport: "1"};
      for (const edge of edges.values()) {
        const item = required.find(item => item.edge.link_id === edge.link_id), file = edits.find(edit => edit.kind === "file" && edit.edge.link_id === edge.link_id);
        const live = item?.membershipBudget ?? {};
        const old = previousOrders.get(edge.link_id) ?? (file?.kind === "file" ? file.previous : edge);
        if (old) base.links.push({...old, position_a: {value: old.position_a, stamp}, position_b: {value: old.position_b, stamp}, add_vv: {...live, ...dot}, remove_vv: file ? dot : {}});
      }
      const budget = new Map([...edges.keys()].map(id => [id, {...base.links.find(link => link.link_id === id)?.add_vv, ...dot}]));
      let witness: Corpus = base, last: readonly LinkState[] = [];
      for (const [mode, sequence] of [["apply", forwardSeq], ["undo", undoSeq], ["redo", redoSeq]] as const) {
        const lowered = lowerGraph({replica_id: replica, command_seq: sequence, lamport: sequence}, intents(mode, budget, last), witness, null);
        if (!lowered || credit && new TextEncoder().encode(JSON.stringify({...lowered.change, resources: [...lowered.change.resources,
          {kind: "page", ref: credit.ref, local_date: null, title_update: null, touch_vv: {}, delete_vv: {}, last_work_at_ms: MAX_PAGE_WORK_AT_MS}]})).byteLength > MAX_COMMAND_BYTES) return false;
        last = lowered.change.links; witness = lowered.states;
      }
      return true;
    };
    if (!fits()) {refused("capacity"); return;}
    this.boundary();
    const group = this.reserve({before: plan.selection_before, after: plan.selection_after});
    group.positions = new Map();
    const returnsTo = new Map<string, Stamp>();
    this.hold(group, documents);
    for (const edit of edits) if (edit.kind !== "position") group.coverage.links.set(edgeOf(edit).link_id, {});
    const record = Promise.all(required.map(async item => {
      const link = await item.membership;
      if (!link) return;
      observed.set(item.edge.link_id, link);
      if (group.coverage.links.has(link.link_id)) group.coverage.links.set(link.link_id, {...link.add_vv});
    }));
    const priorRemovals = new Map<string, Vector>();
    group.metadata = () => ({edits, plan, observed: [...observed.values()], orders: [...previousOrders.values()],
      positions: [...group.positions!], returnsTo: [...returnsTo], removals: [...priorRemovals]});
    let authored: Promise<LocalCommit> | null = null;
    const submit = (mode: "apply" | "undo" | "redo", previous: Promise<Settlement | null>, mayFocus: () => boolean) => {
      const eligible = this.groups(), first = authored;
      let prior: readonly LinkState[] = [], skipped = false;
      const beforeStamps = new Map<string, Stamp>();
      let beforeLinks = new Map<string, LinkState>();
      const after = Promise.all([record, previous, first, ...prepared.dependencies]).then(([, last, birth, ...depends]) => {
        prior = last?.links ?? [];
        skipped = last?.skipped === true || birth?.placement?.kind === "skipped" || depends.some(receipt => receipt.placement?.kind === "skipped");
      }, () => {skipped = true;});
      const admission = this.runtime.admitWriting({credit: mode === "apply" ? credit : this.origin.credit(), existing: [], notes: [], mutate: () => {},
        placement: {after, selection: {refs: [...prepared.requiredRefs], link_ids: [...edges.keys()]}, decide: states => {
          beforeLinks = new Map(states.links.map(link => [link.link_id, link]));
          let eligible = !skipped;
          if (mode === "apply") {
            eligible &&= prepared.requiredRefs.every(ref => !/^(note_block|page|highlight):/u.test(ref) || states.resources.some(row => row.ref === ref && isVisible(row.touch_vv, row.delete_vv)));
            eligible &&= !required.some(item => {
              const acquired = observed.get(item.edge.link_id), current = states.links.find(link => link.link_id === item.edge.link_id);
              return !acquired || !current || !isVisible(acquired.add_vv, current.remove_vv);
            }) && !edits.some(edit => edit.kind === "file" && states.links.some(row => row.link_id === edit.edge.link_id && isVisible(row.add_vv, row.remove_vv)));
          }
          if (mode !== "apply") for (const edit of edits) {
            if (edit.kind !== (mode === "undo" ? "unfile" : "file")) continue;
            const id = edgeOf(edit).link_id, link = beforeLinks.get(id);
            if (!link || !isVisible(link.add_vv, link.remove_vv) && isVisible(link.remove_vv,
              mergeVector(priorRemovals.get(id) ?? {}, group.coverage.links.get(id) ?? {}))) eligible = false;
          }
          if (!eligible) return {kind: "skipped", reason: "the outline changed. its placement was skipped."};
          if (mode === "apply") {
            for (const edit of edits) if (edit.kind !== "position") {
              const id = edgeOf(edit).link_id; priorRemovals.set(id, beforeLinks.get(id)?.remove_vv ?? {});
            }
            previousOrders.clear();
            let changedInverse = false;
            for (const edit of edits) if (edit.kind !== "unfile") {
              const prior = beforeLinks.get(edit.edge.link_id), expected = edit.kind === "file" ? edit.previous : edit.edge;
              if (prior?.position_a && prior.position_b) {
                previousOrders.set(prior.link_id, {link_id: prior.link_id, endpoint_a: prior.endpoint_a, endpoint_b: prior.endpoint_b,
                  position_a: prior.position_a.value, position_b: prior.position_b.value});
                changedInverse ||= prior.position_a.value !== expected?.position_a || prior.position_b.value !== expected?.position_b;
              }
            }
            if (changedInverse && !fits()) return {kind: "skipped", reason: "the restored relationship no longer fits the local writing limit."};
          }
          const changes = intents(mode, group.coverage.links, prior, group.positions, beforeLinks);
          beforeStamps.clear();
          for (const change of changes) if (change.kind === "move_link" || change.kind === "restore_position" || change.kind === "add_link") {
            const link = states.links.find(link => link.link_id === change.link_id);
            if (link) for (const endpoint of change.kind === "add_link" ? [change.endpoint_a, change.endpoint_b] : [change.endpoint_ref]) {
              const at = positionAt(link, endpoint); if (at) beforeStamps.set(link.link_id + "/" + endpoint, at.stamp);
            }
          }
          return {kind: "applied", intents: changes};
        }}});
      const committed = this.track(group, admission.result, eligible, receipt => {
        if (receipt.placement?.kind === "skipped") this.release(group);
        for (const link of receipt.change.links) for (const endpoint of [link.endpoint_a, link.endpoint_b]) {
          const register = positionAt(link, endpoint); if (!register) continue;
          const key = link.link_id + "/" + endpoint, reinstated = returnsTo.get(key);
          if (reinstated && mode !== "apply") for (const older of this.groups()) {
            const stamp = older.positions?.get(key);
            if (stamp?.lamport === reinstated.lamport && stamp.replica_id === reinstated.replica_id) older.positions!.set(key, register.stamp);
          }
          group.positions!.set(key, register.stamp);
          const before = beforeStamps.get(key);
          if (before) returnsTo.set(key, before); else returnsTo.delete(key);
        }
      });
      if (mode === "apply") authored = committed;
      const links = new Map<string, Promise<LinkState | null>>();
      for (const row of prepared.rows) {
        const edge = mode === "undo" ? row.mirror ? null : row.original.edge : row.placed;
        if (!edge) continue;
        const basis = observed.get(edge.link_id) ?? required.find(item => item.edge.link_id === edge.link_id)?.membership;
        links.set(row.before.row_id, committed.then(async receipt => {
          if (receipt.placement?.kind === "skipped") return null;
          const original = await basis;
          const patch = receipt.change.links.findLast(link => link.link_id === edge.link_id);
          if (!patch) return original ?? null;
          const before = beforeLinks.get(edge.link_id);
          return advanceRelationship({...patch, position_a: patch.position_a ?? before?.position_a ?? null, position_b: patch.position_b ?? before?.position_b ?? null,
            add_vv: {...original?.add_vv}}, receipt);
        }));
      }
      const surviving = committed.then(() => new Map([...beforeLinks].filter(([, link]) => isVisible(link.add_vv, link.remove_vv))));
      void surviving.catch(() => {});
      publish(mode !== "undo", mode === "apply" ? null : mode, {...admission, links, committed, observed: surviving}, mayFocus);
      return true;
    };
    group.range = {replay: (redo, lower, focus) => submit(redo ? "redo" : "undo", lower, focus)};
    submit("apply", group.settled, this.focus?.lease() ?? (() => false));
  }
  insertReference(args: {placement: OutlinePlacement; occurrence: Omit<Placement, "ref" | "parent_ref">; target: import("@/lib/resourceGraph/links").LinkTarget; label: string; change: OutlineChange}, credit = this.origin.credit()): AdmittedStructure & {link: Promise<LinkState | null>} {
    this.boundary();
    const group = this.reserve(args.change), origin = Symbol("outline reference");
    this.hold(group, [args.placement.parent]);
    let relationship = "", added = false;
    let link: Promise<LinkState> | null = null;
    const eligible = this.groups();
    const admitted = this.runtime.admitWriting({credit, existing: this.participants(group.documents, origin), notes: [], mutate: () => {},
      prepare: async () => {
        const endpoint = await prepareTarget(this.runtime, args.target), position = await this.placement(args.placement);
        if (!group.refs.includes(endpoint.ref)) group.refs.push(endpoint.ref);
        const prepared = await prepareLink(this.runtime, {source_ref: args.placement.parent_ref, target_ref: endpoint.ref, source_label: null, target_label: args.label, ...position});
        relationship = prepared.link_id; added = prepared.intents.some(intent => intent.kind === "add_link");
        if (added) {
          group.coverage.links.set(relationship, {});
          link = this.createdLink(committed, () => relationship);
          group.placements_after = [{row_id: args.occurrence.row_id, ref: endpoint.ref, link,
            placement: {...args.occurrence, ref: endpoint.ref, parent_ref: args.placement.parent_ref}}];
          group.added = group.placements_after;
        }
        return [...endpoint.intents, ...prepared.intents];
      }});
    group.apply = (redo, lower) => {
      const eligible = this.groups();
      const inverse = this.runtime.admitWriting({credit: this.origin.credit(), existing: this.participants(group.documents, origin), notes: [], mutate: () => {},
        prepare: async () => {await lower; return added ? [redo ? {kind: "restore_link", link_id: relationship}
          : {kind: "unlink", link_id: relationship, observed_add: {...group.coverage.links.get(relationship)!}}] : [];}});
      return {result: inverse.result, committed: this.track(group, inverse.result, eligible)};
    };
    const committed = this.track(group, admitted.result, eligible, receipt => {
      added = receipt.change.links.some(link => link.link_id === relationship && Object.keys(link.add_vv).length > 0);
      if (!added) group.coverage.links.delete(relationship);
    });
    return {result: admitted.result, committed, link: committed.then(() => link)};
  }
  /** Replaces one occurrence with a reference, as one step. The source is a reference, or with `consumed` a writing
   * item taken in its place: its document is held so the inverse can show it again, and the command admits it only
   * while, inside the command, that document is empty and the store finds no child under it. */
  replaceReference(args: {source: OccurrenceBookmark & {link: LinkState}; parent: WritingDocument | null; target: import("@/lib/resourceGraph/links").LinkTarget; label: string;
    row_id: string; before: InputBookmark; document: WritingDocument | null; consumed: {document: WritingDocument; children: OutlineChildrenOccurrence} | null;
    active(): boolean; mayRetire(): boolean; canRetain(): boolean;
    accepted(ref: string, resource: import("@nexus/authored/types").ResourceProjection | null, admission: AdmittedStructure, link: Promise<LinkState>): void;
    refused(reason: RangeReason): void}, credit: PageCredit): Promise<boolean> {
    this.boundary();
    const source = args.source, placement = source.placement;
    if (!placement) throw new Error("reference replacement needs its owned placement");
    const future = this.future.filter(group => !group.released);
    for (const prior of future) prior.suspended++;
    const group = this.reserve({before: args.before, after: null, placements_before: [source]}, true);
    group.suspended++; this.hold(group, [args.parent, args.consumed?.document ?? null]);
    group.coverage.links.set(source.link.link_id, {...source.link.add_vv});
    const origin = Symbol("outline reference replacement"), eligible = this.groups();
    let relationship = "", accepted = false;
    const admission = this.runtime.admitGraph<RangeReason | "same" | "guarded">({credit, active: () => !this.closed && args.active(), retired: "retired", changed: "changed", capacity: "capacity",
      prepare: async () => {
        const store = await this.runtime.store;
        const current = (await store.readStates({refs: [], link_ids: [source.link.link_id], anchor_ids: [], source_refs: []})).links[0];
        if (!current || !isVisible(current.add_vv, current.remove_vv) || canonicalSerialization(current) !== canonicalSerialization(source.link)) return {kind: "refusal", reason: "changed"};
        const endpoint = await prepareTarget(this.runtime, args.target);
        if (endpoint.ref === source.ref) return {kind: "refusal", reason: "same"};
        if (endpoint.ref === placement.parent_ref) return {kind: "refusal", reason: "invalid_parent"};
        if (/^(note_block|page|highlight):/u.test(endpoint.ref)) {
          const target = await store.query({kind: "resource", ref: endpoint.ref});
          if (!target.rows[0]?.resource.visible) return {kind: "refusal", reason: "unavailable"};
        }
        const id = await this.identity(placement.parent_ref, endpoint.ref);
        const positions = await preparePositions(this.runtime, placement.parent_ref, [{link_id: id, after: null, before: source.link.link_id}]);
        if (positions.kind === "refusal") return {kind: "refusal", reason: positions.reason === "capacity" ? "capacity" : "changed"};
        const prepared = await prepareLink(this.runtime, {source_ref: placement.parent_ref, target_ref: endpoint.ref, source_label: null, target_label: args.label, after: null, before: source.link.link_id}, {value: positions.values.get(id)!, moves: [...positions.moves]});
        if (!prepared.intents.some(intent => intent.kind === "add_link")) return {kind: "refusal", reason: "collision"};
        // the last read before the commit: a child or a word that arrived since the gesture keeps the item.
        if (args.consumed && ((await store.query({kind: "outline_children", occurrences: [args.consumed.children]})).children[0] !== false ||
          bodyHasContent(readBody(args.consumed.document.doc)))) return {kind: "refusal", reason: "changed"};
        if (!args.canRetain()) return {kind: "refusal", reason: "capacity"};
        if (!args.mayRetire()) return {kind: "refusal", reason: "guarded"};
        relationship = prepared.link_id;
        // justify-invariant-cast: target and link preparation return graph intents only; neither edits or creates authored bodies.
        const intents = [...endpoint.intents, ...prepared.intents, {kind: "unlink", link_id: source.link.link_id, observed_add: {...source.link.add_vv}}] as GraphIntent[];
        return {kind: "ready", intents, selection: {refs: [placement.parent_ref, source.ref, endpoint.ref]}, preflight_revision: null,
          accepted: states => {
            accepted = true; group.suspended--;
            this.hold(group, [args.document]);
            for (const prior of future) {prior.suspended--; this.release(prior);}
            const committed = admission.committed.then(receipt => {if (!receipt) throw new Error("accepted replacement has no receipt"); return receipt;});
            const result = admission.result.then(value => {if (value.kind !== "committed") throw new Error("accepted replacement was refused"); return value.receipt;});
            const link = this.createdLink(committed, () => relationship);
            const target: OccurrenceBookmark = {row_id: args.row_id, ref: endpoint.ref, link,
              placement: {...placement, row_id: args.row_id, ref: endpoint.ref, before_id: source.row_id}};
            group.refs.push(placement.parent_ref, source.ref, endpoint.ref);
            group.coverage.links.set(relationship, {}); group.added = [target]; group.removed = [source]; group.placements_after = [target];
            group.after = {kind: "text", row_id: args.row_id, ref: endpoint.ref, range: "end", resolve: null};
            args.accepted(endpoint.ref, states.projections.find(resource => resource.ref === endpoint.ref) ?? null, {result, committed}, link);
          }};
      }});
    group.apply = (redo, lower) => {
      const eligible = this.groups();
      const inverse = this.runtime.admitWriting({credit: this.origin.credit(), existing: this.participants(group.documents, origin), notes: [], mutate: () => {}, prepare: async () => {
        await lower;
        return redo ? [{kind: "restore_link", link_id: relationship}, {kind: "unlink", link_id: source.link.link_id, observed_add: {...group.coverage.links.get(source.link.link_id)!}}]
          : [{kind: "restore_link", link_id: source.link.link_id}, {kind: "unlink", link_id: relationship, observed_add: {...group.coverage.links.get(relationship)!}}];
      }});
      return {result: inverse.result, committed: this.track(group, inverse.result, eligible)};
    };
    const barrier = admission.committed.then(receipt => {
      if (!receipt) return null;
      this.cover(receipt, eligible);
      const settlement = {store_revision: receipt.store_revision, links: receipt.change.links};
      if (group.settled === barrier) group.receipt = settlement;
      return settlement;
    });
    group.settled = barrier;
    void group.settled.catch(this.failure);
    const release = () => {
      if (accepted) return;
      for (const prior of future) prior.suspended--;
      this.release(group);
    };
    return admission.result.then(result => {
      if (result.kind === "committed") {this.trim(); return true;}
      release(); if (result.reason !== "same" && result.reason !== "guarded") args.refused(result.reason);
      return result.reason === "same";
    }, error => {release(); throw error;});
  }
  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.leaveAllowance(); this.occurrenceRetention = null;
    for (const group of this.groups()) this.release(group);
    for (const history of this.texts.values()) this.pruneText(history);
    this.focus = null;
  }
}
function scope(document: WritingDocument) {return document.ref.startsWith("page:") ? document.doc.getText("title") : [document.doc.getXmlFragment("body"), bodyInline(document.doc)];}
function positionAt(link: LinkState, endpoint: string) {return link.endpoint_a === endpoint ? link.position_a : link.position_b;}

function inputRows(bookmark: InputBookmark): readonly string[] {return bookmark?.kind === "blocks" ? bookmark.row_ids : bookmark?.kind === "text" ? [bookmark.row_id] : [];}

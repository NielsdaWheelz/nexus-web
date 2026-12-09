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
import {CommandTooLargeError, WorkConversionError, WorkJoinError, WorkUnavailableError, MAX_COMMAND_BYTES, MAX_PAGE_WORK_AT_MS, type AuthoredStore, type Corpus, type LinkState, type MergeResult, type OutlineChildrenOccurrence, type PageCredit, type Vector} from "@nexus/authored/types";
import {preparePositions, prepareLink, prepareTarget} from "@/lib/resourceGraph/links";
import {lowerGraph, LocalCommitError, PageWritingOrigin, transactionUpdate, type GraphIntent, type LocalCommit, type LocalGraphCommit, type WritingDocument, type WritingRuntime} from "./runtime";
import type {DisplayedSplit, FocusSelection, NoteEdit} from "./editorTypes";
import type {InputBookmark, Placement, RangePlan, RangeReason, RangeSnapshot} from "./outlineSelection";
import {OutlineHistoryAllowance} from "./outlineHistoryAllowance";
import type {WorkIntent} from "./work";
import {admitDisplayedText, checkTextReplay, TEXT_LIMIT} from "./textAdmission";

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
  admitText(baseline: Y.Doc, write: (doc: Y.Doc) => void): void;
  retain(): () => void;
  undo(): void;
  redo(): void;
  boundary(): void;
  record(edit?: Pick<NoteEdit, "selectionBefore" | "selectionAfter">, admission?: number, bookmark?: InputBookmark): void;
  taskPrefix?(body_state: string): void;
}
export interface OccurrenceBookmark {
  row_id: string; ref: string; placement: Placement | null; link: LinkState | Promise<LinkState> | null;
}
export interface OutlinePlacement {
  parent_ref: string; parent: WritingDocument | null;
  after_ref: string | null; before_ref: string | null;
}
export interface OutlineChange {before: InputBookmark; after: InputBookmark; placements_before?: readonly OccurrenceBookmark[]; placements_after?: readonly OccurrenceBookmark[]}
export interface OutlineVisibility {show: readonly OccurrenceBookmark[]; hide: readonly OccurrenceBookmark[]}
export interface OutlineBirthChange {
  before: InputBookmark; after(document: WritingDocument): InputBookmark;
  placements_before?: readonly OccurrenceBookmark[]; placements_after?(document: WritingDocument): readonly OccurrenceBookmark[];
  resolvePlacement?(document: WritingDocument): Promise<{placement: OutlinePlacement; placements_after: readonly OccurrenceBookmark[]}>;
}
export interface OutlineBirthsChange {before: InputBookmark; after(documents: readonly WritingDocument[]): InputBookmark; placements_before?: readonly OccurrenceBookmark[]; placements_after?(documents: readonly WritingDocument[], links: readonly Promise<LinkState>[]): readonly OccurrenceBookmark[]}
/** A birth is a newborn note (`body`) or an existing resource linked again (`ref`); it names its parent
 * and anchors by ref, or by the index of an earlier birth in the same call. */
export type Birth = ({body: NoteBody} | {ref: string}) & {parent: string | number; after: string | number | null; before: string | number | null};
export interface DisplayedWriting {body_state: string; observed: Promise<Vector>}
export interface RangeRestoration {plan: RangePlan; members: readonly Placement[]}
export interface RangePublication {
  snapshot: RangeSnapshot;
  accepted(plan: RangePlan, links: ReadonlyMap<string, Promise<LinkState>>, committed: Promise<LocalCommit>, mayFocus: () => boolean, members: readonly Placement[], confirmed: Promise<RangeRestoration>): void;
  refused(): void;
}
export interface AdmittedStructure {result: Promise<LocalCommit>; committed: Promise<LocalCommit>}
export interface AdmittedLink extends AdmittedStructure {link: Promise<LinkState>}
export interface AdmittedNote extends AdmittedLink {document: WritingDocument}
/** `documents` are the newborns in birth order; `links` align with the births. */
export interface AdmittedNotes extends AdmittedStructure {documents: readonly WritingDocument[]; links: readonly Promise<LinkState>[]}
export interface AdmittedJoin extends AdmittedStructure {selection: (document: WritingDocument) => FocusSelection}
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
interface Settlement {store_revision: string; links: readonly LinkState[]}
/** One planned relationship change. relink: unlink the source, add the destination.
 * move: the source link itself takes the destination position. merge: the source
 * retires for the destination's existing link, which takes the position. mirror:
 * the destination is added beside the untouched source, keyed by its own id. */
interface PhysicalLink {kind: "relink" | "move" | "merge" | "mirror"; before: Placement; after: Placement | null; source: LinkState; destination: LinkState | null; stays?: true}
interface Group {
  stamp: number;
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
      documents: () => [...new Set([...this.retainedHistoryDocuments(), ...(this.occurrenceRetention?.().documents ?? [])])],
      bytes: () => this.retainedBytes() + (this.occurrenceRetention?.().bytes ?? 0),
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
    return result.catch(error => {this.failure(error); if (error instanceof LocalCommitError) return error.completion; throw error;});
  }
  private track(group: Group, result: Promise<LocalCommit>, eligible: readonly Group[], install?: (receipt: LocalCommit) => void): Promise<LocalCommit> {
    const settled = this.settle(result).then(receipt => {install?.(receipt); this.cover(receipt, eligible); return receipt;});
    const barrier = settled.then(receipt => {
      const value = {store_revision: receipt.store_revision, links: receipt.change.links};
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
  captureLinkedNote(ref: string, link_id: string, intents: readonly Intent[]): Promise<LocalCommit> {
    this.boundary();
    const group = this.reserve({before: this.focus?.capture() ?? null, after: null});
    const created = [ref, ...intents.flatMap(intent => intent.kind === "create_highlight" ? [intent.ref] : [])];
    group.refs.push(...created);
    for (const id of created) group.coverage.resources.set(id, {});
    group.coverage.links.set(link_id, {});
    const eligible = this.groups(), result = this.runtime.run({kind:"batch",intents:[...intents]});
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
    return result;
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
    return {origin, admitText: (baseline, write) => admitDisplayedText(document, baseline, origin, write, history.lastOrigin === origin ? history.manager : null),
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

  create(args: {placement: OutlinePlacement; body: NoteBody; change: OutlineBirthChange; first?: true}, credit = this.origin.credit()): AdmittedNote {
    return this.birth({...args, source: null, retiring: null}, credit);
  }
  split(args: {source: WritingDocument; displayed: DisplayedSplit; placement: OutlinePlacement; change: OutlineBirthChange}, credit = this.origin.credit()): AdmittedNote {
    const {suffix, update} = splitDisplayed(args.displayed);
    return this.birth({placement: args.placement, body: suffix, change: args.change, source: {document: args.source, update}, retiring: null}, credit);
  }
  /** Charge the newborn, independent baseline and initial capture, and the source's retained deletion history, before admission. */
  async splitCharge(source: WritingDocument, displayed: DisplayedSplit, placement: OutlinePlacement): Promise<number | null> {
    const {suffix, update} = splitDisplayed(displayed), before = Y.encodeStateAsUpdate(source.doc), origin = Symbol("outline split preflight");
    let growth = 0;
    const edits = reversibleBody(source, encodeBytes(before), origin, doc => {if (update) Y.applyUpdate(doc, update, origin);},
      doc => {growth = Math.max(growth, Y.encodeStateAsUpdate(doc).byteLength - before.byteLength);});
    const charge = await this.birthCharge({body: suffix, placement, source: {ref: source.ref, edits}, retiring: null});
    return charge === null ? null : charge + 2 * growth;
  }
  replaceWithNoteCharge(args: {placement: OutlinePlacement; retiring: LinkState}): Promise<number | null> {
    return this.birthCharge({body: emptyBody(), placement: args.placement, source: null, retiring: args.retiring});
  }
  private async birthCharge(args: {body: NoteBody; placement: OutlinePlacement; source: {ref: string; edits: Intent[][]} | null; retiring: LinkState | null}): Promise<number | null> {
    const {placement, source, retiring} = args, initializer = createNote(args.body), newborn = noteEncodingBound(args.body);
    const store = await this.runtime.store, replica = await store.readReplica(), ref = `note_block:${crypto.randomUUID()}`, position = await this.placement(placement);
    const id = await this.identity(placement.parent_ref, ref);
    const positions = await preparePositions(this.runtime, placement.parent_ref, [{link_id: id, ...position}]);
    if (positions.kind === "refusal") return null;
    const link = await prepareLink(this.runtime, {source_ref: placement.parent_ref, target_ref: ref, source_label: null, target_label: null, ...position}, {value: positions.values.get(id)!, moves: [...positions.moves]});
    const credit = this.origin.credit(MAX_PAGE_WORK_AT_MS);
    const states = await store.readStates({refs: [...new Set([...(source ? [source.ref] : []), ...(credit ? [credit.ref] : [])])], link_ids: [...link.intents.flatMap(intent => "link_id" in intent ? [intent.link_id] : []), ...(retiring ? [retiring.link_id] : [])], anchor_ids: [], source_refs: []});
    const step = reversibleStep(replica.replica_id, credit);
    const edits = source?.edits ?? [[], [], []];
    try {
      const forward = step(forwardSeq, [{kind: "create_note", ref, body_update: initializer}, ...edits[0]!, ...link.intents,
        ...(retiring ? [{kind: "unlink" as const, link_id: retiring.link_id, observed_add: retiring.add_vv}] : [])], states);
      if (new TextEncoder().encode(JSON.stringify(forward.change)).byteLength + Math.ceil(newborn * 4 / 3) - initializer.length > MAX_COMMAND_BYTES) return null;
      const undo = step(undoSeq, [...edits[1]!, {kind: "delete_resource", ref, observed_touch: {[replica.replica_id]: forwardSeq}},
        {kind: "unlink", link_id: link.link_id, observed_add: {[replica.replica_id]: forwardSeq}},
        ...(retiring ? [{kind: "restore_link" as const, link_id: retiring.link_id}] : [])], forward.states);
      step(redoSeq, [...edits[2]!, {kind: "restore_resource", ref}, {kind: "restore_link", link_id: link.link_id},
        ...(retiring ? [{kind: "unlink" as const, link_id: retiring.link_id, observed_add: {...retiring.add_vv, [replica.replica_id]: undoSeq}}] : [])], undo.states);
      return 3 * newborn;
    } catch (error) {if (error instanceof CommandTooLargeError) return null; throw error;}
  }
  replaceWithNote(args: {placement: OutlinePlacement; retiring: OccurrenceBookmark & {link: LinkState}; change: OutlineBirthChange}, credit: PageCredit): AdmittedNote {
    return this.birth({...args, body: emptyBody(), source: null}, credit);
  }
  private birth(args: {placement: OutlinePlacement; body: NoteBody; change: OutlineBirthChange; first?: true; source: {document: WritingDocument; update: Uint8Array | null} | null; retiring: (OccurrenceBookmark & {link: LinkState}) | null}, credit: PageCredit): AdmittedNote {
    const {placement, body, change, source, retiring} = args;
    this.boundary();
    const group = this.reserve({before: change.before, after: null, placements_before: change.placements_before}), origin = Symbol("outline birth");
    const manager = source ? new Y.UndoManager(scope(source.document), {trackedOrigins: new Set([origin]), captureTimeout: 0}) : null;
    group.cleanup = () => {manager?.clear(); manager?.destroy();};
    this.hold(group, [placement.parent, source?.document ?? null]);
    if (retiring) {group.removed = [retiring]; group.coverage.links.set(retiring.link.link_id, {...retiring.link.add_vv});}
    let relationship = "";
    const eligible = this.groups();
    const admitted = this.runtime.admitWriting({credit, existing: this.participants(group.documents, origin), notes: [{body, origin}],
      mutate: () => {if (source?.update) Y.applyUpdate(source.document.doc, source.update, origin);},
      prepare: async refs => {
        const settled = await resolved;
        const at = settled?.placement ?? placement;
        if (settled) {
          this.hold(group, [at.parent]);
          if (!group.refs.includes(at.parent_ref)) group.refs.push(at.parent_ref);
          group.placements_after = this.relationship(settled.placements_after, link);
          group.added = group.placements_after;
        }
        const first = args.first ? this.runtime.firstNoteLink(at.parent_ref, refs[0]!) : null;
        const prepared = first ? {link_id: first.link_id, intents: [first]} : await prepareLink(this.runtime,
          {source_ref: at.parent_ref, target_ref: refs[0]!, source_label: null, target_label: null, ...await this.placement(at)});
        relationship = prepared.link_id; group.coverage.links.set(relationship, {});
        return [...prepared.intents, ...(retiring ? [{kind: "unlink" as const, link_id: retiring.link.link_id, observed_add: {...retiring.link.add_vv}}] : [])];
      }});
    const document = admitted.created[0]!;
    this.hold(group, [document]); group.coverage.resources.set(document.ref, {});
    group.after = change.after(document); group.placements_after = change.placements_after?.(document) ?? [];
    group.apply = (redo, lower) => {
      const eligible = this.groups();
      const inverse = this.runtime.admitWriting({credit: this.origin.credit(), existing: this.participants(group.documents, manager ?? origin), notes: [],
        mutate: () => {if (redo) manager?.redo(); else manager?.undo();},
        prepare: async () => {
          await lower;
          const intents: Intent[] = redo ? [{kind: "restore_resource", ref: document.ref}, {kind: "restore_link", link_id: relationship}]
            : [{kind: "delete_resource", ref: document.ref, observed_touch: {...group.coverage.resources.get(document.ref)!}},
              {kind: "unlink", link_id: relationship, observed_add: {...group.coverage.links.get(relationship)!}}];
          if (retiring) intents.push(redo ? {kind: "unlink", link_id: retiring.link.link_id, observed_add: {...group.coverage.links.get(retiring.link.link_id)!}} : {kind: "restore_link", link_id: retiring.link.link_id});
          return intents;
        }});
      return {result: inverse.result, committed: this.track(group, inverse.result, eligible)};
    };
    const completion = this.track(group, admitted.result, eligible), link = this.createdLink(completion, () => relationship);
    group.placements_after = this.relationship(group.placements_after, link);
    group.added = group.placements_after;
    const resolved = change.resolvePlacement?.(document);
    void resolved?.catch(() => {});
    return {document, result: admitted.result, committed: completion, link};
  }
  /** A descendant split uses the same exact birth and inverse admission as a paste. */
  splitOccurrence(args: {source: WritingDocument; displayed: DisplayedSplit; placement(): Promise<OutlinePlacement | null>;
    change: OutlineBirthsChange; current(): boolean; refused(reason: string): void}, credit: PageCredit): Promise<AdmittedNotes | null> {
    const {suffix, update} = splitDisplayed(args.displayed);
    return this.createMany({births: async () => {
      const placement = await args.placement();
      return placement ? [{body: suffix, parent: placement.parent_ref, after: placement.after_ref, before: placement.before_ref}] : [];
    }, parents: [], edit: {document: args.source, kind: "split", update}, change: args.change,
      current: args.current, refused: args.refused}, credit);
  }
  /** Several births and their displayed source edit share one admission. The
   * inverse unlinks each link this command added, puts a revived
   * link back where it stood, and deletes each newborn as a single birth's does. */
  async createMany(args: {births: readonly Birth[] | ((store: AuthoredStore) => Promise<readonly Birth[]>); parents: readonly (WritingDocument | null)[];
    edit?: {document: WritingDocument; kind: "paste" | "split"; update: Uint8Array | null}; change: OutlineBirthsChange;
    current(): boolean; refused(reason: string): void}, credit = this.origin.credit()): Promise<AdmittedNotes | null> {
    const edit = args.edit, action = edit?.kind ?? "paste", origin = Symbol(action);
    const parents = [...new Set([...args.parents, edit?.document ?? null].filter((doc): doc is WritingDocument => doc !== null))];
    const preludes = parents.flatMap(doc => doc.prelude);
    const captured = edit ? encodeBytes(Y.encodeStateAsUpdate(edit.document.doc)) : null;
    const applyEdit = (doc: Y.Doc) => {if (edit?.update) Y.applyUpdate(doc, edit.update, origin);};
    const refuse = (reason: string): null => {if (!this.closed) args.refused(reason); return null;};
    const capacity = `this ${action} exceeds the local writing limit`;
    const changed = `the outline changed; ${action} again`;
    const reservation = this.reserveChecked({before: args.change.before, after: null, placements_before: args.change.placements_before});
    const {group, eligible} = reservation;
    return this.runtime.admitCheckedWriting(credit, async (store, admit) => {
      // justify-retry-schedule: each graph read holds the local writer queue. Yield after three superseded observations.
      for (let observation = 0; observation < 3 && !this.closed; observation++) {
        if (group.released || !args.current()) return refuse(changed);
        const replica = await store.readReplica();
        const births = typeof args.births === "function" ? await args.births(store) : args.births;
        if (!births.length) return null;
        // An initializer alone may exceed the budget, before link and credit costs.
        const initializers: Extract<Intent, {kind: "create_note"}>[] = [];
        let initializerBytes = 0;
        const refs: string[] = [];
        for (const birth of births) {
          if (!("body" in birth)) {refs.push(birth.ref); continue;}
          const initializer = createNoteIntent(`note_block:${crypto.randomUUID()}`, birth.body);
          initializerBytes += initializer.body_update.length;
          if (initializerBytes > MAX_COMMAND_BYTES) return refuse(capacity);
          initializers.push(initializer); refs.push(initializer.ref);
        }
        const named = (anchor: string | number) => typeof anchor === "number" ? refs[anchor]! : anchor;
        const insertions = new Map<string, {link_id: string; after: string | null; before: string | null}[]>();
        const links: {link_id: string; endpoint_a: string; endpoint_b: string}[] = [];
        for (const [index, birth] of births.entries()) {
          const ref = refs[index]!, parent_ref = named(birth.parent), id = await this.identity(parent_ref, ref);
          const anchor = async (value: string | number | null) => value === null ? null : this.identity(parent_ref, named(value));
          for (const [endpoint, insertion] of [[parent_ref, {link_id: id, after: await anchor(birth.after), before: await anchor(birth.before)}], [ref, {link_id: id, after: null, before: null}]] as const)
            insertions.set(endpoint, [...insertions.get(endpoint) ?? [], insertion]);
          const [a, b] = parent_ref < ref ? [parent_ref, ref] : [ref, parent_ref];
          links.push({link_id: id, endpoint_a: a, endpoint_b: b});
        }
        const graph: GraphIntent[] = [], positions = new Map<string, ReadonlyMap<string, string>>();
        for (const [endpoint, items] of insertions) {
          const prepared = await preparePositions(this.runtime, endpoint, items);
          if (prepared.kind === "refusal") return refuse(prepared.reason === "capacity" ? capacity : "the selected insertion position is no longer available");
          positions.set(endpoint, prepared.values); graph.push(...prepared.moves);
        }
        for (const link of links) graph.push({kind: "add_link", ...link, position_a: positions.get(link.endpoint_a)!.get(link.link_id)!, position_b: positions.get(link.endpoint_b)!.get(link.link_id)!});
        const ids = links.map(link => link.link_id);
        const selection = {refs: [...new Set([...parents.map(doc => doc.ref), ...initializers.map(note => note.ref), ...insertions.keys(), ...(credit ? [credit.ref] : [])])],
          link_ids: [...new Set(graph.flatMap(intent => "link_id" in intent ? [intent.link_id] : []))], anchor_ids: [], source_refs: []};
        const snapshot = await store.readSnapshot(selection);
        if (this.closed) return null;
        if (group.released || !args.current() || canonicalSerialization(preludes) !== canonicalSerialization(parents.flatMap(doc => doc.prelude)) ||
          (edit && encodeBytes(Y.encodeStateAsUpdate(edit.document.doc)) !== captured))
          return refuse(changed);
        // Sync can advance the account revision while the local command owns its turn.
        // Read the graph again before sealing any writing against the new snapshot.
        if (replica.store_revision !== snapshot.replica.store_revision) continue;
        const pasted = new Set(ids);
        const prior = new Map(snapshot.states.links.filter(link => pasted.has(link.link_id)).map(link => [link.link_id, link]));
        if ([...prior.values()].some(link => isVisible(link.add_vv, link.remove_vv))) return refuse(changed);
        const inverseGraph = (redo: boolean, coverage: Coverage, written: ReadonlyMap<string, LinkState>, live: readonly LinkState[]) => births.flatMap((birth, index): GraphIntent[] => {
          const ref = refs[index]!, id = ids[index]!, observed = coverage.links.get(id);
          if (!observed) return [];
          const link: GraphIntent = redo ? {kind: "restore_link", link_id: id} : {kind: "unlink", link_id: id, observed_add: {...observed}};
          if ("body" in birth) return [redo ? {kind: "restore_resource", ref} : {kind: "delete_resource", ref, observed_touch: {...coverage.resources.get(ref)!}}, link];
          const before = prior.get(id), after = written.get(id), now = live.find(state => state.link_id === id);
          return [link, ...before && after && now ? [before.endpoint_a, before.endpoint_b].flatMap((endpoint): GraphIntent[] => {
            const from = positionAt(redo ? before : after, endpoint), to = positionAt(redo ? after : before, endpoint), stamped = positionAt(now, endpoint);
            return from && to && stamped && stamped.value === from.value ? [{kind: "restore_position", link_id: id, endpoint_ref: endpoint, expected: stamped.stamp, position: to.value}] : [];
          }) : []];
        });
        const text = edit && captured !== null ? reversibleBody(edit.document, captured, origin, applyEdit) : [[], [], []];
        const step = reversibleStep(replica.replica_id, credit);
        try {
          const forward = step(forwardSeq, [...preludes, ...initializers, ...text[0]!, ...graph], snapshot.states);
          const added = new Map(forward.change.links.filter(link => Object.keys(link.add_vv).length > 0).map(link => [link.link_id, link]));
          const dot = {[replica.replica_id]: forward.change.command_seq};
          const coverage = {links: new Map([...added.keys()].map(id => [id, dot])), resources: new Map(initializers.map(note => [note.ref, dot]))};
          const undo = step(undoSeq, [...text[1]!, ...inverseGraph(false, coverage, added, forward.states.links)], forward.states);
          step(redoSeq, [...text[2]!, ...inverseGraph(true, coverage, added, undo.states.links)], undo.states);
        } catch (error) {if (error instanceof CommandTooLargeError) return refuse(capacity); throw error;}
        const manager = edit ? new Y.UndoManager(scope(edit.document), {trackedOrigins: new Set([origin]), captureTimeout: 0}) : null;
        group.cleanup = () => {manager?.clear(); manager?.destroy();};
        this.hold(group, parents);
        for (const id of ids) group.coverage.links.set(id, {});
        const written = new Map<string, LinkState>();
        const admitted = admit({existing: this.participants(group.documents, origin), notes: initializers.map(initializer => ({initializer, origin})),
          mutate: () => {if (edit) applyEdit(edit.document.doc);}, prepare: async () => graph}, {...snapshot, selection});
        const documents = admitted.created;
        this.hold(group, documents);
        for (const document of documents) group.coverage.resources.set(document.ref, {});
        group.apply = (redo, lower) => {
          const eligible = this.groups();
          const inverse = this.runtime.admitWriting({credit: this.origin.credit(), existing: this.participants(group.documents, manager ?? origin), notes: [],
            mutate: () => {if (redo) manager?.redo(); else manager?.undo();},
            prepare: async () => {
              await lower;
              const live = prior.size ? (await store.readStates({refs: [], link_ids: ids, anchor_ids: [], source_refs: []})).links : [];
              return inverseGraph(redo, group.coverage, written, live);
            }});
          return {result: inverse.result, committed: this.track(group, inverse.result, eligible)};
        };
        const committed = this.track(group, admitted.result, eligible, receipt => {
          for (const id of ids) {
            const patch = receipt.change.links.find(link => link.link_id === id && Object.keys(link.add_vv).length > 0);
            if (patch) written.set(id, patch); else group.coverage.links.delete(id);
          }
        });
        const relationships = ids.map(id => this.createdLink(committed, () => id));
        group.after = args.change.after(documents); group.placements_after = args.change.placements_after?.(documents, relationships) ?? [];
        group.added = group.placements_after;
        reservation.finish(true);
        return {documents, result: admitted.result, committed, links: relationships};
      }
      return refuse(changed);
    }).finally(() => reservation.finish(false));
  }
  join(args: {source: WritingDocument; destination: WritingDocument; displayed: {source: DisplayedWriting; destination: DisplayedWriting}; sourceOccurrence: OccurrenceBookmark; change: OutlineChange; current(revision: string): boolean; refused(reason: string): void}): Promise<AdmittedJoin | null> {
    const {source: sourceDocument, destination: destinationDocument, change, sourceOccurrence} = args;
    const credit = this.origin.credit(), origin = Symbol("outline join");
    if (sourceDocument === destinationDocument) throw new Error("a note cannot be joined to itself");
    const destination = hydrateNote(args.displayed.destination.body_state), source = hydrateNote(args.displayed.source.body_state);
    let update: Uint8Array, seam: Y.RelativePosition;
    try {
      const inline = bodyInline(destination), index = inline.length, content = sliceInline(source, 0, bodyInline(source).length);
      const vector = Y.encodeStateVector(destination);
      applyBodyEdits(destination, [{kind: "replace", from: index, to: index, content}]);
      // The first copied item's identity survives an unseen destination insertion
      // before the seam. An empty source instead anchors the observed left item.
      seam = Y.createRelativePositionFromTypeIndex(inline, index, content.length ? 0 : -1);
      update = Y.encodeStateAsUpdate(destination, vector);
    } finally {destination.destroy(); source.destroy();}
    const selection = (document: WritingDocument): FocusSelection => {
      const at = Y.createAbsolutePositionFromRelativePosition(seam, document.doc);
      const index = at?.index ?? bodyInline(document.doc).length;
      return {anchor: index + 1, head: index + 1};
    };
    const proof = Promise.all([args.displayed.source.observed, args.displayed.destination.observed,
      Promise.all([sourceOccurrence.link, ...(change.placements_before ?? []).map(row => row.link)])] as const);
    void proof.catch(() => {});
    const reservation = this.reserveChecked({...change, after: change.after?.kind === "text" ? {...change.after, resolve: selection} : change.after});
    const {group, eligible} = reservation;
    return this.runtime.admitCheckedWriting(credit, async (store, admit) => {
      const [observed_touch, , links] = await proof;
      const selected = {refs: [...new Set([sourceDocument.ref, destinationDocument.ref, ...(credit ? [credit.ref] : [])])],
        link_ids: links.flatMap(link => link ? [link.link_id] : []), anchor_ids: [], source_refs: []};
      const snapshot = await store.readSnapshot(selected);
      if (this.closed) return null;
      const refuse = (reason: string): null => {args.refused(reason); return null;};
      if (group.released || !args.current(snapshot.replica.store_revision) || [sourceDocument.ref, destinationDocument.ref].some(ref => {
        const row = snapshot.states.resources.find(resource => resource.ref === ref);
        return !row || !isVisible(row.touch_vv, row.delete_vv);
      }) || selected.link_ids.some(id => !snapshot.states.links.some(link => link.link_id === id && isVisible(link.add_vv, link.remove_vv)))) return refuse("the outline changed; join again");
      const remove: GraphIntent = {kind: "delete_joined_note", ref: sourceDocument.ref, destination_ref: destinationDocument.ref, observed_touch};
      const text = reversibleBody(destinationDocument, encodeBytes(Y.encodeStateAsUpdate(destinationDocument.doc)), origin, doc => Y.applyUpdate(doc, update, origin));
      const step = reversibleStep(snapshot.replica.replica_id, credit);
      try {
        const forward = step(forwardSeq, [...text[0]!, remove], snapshot.states);
        const undo = step(undoSeq, [...text[1]!, {kind: "restore_resource", ref: sourceDocument.ref}], forward.states);
        step(redoSeq, [...text[2]!, {...remove, observed_touch: {...observed_touch, [snapshot.replica.replica_id]: undoSeq}}], undo.states);
      } catch (error) {
        if (error instanceof CommandTooLargeError) return refuse("this join exceeds the local writing limit");
        if (error instanceof WorkJoinError) return refuse("this note has work records. remove its outline link instead.");
        throw error;
      }
      group.removed = [sourceOccurrence];
      const manager = new Y.UndoManager(scope(destinationDocument), {trackedOrigins: new Set([origin]), captureTimeout: 0});
      group.cleanup = () => {manager.clear(); manager.destroy();}; this.hold(group, [sourceDocument, destinationDocument]);
      const recover = (result: Promise<LocalCommit>, basis: Uint8Array, owner: FocusOwner | null, mayFocus: () => boolean): Promise<LocalCommit> => result.catch(error => {
        if (!(error instanceof WorkJoinError)) throw error;
        this.failure(error);
        const rollback = this.runtime.admitWriting({credit: null, existing: [{document: destinationDocument, origin: manager, state_vector: basis}], notes: [],
          mutate: () => {manager.undo();}, prepare: async () => []});
        const committed = this.settle(rollback.result);
        // Restore only the consumed occurrence. Later destination placement and
        // typing are independent of this refused join.
        const acknowledge = owner?.prepare?.([], mayFocus, {show: [sourceOccurrence], hide: []});
        acknowledge?.(committed);
        owner?.publish(group.documents, change.before, group.after, mayFocus, committed, "undo");
        this.release(group);
        return committed;
      });
      const owner = this.focus, mayFocus = owner?.lease() ?? (() => false), basis = Y.encodeStateVector(destinationDocument.doc);
      group.suspended++; group.coverage.resources.set(sourceDocument.ref, observed_touch);
      const admitted = admit({existing: this.participants(group.documents, origin), notes: [],
        mutate: () => {Y.applyUpdate(destinationDocument.doc, update, origin);}, prepare: async () => [remove]}, {...snapshot, selection: selected});
      group.apply = (redo, lower) => {
        const eligible = this.groups(), owner = this.focus, mayFocus = owner?.lease() ?? (() => false), basis = Y.encodeStateVector(destinationDocument.doc);
        group.suspended++;
        const inverse = this.runtime.admitWriting({credit: this.origin.credit(), existing: this.participants(group.documents, manager), notes: [],
          mutate: () => {if (redo) manager.redo(); else manager.undo();},
          prepare: async () => {await lower; return [redo
            ? {kind: "delete_joined_note", ref: sourceDocument.ref, destination_ref: destinationDocument.ref, observed_touch: {...group.coverage.resources.get(sourceDocument.ref)!}}
            : {kind: "restore_resource", ref: sourceDocument.ref}];}});
        const result = recover(inverse.result, basis, owner, mayFocus);
        return {result, committed: this.track(group, result, eligible, () => {group.suspended--;})};
      };
      const result = recover(admitted.result, basis, owner, mayFocus);
      const committed = this.track(group, result, eligible, () => {group.suspended--;});
      reservation.finish(true);
      return {result, committed, selection};
    }).finally(() => reservation.finish(false));
  }
  range(args: {
    plan: RangePlan; documents: readonly WritingDocument[]; snapshot: RangeSnapshot; metadata(): unknown; canRetain(): boolean;
    prepare(readLinks: (link_ids: readonly string[]) => Promise<readonly LinkState[]>): Promise<{kind: "plan"; plan: RangePlan; snapshot: RangeSnapshot; occurrences: readonly OccurrenceBookmark[]} | {kind: "refusal"; reason: RangeReason}>;
    active(): boolean;
    publication: RangePublication; reserve(action: "undo" | "redo"): RangePublication;
    refused(reason: RangeReason): void;
  }, credit: PageCredit): void {
    this.boundary();
    const redo = this.future.filter(group => !group.released);
    for (const group of redo) group.suspended++;
    const group = this.reserve({before: args.plan.selection_before, after: args.plan.selection_after}, true);
    this.hold(group, args.documents);
    let refused = false, accepted = false;
    let plan = args.plan, sourceSnapshot = args.snapshot;
    const physical = new Map<string, PhysicalLink>();
    const byOccurrence = new Map<string, LinkState>();
    const previous = new Map<string, {link: LinkState; endpoint: string}>();
    group.metadata = () => ({snapshot: args.snapshot, source_snapshot: sourceSnapshot === args.snapshot ? null : sourceSnapshot, pending: args.metadata(), plan, physical: [...physical], occurrences: [...byOccurrence], previous: [...previous]});
    const releaseRedo = (retire: boolean) => {for (const target of redo) {target.suspended--; if (retire) this.release(target);}};
    const track = (admission: ReturnType<WritingRuntime["admitGraph"]>, eligible: readonly Group[]) => {
      const barrier = admission.committed.then(receipt => {
        if (!receipt) return null;
        this.cover(receipt, eligible);
        const settlement = {store_revision: receipt.store_revision, links: receipt.change.links};
        if (group.settled === barrier) group.receipt = settlement;
        return settlement;
      });
      group.settled = barrier;
      void barrier.catch(this.failure);
      void admission.result.catch(this.failure);
    };
    const relationship = (placement: Placement, committed: Promise<LocalGraphCommit>): Promise<LinkState> => {
      const observed = byOccurrence.get(placement.row_id)!, destination = physical.get(observed.link_id)?.destination;
      const basis = destination && ((placement.ref === destination.endpoint_a && placement.parent_ref === destination.endpoint_b) ||
        (placement.ref === destination.endpoint_b && placement.parent_ref === destination.endpoint_a)) ? destination : observed;
      const future = committed.then(receipt => {
        const positioned = receipt.states.links.find(link => link.link_id === basis.link_id)!;
        return advanceRelationship({...positioned, add_vv: basis.add_vv}, receipt);
      });
      void future.catch(() => {}); return future;
    };
    const install = (value: RangePlan, completion: Promise<LocalGraphCommit | null>, mayFocus: () => boolean, publication: RangePublication, states: MergeResult) => {
      const graph = completion.then(receipt => {if (!receipt) throw new Error("accepted range has no receipt"); return receipt;});
      const committed = graph.then(({states: _states, ...receipt}) => receipt);
      const restored = reconcileRange(value, sourceSnapshot, publication.snapshot, states, byOccurrence, physical);
      const links = new Map<string, Promise<LinkState>>();
      for (const placement of [...value.changes.flatMap(change => change.after ? [change.after] : []), ...restored.members])
        if (byOccurrence.has(placement.row_id)) links.set(placement.row_id, relationship(placement, graph));
      const confirmed = graph.then(receipt => reconcileRange(value, sourceSnapshot, publication.snapshot, receipt.states, byOccurrence, physical));
      publication.accepted(restored.plan, links, committed, mayFocus, restored.members, confirmed);
    };
    const replay = (redo: boolean, lower: Promise<Settlement | null>, mayFocus: () => boolean) => {
      const eligible = this.groups(), publication = args.reserve(redo ? "redo" : "undo");
      if (!args.canRetain()) {publication.refused(); args.refused("capacity"); return false;}
      let published = false;
      const admission = this.runtime.admitGraph<RangeReason>({credit: this.origin.credit(), active: () => !this.closed && !refused, retired: "retired", changed: "changed", capacity: null,
        prepare: async () => {
          const current = await lower;
          if (refused || !accepted || !current) return {kind: "refusal", reason: "retired"};
          const value: RangePlan = redo ? plan : {...plan,
            changes: plan.changes.map(change => ({...change, before: change.after ?? change.before, after: change.before})),
            selection_before: plan.selection_after, selection_after: plan.selection_before};
          const intents: GraphIntent[] = [];
          for (const item of physical.values()) {
            if (item.kind === "relink" || item.kind === "merge") intents.push(redo ? {kind: "unlink", link_id: item.source.link_id, observed_add: {...group.coverage.links.get(item.source.link_id)!}}
              : {kind: "restore_link", link_id: item.source.link_id});
            if ((item.kind === "relink" || item.kind === "mirror") && item.destination) intents.push(redo ? {kind: "restore_link", link_id: item.destination.link_id}
              : {kind: "unlink", link_id: item.destination.link_id, observed_add: {...group.coverage.links.get(item.destination.link_id)!}});
          }
          const first = await forward;
          const live = (await (await this.runtime.store).readStates({refs: [], link_ids: [...new Set([...previous.values()].map(item => item.link.link_id))], anchor_ids: [], source_refs: []})).links;
          for (const {link, endpoint} of previous.values()) {
            const settled = current.links.findLast(item => item.link_id === link.link_id && positionAt(item, endpoint) !== null);
            const desired = redo ? first.findLast(item => item.link_id === link.link_id && positionAt(item, endpoint) !== null) : link;
            const written = settled ? positionAt(settled, endpoint) : null, position = desired ? positionAt(desired, endpoint) : null;
            const now = live.find(item => item.link_id === link.link_id), stamped = now ? positionAt(now, endpoint) : null;
            // The guard names the link's live stamp: a later move of ours and its undo re-stamp the position, so the value
            // this group last wrote is the proof that its placement still stands. A foreign move changes the value; no-op.
            if (written && stamped && position && stamped.value === written.value)
              intents.push({kind: "restore_position", link_id: link.link_id, endpoint_ref: endpoint, expected: stamped.stamp, position: position.value});
          }
          return {kind: "ready", intents, preflight_revision: null, selection: {
            refs: [...new Set([...sourceSnapshot.rows, ...publication.snapshot.rows].flatMap(row => row.ref ? [row.ref] : []))],
            link_ids: [...new Set([...sourceSnapshot.rows, ...publication.snapshot.rows].flatMap(row => row.link_id ? [row.link_id] : []).concat(
              [...physical.values()].flatMap(item => [item.source.link_id, ...(item.destination ? [item.destination.link_id] : [])]), [...previous.values()].map(item => item.link.link_id)))],
          }, accepted: states => {published = true; install(value, admission.committed, mayFocus, publication, states);}};
        }});
      track(admission, eligible);
      void admission.result.then(result => {if (result.kind === "refusal") publication.refused();}).catch(() => {if (!published) publication.refused();});
      return true;
    };
    group.range = {replay};
    const mayFocus = this.focus?.lease() ?? (() => false), eligible = this.groups();
    const admission = this.runtime.admitGraph<RangeReason>({credit, active: () => !this.closed && args.active(), retired: "retired", changed: "changed", capacity: "capacity",
      prepare: async () => {
        const store = await this.runtime.store, replica = await store.readReplica();
        const prepared = await args.prepare(async link_ids => (await store.readStates({refs: [], link_ids: [...link_ids], anchor_ids: [], source_refs: []})).links);
        if (prepared.kind === "refusal") return prepared;
        plan = prepared.plan; sourceSnapshot = prepared.snapshot; group.before = plan.selection_before; group.after = plan.selection_after;
        const rows = new Map(prepared.occurrences.map(row => [row.row_id, row]));
        for (const id of inputRows(plan.selection_before)) {
          const link = await rows.get(id)?.link;
          if (link) byOccurrence.set(id, link);
        }
        const intents: GraphIntent[] = [], destinations = new Set<string>();
        for (const change of plan.changes) {
          const occurrence = rows.get(change.before.row_id), source = await occurrence?.link;
          if (!source || occurrence?.ref !== change.before.ref || (source.endpoint_a === change.before.ref ? source.endpoint_b : source.endpoint_a) !== change.before.parent_ref)
            return {kind: "refusal", reason: "changed"};
          const resourceRefs = [change.before.ref, change.before.parent_ref, ...(change.after ? [change.after.parent_ref] : [])];
          const current = await store.readStates({refs: resourceRefs, link_ids: [source.link_id], anchor_ids: [], source_refs: []});
          const live = current.links[0];
          if (!live || !isVisible(live.add_vv, live.remove_vv) || resourceRefs.some(ref => {
            if (!/^(note_block|page|highlight):/u.test(ref)) return false;
            const resource = current.resources.find(resource => resource.ref === ref);
            return !resource || !isVisible(resource.touch_vv, resource.delete_vv);
          })) return {kind: "refusal", reason: "changed"};
          byOccurrence.set(change.before.row_id, source);
          const existing = change.mirror ? undefined : physical.get(source.link_id);
          if (existing) {
            const anchorRef = (id: string | null | undefined) => id ? rows.get(id)?.ref : null;
            if ((existing.after !== null || change.after !== null) && (existing.before.ref !== change.before.ref || existing.before.parent_ref !== change.before.parent_ref ||
              existing.after?.parent_ref !== change.after?.parent_ref || anchorRef(existing.after?.after_id) !== anchorRef(change.after?.after_id) ||
              anchorRef(existing.after?.before_id) !== anchorRef(change.after?.before_id))) return {kind: "refusal", reason: "shared_edge"};
            existing.source = {...existing.source, add_vv: mergeVector(existing.source.add_vv, source.add_vv)};
            group.coverage.links.set(source.link_id, existing.source.add_vv);
            continue;
          }
          if (!change.after) {
            physical.set(source.link_id, {kind: "relink", before: change.before, after: null, source, destination: null});
            group.coverage.links.set(source.link_id, source.add_vv);
            continue;
          }
          const id = await this.identity(change.after.parent_ref, change.after.ref);
          if (destinations.has(id)) return {kind: "refusal", reason: "collision"};
          destinations.add(id);
          const [a, b] = change.after.parent_ref < change.after.ref ? [change.after.parent_ref, change.after.ref] : [change.after.ref, change.after.parent_ref];
          const target = (await store.readStates({refs: [], link_ids: [id], anchor_ids: [], source_refs: []})).links[0];
          const linked = target !== undefined && isVisible(target.add_vv, target.remove_vv);
          // Reviving a removed pair writes both endpoint positions; undo must restore them before an older removal is undone.
          if (target && !linked) for (const endpoint of [target.endpoint_a, target.endpoint_b])
            if (positionAt(target, endpoint)) previous.set(endpoint + "/" + id, {link: target, endpoint});
          const fresh = {link_id: id, endpoint_a: a, endpoint_b: b, add_vv: {}, remove_vv: {}, position_a: null, position_b: null};
          // Same pair, same link: the destination's existing visible link is repositioned, never re-added.
          if (change.mirror) {
            if (linked) return {kind: "refusal", reason: "collision"};
            physical.set(id, {kind: "mirror", before: change.before, after: change.after, source, destination: fresh});
            group.coverage.links.set(id, {});
          } else if (id === source.link_id) {
            physical.set(id, {kind: "move", before: change.before, after: change.after, source, destination: null});
            previous.set(change.after.parent_ref + "/" + id, {link: live, endpoint: change.after.parent_ref});
          } else if (linked) {
            physical.set(source.link_id, {kind: "merge", before: change.before, after: change.after, source, destination: target});
            group.coverage.links.set(source.link_id, source.add_vv);
            previous.set(change.after.parent_ref + "/" + id, {link: target, endpoint: change.after.parent_ref});
          } else {
            physical.set(source.link_id, {kind: "relink", before: change.before, after: change.after, source, destination: fresh});
            group.coverage.links.set(source.link_id, source.add_vv);
            group.coverage.links.set(id, {});
          }
        }
        const endpointInsertions = new Map<string, {link_id: string; after: string | null; before: string | null}[]>();
        const addInsertion = (endpoint: string, insertion: {link_id: string; after: string | null; before: string | null}) => {
          const items = endpointInsertions.get(endpoint) ?? []; items.push(insertion); endpointInsertions.set(endpoint, items);
        };
        // The link that takes the destination position; a planned anchor resolves to its own placed link.
        const placed = (item: PhysicalLink) => item.destination ?? item.source;
        for (const item of physical.values()) if (item.after) {
          const anchor = async (id: string | null): Promise<string | null> => {
            if (id === null) return null;
            const planned = [...physical.values()].find(planned => planned.after?.row_id === id && planned.after.parent_ref === item.after!.parent_ref);
            if (planned) return placed(planned).link_id;
            const row = rows.get(id); return row ? this.identity(item.after!.parent_ref, row.ref) : null;
          };
          const link = placed(item), after = await anchor(item.after.after_id), before = await anchor(item.after.before_id);
          // A merge anchored on the existing link's own occurrence keeps that occurrence where it is: the source unlinks, nothing moves.
          if (item.kind === "merge" && (after === link.link_id || before === link.link_id)) {item.stays = true; previous.delete(item.after.parent_ref + "/" + link.link_id); continue;}
          addInsertion(item.after.parent_ref, {link_id: link.link_id, after, before});
          if (item.kind === "relink" || item.kind === "mirror") addInsertion(item.after.ref, {link_id: link.link_id, after: null, before: null});
        }
        const positions = new Map<string, ReadonlyMap<string, string>>();
        for (const [endpoint, insertions] of endpointInsertions) {
          const prepared = await preparePositions(this.runtime, endpoint, insertions);
          if (prepared.kind === "refusal") return {kind: "refusal", reason: prepared.reason === "capacity" ? "capacity" : "changed"};
          positions.set(endpoint, prepared.values); intents.push(...prepared.moves);
          for (const move of prepared.moves) if (move.kind === "move_link") {
            const link = prepared.previous.find(link => link.link_id === move.link_id)!;
            previous.set(endpoint + "/" + link.link_id, {link, endpoint});
          }
        }
        for (const item of physical.values()) {
          const link = placed(item);
          if (item.kind === "relink" || item.kind === "merge") intents.push({kind: "unlink", link_id: item.source.link_id, observed_add: item.source.add_vv});
          if ((item.kind === "relink" || item.kind === "mirror") && item.destination)
            intents.push({kind: "add_link", link_id: link.link_id, endpoint_a: link.endpoint_a, endpoint_b: link.endpoint_b,
              position_a: positions.get(link.endpoint_a)!.get(link.link_id)!, position_b: positions.get(link.endpoint_b)!.get(link.link_id)!});
          if ((item.kind === "move" || item.kind === "merge") && !item.stays)
            intents.push({kind: "move_link", link_id: link.link_id, endpoint_ref: item.after!.parent_ref, position: positions.get(item.after!.parent_ref)!.get(link.link_id)!});
        }
        // A history group is admitted only when both replay directions fit,
        // including the one lane owned receipts can extend and longer old keys.
        const maximum = "9223372036854775807";
        const forwardContext = {replica_id: replica.replica_id, command_seq: "9223372036854775805", lamport: "9223372036854775805"};
        const backwardContext = {replica_id: replica.replica_id, command_seq: "9223372036854775806", lamport: "9223372036854775806"};
        const replayContext = {replica_id: replica.replica_id, command_seq: maximum, lamport: maximum};
        const membership = (observed: Vector, sequence: string): Vector => ({...observed, [replica.replica_id]: sequence});
        const credit = this.origin.credit(MAX_PAGE_WORK_AT_MS);
        const witnessStates = await store.readStates({refs: credit ? [credit.ref] : [], link_ids: [...new Set([...physical.values()].flatMap(item => [item.source.link_id,
          ...(item.destination ? [item.destination.link_id] : [])]).concat([...previous.values()].map(item => item.link.link_id)))], anchor_ids: [], source_refs: []});
        // Witness-only stamps force every positional guard to emit its full
        // payload, even when an independent live stamp would suppress replay.
        const baseline = {lamport: "9223372036854775804", replica_id: replica.replica_id};
        witnessStates.links = witnessStates.links.map(link => ({...link,
          position_a: link.position_a ? {...link.position_a, stamp: baseline} : null,
          position_b: link.position_b ? {...link.position_b, stamp: baseline} : null}));
        const forward = lowerGraph(forwardContext, intents.map(intent => intent.kind === "unlink" ? {...intent, observed_add: membership(intent.observed_add, forwardContext.command_seq)} : intent), witnessStates, credit);
        if (!forward) return {kind: "refusal", reason: "capacity"};
        const inverse: GraphIntent[] = [], replay: GraphIntent[] = [];
        for (const item of physical.values()) {
          if (item.kind === "relink" || item.kind === "merge") {
            inverse.push({kind: "restore_link", link_id: item.source.link_id});
            replay.push({kind: "unlink", link_id: item.source.link_id, observed_add: membership(item.source.add_vv, maximum)});
          }
          if ((item.kind === "relink" || item.kind === "mirror") && item.destination) {
            inverse.push({kind: "unlink", link_id: item.destination.link_id, observed_add: {[replica.replica_id]: backwardContext.command_seq}});
            replay.push({kind: "restore_link", link_id: item.destination.link_id});
          }
        }
        for (const {link, endpoint} of previous.values()) {
          const position = positionAt(link, endpoint)!, desired = positionAt(forward.states.links.find(item => item.link_id === link.link_id)!, endpoint)!;
          inverse.push({kind: "restore_position", link_id: link.link_id, endpoint_ref: endpoint, expected: desired.stamp, position: position.value});
          replay.push({kind: "restore_position", link_id: link.link_id, endpoint_ref: endpoint, expected: {lamport: backwardContext.lamport, replica_id: replica.replica_id}, position: desired.value});
        }
        const backward = lowerGraph(backwardContext, inverse, forward.states, credit);
        if (!backward || !lowerGraph(replayContext, replay, backward.states, credit)) return {kind: "refusal", reason: "capacity"};
        group.placements_before = [...physical.values()].map(item => ({row_id: item.before.row_id, ref: item.before.ref, placement: item.before, link: item.source}));
        group.placements_after = [...physical.values()].flatMap(item => item.after ? [{row_id: item.after.row_id, ref: item.after.ref,
          placement: item.kind === "mirror" ? item.before : item.after, link: item.kind === "move" || item.kind === "mirror" ? item.source : item.destination}] : []);
        group.refs = [...new Set([...group.refs, ...plan.changes.flatMap(change => [change.before.ref, change.before.parent_ref, ...(change.after ? [change.after.parent_ref] : [])])])];
        if (!args.canRetain())
          return {kind: "refusal", reason: "capacity"};
        if ((await store.readReplica()).store_revision !== replica.store_revision) return {kind: "refusal", reason: "changed"};
        return {kind: "ready", intents, preflight_revision: replica.store_revision, selection: {refs: [...rows.values()].map(row => row.ref),
          link_ids: [...new Set([...rows.values()].flatMap(row => row.link && "link_id" in row.link ? [row.link.link_id] : []).concat([...physical.values()].flatMap(item => item.destination ? [item.destination.link_id] : [])))]}, accepted: states => {
          accepted = true; releaseRedo(true);
          install(plan, admission.committed, mayFocus, args.publication, states);
        }};
      }});
    const forward = admission.committed.then(receipt => receipt?.change.links ?? []);
    track(admission, eligible);
    void admission.result.then(result => {
      if (result.kind !== "refusal") return;
      refused = true; releaseRedo(false); this.release(group); args.publication.refused(); args.refused(result.reason);
    }).catch(() => {
      if (!accepted) {refused = true; releaseRedo(false); this.release(group); args.publication.refused();}
    });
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

/** Reconcile presentation from the already lowered canonical graph. Receipt
 * coverage still belongs to the frozen per-occurrence proofs above. */
function reconcileRange(plan: RangePlan, original: RangeSnapshot, displayed: RangeSnapshot, states: MergeResult,
  observed: ReadonlyMap<string, LinkState>, physical: ReadonlyMap<string, PhysicalLink>,
): RangeRestoration {
  const links = new Map(states.links.map(link => [link.link_id, link])), resources = new Map(states.projections.map(resource => [resource.ref, resource]));
  const rows = new Map(original.rows.map(row => [row.row_id, {...row}]));
  for (const row of displayed.rows) {
    const link = row.link_id ? links.get(row.link_id) : null;
    if (!rows.has(row.row_id) || !row.selectable || link && isVisible(link.add_vv, link.remove_vv)) rows.set(row.row_id, {...row});
  }
  const live = (ref: string | null) => ref === null || !/^(note_block|page|highlight):/u.test(ref) || resources.get(ref)?.visible === true;
  const merged = new Map<string, string | null>();
  for (const change of plan.changes) {
    const row = rows.get(change.before.row_id); if (!row) continue;
    // A mirror leaves its source occurrence where it is; the new link paints from its window.
    if (change.mirror) continue;
    if (!change.after) {
      const source = observed.get(row.row_id), link = source ? links.get(source.link_id) : null;
      if (!link || !isVisible(link.add_vv, link.remove_vv)) rows.delete(row.row_id);
      else rows.set(row.row_id, {...row, ref: change.before.ref, parent_id: change.before.parent_id,
        parent_ref: change.before.parent_ref, link_id: link.link_id});
      continue;
    }
    const source = observed.get(row.row_id)!, item = physical.get(source.link_id)!, destination = item.destination;
    const target = destination && (destination.endpoint_a === change.after.ref ? destination.endpoint_b : destination.endpoint_a) === change.after.parent_ref ? destination : source;
    // A merge hands the existing link to the placed row; its former row retires at rebuild and must not anchor anything.
    if (item.kind === "merge") {merged.set(row.row_id, null); for (const [id, other] of rows) if (id !== row.row_id && other.link_id === target.link_id) {rows.delete(id); merged.set(row.row_id, id);}}
    rows.set(row.row_id, {...row, ref: change.after.ref, parent_id: change.after.parent_id, parent_ref: change.after.parent_ref, link_id: target.link_id});
  }
  const visible = (id: string): boolean => {
    const visited = new Set<string>(); let row = rows.get(id);
    while (row) {
      if (visited.has(row.row_id) || !live(row.ref) || !live(row.parent_ref)) return false;
      visited.add(row.row_id);
      if (row.selectable) {const link = row.link_id ? links.get(row.link_id) : null; if (!link || !isVisible(link.add_vv, link.remove_vv)) return false;}
      if (row.parent_id === null) return true;
      row = rows.get(row.parent_id);
    }
    return false;
  };
  const placement = (row_id: string): Placement | null => {
    const row = rows.get(row_id);
    if (!row?.ref || !row.parent_id || !visible(row_id)) return null;
    const siblings = [...rows.values()].filter(peer => peer.parent_id === row.parent_id && peer.selectable && visible(peer.row_id));
    siblings.sort((a, b) => {
      const left = links.get(a.link_id!)!, right = links.get(b.link_id!)!, x = positionAt(left, row.parent_ref)!.value, y = positionAt(right, row.parent_ref)!.value;
      return x < y ? -1 : x > y ? 1 : left.link_id < right.link_id ? -1 : left.link_id > right.link_id ? 1 : 0;
    });
    const at = siblings.findIndex(peer => peer.row_id === row_id);
    return {row_id, ref: row.ref, parent_id: row.parent_id, parent_ref: row.parent_ref, after_id: siblings[at - 1]?.row_id ?? null, before_id: siblings[at + 1]?.row_id ?? null};
  };
  const changes = plan.changes.map(change => ({...change, after: placement(change.before.row_id), ...(merged.has(change.before.row_id) ? {merged: {former: merged.get(change.before.row_id)!}} : {})}));
  let selection_after = plan.selection_after;
  if (selection_after?.kind === "blocks") {
    const row_ids = selection_after.row_ids.filter(visible);
    selection_after = row_ids.length ? {...selection_after, row_ids, anchor_id: row_ids.includes(selection_after.anchor_id) ? selection_after.anchor_id : row_ids[0]!,
      head_id: row_ids.includes(selection_after.head_id) ? selection_after.head_id : row_ids[row_ids.length - 1]!} : null;
  } else if (selection_after && !visible(selection_after.row_id)) selection_after = null;
  const members = selection_after?.kind === "blocks" ? selection_after.row_ids.flatMap(id => {const row = placement(id); return row ? [row] : [];}) : [];
  return {plan: {...plan, changes, selection_after}, members};
}

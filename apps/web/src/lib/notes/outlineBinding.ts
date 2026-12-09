/** Field-local displayed Yjs baselines share one outline view. View wrappers
 * never enter authored documents. A blank slot binds its real initializer at
 * synchronous admission; a receipt never replaces ahead-of-receipt writing. */
import * as Y from "yjs";
import {TextSelection, type Transaction} from "prosemirror-state";
import type {EditorView} from "prosemirror-view";
import {bodyText, docFromBody, emptyBody, sameBody, type NoteBody} from "@nexus/authored/body";
import {bodyInline, decodeBytes, encodeBytes, readBody} from "@nexus/authored/documents";
import {advanceCoverage, mergeVector} from "@nexus/authored/merge";
import type {Vector} from "@nexus/authored/types";
import type {DisplayedWriting} from "./structure";
import {bodyEdits, type EditorBinding} from "./editorBinding";
import type {LocalCommit, WritingDocument} from "./runtime";
import type {DisplayedTextEdit} from "./textAdmission";
import {canonicalBody, fieldAt, fieldById, outlineEditedField, outlineEditorSchema, outlineTransactionSource, plainTitle, routeInlineTransaction, rowField, type OutlineField} from "./outlineEditorModel";

export interface OutlineBindingField {
  kind: "body" | "title";
  document: WritingDocument | null;
  origin: unknown;
  admitText(baseline: Y.Doc, edit: DisplayedTextEdit): void;
  checkFirstNote(body: NoteBody): void;
  body(): NoteBody;
  deferRefresh?(): boolean;
}
interface BoundField {
  row_id: string; captureBytes: number; retiring: boolean;
  field: OutlineBindingField;
  baseline: Y.Doc | null;
  /** A paired capture may still await a dot dominating unseen queued writing. */
  frontier: Promise<Vector>;
  safe: Vector;
  release(): void;
}
function fieldBytes(entry: BoundField): number {return entry.captureBytes + (entry.baseline ? Y.encodeStateAsUpdate(entry.baseline).byteLength : 0);}

/** Vectors cannot represent an unseen earlier write from the same replica.
 * A structural command may cover a newer dot only when its frozen displayed
 * state already includes the canonical state that dot could dominate. False
 * negatives retain the source; they never discard independent writing. */
export function snapshotIncludesDocument(body_state: string, document: Y.Doc): boolean {
  const clone = new Y.Doc();
  try {
    Y.applyUpdate(clone, decodeBytes(body_state));
    const before = Y.encodeStateAsUpdate(clone);
    Y.applyUpdate(clone, Y.encodeStateAsUpdate(document));
    const after = Y.encodeStateAsUpdate(clone);
    return before.length === after.length && before.every((byte, index) => byte === after[index]);
  } finally {clone.destroy();}
}

export class OutlineBinding implements EditorBinding {
  beforeLayout: () => () => void = () => () => {};
  private readonly fields = new Map<string, BoundField>();
  /** One update applies directly. Coalesced or held fields catch up from their own document. */
  private readonly dirty = new Map<string, Uint8Array | null>();
  private scheduled = false;
  private view: EditorView | null = null;
  private deferred: () => boolean = () => false;
  private updating = false;
  constructor(fields: ReadonlyMap<string, OutlineBindingField>) {this.update(fields);}
  private active(): OutlineField | null {return this.view ? fieldAt(this.view.state.doc, this.view.state.selection.head) : null;}
  private entry(row_id?: string): BoundField | null {return this.fields.get(row_id ?? this.active()?.row_id ?? "") ?? null;}
  get baseline(): Y.Doc | null {return this.entry()?.baseline ?? null;}
  document(row_id?: string): WritingDocument | null {return this.entry(row_id)?.field.document ?? null;}
  bodyState(row_id?: string): string | null {
    const baseline = this.entry(row_id)?.baseline;
    return baseline ? encodeBytes(Y.encodeStateAsUpdate(baseline)) : null;
  }
  /** A synchronous admission supplies the real initializer before another key
   * can depend on it. This changes the binding, never the native editor host. */
  prepare(row_id: string, field: OutlineBindingField): void {
    if (!field.document) throw new Error("prepared writing needs its canonical document");
    const previous = this.fields.get(row_id);
    if (previous?.field.document) {
      if (previous.field.document !== field.document || previous.field.kind !== field.kind) throw new Error("an occurrence cannot replace its canonical document or grammar");
      previous.field = field; previous.retiring = false; return;
    }
    const displayed = this.view && fieldById(this.view.state.doc, row_id);
    const body = field.kind === "body" ? readBody(field.document.doc) : bodyText(field.document.doc.getText("title").toString());
    if (displayed && !sameBody(this.body(row_id), body)) throw new Error("the initializer differs from its admitted field");
    previous?.release(); this.fields.set(row_id, this.bind(row_id, field));
  }
  /** Only a reconciled local semantic command may publish while its native
   * packet is open. The post-command baseline must include every Y dependency. */
  publish(documents: readonly WritingDocument[], committed: Promise<LocalCommit>): void {
    const wanted = new Set(documents);
    for (const entry of this.fields.values()) {
      const document = entry.field.document;
      if (!entry.baseline || !document || !wanted.has(document)) continue;
      Y.applyUpdate(entry.baseline, Y.encodeStateAsUpdate(document.doc));
      entry.frontier = Promise.all([entry.frontier, committed]).then(([covered, receipt]) => {
        const before = receipt.before.resources.find(state => state.ref === document.ref);
        const patch = receipt.change.resources.find(state => state.ref === document.ref);
        return advanceCoverage(covered, before ? {touch: before.touch_vv, removed: before.delete_vv} : null, patch?.touch_vv ?? {});
      });
      void entry.frontier.catch(() => {});
    }
  }
  /** Freeze displayed identities and their proof NOW. Waiting for local writes
   * extends only this occurrence's dots, never a later broad resource frontier.
   * The retained owner detaches this field before submitting continuation. */
  captureDisplayed(row_id: string): DisplayedWriting | null {
    const entry = this.fields.get(row_id), document = entry?.field.document;
    if (!entry?.baseline || !document) return null;
    const encoded = Y.encodeStateAsUpdate(entry.baseline), body_state = encodeBytes(encoded), safe = {...entry.safe};
    entry.captureBytes += encoded.byteLength;
    let observed = entry.frontier.then(candidate => snapshotIncludesDocument(body_state, document.doc) ? mergeVector(safe, candidate) : safe);
    void observed.catch(() => {});
    const release = document.retain();
    const stop = document.onCommitted((receipt, origin) => {
      if (origin !== entry.field.origin) return;
      observed = observed.then(covered => {
        if (!snapshotIncludesDocument(body_state, document.doc)) return covered;
        const prior = receipt.before.resources.find(resource => resource.ref === document.ref);
        for (const patch of receipt.change.resources) if (patch.ref === document.ref)
          covered = advanceCoverage(covered, prior ? {touch: prior.touch_vv, removed: prior.delete_vv} : null, patch.touch_vv);
        return covered;
      });
      void observed.catch(() => {});
    });
    // A receipt or store read can advance touch without changing a single Yjs
    // item. Acquire that paired frontier only when the frozen field includes it.
    const proof = this.captureDocument(entry).then(async current => {
      const covered = await observed;
      return snapshotIncludesDocument(body_state, document.doc) ? mergeVector(covered, current) : covered;
    }).then(covered => {
      entry.safe = mergeVector(entry.safe, covered); return covered;
    }).finally(() => {stop(); release(); this.releaseCapture(entry, encoded.byteLength);});
    void proof.catch(() => {});
    return {body_state, observed: proof};
  }
  /** Only chronology-owned occurrences consume the history allowance. New
   * presentation bindings also capture frontiers, without becoming undo work. */
  historyRetention(retained: ReadonlySet<string>): {documents: readonly WritingDocument[]; bytes: number} {
    const documents = new Set<WritingDocument>();
    let bytes = 0;
    for (const [id, entry] of this.fields) if (retained.has(id)) {
      bytes += fieldBytes(entry);
      if (entry.captureBytes > 0 && entry.field.document) documents.add(entry.field.document);
    }
    return {documents: [...documents], bytes};
  }
  /** Charge each proposed baseline and every unresolved capture. A new binding
   * also reserves its initial independently frozen capture. */
  encodedBytes(proposed?: ReadonlyMap<string, number>): number {
    let bytes = 0;
    for (const [id, entry] of this.fields) {
      if (!proposed || proposed.has(id) || entry.captureBytes > 0) bytes += fieldBytes(entry);
    }
    if (proposed) for (const [id, size] of proposed) if (!this.fields.get(id)?.baseline) bytes += 2 * size;
    return bytes;
  }
  capturedDocuments(): readonly WritingDocument[] {return [...new Set([...this.fields.values()].flatMap(entry => entry.captureBytes > 0 && entry.field.document ? [entry.field.document] : []))];}
  capturedRows(): readonly string[] {return [...this.fields.values()].filter(entry => entry.captureBytes > 0).map(entry => entry.row_id);}
  private releaseCapture(entry: BoundField, bytes: number): void {
    entry.captureBytes -= bytes;
    if (entry.retiring && entry.captureBytes === 0 && this.fields.get(entry.row_id) === entry) {
      entry.release(); this.fields.delete(entry.row_id);
    }
  }
  private captureDocument(entry: BoundField): Promise<Vector> {
    const document = entry.field.document!;
    const bytes = Y.encodeStateAsUpdate(document.doc).byteLength;
    entry.captureBytes += bytes;
    return document.capture().then(snapshot => snapshot.observed_touch).finally(() => this.releaseCapture(entry, bytes));
  }
  body(row_id?: string): NoteBody {
    const id = row_id ?? this.active()?.row_id, entry = this.entry(id);
    if (!entry) return emptyBody();
    if (entry.baseline) return entry.field.kind === "body" ? readBody(entry.baseline) : bodyText(entry.baseline.getText("title").toString());
    const displayed = id && this.view ? fieldById(this.view.state.doc, id) : null;
    return displayed ? displayed.kind === "body" ? canonicalBody(displayed) : bodyText(plainTitle(displayed)) : entry.field.body();
  }
  update(fields: ReadonlyMap<string, OutlineBindingField>, retained?: ReadonlySet<string>): void {
    for (const [id, entry] of this.fields) if (!fields.has(id) && !retained?.has(id)) {
      if (entry.captureBytes > 0) entry.retiring = true;
      else {entry.release(); this.fields.delete(id);}
    }
    for (const [id, field] of fields) {
      const previous = this.fields.get(id);
      if (previous && previous.field.document === field.document && previous.field.kind === field.kind) {previous.field = field; previous.retiring = false; continue;}
      // Prepared fields bind at synchronous admission. A plain update may only
      // introduce an already ready field or remove a settled occurrence.
      if (previous?.field.document === null && field.document !== null)
        throw new Error("a prepared field must bind at its admission");
      previous?.release();
      this.fields.set(id, this.bind(id, field));
    }
  }
  private bind(row_id: string, field: OutlineBindingField): BoundField {
    const document = field.document;
    if (!document) return {row_id, captureBytes: 0, retiring: false, field, baseline: null, frontier: Promise.resolve({}), safe: {}, release() {}};
    const baseline = new Y.Doc();
    // capture() freezes its state/frontier synchronously, then waits for writes
    // already admitted. No event can intervene between this clone and capture.
    Y.applyUpdate(baseline, Y.encodeStateAsUpdate(document.doc));
    const frontier = Promise.resolve({});
    // The runtime owns write failures. Preserve rejection for a later structural
    // capture without an unobserved admission/refresh promise rejection.
    void frontier.catch(() => {});
    const unpin = document.retain();
    const receive = (update: Uint8Array) => {
      this.dirty.set(row_id, this.dirty.has(row_id) ? null : update);
      if (this.scheduled) return;
      this.scheduled = true;
      queueMicrotask(() => {
        this.scheduled = false;
        this.refresh();
        // A long-lived composition or read only needs the invalidation bit.
        for (const id of this.dirty.keys()) this.dirty.set(id, null);
      });
    };
    document.doc.on("update", receive);
    const entry: BoundField = {row_id, captureBytes: 0, retiring: false, field, baseline, frontier, safe: {}, release: () => {document.doc.off("update", receive); this.dirty.delete(row_id); stop(); baseline.destroy(); unpin();}};
    entry.frontier = this.captureDocument(entry);
    void entry.frontier.catch(() => {});
    const stop = document.onCommitted((receipt, origin) => {
      if (origin !== entry.field.origin) return;
      entry.frontier = entry.frontier.then(covered => {
        const prior = receipt.before.resources.find(resource => resource.ref === document.ref);
        for (const patch of receipt.change.resources) if (patch.ref === document.ref)
          covered = advanceCoverage(covered, prior ? {touch: prior.touch_vv, removed: prior.delete_vv} : null, patch.touch_vv);
        return covered;
      });
      void entry.frontier.catch(() => {});
    });
    return entry;
  }
  attach(view: EditorView, deferred: () => boolean): void {this.view = view; this.deferred = deferred; this.refresh();}
  detach(): void {this.view = null; this.deferred = () => false;}
  apply(transaction: Transaction): void {
    const route = routeInlineTransaction(transaction);
    if (route.kind === "refused") throw new Error(route.reason);
    if (route.kind !== "edit") return;
    const {row_id, change} = route;
    transaction.setMeta(outlineEditedField, row_id);
    const entry = this.fields.get(row_id);
    if (!entry || entry.field.kind !== change.kind) throw new Error("outline field has no matching writing owner");
    if (!entry.baseline || !entry.field.document) {
      const next = fieldById(transaction.doc, row_id);
      if (next?.kind === "body") entry.field.checkFirstNote(canonicalBody(next));
      return;
    }
    this.updating = true;
    try {entry.field.admitText(entry.baseline, change);} finally {this.updating = false;}
  }
  /** Ordinary input already applied through apply(); explicit attachment/link
   * insertion uses the same observed baseline, while raw input stays retained. */
  handoff(before: NoteBody, after: NoteBody, row_id?: string): void {
    const id = row_id ?? this.active()?.row_id;
    const entry = id ? this.fields.get(id) : null;
    if (!entry) throw new Error("there is no selected outline field");
    const current = this.body(id), applied = sameBody(current, after);
    if (!applied && !sameBody(current, before)) throw new Error("the field changed. review this insertion before applying it.");
    if (!entry.baseline || !entry.field.document) {entry.field.checkFirstNote(after); return;}
    if (applied) return;
    let change: DisplayedTextEdit;
    if (entry.field.kind === "title") {
      const old = docFromBody(before).firstChild!, next = docFromBody(after).firstChild!;
      let plain = next.attrs.presentation === "prose";
      next.forEach(node => {if (!node.isText || node.marks.length) plain = false;});
      if (!plain) throw new Error("page titles accept plain text only");
      const start = old.content.findDiffStart(next.content);
      if (start === null) return;
      const end = old.content.findDiffEnd(next.content)!, overlap = Math.max(0, start - Math.min(end.a, end.b));
      change = {kind: "title", edits: [{from: start, to: end.a + overlap, text: next.textContent.slice(start, end.b + overlap)}]};
    } else change = {kind: "body", edits: bodyEdits(before, after)};
    this.updating = true;
    try {entry.field.admitText(entry.baseline, change);} finally {this.updating = false;}
    this.refresh();
  }
  refresh(): void {
    const view = this.view;
    if (!this.dirty.size || !view || view.isDestroyed || this.updating || view.composing || this.deferred()) return;
    const selected = this.active(), active = selected && this.fields.get(selected.row_id);
    const selection = view.state.selection;
    const textSelection = selection instanceof TextSelection && selected && this.dirty.has(selected.row_id) && selection.from >= selected.from && selection.to <= selected.to;
    const inline = textSelection && active?.baseline ? active.field.kind === "body" ? bodyInline(active.baseline) : active.baseline.getText("title") : null;
    const relative = (position: number) => inline && selected ? Y.createRelativePositionFromTypeIndex(inline, Math.max(0, Math.min(inline.length, position - selected.from))) : null;
    const anchor = relative(view.state.selection.anchor), head = relative(view.state.selection.head);
    const changed = new Map<string, Y.Doc>();
    for (const [id, update] of this.dirty) {
      const entry = this.fields.get(id);
      if (!entry?.baseline || !entry.field.document || entry.field.deferRefresh?.()) continue;
      Y.applyUpdate(entry.baseline, update ?? Y.encodeStateAsUpdate(entry.field.document.doc, Y.encodeStateVector(entry.baseline)));
      this.dirty.delete(id);
      changed.set(id, entry.baseline);
    }
    // Changes below an occurrence leave its original positions valid. One pass
    // also accounts for visible mirrors and retained rows outside this window.
    const transaction = view.state.tr.setMeta(outlineTransactionSource, "projection").setMeta("noteEditSource", "external");
    let at = view.state.doc.content.size;
    for (let i = view.state.doc.childCount - 1; i >= 0 && changed.size; i--) {
      const row = view.state.doc.child(i);
      at -= row.nodeSize;
      const baseline = changed.get(row.attrs.row_id);
      if (!baseline) continue;
      changed.delete(row.attrs.row_id);
      const field = rowField(row, at);
      if (!field || field.kind === "reference") continue;
      const text = field.kind === "title" ? baseline.getText("title").toString() : "";
      const next = field.kind === "body" ? outlineEditorSchema.nodeFromJSON(readBody(baseline).body_pm_json)
        : field.node.type.create(field.node.attrs, text ? outlineEditorSchema.text(text) : null);
      const start = field.node.content.findDiffStart(next.content);
      if (start !== null) {
        const end = field.node.content.findDiffEnd(next.content)!, overlap = Math.max(0, start - Math.min(end.a, end.b));
        transaction.replaceWith(field.from + start, field.from + end.a + overlap, next.content.cut(start, end.b + overlap));
      }
      if (field.kind === "body" && field.node.attrs.presentation !== next.attrs.presentation)
        transaction.setNodeMarkup(field.from - 1, undefined, next.attrs);
    }
    if (!transaction.docChanged) return;
    if (selected && active?.baseline && anchor && head) {
      const nextField = fieldById(transaction.doc, selected.row_id)!;
      const a = Y.createAbsolutePositionFromRelativePosition(anchor, active.baseline), b = Y.createAbsolutePositionFromRelativePosition(head, active.baseline);
      if (a && b) transaction.setSelection(TextSelection.create(transaction.doc, nextField.from + a.index, nextField.from + b.index));
    }
    const finish = this.beforeLayout();
    try {view.dispatch(transaction);} finally {finish();}
  }
  close(): void {this.detach(); for (const entry of this.fields.values()) entry.release(); this.fields.clear();}
}

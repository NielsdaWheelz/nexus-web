/** Admit the displayed edit and its actual undo group before publishing either. */
import * as Y from "yjs";
import {applyBodyEdits, bodyInline, type BodyEdit} from "@nexus/authored/documents";
import {CommandTooLargeError, type PageCredit} from "@nexus/authored/types";
import {PageWritingOrigin, transactionUpdate, type WritingDocument} from "./runtime";

export const TEXT_LIMIT = "this edit exceeds the local writing limit.";

type Item = Y.UndoManager["undoStack"][number];

export type DisplayedTextEdit =
  | {kind: "body"; edits: readonly BodyEdit[]}
  | {kind: "title"; edits: readonly {from: number; to: number; text: string}[]};

function apply(doc: Y.Doc, edit: DisplayedTextEdit): void {
  if (edit.kind === "body") return applyBodyEdits(doc, edit.edits);
  const title = doc.getText("title");
  doc.transact(() => {
    for (const {from, to, text} of edit.edits) {
      title.delete(from, to - from);
      title.insert(from, text);
    }
  });
}

const insertionGroup = Symbol("plain text insertion group");
type InsertionGroup = {generation: number; origin: unknown; units: number; after: number; baseline: WeakSet<Y.Doc>};

// Yjs 13.6.33, update v1. Each inserted UTF-16 unit can produce at most one
// ContentString item on forward/redo, or one delete range on undo. Per item:
// 1 info byte, <=32 for two origin ids, <=24 for client-block headers, <=8
// for string length and <=3 UTF-8 bytes/unit. A delete range and its client
// header cost <=32. The fixed allowance covers outer counts and root names.
function insertionBound(units: number): number { return 128 * (units + 1); }

function plainInsertion(edit: DisplayedTextEdit): {from: number; text: string} | null {
  if (edit.edits.length !== 1) return null;
  if (edit.kind === "title") {
    const splice = edit.edits[0]!;
    return splice.from === splice.to ? splice : null;
  }
  const step = edit.edits[0]!;
  if (step.kind !== "replace" || step.from !== step.to || step.content.length !== 1) return null;
  const node = step.content[0]!;
  return node.type === "text" && !node.marks?.length && node.text ? {from: step.from, text: node.text} : null;
}

function scalarBoundary(field: Y.Text | Y.XmlText, at: number): boolean {
  if (!Number.isInteger(at) || at < 0 || at > field.length) return false;
  if (at === 0 || at === field.length) return true;
  const id = Y.createRelativePositionFromTypeIndex(field, at).item!;
  const item = Y.getItem(field.doc!.store, id);
  if (!(item.content instanceof Y.ContentString)) return true;
  const offset = id.clock - item.id.clock, text = item.content.str;
  const left = text.charCodeAt(offset - 1), right = text.charCodeAt(offset);
  return !(left >= 0xd800 && left <= 0xdbff || right >= 0xdc00 && right <= 0xdfff);
}

function applyCanonical(document: WritingDocument, update: Uint8Array, origin: unknown, history: Y.UndoManager | null, grouped: boolean): void {
  const timeout = history?.captureTimeout;
  if (history) {
    if (grouped) history.captureTimeout = Infinity;
    else history.stopCapturing();
  }
  try {Y.applyUpdate(document.doc, update, origin);}
  finally {if (history && timeout !== undefined) history.captureTimeout = timeout;}
}

function admitPlain(document: WritingDocument, baseline: Y.Doc, origin: unknown, edit: DisplayedTextEdit,
  history: Y.UndoManager | null, prior: Item | undefined, credit: PageCredit): boolean {
  const insert = plainInsertion(edit);
  if (!insert?.text || /[\uD800-\uDFFF]/u.test(insert.text)) return false;
  const live = document.doc, generation = document.textGeneration;
  const before = history?.undoStack.at(-1);
  const known: InsertionGroup | undefined = before?.meta.get(insertionGroup);
  const current = known?.generation === generation ? known : undefined;
  if (prior && (!current || current.origin !== origin)) return false;
  if (baseline.clientID === live.clientID || baseline._transaction || live._transaction ||
      baseline.store.pendingStructs || live.store.pendingStructs || baseline.store.pendingDs || live.store.pendingDs) return false;
  const field = edit.kind === "title" ? baseline.getText("title") : bodyInline(baseline);
  const canonical = edit.kind === "title" ? live.getText("title") : bodyInline(live);
  if (field._hasFormatting || canonical._hasFormatting) return false;
  // Equal clocks alone miss deletions. Reuse equality and the previous scalar
  // boundary only while both docs retain the preceding edit's generation.
  const paired = current?.baseline.has(baseline) ? current : undefined;
  if (!paired && !Y.equalSnapshots(Y.snapshot(baseline), Y.snapshot(live))) return false;
  if (paired?.after !== insert.from && (!scalarBoundary(field, insert.from) || !scalarBoundary(canonical, insert.from))) return false;
  const units = (prior && current ? current.units : 0) + insert.text.length;
  try {
    document.checkTextSize(insertionBound(insert.text.length), credit, true);
    document.checkTextSize(insertionBound(units), credit, false);
  } catch (error) {
    if (!(error instanceof CommandTooLargeError)) throw error;
    return false;
  }

  const updates: Uint8Array[] = [];
  const collect = (update: Uint8Array) => updates.push(update);
  baseline.on("update", collect);
  try {apply(baseline, edit);}
  finally {baseline.off("update", collect);}
  const synchronized = new WeakSet([baseline]);
  baseline.once("update", () => synchronized.delete(baseline));
  applyCanonical(document, transactionUpdate(updates), origin, history, prior !== undefined);
  const item = history?.undoStack.at(-1);
  if (item && (prior ? item === prior : item !== before) && document.textGeneration === generation + 1)
    item.meta.set(insertionGroup, {generation: generation + 1, origin, units, after: insert.from + insert.text.length, baseline: synchronized} satisfies InsertionGroup);
  return true;
}

/** Detached canonical state with local redo identities intact. Caller destroys it. */
export function cloneForUndo(document: WritingDocument): Y.Doc {
  const clone = new Y.Doc({gc: false});
  Y.applyUpdate(clone, Y.encodeStateAsUpdate(document.doc));
  clone.clientID = document.doc.clientID;
  // Redone identities are local history, so the wire snapshot omits them.
  // Copy the live boundaries before shadowing a retained stack item.
  clone.transact(transaction => {
    for (const structs of document.doc.store.clients.values()) {
      for (const struct of structs) {
        if (!(struct instanceof Y.Item) || struct.redone === null) continue;
        const start = Y.getItemCleanStart(transaction, struct.id);
        Y.getItemCleanEnd(transaction, clone.store, struct.lastId);
        start.redone = struct.redone;
      }
    }
  });
  return clone;
}

function witness(document: WritingDocument, origin: unknown, credit: PageCredit, mutate: (doc: Y.Doc, history: Y.UndoManager) => void): void {
  const clone = cloneForUndo(document);
  const scope = clone.share.has("body") ? [clone.getXmlFragment("body"), bodyInline(clone)] : clone.getText("title");
  const history = new Y.UndoManager(scope, {trackedOrigins: new Set([origin])});
  let creating = true, changes: Uint8Array[] = [];
  clone.on("update", (update: Uint8Array) => changes.push(update));
  clone.on("afterAllTransactions", () => {
    if (!changes.length) return;
    const update = transactionUpdate(changes); changes = [];
    document.checkTextSize(update.byteLength, credit, creating);
    creating = false;
  });
  try {mutate(clone, history);}
  finally {clone.destroy();}
}

export function admitDisplayedText(document: WritingDocument, baseline: Y.Doc, origin: unknown, edit: DisplayedTextEdit,
  history: Y.UndoManager | null, sameOrigin = true): void {
  const prior = sameOrigin && history && history.lastChange > 0 && Date.now() - history.lastChange < history.captureTimeout ? history.undoStack.at(-1) : undefined;
  const credit = origin instanceof PageWritingOrigin ? origin.credit() : null;
  if (admitPlain(document, baseline, origin, edit, history, prior, credit)) return;
  const candidate = new Y.Doc();
  try {
    Y.applyUpdate(candidate, Y.encodeStateAsUpdate(baseline));
    candidate.clientID = baseline.clientID;
    const updates: Uint8Array[] = [];
    candidate.on("update", (update: Uint8Array) => updates.push(update));
    apply(candidate, edit);
    if (!updates.length) return;
    const update = transactionUpdate(updates);
    const exercise = (item?: Item) => witness(document, origin, credit, (clone, history) => {
      if (item) {
        history.undoStack.push({...item});
        history.lastChange = Date.now();
        history.captureTimeout = Infinity;
      }
      Y.applyUpdate(clone, update, origin);
      history.undo();
      history.redo();
    });
    let grouped = prior !== undefined;
    try {exercise(prior);}
    catch (error) {
      if (!grouped || !(error instanceof CommandTooLargeError)) throw error;
      exercise(); grouped = false;
    }
    // Apply the same bytes at both destinations. Yjs interprets an incoming
    // update from its own client id as a collision, so keep the baseline's
    // writer id out of the apply and restore it for the next edit.
    const writer = baseline.clientID;
    baseline.clientID = document.doc.clientID;
    try {Y.applyUpdate(baseline, update);}
    finally {baseline.clientID = writer;}
    applyCanonical(document, update, origin, history, grouped);
  } finally {candidate.destroy();}
}

export function checkTextReplay(document: WritingDocument, credit: PageCredit, undo: readonly Item[], future: readonly Item[], redo: boolean): void {
  if (!(redo ? future : undo).length) return;
  witness(document, null, credit, (_doc, history) => {
    history.undoStack.push(...undo.map(item => ({...item})));
    history.redoStack.push(...future.map(item => ({...item})));
    if (redo) history.redo(); else history.undo();
  });
}

export function replayLocalText(document: WritingDocument, history: Y.UndoManager, redo: boolean, refused: () => void): void {
  try {checkTextReplay(document, null, history.undoStack, history.redoStack, redo);}
  catch (error) {
    if (!(error instanceof CommandTooLargeError)) throw error;
    refused(); return;
  }
  if (redo) history.redo(); else history.undo();
}

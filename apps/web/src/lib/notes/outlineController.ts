/** One mounted outline projection and admission owner. Every admitted field
 * binds its canonical document; the retained cell owns placement and copy text. */
import * as Y from "yjs";
import {type Node as PMNode} from "prosemirror-model";
import {TextSelection, NodeSelection, type Transaction} from "prosemirror-state";
import type {EditorView, NodeView} from "prosemirror-view";
import {bodyHasContent, bodyText, docFromBody, emptyBody, noteBodySchema, parseBody, type NoteBody} from "@nexus/authored/body";
import {canonicalSerialization} from "@nexus/authored/canonical";
import {noteEncodingBound, readBody} from "@nexus/authored/documents";
import {isVisible} from "@nexus/authored/merge";
import type {Intent} from "@nexus/authored/commands";
import type {AuthoredQuery, LinkState, OutlineChildrenOccurrence, OutlineIndexItem, OutlineRange, PageCredit, ResourceProjection} from "@nexus/authored/types";
import {CommandTooLargeError} from "@nexus/authored/types";
import {classifyOutlineOccurrence, enterOutlineOccurrence, type OutlineBranch, type OutlineTarget} from "@/lib/resources/outlineProjection";
import {localResourceHref, localResourceLabel} from "@/lib/resources/localResource";
import {pageTitle} from "@nexus/authored/queries";
import type {NoteEditorHandle, TextEditorHandle, NoteEditorProjection, StructuralKeys} from "@/components/notes/NoteEditor";
import type {OutlineRowChrome, OutlineRowMount} from "@/components/notes/OutlineEditorRow";
import type {PlatformKind} from "@/lib/renderEnvironment/types";
import {outlineFoldCommand, outlineHistoryCommand, outlineStructuralCommand, usesMeta} from "@/lib/shortcuts";
import {ACROSS_FIELDS, planRange, positionedEdge, positionInOrder, rangeEdges, rangeSelection, rangeReasonMessage, type BlockRange, type Destination, type EdgeEdit, type InputBookmark, type ObservedEdge, type PlacementOrder, type PositionedEdge, type PreparedRange, type RangePlan, type RangeReason, type RangeSnapshot, type RangeCommand, type SelectionRow} from "./outlineSelection";
import rowStyles from "@/components/notes/OutlineEditorRow.module.css";
import {isTextEntryTarget} from "@/lib/ui/eventTarget";
import {ownsOverlayFocus} from "@/lib/ui/overlay";
import {LinkInputRefusal, type LinkTarget} from "@/lib/resourceGraph/links";
import type {ResourceItem} from "@/lib/resources/items";
import type {WorkGuard} from "@/lib/unsavedWork";
import {OutlineBinding, type OutlineBindingField} from "./outlineBinding";
import {canonicalBody, fieldAt, fieldById, outlineEditorSchema, outlineTransactionSource, plainTitle} from "./outlineEditorModel";
import {OutlinePendingInput, type PendingOutlineField} from "./outlinePending";
import {OutlineHistory, splitDisplayed, type EditorHistory, type OccurrenceBookmark, type OutlineVisibility, type PreparedBirth} from "./structure";
import type {LocalCommit, WritingDocument, WritingRuntime} from "./runtime";
import type {OutlineWindow} from "./outlineWindow";
import type {DisplayedSplit, FocusSelection, NoteEdit, OutlineCommand} from "./editorTypes";
import type {OutlinePresentationAllowance} from "./outlinePresentationAllowance";
import type {FoldMemory} from "./foldMemory";
import {continuationLink, mergeOutlineWindows, provesEmptyOutline, OutlineViewport, type BranchPart} from "./outlineViewport";
import type {AnchorGeometry, AnchorGeometryFrame, AnchorPosition} from "@/lib/workspace/paneReturnMemento";
import type {ScrollMotion} from "@/lib/collections/scrollMotion";
import {clipboardPlainText, OUTLINE_CLIPBOARD, RESOURCE_CLIPBOARD_TYPE, plainClipboardBody, readOutlineClipboard, writeOutlineClipboard, type ClipItem} from "./clipboard";

export interface OutlineRow {
  row_id: string; ref: string | null; link: LinkState | null; parent_id: string | null; parent_ref: string;
  depth: number; branch: OutlineBranch; resource: ResourceProjection | null; kind: "body" | "title" | "reference";
  open: boolean; terminal: boolean; root: boolean; seed: boolean;
  gap?: "before" | "after"; gapHeight?: number; oversized?: boolean;
  origin: unknown;
}
export interface BranchRead {pending: boolean; error: unknown | null; occurrence: object | null; retry(): void}
export interface RootObservation {ref: string; known: true; resource: ResourceProjection | null; store_revision: string}
/** A command the outline refused before it changed anything: its fact and, where one is known, why. */
export class OutlineActionRefusal extends Error {
  constructor(readonly line: {readonly fact: string; readonly reason?: string}) {super(line.fact);}
}
const AT_LIMIT = "this outline has reached its editing limit.";
/** What a session retains across its controllers: open occurrences by row id, and the ids by parent row and link. */
export interface OutlineSession {opened: Set<string>; seen: Set<string>; identities: Map<string, {id: string; origin: unknown}>}
export interface BranchRequest {parent_id: string; ref: string; branch: OutlineBranch; cursor: string | null; anchor: string | null; limit: number; parentBranch?: OutlineBranch; showPending?: boolean; explicit?: boolean;
  ranges?: OutlineRange[];
  navigation?: {lease(): boolean; previous: BranchRequest}}
function targetsLink(range: OutlineRange, link_id: string): boolean {
  return range.start_rank === null && range.cursor === null && range.anchor_link_id === link_id;
}
interface Held {document: WritingDocument; captureBytes: number; release(): void}
interface ReadingWindow {rows: Map<string, OutlineRow>; before: LinkState | null; after: LinkState | null}
interface EmbeddedBranch {owner: string; projection: {ref: string; branch: OutlineBranch} | null}
export interface RootField {label: string; placeholder?: string; inspection?: import("@/components/notes/NoteEditor").NoteInspection | null}
export interface OutlineRootAttachment {
  handle: TextEditorHandle; visible: boolean; ownsFocus(): boolean; reveal(): void;
}
export interface OutlineAnnotationCapability {
  editor(document: WritingDocument): EditorHistory | null;
  attach(attachment: OutlineRootAttachment | null): void;
  selection(at: {anchor: number; head: number}): void;
  blur(): void;
  split(document: WritingDocument, displayed: DisplayedSplit): Promise<boolean>;
  link(target: LinkTarget, label: string): void;
}
type ProjectionReason = "initial" | "projection" | "semantic";
const MAX_REFS = 64, MAX_BYTES = 16 * 1024 * 1024;
const CLIPBOARD_EVENTS = ["beforecopy", "beforecut", "beforepaste", "copy", "cut", "paste"];

export class OutlineController {
  private layoutTransaction: () => () => void = () => () => {};
  set beforeLayout(value: () => () => void) {
    this.layoutTransaction = value;
    this.binding.beforeLayout = () => {const finish = value(); return () => {this.publishLayout(); finish();};};
  }
  private readonly viewport = new OutlineViewport();
  private readonly slices = new Map<string, readonly OutlineWindow[]>();
  private readonly admittedRequests = new Map<string, BranchRequest>();
  private readonly observed = new WeakMap<BranchRequest, OutlineWindow>();
  private readonly proposedSlices = new WeakMap<OutlineWindow, readonly OutlineWindow[]>();
  private readonly dormantBranches = new Set<string>();
  private readonly wakingRanges = new Map<string, OutlineRange>();
  private readonly branchHeights = new Map<string, number>();
  private readonly gaps = new Map<string, Extract<BranchPart, {kind: "gap"}>>();
  private viewportRange = {top: 0, bottom: 800};
  private rowOverscan = 250;
  private readonly leavePresentationAllowance: () => void;
  private resize: ResizeObserver | null = null;
  private layoutSignature: string | null = null;
  private frame: AnchorGeometryFrame | null = null;
  private presentation = true;
  private reading: ReadingWindow & {token: object; parent: string; pending: boolean; rootVisible: boolean} | null = null;
  private readonly anchorDemands = new Set<{parent: string; path: readonly string[]}>();
  private readonly missingAnchors = new Set<string>();
  private nativeSelection: {anchor: Node; anchorOffset: number; head: Node; headOffset: number; rows: readonly string[]} | null = null;
  private readingContinuation: {request: BranchRequest; token: object; direction: "before" | "after"; edge: LinkState; lease(): boolean} | null = null;
  private readingEntry: {token: object; parent: string; row: string; selection: FocusSelection | null | ((document: WritingDocument) => FocusSelection); lease(): boolean; reveal?: "caret"; resolve(): void} | null = null;
  private readonly geometry: AnchorGeometry = {
    layoutReady: () => true,
    read: () => this.frame,
    element: id => [...this.mounts.values()].find(mount => mount.dom.dataset.noteBlockId === id)?.dom ?? null,
    demand: id => this.demand(this.pending.root_id, id.split("/")),
    refreshRange: () => {
      this.publishLayout();
      const frame = this.frame;
      if (frame) this.setViewport({top: frame.scrollport.scrollTop - frame.origin, bottom: frame.scrollport.scrollTop + frame.scrollport.clientHeight - frame.origin});
      this.tryFocus();
    },
  };
  readonly binding = new OutlineBinding(new Map());
  readonly rows = new Map<string, OutlineRow>();
  private readonly occurrences = new Map<string, OutlineRow>();
  readonly windows = new Map<string, OutlineWindow>();
  readonly requests = new Map<string, BranchRequest>();
  readonly documents = new Map<string, Held>();
  private readonly reads = new Map<string, {request: BranchRequest; token: object; value: BranchRead}>();
  private readonly admissionFailures = new Map<string, {request: BranchRequest; error: unknown; occurrence: object}>();
  readonly mounts = new Map<string, OutlineRowMount & {sync(): void}>();
  /** Counts projections that changed the rows, their order, depth or parent; a drag session is void once it moves. */
  private epochCount = 0;
  get epoch(): number {return this.epochCount;}
  /** Visible links per resource across the windows and the pending fields, counted once per rebuild for the mirror pill. */
  private incidence = new Map<string, Set<string>>();
  private readonly workOwners = new Map<string, readonly string[]>();
  private rangeSelection: {range: BlockRange; members: ReadonlySet<string>} | null = null;
  private readonly emptySelection: ReadonlySet<string> = new Set();
  private get blockRange(): BlockRange | null {return this.rangeSelection?.range ?? null;}
  private set blockRange(range: BlockRange | null) {
    this.rangeSelection = range === null ? null : {range, members: new Set(range.row_ids)};
  }
  /** The shallowest selected depth: where the selection's one wash starts. Read only on selected rows. */
  private selectionDepth = 0;
  private cutting: InputBookmark = null;
  get selected(): ReadonlySet<string> {return this.rangeSelection?.members ?? this.emptySelection;}
  announcement = "";
  announcementId = 0;
  platform: PlatformKind = "other";
  private removalKey: string | null = null;
  private removalPress: string | null = null;
  private pasteKey: "paragraphs" | "single" | null = null;
  private readonly identities: OutlineSession["identities"];
  private seedId = crypto.randomUUID();
  private seedMembership: {revision: string | null} | null = null;
  private referenceRow: string | null = null;
  private annotationRow: string | null = null;
  private readonly annotations = new Map<string, {capability: OutlineAnnotationCapability; document: WritingDocument | null; attachment: OutlineRootAttachment | null; before: ((document: WritingDocument) => FocusSelection) | null}>();
  private preparing: {row_id: string; ref: string} | null = null;
  private readonly opened: Set<string>;
  private readonly seen: Set<string>;
  private readonly embedded = new Map<string, EmbeddedBranch>();
  private readonly historyLeases = new Map<string, () => void>();
  private admission: Promise<void> = Promise.resolve();
  private drainingAdmissions = false;
  private versions = new Map<string, number>();
  private readonly proposals = new Map<string, OutlineWindow>();
  // A null edge leaves the pair id usable. The write snapshot decides if the filing can proceed.
  private readonly pairFacts = new Map<string, {id: string; link: LinkState | null; revision: string}>();
  private readonly orderFacts = new Map<string, PlacementOrder & {ref: string; sequence: string; revision: string}>();
  private readonly loadingOrders = new Set<string>();
  private readonly scheduled = new Set<string>();
  private readonly blockedRows = new Set<string>();
  private reservedWindows: ReadonlyMap<string, OutlineWindow> | null = null;
  private readonly settlingRefs = new Set<string>();
  private readonly attempted = new Set<string>();
  private active = true;
  private intent = 0;
  private focused = false;
  private touchCommandsDismissed = true;
  private selectionRow: string | null = null;
  private selection = {anchor: 1, head: 1};
  private view: EditorView | null = null;
  private handle: NoteEditorHandle | null = null;
  private rootAttachment: OutlineRootAttachment | null = null;
  private rootHistoryEntry: {document: WritingDocument; history: EditorHistory} | null = null;
  private rootSelectionBefore: ((document: WritingDocument) => FocusSelection) | null = null;
  private disconnect: (() => void) | null = null;
  private unbindFocus: (() => void) | null = null;
  private waiting: {row_id: string | null; selection: FocusSelection | null | ((document: WritingDocument) => FocusSelection); lease: () => boolean; resolve(result?: Promise<void>): void; annotation?: true; reveal?: "caret"; native?: {ref: string | null; kind: "body" | "title" | "reference"}} | null = null;
  private deferred = false;
  private readonly originNotices = new Map<string, "watching" | "reported">();
  private filter = "";
  setFilter(text: string): void {
    const filter = text.trim();
    if (filter === this.filter) return;
    this.filter = filter;
    this.notify();
  }
  private motion: ScrollMotion = "still";
  private publishStructure: (() => void) | null = null;
  private structureRevision: string | null = null;
  private structureFilter = "";
  private structure = new Map<string, ReadonlySet<string>>();
  get structureReady(): boolean {
    const filter = this.filter.trim();
    return this.structureFilter === filter &&
      (filter === "" ? this.windows.has(this.pending.root_id) : this.structureRevision !== null);
  }
  get hasFilteredRows(): boolean {return [...this.structure.values()].some(links => links.size > 0);}

  setMotion(motion: ScrollMotion): void {
    if (this.motion === motion) return;
    const held = this.motion !== "still";
    if (!held) this.publishLayout();
    this.motion = motion;
    if (held && motion !== "still") return;
    const finish = motion === "still" ? this.layoutTransaction() : null;
    try {
      for (const mount of this.mounts.values()) mount.sync();
      const pending = this.publishStructure;
      this.publishStructure = null;
      if (motion === "still") {
        pending?.();
        this.publishLayout();
        this.planViewport();
        for (const [id, proposal] of this.proposals) this.resumeAdmission(id, proposal);
      }
    } finally {finish?.();}
  }

  disclosureKey(): string {
    return JSON.stringify([[...this.opened], [...this.embedded].flatMap(([id, embed]) =>
      embed.projection === null ? [] : [[id, embed.owner, embed.projection.ref, [...embed.projection.branch.traversedEdgeIds]]])]);
  }

  scopeDisclosed(owner: string | null): boolean {
    for (let parent = owner === null ? null : this.parent(owner); parent !== null && parent !== this.pending.root_id; parent = this.parent(parent)) {
      if (!parent.startsWith("embed:") && !this.opened.has(parent)) return false;
    }
    return true;
  }

  observeStructure(text: string, remoteOwners: ReadonlySet<string>, failed: (error: unknown) => void): () => void {
    if (text === "") {
      if (this.viewport.setBranches(null)) {
        this.structure = new Map();
        this.structureRevision = null;
        this.structureFilter = "";
        const finish = this.layoutTransaction();
        try {this.changed();} finally {finish();}
      }
      failed(null);
      return () => {};
    }
    type Query = Extract<AuthoredQuery, {kind: "outline_filter"}>;
    const root = this.pending.root_id, opened = new Set(this.opened), embeds = new Map(this.embedded);
    const first: Query = {kind: "outline_filter", parent_ref: this.rootRef, text, start: 0, limit: 2048, expected_revision: null};
    let live = true, generation = 0, latest: bigint | null = null, stop: (() => void) | undefined;
    const report = (error: unknown) => {if (live) failed(error);};
    void this.runtime.store.then(store => {
      if (!live) return;
      const receive = (head: import("@nexus/authored/types").QueryResult<"outline_filter">) => {
        const incoming = BigInt(head.store_revision);
        if (latest !== null && incoming <= latest) return;
        latest = incoming;
        const ticket = ++generation, current = () => live && generation === ticket;
        const revision = head.store_revision, rows = new Map<string, Promise<readonly OutlineIndexItem[] | null>>();
        const read = (ref: string) => {
          const cached = rows.get(ref);
          if (cached) return cached;
          const query = {...first, parent_ref: ref, expected_revision: revision};
          const next = (ref === this.rootRef ? Promise.resolve(head) : store.query(query)).then(async result => {
            const first = result.outline_filter;
            if (result.store_revision !== revision || first?.kind === "changed") return null;
            if (first?.kind !== "range" || first.start !== 0) throw new Error("Missing outline filter head");
            const items = [...first.items];
            while (items.length < first.total) {
              const page = await store.query({...query, start: items.length});
              const range = page.outline_filter;
              if (!current() || page.store_revision !== revision || range?.kind === "changed") return null;
              if (!range || range.start !== items.length || range.total !== first.total || range.items.length === 0)
                throw new Error("Incomplete outline filter range");
              items.push(...range.items);
            }
            if (items.length !== first.total) throw new Error("Outline filter exceeds its extent");
            return current() ? items : null;
          });
          rows.set(ref, next);
          return next;
        };
        const branches = new Map<string, readonly string[]>(), protectedRows = this.protectedRows();
        const visit = async (parent: string, ref: string, branch: OutlineBranch): Promise<boolean | null> => {
          const items = await read(ref);
          if (!current() || items === null) return null;
          const links: string[] = [];
          for (const item of items) {
            const projection = classifyOutlineOccurrence({branch, targetRef: item.other_ref, edgeId: item.link_id});
            if (projection.kind === "omit") continue;
            const known = this.identities.get(`${parent}/${item.link_id}`)?.id;
            let keep = item.matched || known !== undefined && (protectedRows.has(known) || remoteOwners.has(known));
            if (known !== undefined && opened.has(known) && projection.kind === "resource") {
              const child = await visit(known, item.other_ref, enterOutlineOccurrence({branch, ref: item.other_ref,
                target: {kind: "occurrence", key: known}, edgeIds: [item.link_id]}));
              if (child === null) return null;
              keep ||= child;
            }
            if (known !== undefined) for (const [id, embed] of embeds) {
              if (embed.owner !== known || embed.projection === null) continue;
              const child = await visit(id, embed.projection.ref, embed.projection.branch);
              if (child === null) return null;
              keep ||= child;
            }
            if (keep) links.push(item.link_id);
          }
          branches.set(parent, links);
          return links.length > 0;
        };
        void (async () => {
          const rootResult = await visit(root, this.rootRef, this.rootBranch);
          if (!current()) return;
          let changed = rootResult === null;
          if (!changed) for (const [id, embed] of embeds) {
            if (embed.owner !== root || embed.projection === null) continue;
            if (await visit(id, embed.projection.ref, embed.projection.branch) === null) {changed = true; break;}
          }
          if (!current()) return;
          if (changed) {receive(await store.query(first)); return;}
          const apply = () => {
            if (!current()) return;
            const changedOrder = this.viewport.setBranches(branches);
            const changedShape = this.structureRevision === null || this.structureFilter !== text || changedOrder;
            this.structureRevision = revision;
            this.structureFilter = text;
            this.structure = new Map([...branches].map(([id, links]) => [id, new Set(links)]));
            if (changedShape) {
              const finish = this.layoutTransaction();
              try {this.changed();} finally {finish();}
            }
            failed(null);
          };
          if (this.structureRevision !== null && this.structureFilter === text && this.motion !== "still") this.publishStructure = apply;
          else apply();
        })().catch(error => {if (current()) report(error);});
      };
      stop = store.subscribe(first, receive, report);
    }).catch(report);
    return () => {live = false; stop?.();};
  }
  error: unknown | null = null;
  revealHostRoot: (() => void) | null = null;
  revealExternal: ((target: OutlineTarget) => void) | null = null;
  constructor(readonly runtime: WritingRuntime, readonly history: OutlineHistory, readonly pending: OutlinePendingInput,
    readonly rootRef: string, readonly rootBranch: OutlineBranch, public rootField: RootField | undefined,
    readonly prelude: readonly Intent[], private readonly notify: () => void, private readonly pendingChanged: () => void,
    private readonly workGuard: Pick<WorkGuard, "confirmLoss" | "hasWork">, session: OutlineSession, private readonly presentationAllowance: OutlinePresentationAllowance,
    private readonly revealAnchor: (anchor: string, focus: boolean) => void, private readonly paneInputLease: (() => () => boolean) | null, initialRows: 1 | 32, private readonly primaryWriting: boolean,
    private readonly foldMemory: FoldMemory, private readonly canonicalRoot: "page" | "note" | null,
    private readonly reportRefusal: (line: OutlineActionRefusal["line"]) => void,
    readonly onDisplacedNote: (ref: string, reason: string) => void = () => {}) {
    // fold state and occurrence ids belong to the session (decision 4): a remount, as a pane's return, reopens what was
    // open under the same row ids. a typing origin is the history's own, so each retained id takes a fresh one.
    this.opened = session.opened; this.seen = session.seen; this.identities = session.identities;
    for (const [key, row] of this.identities) this.identities.set(key, {id: row.id, origin: history.typingOrigin()});
    this.requests.set(pending.root_id, {parent_id: pending.root_id, ref: rootRef, branch: rootBranch, cursor: null, anchor: null, limit: initialRows});
    this.attempted.add(pending.root_id);
    this.history.trackOccurrences(() => this.binding.historyRetention(this.history.retainedOccurrences()));
    this.connect();
    for (const row of pending.fields.values()) if (row.link && (row.link.endpoint_a === row.ref ? row.link.endpoint_b : row.link.endpoint_a) === row.parent_ref)
      this.identities.set(`${row.parent_id}/${row.link.link_id}`, {id: row.row_id, origin: row.origin});
    this.leavePresentationAllowance = presentationAllowance.join({read: () => {
      const visible = new Map([...this.rows.values()].flatMap(row => !row.root && row.ref && row.kind !== "reference" ? [[row.row_id, 0] as const] : []));
      const refs = new Set([...this.windows.values()].flatMap(window => [...window.editableRefs]));
      if (this.rootAttachment) refs.add(this.rootRef);
      const documents = [...new Set([...this.documents].filter(([ref]) => refs.has(ref)).map(([, held]) => held.document).concat([...this.binding.capturedDocuments()]))];
      return {documents, bytes: this.binding.encodedBytes(visible) + (this.rootAttachment?.handle.encodedBytes() ?? 0)};
    }, shrink: () => {
      if (this.rowOverscan === 0) return;
      this.rowOverscan = 0; this.planViewport();
    }});
  }
  publishRead(request: BranchRequest, value: BranchRead): () => void {
    if (!this.active || this.requests.get(request.parent_id) !== request) return () => {};
    const token = {};
    this.reads.set(request.parent_id, {request, token, value});
    if (value.error !== null) this.tryFocus();
    if (value.error !== null && this.readingEntry?.parent === request.parent_id && this.readingEntry) {this.readingEntry.resolve(); this.readingEntry = null;}
    this.notify();
    return () => {if (this.reads.get(request.parent_id)?.token === token) {this.reads.delete(request.parent_id); if (this.active) this.notify();}};
  }
  isDirectRequest(request: BranchRequest): boolean {
    return request.parent_id === this.pending.root_id || request.explicit === true || request.navigation?.lease() === true;
  }
  branchRead(parent_id: string): BranchRead {
    const request = this.requests.get(parent_id);
    const collected = this.reads.get(parent_id);
    const read = collected !== undefined && collected.request === request ? collected.value : null;
    const admission = this.admissionFailures.get(parent_id);
    const failed = admission?.request === request ? admission : null;
    const pending = read?.pending === true || this.scheduled.has(parent_id) && (request?.showPending === true || !this.windows.has(parent_id));
    return {pending, error: read?.error ?? failed?.error ?? null, occurrence: read?.occurrence ?? failed?.occurrence ?? null,
      retry: () => {
        if (!request || this.requests.get(parent_id) !== request) return;
        request.showPending = true; request.explicit = true;
        // renew navigation without replacing the collector's request identity.
        if (request.navigation) request.navigation.lease = this.lease();
        if (read?.error !== null && read?.error !== undefined) read.retry();
        else if (failed) {const window = this.proposals.get(parent_id); if (window) this.accept(parent_id, window);}
      }};
  }
  private connect(): void {
    const identity = (row: PendingOutlineField) => {
      if (!row.link || !row.parent_id || (row.link.endpoint_a === row.ref ? row.link.endpoint_b : row.link.endpoint_a) !== row.parent_ref) return;
      this.transfer(row.row_id, row.parent_id, row.link.link_id, row.origin);
      if (!row.pending && !row.hidden && row.settledRevision !== undefined) this.settleFold(row.row_id, row.parent_ref, row.link.link_id);
    };
    this.disconnect = this.pending.connect({
      history: this.history, notify: this.pendingChanged, capture: () => this.capture(),
      canRetain: () => this.commandFits(0, 0),
      rangeSnapshot: () => this.rangeSnapshot(), installRange: (plan, mayFocus, action) => this.installRange(plan, mayFocus, action),
      indented: count => this.announce(count === 1 ? "indented" : `indented ${count} items`),
      document: ref => this.writing(ref),
      occurrence: id => this.retained(id),
      displaced: (id, ref, reason) => this.reportDisplaced(id, ref, reason),
      focusedRow: () => this.focused ? this.selectionRow : null,
      observeOrigins: (ids, committed, when) => this.observeOrigins(ids, committed, when),
      prepared: (row, document) => {
        if (!this.documents.has(document.ref)) this.documents.set(document.ref, {document, captureBytes: 0, release: document.retain()});
        if (row.edge && row.parent_id) this.transfer(row.row_id, row.parent_id, row.edge.link_id, row.origin);
        this.binding.prepare(row.row_id, this.field(row.row_id, document));
      },
      publish: (documents, committed) => this.publishWriting(documents, committed),
      confirmed: (row, document) => {
        if (!this.active || !this.view || !this.handle?.canArrange() || !fieldById(this.view.state.doc, row.row_id)) return false;
        this.binding.refresh();
        return this.binding.document(row.row_id) === document;
      },
      identity: row => {
        if (!this.active) return;
        identity(row);
        if (this.view !== null) this.changed();
      },
    });
    for (const row of this.pending.fields.values()) identity(row);
    this.unbindFocus = this.history.bindFocus({publish: (documents, target, source, mayFocus, committed, action) => {
      this.publishWriting(documents, committed, target, source, mayFocus);
      if (mayFocus()) void committed.then(() => {if (this.active && !this.blockRange) {this.announce(action === "undo" ? "outline change undone" : "outline change redone"); this.notify();}}, () => {});
    },
      capture: () => this.capture(), refused: message => this.refuse(message), prepare: (targets, mayFocus, visibility) => this.prepare(targets, mayFocus, visibility),
      lease: () => this.lease()});
  }
  lease = () => {const at = this.intent, pane = this.paneInputLease?.(); return () => this.active && at === this.intent && (pane === undefined || pane());};
  revoke(): void {this.intent++; this.waiting?.resolve(); this.waiting = null;}
  /** Native tab chooses the focus destination. The existing request reconciles
   * this admitted entry only after the browser actually enters its host. */
  armNativeEntry(): void {
    this.waiting?.resolve(); this.waiting = null;
    const view = this.view;
    if (!this.active || !view || view.hasFocus() || this.selected.size || !this.handle?.canArrange()) return;
    const selection = view.state.selection;
    if (!(selection instanceof TextSelection)) return;
    const field = fieldAt(view.state.doc, selection.anchor), row = field ? this.rows.get(field.row_id) : null;
    if (!field || !row || !row.seed || !this.editableReady(row) || selection.from < field.from || selection.to > field.to) return;
    this.waiting = {row_id: row.row_id, selection: {anchor: selection.anchor - field.from + 1, head: selection.head - field.from + 1},
      lease: this.lease(), resolve() {}, native: {ref: row.ref, kind: field.kind}};
  }
  attachRoot(attachment: OutlineRootAttachment | null): void {this.rootAttachment = attachment; this.tryFocus();}
  annotation(row_id: string): OutlineAnnotationCapability {
    const existing = this.annotations.get(row_id); if (existing) return existing.capability;
    const value: {capability: OutlineAnnotationCapability; document: WritingDocument | null; attachment: OutlineRootAttachment | null; before: ((document: WritingDocument) => FocusSelection) | null} = {
      capability: {
        editor: document => {
          if (!this.active || this.filter.trim()) return null;
          const added = this.documents.has(document.ref) ? 0 : 1;
          if (!this.admitNew(added, (added ? 2 : 1) * Y.encodeStateAsUpdate(document.doc).byteLength)) {
            this.error = new OutlineActionRefusal({fact: "couldn’t open more writing here.", reason: AT_LIMIT}); this.notify(); return null;
          }
          if (!this.documents.has(document.ref)) this.documents.set(document.ref, {document, captureBytes: 0, release: document.retain()});
          value.document = document;
          const history = this.history.editor(document, this.origin(row_id));
          return {...history, record: (edit, admission) => history.record(edit, admission, {
            kind: "text", annotation: true, ...(row_id === this.pending.root_id ? {root: true} : {}), row_id, ref: document.ref,
            range: edit?.selectionAfter ?? this.selection, resolve: value.attachment?.handle.captureSelection() ?? null, resolveBefore: value.before ?? undefined,
          })};
        },
        attach: attachment => {value.attachment = attachment; if (row_id === this.pending.root_id) this.rootAttachment = attachment; this.tryFocus();},
        selection: at => {
          if (!value.attachment?.ownsFocus()) return;
          if (this.annotationRow !== row_id) this.history.boundary();
          this.annotationRow = row_id; this.referenceRow = null; this.selectionRow = row_id; this.selection = at; this.blockRange = null;
          this.focused = true; this.touchCommandsDismissed = false; this.handle?.setInputMode("text");
          this.pending.leaveDisplacedCaret(row_id);
          value.before = value.attachment.handle.captureSelection(); this.syncMetadata(); this.notify();
        },
        blur: () => {queueMicrotask(() => {if (!value.attachment?.ownsFocus() && this.annotationRow === row_id && !(document.activeElement instanceof Element && document.activeElement.closest("[data-outline-commands]"))) this.setFocused(false);});},
        split: (document, displayed) => this.splitAnnotation(row_id, document, displayed),
        link: (target, label) => {
          const document = value.document; if (!document || !this.active) return;
          const before = this.annotationBookmark(row_id), child_id = crypto.randomUUID();
          const admitted = this.history.insertReference({placement: {parent_ref: document.ref, parent: document, after_ref: null, before_ref: null},
            occurrence: {row_id: child_id, parent_id: row_id, after_id: null, before_id: null}, target, label, change: {before, after: before}});
          void admitted.link.then(link => {if (this.active && link) {this.transfer(child_id, row_id, link.link_id, this.origin(child_id)); this.changed();}}, () => {});
          void admitted.result.catch(error => {this.error = error instanceof LinkInputRefusal ? new OutlineActionRefusal(error.line) : error; this.notify();});
        },
      }, document: null, attachment: null, before: null,
    };
    this.annotations.set(row_id, value); return value.capability;
  }
  private annotationBookmark(row_id: string): InputBookmark {
    const value = this.annotations.get(row_id);
    return value?.document ? {kind: "text", annotation: true, ...(row_id === this.pending.root_id ? {root: true} : {}), row_id, ref: value.document.ref,
      range: this.selection, resolve: value.attachment?.handle.captureSelection() ?? null} : null;
  }
  private async splitAnnotation(row_id: string, source: WritingDocument, displayed: DisplayedSplit): Promise<boolean> {
    if (!this.active || this.preparing || this.filter.trim() || this.annotations.get(row_id)?.document !== source || !this.annotations.get(row_id)?.attachment) return false;
    const sourceRow = this.rows.get(row_id), window = this.windows.get(row_id);
    const children = [...this.rows.values()].filter(row => row.parent_id === row_id && !row.seed && !row.root);
    const first = children[0], frontier = window && (this.slices.get(row_id) ?? [window]).find(part => part.data.start_rank === 0 || part.data.total === 0);
    if (first?.gap || window && !frontier || !window && !this.physicalOrder(row_id, source.ref, null)) {
      if (first?.gap) {this.loadGap(first.row_id, "first"); this.refuse("loading the adjacent links. repeat the command when ready.");}
      else this.loadOrder(row_id);
      return false;
    }
    const site = this.birthSite(row_id, source.ref, null, first?.row_id ?? null, sourceRow && !sourceRow.root ? row_id : null);
    if (!site) return false;
    const {suffix, update} = splitDisplayed(displayed), id = crypto.randomUUID();
    const row: PendingOutlineField = {row_id: id, parent_id: row_id, parent_ref: source.ref, after_id: null, before_id: first?.row_id, ref: site.ref, link: null,
      edge: site.edge, kind: "body", body: suffix, hidden: false, pending: true, origin: this.origin(id)};
    try {
      if (!this.stageNote(row, site, {document: source, update}, this.annotationBookmark(row_id), this.pending.bookmark(row, {anchor: 1, head: 1}), this.history.origin.credit())) return false;
      if (row_id !== this.pending.root_id) this.pressFold(row_id, true);
      this.changed("semantic"); void this.focus(id, {anchor: 1, head: 1}); return true;
    } catch (error) {
      if (error instanceof CommandTooLargeError) this.refuse("this split exceeds the local writing limit"); else {this.error = error; this.notify();}
      return false;
    }
  }
  get rootDocument(): WritingDocument | null {
    if (this.canonicalRoot !== null && !this.rootResource(this.windows.get(this.pending.root_id))) return null;
    return this.documents.get(this.rootRef)?.document ?? null;
  }
  rootHistory(): EditorHistory | null {
    const document = this.rootDocument; if (!document) return null;
    if (this.rootHistoryEntry?.document === document) return this.rootHistoryEntry.history;
    const history = this.history.editor(document, this.origin(this.pending.root_id));
    const entry: EditorHistory = {...history, record: (edit, admission) => {
      const before = this.rootSelectionBefore;
      history.record(edit, admission, {kind: "text", root: true, row_id: this.pending.root_id, ref: this.rootRef,
        range: edit?.selectionAfter ?? this.selection,
        resolve: this.rootAttachment?.handle.captureSelection() ?? null, resolveBefore: before ?? undefined});
    }};
    this.rootHistoryEntry = {document, history: entry}; return entry;
  }
  onRootSelectionChange = (at: {anchor: number; head: number}): void => {
    if (this.reading === null && this.rootAttachment?.ownsFocus()) {
      if (this.selectionRow !== this.pending.root_id) this.history.boundary();
      this.selectionRow = this.pending.root_id; this.annotationRow = null; this.referenceRow = null; this.selection = at; this.blockRange = null; this.handle?.setInputMode("text"); this.announcement = ""; this.focused = true;
      this.pending.leaveDisplacedCaret(this.pending.root_id);
      this.rootSelectionBefore = this.rootAttachment.handle.captureSelection(); this.syncMetadata(); this.notify();
    }
    this.tryFocus();
  };
  blurRoot(): void {if (this.selectionRow === this.pending.root_id && !this.rootAttachment?.ownsFocus()) this.setFocused(false);}
  setHandle(handle: NoteEditorHandle | null): void {this.handle = handle; if (handle) {handle.setInputMode(this.blockRange ? "blocks" : "text"); this.refresh();}}
  setView(view: EditorView | null): void {
    this.view = view;
    if (view) {
      view.dom.addEventListener("keydown", this.blockKey, true);
      for (const name of ["beforeinput", "compositionstart", "drop"])
        view.dom.addEventListener(name, this.blockInput, true);
      for (const name of CLIPBOARD_EVENTS) window.addEventListener(name, this.blockClipboard, true);
      window.addEventListener("keydown", this.removalFence, true); window.addEventListener("beforeinput", this.removalFence, true);
      window.addEventListener("keyup", this.releaseKeys, true); window.addEventListener("blur", this.releaseKeys);
      this.presentation = true;
      this.resize?.disconnect();
      this.resize = new ResizeObserver(() => {
        const style = getComputedStyle(view.dom);
        const signature = [view.dom.getBoundingClientRect().width, style.font, style.lineHeight, style.letterSpacing,
          style.getPropertyValue("--outline-disclose"), style.getPropertyValue("--outline-sign"), style.getPropertyValue("--outline-indent")].join("|");
        if (this.layoutSignature !== null && this.layoutSignature !== signature) this.invalidateMeasurements();
        this.layoutSignature = signature;
        const finish = this.layoutTransaction();
        try {this.publishLayout();} finally {finish();}
        this.planViewport(); this.notify();
      });
      this.resize.observe(view.dom);
      document.fonts.addEventListener("loadingdone", this.invalidateMeasurements);
      document.addEventListener("selectionchange", this.readNativeSelection);
      // One line of the root's type is the estimate before any row is measured; gaps built without it are rebuilt.
      if (this.rootPitch(view) !== this.viewport.pitch) this.invalidateMeasurements();
      this.project("initial");
      this.publishLayout();
      if (this.selectionRow === null && !this.selected.size) {
        const tr = view.state.tr.setMeta(outlineTransactionSource, "projection");
        if (this.setNativeEntry(tr)) view.dispatch(tr);
      }
      this.tryFocus();
    }
    else {document.removeEventListener("selectionchange", this.readNativeSelection); this.nativeSelection = null; document.fonts.removeEventListener("loadingdone", this.invalidateMeasurements); this.resize?.disconnect(); this.resize = null; this.frame = null; this.releaseKeys(); for (const name of CLIPBOARD_EVENTS) window.removeEventListener(name, this.blockClipboard, true); window.removeEventListener("keydown", this.removalFence, true); window.removeEventListener("beforeinput", this.removalFence, true); window.removeEventListener("keyup", this.releaseKeys, true); window.removeEventListener("blur", this.releaseKeys);}
  }
  readLayout(): {revision: number; height: number; geometry: AnchorGeometry} {
    return {revision: this.viewport.revision, height: this.viewport.height, geometry: this.geometry};
  }
  private presentationProtected(): boolean {
    const risk = this.pending.risk();
    return risk.changed || risk.unconfirmed || this.pending.error !== null || this.reading !== null || this.nativeSelection !== null || this.selected.size > 0 ||
      this.view?.hasFocus() === true || this.rootAttachment?.ownsFocus() === true || this.view !== null && this.handle?.canReplaceProjection() === false ||
      [...this.documents.values()].some(held => held.captureBytes > 0 || held.document.hasPendingEdits()) || this.binding.capturedRows().length > 0 ||
      this.view !== null && ownsOverlayFocus(this.view.dom, document.activeElement) ||
      [...this.mounts.values()].some(mount => mount.dom.dataset.dragging === "true");
  }
  retainsSession(): boolean {return this.history.hasRetained() || this.presentationProtected();}
  releasePresentation(): boolean {
    if (!this.presentation) return true;
    if (this.presentationProtected()) return false;
    this.presentation = false;
    this.revoke();
    for (const parent of this.requests.keys()) this.versions.set(parent, (this.versions.get(parent) ?? 0) + 1);
    this.proposals.clear(); this.scheduled.clear(); this.reads.clear(); this.admissionFailures.clear();
    for (const parent of this.requests.keys()) if (parent !== this.pending.root_id) this.requests.delete(parent);
    this.windows.clear(); this.slices.clear(); this.admittedRequests.clear();
    this.binding.update(new Map(), this.history.retainedOccurrences());
    for (const held of this.documents.values()) held.release(); this.documents.clear();
    for (const release of this.historyLeases.values()) release(); this.historyLeases.clear();
    const retained = this.history.retainedRows();
    for (const id of this.occurrences.keys()) if (!retained.has(id)) this.occurrences.delete(id);
    this.rows.clear(); this.annotations.clear(); this.rootHistoryEntry = null; this.presentationAllowance.changed();
    this.selectionRow = null; this.annotationRow = null; this.referenceRow = null;
    return true;
  }
  holdReadingWindow(row_id: string | null): () => void {
    const anchor = row_id === null ? [...this.rows.values()].find(row => !row.root && !row.gap) : this.rows.get(row_id);
    const parent = anchor?.parent_id ?? this.pending.root_id;
    const part = this.slices.get(parent)?.find(window => anchor?.link && window.rows.some(row => row.link?.link_id === anchor.link!.link_id)) ?? this.slices.get(parent)?.[0];
    const snapshot = part ? this.readingWindow(parent, part, anchor?.row_id ?? null) : null;
    const token = {};
    this.reading = {token, rows: new Map(), before: null, after: null, ...snapshot, parent, pending: snapshot === null,
      rootVisible: this.windows.get(this.pending.root_id)?.rootResource?.visible === true};
    this.changed("semantic");
    return () => {
      if (this.reading?.token !== token) return;
      this.reading = null; this.readingContinuation = null; this.readingEntry?.resolve(); this.readingEntry = null; this.binding.refresh(); this.refresh(); this.notify();
    };
  }
  /** Replacing the old gap may blur its control before the fresh row is focused.
   * Subsequent input invalidates this lease before a real departure blurs it. */
  ownsReadingHandoff(): boolean {
    const continuation = this.readingContinuation;
    return continuation !== null && this.reading?.token === continuation.token && continuation.lease() && document.hasFocus();
  }
  /** Opaque owner of the current reading frame; null after departure. */
  readingFrame(): object | null {return this.reading;}
  /** Freeze displayed progress, not the later viewport's overlapping proof. */
  private readingWindow(parent: string, window: OutlineWindow, anchor: string | null): ReadingWindow | null {
    const displayed = [...this.rows.values()].filter(row => row.parent_id === parent && !row.row_id.startsWith("reading:"));
    if (window.rows.length === 0) {
      if (!provesEmptyOutline(window)) return null;
      const seed = displayed.find(row => row.seed);
      return {rows: new Map(seed ? [[seed.row_id, seed]] : []), before: null, after: null};
    }
    const indices = new Map(window.rows.map((row, index) => [row.link!.link_id, index]));
    const indexOf = (row: OutlineRow | undefined): number => row?.link ? indices.get(row.link.link_id) ?? -1 : -1;
    const at = anchor === null ? displayed.findIndex(row => indexOf(row) >= 0) : displayed.findIndex(row => row.row_id === anchor && indexOf(row) >= 0);
    if (at < 0) return null;
    let from = at, to = at;
    while (from > 0 && indexOf(displayed[from - 1]) >= 0 && indexOf(displayed[from - 1]) === indexOf(displayed[from]) - 1) from--;
    while (to + 1 < displayed.length && indexOf(displayed[to + 1]) >= 0 && indexOf(displayed[to + 1]) === indexOf(displayed[to]) + 1) to++;
    const first = indexOf(displayed[from]), last = indexOf(displayed[to]);
    const before = window.rows[first - 1], after = window.rows[last + 1];
    return {rows: new Map(displayed.slice(from, to + 1).map(row => [row.row_id, row])),
      before: before?.link ?? window.beforeEdge, after: after?.link ?? window.afterEdge};
  }
  setViewport(range: {top: number; bottom: number}): void {
    this.planViewport(range);
  }
  private anchorFor(row: OutlineRow): string | null {
    if (!row.link) return null;
    const path = [row.link.link_id];
    for (let parent = row.parent_id ? this.rows.get(row.parent_id) ?? this.occurrences.get(row.parent_id) : undefined; parent && !parent.root;
      parent = parent.parent_id ? this.rows.get(parent.parent_id) ?? this.occurrences.get(parent.parent_id) : undefined)
      path.unshift(parent.link?.link_id ?? parent.row_id);
    return path.join("/");
  }
  /** One line and its two row pads, in pixels. */
  private rootPitch(view: EditorView): number {
    const pitch = parseFloat(getComputedStyle(view.dom).getPropertyValue("--outline-row-pitch"));
    if (!(pitch > 0)) throw new Error("an outline's root must stand in the reader role, with a computed row pitch");
    return pitch;
  }
  private invalidateMeasurements = (): void => {
    const finish = this.layoutTransaction();
    try {
      if (this.view) this.viewport.pitch = this.rootPitch(this.view);
      this.viewport.invalidateMeasurements();
      for (const parent of this.branchHeights.keys()) this.branchHeights.set(parent, this.viewport.estimatedHeight(parent));
      this.rebuild(); this.publishLayout();
    } finally {finish();}
    this.planViewport(); this.notify();
  };
  private publishLayout(): void {
    const view = this.view;
    if (!view) return;
    const rows = [...this.rows.values()].filter(row => !row.root), estimate = this.viewport.estimate;
    this.viewport.publish(rows.map(row => ({id: row.row_id, anchor: this.anchorFor(row), parent: row.parent_id, link: row.link?.link_id ?? null, gapHeight: row.gap ? row.gapHeight ?? this.viewport.estimate : null})),
      new Map([...this.mounts].map(([id, mount]) => [id, mount.dom])));
    for (const row of rows) {
      const mount = this.mounts.get(row.row_id);
      if (mount && row.parent_id && row.link) this.viewport.measured(row.parent_id, row.link.link_id, mount.dom.getBoundingClientRect().height);
      if (mount) this.resize?.observe(mount.dom);
    }
    // A measurement that moves the estimate re-cuts the gaps built from the old one, in this same layout.
    if (this.viewport.estimate !== estimate) {this.rebuild(); this.publishLayout(); return;}
    const branchHeights = new Map<string, number>();
    for (const metric of this.viewport.metrics) for (let parent = metric.parent; parent && parent !== this.pending.root_id; parent = this.parent(parent))
      branchHeights.set(parent, (branchHeights.get(parent) ?? 0) + metric.height);
    // An admitted branch can show no rows while its former child remains in the last read.
    for (const parent of this.slices.keys()) if (!branchHeights.has(parent)) this.branchHeights.delete(parent);
    for (const [parent, height] of branchHeights) this.branchHeights.set(parent, height);
    const port = view.dom.closest<HTMLElement>('[data-pane-content][data-body-mode="standard"]');
    if (!port) {this.frame = null; return;}
    const metrics = this.viewport.metrics.map(metric => ({...metric})), positions = new Map(metrics.flatMap(metric => metric.anchor ? [[metric.anchor, metric] as const] : []));
    const missing = new Set(this.missingAnchors);
    const failed = [...this.requests.keys()].filter(id => this.branchRead(id).error !== null).flatMap(id => {
      if (id === this.pending.root_id) return [""];
      const row = this.rows.get(id) ?? this.occurrences.get(id), anchor = row ? this.anchorFor(row) : null;
      return anchor === null ? [] : [anchor];
    });
    const origin = view.dom.getBoundingClientRect().top - port.getBoundingClientRect().top - port.clientTop + port.scrollTop;
    this.frame = {revision: this.viewport.revision, root: view.dom, scrollport: port, origin, anchors: [...positions.keys()],
      firstVisible: (top, bottom) => {
        const item = metrics.find(metric => metric.anchor !== null && metric.measured && metric.top + metric.height > top && metric.top < bottom);
        return item?.anchor ? {id: item.anchor, offset: item.top} : null;
      },
      position: (id): AnchorPosition => {
        const metric = positions.get(id);
        if (metric) return metric.measured ? {kind: "ready", offset: metric.top} : {kind: "pending", estimate: metric.top};
        if (failed.some(prefix => prefix === "" || id.startsWith(`${prefix}/`))) return {kind: "failed"};
        return missing.has(id) ? {kind: "missing"} : {kind: "pending", estimate: null};
      }};
  }
  private planViewport(range?: {top: number; bottom: number}): void {
    if (range) this.viewportRange = range;
    if (!this.presentation || !this.view?.dom.isConnected || !this.view.dom.getClientRects().length || this.handle?.canReplaceProjection() === false) return;
    if (!range && this.frame) {
      const top = this.frame.scrollport.scrollTop - this.frame.origin;
      this.viewportRange = {top, bottom: top + this.frame.scrollport.clientHeight};
    }
    const top = this.viewportRange.top - this.rowOverscan, bottom = this.viewportRange.bottom + this.rowOverscan;
    const wanted = new Set(this.protectedRows());
    const near = this.viewport.metrics.filter(metric => metric.top + metric.height >= top && metric.top <= bottom);
    for (const metric of near) {
      const needed = metric.gap ? metric.parent : metric.id;
      if (needed !== null) wanted.add(needed);
    }
    for (const id of [...wanted]) for (let parent = this.parent(id); parent; parent = this.parent(parent)) wanted.add(parent);
    let changed = false, topology = false;
    for (const metric of near) if (metric.parent && this.gaps.get(metric.id)?.waiting && this.dormantBranches.delete(metric.parent)) {
      const fraction = (Math.max(metric.top, this.viewportRange.top) - metric.top) / Math.max(1, metric.height);
      const range = this.viewport.rangeFor(metric.parent, fraction);
      if (range) this.wakingRanges.set(metric.parent, range);
      topology = true;
    }
    const caret = this.unobservedCaretPlacement();
    for (const [parent, parts] of this.slices) {
      const request = this.requests.get(parent);
      if (!request || this.branchRead(parent).error !== null || request.navigation) continue;
      const ranges: OutlineRange[] = [];
      const admitted = this.admittedRequests.get(parent) ?? request;
      for (const anchor of this.anchorDemands) {
        let scope = anchor.parent;
        for (const link of anchor.path) {
          const id = this.id(scope, link);
          if (!this.rows.has(id)) {if (scope === parent) ranges.push({start_rank: null, cursor: null, anchor_link_id: link, limit: 32}); break;}
          scope = id;
        }
      }
      for (const [index, part] of parts.entries()) {
        const selected = part.rows.flatMap((item, at) => wanted.has(this.id(parent, item.link!.link_id)) ? [at] : []);
        if (!selected.length) continue;
        if (this.rowOverscan > 0) ranges.push(admitted.ranges?.[index] ?? {start_rank: null, cursor: admitted.cursor, anchor_link_id: admitted.anchor, limit: admitted.limit});
        else {
          const from = Math.min(...selected), to = Math.max(...selected), limit = to - from + 1;
          ranges.push({start_rank: null, cursor: null, anchor_link_id: from === 0 && part.beforeEdge === null ? null : part.rows[from + Math.floor(limit / 2)]!.link!.link_id, limit});
        }
      }
      for (const metric of near) {
        const gap = this.gaps.get(metric.id);
        if (metric.parent !== parent || !gap || metric.id.startsWith("reading:")) continue;
        const limit = Math.max(1, Math.min(32, Math.ceil((bottom - top) / Math.max(1, this.viewport.estimate))));
        const range = this.viewport.rangeAt(parent, gap, Math.max(0, (this.viewportRange.top + this.viewportRange.bottom) / 2 - metric.top), limit);
        if (!ranges.some(before => before.start_rank === range.start_rank &&
          before.anchor_link_id === range.anchor_link_id && before.cursor === range.cursor)) ranges.push(range);
      }
      if (caret?.parent_id === parent) {
        const covering = request.ranges?.find(range => targetsLink(range, caret.link_id));
        if (covering && !ranges.some(range => targetsLink(range, caret.link_id))) ranges.push(covering);
      }
      // A focused title keeps its root proof, not unrelated offscreen bodies.
      if (!ranges.length && parent === this.pending.root_id && this.rowOverscan === 0)
        ranges.push({start_rank: null, cursor: null, anchor_link_id: null, limit: 1});
      if (!ranges.length) {
        // An empty branch has no rows to virtualize. Its subscription observes the next filing.
        if (parent !== this.pending.root_id && parts[0]!.data.total > 0 && this.branchHeights.has(parent) && !this.protectedDescendants(parent)) {
          this.dormantBranches.add(parent); this.requests.delete(parent); this.windows.delete(parent); this.slices.delete(parent); this.admittedRequests.delete(parent);
          this.proposals.delete(parent); this.versions.set(parent, (this.versions.get(parent) ?? 0) + 1); topology = true;
        }
        continue;
      }
      const previous = request.ranges ?? [{start_rank: null, cursor: request.cursor, anchor_link_id: request.anchor, limit: request.limit}];
      if (JSON.stringify(previous) === JSON.stringify(ranges)) continue;
      this.request({...request, ranges}); changed = true;
    }
    if (topology) {this.rebuild(); this.publishLayout(); this.retirePresentationDocuments();}
    if (changed || topology) this.notify();
  }
  private retirePresentationDocuments(): void {
    const keep = this.refs(this.windows);
    for (const [ref, held] of this.documents) if (!keep.has(ref) && held.captureBytes === 0 && !held.document.hasPendingEdits()) {
      this.historyLeases.get(ref)?.(); this.historyLeases.delete(ref); held.release(); this.documents.delete(ref);
    }
  }
  private demand(parent: string, path: readonly string[]): () => void {
    const anchor = {parent, path};
    this.anchorDemands.add(anchor); this.demandAnchors();
    return () => {if (this.anchorDemands.delete(anchor)) this.planViewport();};
  }
  private demandAnchors(): void {
    for (const anchor of this.anchorDemands) {
      const path = anchor.path;
      let parent = anchor.parent;
      for (let index = 0; index < path.length; index++) {
        const link = path[index]!, id = this.id(parent, link), row = this.rows.get(id), request = this.requests.get(parent);
        if (!row && request) {
          const ranges = [...(request.ranges ?? [{start_rank: null, cursor: request.cursor, anchor_link_id: request.anchor, limit: request.limit}])];
          if (!ranges.some(range => range.anchor_link_id === link)) {this.request({...request, ranges: [...ranges, {start_rank: null, cursor: null, anchor_link_id: link, limit: 32}]}); this.notify();}
          else if (anchor.parent === this.pending.root_id && this.admittedRequests.get(parent) === request && !this.windows.get(parent)?.rows.some(item => item.link?.link_id === link)) this.missingAnchors.add(path.join("/"));
          break;
        }
        if (!row) break;
        if (this.dormantBranches.delete(id)) this.changed();
        if (index < path.length - 1 && row.ref && !row.terminal && !this.opened.has(id)) {this.pressFold(id, true); this.changed();}
        parent = id;
      }
    }
  }
  setFocused(value: boolean): void {this.focused = value; if (value) this.touchCommandsDismissed = false; else {this.pending.leaveDisplacedCaret(null); this.releaseKeys(); this.refresh();} this.notify();}
  withdraw(): void {
    // the retained header settles a departure after its pointer activation.
    if (this.selectionRow === this.pending.root_id && this.rootAttachment?.ownsFocus()) return;
    this.referenceRow = null;
    this.pending.leaveDisplacedCaret(null);
    this.releaseKeys(); this.announcement = ""; this.focused = false; this.blockRange = null; this.handle?.setInputMode("text"); this.refresh(); this.syncMetadata(); this.notify();
  }
  ownsInteraction(target: EventTarget | null): boolean {return target instanceof Element && (target.closest(`[data-outline-session="${this.pending.root_id}"]`) !== null || target.closest("[data-outline-commands]") !== null || this.view !== null && ownsOverlayFocus(this.view.dom, target));}
  onSelectionChange = (row_id: string, at: {anchor: number; head: number}) => {
    // Keyup and composition/query release retry the same certified entry. Its
    // dispatch notifies with the settled selection; this call's old args do not.
    if (this.waiting?.native) {this.tryFocus(); return;}
    if (this.blockRange === null) {
      if (this.selectionRow !== row_id) this.history.boundary();
      this.selectionRow = row_id; this.selection = at;
      this.annotationRow = null;
      if (this.referenceRow !== null && this.referenceRow !== row_id) {this.referenceRow = null; this.changed("semantic");}
    }
    this.focused = this.view?.hasFocus() ?? false; this.pending.leaveDisplacedCaret(row_id); this.syncMetadata(); this.notify(); if (this.deferred) this.refresh(); else this.project();
    this.tryFocus();
  };
  private changed(reason: ProjectionReason = "projection"): void {this.rebuild(reason); this.publishLayout(); this.demandAnchors(); this.planViewport(); this.notify();}
  refresh(): void {
    this.rebuild();
    if (this.handle?.canReplaceProjection()) {if (this.nativeRangeRefusal()) this.restoreNativeSelection(); this.binding.refresh(); this.pending.resume(); for (const [id, window] of this.proposals) this.resumeAdmission(id, window);}
  }
  /** IME visibility controls presentation, never DOM focus or input authority. */
  setTouchCommandsVisible(visible: boolean): void {
    if (this.touchCommandsDismissed === !visible) return;
    this.touchCommandsDismissed = !visible; this.notify();
  }
  revealTouchCommands(event: Event): void {
    if (event instanceof KeyboardEvent && ["Alt", "AltGraph", "Control", "Meta", "Shift", "Tab"].includes(event.key)) return;
    const target = event.target, host = this.view?.dom;
    if (!(target instanceof Element) || !host || target.closest(".ProseMirror") !== host || !isTextEntryTarget(target)) return;
    if (target !== host) {
      const field = target.closest<HTMLElement>("[data-outline-field]");
      if (!field?.isContentEditable || target.closest("button, input, textarea, select, a[href]")) return;
    }
    this.setTouchCommandsVisible(true);
  }
  private id(parent: string, link: string): string {
    const key = `${parent}/${link}`;
    let row = this.identities.get(key); if (!row) {row = {id: crypto.randomUUID(), origin: this.history.typingOrigin()}; this.identities.set(key, row);} return row.id;
  }
  private origin(id: string): unknown {
    const pending = this.pending.fields.get(id); if (pending) return pending.origin;
    const row = [...this.identities.values()].find(row => row.id === id); if (row) return row.origin;
    const created = {id, origin: this.history.typingOrigin()}; this.identities.set(`row:${id}`, created); return created.origin;
  }
  private transfer(id: string, parent_id: string, link_id: string, origin: unknown): void {
    const key = `${parent_id}/${link_id}`;
    for (const [other, row] of this.identities) if (other !== key && row.id === id) this.identities.set(other, {id: crypto.randomUUID(), origin: this.history.typingOrigin()});
    this.identities.set(key, {id, origin});
  }
  private protectField(row_id: string): void {
    const field = this.pending.fields.get(row_id), document = field?.ref ? this.writing(field.ref) : null;
    if (!field || field.kind === "reference" || !document) return;
    this.pending.freeze(field, document);
  }
  private prepare(targets: readonly OccurrenceBookmark[], _mayFocus: () => boolean,
    visibility: OutlineVisibility): (committed: Promise<LocalCommit>) => void {
    const acknowledgements: ((committed: Promise<LocalCommit>) => void)[] = [];
    const shown = [...targets, ...visibility.show], hidden = visibility.hide.filter(source => !shown.some(target => target.row_id === source.row_id));
    for (const target of [...hidden, ...shown]) {
      const row = this.rows.get(target.row_id) ?? this.occurrences.get(target.row_id);
      if (!row || row.root || !row.ref) continue;
      const placement = shown.includes(target) ? target.placement : null, current = this.pending.fields.get(row.row_id), receiptOwner = {};
      const parent_id = placement?.parent_id ?? row.parent_id, parent_ref = placement?.parent_ref ?? row.parent_ref;
      const observed = target.link && "link_id" in target.link ? target.link : null;
      const compatible = row.link && (row.link.endpoint_a === row.ref ? row.link.endpoint_b : row.link.endpoint_a) === parent_ref ? row.link : null;
      this.pending.fields.set(row.row_id, {...current, row_id: row.row_id, ref: row.ref, parent_id, parent_ref,
        after_id: placement?.after_id ?? null, before_id: placement?.before_id ?? undefined, link: observed ?? compatible,
        kind: row.kind, resource: row.resource, body: current?.body ?? this.body(row.row_id), pending: row.kind !== "reference", hidden: placement === null, visibilityOwner: target.visibilityOwner,
        origin: row.origin, relocating: placement ? crypto.randomUUID() : undefined, previousParent: current?.relocating ? current.previousParent : row.parent_id,
        previousParentRef: current?.relocating ? current.previousParentRef : row.parent_ref, settledRevision: undefined, receiptOwner});
      this.protectField(row.row_id);
      if (placement) {
        this.pending.place(row.row_id, placement.after_id, placement.before_id);
        if (target.link) this.pending.restoreRelationship(row.row_id, target.link);
        if (observed) this.transfer(row.row_id, placement.parent_id, observed.link_id, row.origin);
        if (placement.parent_id !== this.pending.root_id) this.pressFold(placement.parent_id, true);
      }
      acknowledgements.push(committed => this.pending.acknowledge(row.row_id, receiptOwner, committed));
    }
    this.changed("semantic");
    return committed => {for (const acknowledge of acknowledgements) acknowledge(committed);};
  }
  private installRange(plan: RangePlan, mayFocus: () => boolean, action: "undo" | "redo" | null): void {
    if (!this.active) return;
    // The destination opens whatever the lease says: a later key moves the caret on, never hides the row just placed.
    for (const {after, before, merged} of plan.changes) {
      const old = this.rows.get(before.row_id) ?? this.occurrences.get(before.row_id);
      if (after && (old?.parent_ref ?? before.parent_ref) !== after.parent_ref) {
        this.opened.delete(before.row_id);
        this.seen.delete(before.row_id);
      }
      if (after && after.parent_id !== this.pending.root_id) this.pressFold(after.parent_id, true);
      if (merged?.former && this.opened.delete(merged.former)) this.pressFold(before.row_id, true);
    }
    this.changed("semantic");
    if (mayFocus()) {
      void this.restoreInput(plan.selection_after, mayFocus);
      if (action !== null && !this.blockRange) this.announce(action === "undo" ? "outline change undone" : "outline change redone");
      // a cut's remove carries the cut's own bookmark object through planning and history to this receipt.
      else if (action === null && plan.command === "remove") this.announce(this.cutting !== null && plan.selection_before === this.cutting
        ? plan.changes.length === 1 ? "cut" : `cut ${plan.changes.length} items` : `removed from this outline${this.blockRange ? `. ${this.announcement}` : ""}`);
      // a drop says nothing: its ghost named the parent. the count its restored selection just spoke is withdrawn with it.
      else if (action === null && plan.command === "place") this.announcement = "";
      else if (action === null && plan.command !== "indent" && plan.command !== "outdent") this.announce(this.placed(plan));
    }
    this.notify();
  }
  private restoreInput(bookmark: InputBookmark, mayFocus = this.lease()): Promise<void> {
    if (!mayFocus()) return Promise.resolve();
    if (bookmark?.kind === "blocks") {
      const row_ids = bookmark.row_ids.filter(id => this.rows.has(id) && !this.pending.fields.get(id)?.hidden);
      if (row_ids.length) {
        this.setRange({anchor_id: row_ids.includes(bookmark.anchor_id) ? bookmark.anchor_id : row_ids[0]!,
          head_id: row_ids.includes(bookmark.head_id) ? bookmark.head_id : row_ids[row_ids.length - 1]!, row_ids});
        return Promise.resolve();
      }
    } else if (bookmark?.annotation) {
      this.waiting?.resolve();
      return new Promise(resolve => {this.waiting = {row_id: bookmark.row_id, selection: bookmark.resolve ?? bookmark.range, annotation: true, lease: mayFocus, resolve}; this.tryFocus();});
    } else if (bookmark && !this.pending.fields.get(bookmark.row_id)?.hidden) {
      if (this.rows.has(bookmark.row_id)) return this.focus(bookmark.row_id, bookmark.resolve ?? bookmark.range, mayFocus);
      const row = this.occurrences.get(bookmark.row_id), anchor = row ? this.anchorFor(row) : null;
      if (anchor !== null) {
        const release = this.geometry.demand(anchor);
        this.revealAnchor(anchor, false);
        return this.focus(bookmark.row_id, bookmark.resolve ?? bookmark.range, mayFocus).finally(release);
      }
    }
    this.blockRange = null; this.handle?.setInputMode("text");
    const fallback = [...this.rows.values()].find(row => row.seed && row.parent_id === this.pending.root_id) ?? this.rows.get(this.pending.root_id);
    return fallback ? this.focus(fallback.row_id, {anchor: 1, head: 1}, mayFocus) : Promise.resolve();
  }
  private writing(ref: string): WritingDocument | null {
    return this.documents.get(ref)?.document ?? [...this.pending.fields.values()].filter(row => row.ref === ref).map(row => this.pending.document(row.row_id)).find(document => document !== null)
      ?? this.history.retainedDocuments().find(document => document.ref === ref) ?? null;
  }
  private retained(id: string): import("./outlinePending").PendingOutlineField | null {
    const pending = this.pending.fields.get(id); if (pending) return pending;
    const row = this.rows.get(id); if (!row) return null;
    return {row_id: id, parent_id: row.parent_id, parent_ref: row.parent_ref, after_id: null, ref: row.ref, link: row.link, kind: row.kind,
      resource: row.resource, body: row.kind === "reference" ? emptyBody() : this.binding.body(id), hidden: false, pending: false, origin: row.origin};
  }
  private publishWriting(documents: readonly WritingDocument[], committed: Promise<LocalCommit>, target?: InputBookmark, source?: InputBookmark, mayFocus = this.lease()): void {
    if (!this.active || !this.view) return;
    const active = this.selectionRow ? this.rows.get(this.selectionRow) : null, resolve = this.annotationRow ? null : active && (active.root ? this.rootAttachment?.handle : this.handle)?.captureSelection();
    for (const document of documents) {
      if (!this.documents.has(document.ref)) this.documents.set(document.ref, {document, captureBytes: 0, release: document.retain()});
      for (const [id, field] of this.pending.fields) if (field.ref === document.ref && field.kind !== "reference") {
        if (!this.pending.document(id) && field.pending) this.pending.freeze(field, document);
        this.binding.prepare(id, this.field(id, document));
        this.pending.fields.set(id, {...field, body: field.kind === "title" ? bodyText(document.doc.getText("title").toString()) : readBody(document.doc)});
      }
    }
    this.binding.publish(documents, committed);
    if (active?.ref && resolve && documents.some(document => document.ref === active.ref)) {
      const at = resolve(this.writing(active.ref)!);
      const end = docFromBody(active.root ? this.body(active.row_id) : this.binding.body(active.row_id)).firstChild!.content.size + 1;
      this.selection = at === "end" ? {anchor: end, head: end} : at;
    }
    this.changed("semantic");
    if (target !== undefined && mayFocus()) void this.restoreInput(target, mayFocus);
  }
  private reportDisplaced(id: string, ref: string, reason: string): void {
    if (this.originNotices.get(id) === "reported") return;
    this.originNotices.set(id, "reported");
    this.onDisplacedNote(ref, reason);
  }
  /** Capture the originating view for feedback. A vanished ancestor never constrains the write. */
  private observeOrigins(ids: readonly string[], committed: Promise<LocalCommit | void>, when?: "applied" | "skipped"): void {
    const paths = ids.flatMap(id => {
      const field = this.retained(id); if (!field?.ref) return [];
      const refs = new Set<string>(), links = new Set<string>(), owners = new Map<string, Promise<LocalCommit> | undefined>();
      let row: PendingOutlineField | null = field;
      while (row && row.parent_id !== null && !owners.has(row.row_id)) {
        refs.add(row.parent_ref); owners.set(row.row_id, this.pending.currentPlacement(row.row_id));
        const edge = row.edge ?? row.link;
        if (edge) links.add(edge.link_id);
        row = this.retained(row.parent_id);
      }
      const branch = this.rows.get(id)?.branch;
      for (const edge of branch?.traversedEdgeIds ?? []) links.add(edge);
      for (const ref of branch?.ancestors.keys() ?? []) refs.add(ref);
      if (!links.size) return [];
      if (!this.originNotices.has(id)) this.originNotices.set(id, "watching");
      return [{id, ref: field.ref, refs, links, owners}];
    });
    if (!paths.length) return;
    void committed.then(async receipt => {
      if (when && when !== (receipt?.placement?.kind ?? "applied")) return;
      const latest = () => paths.filter(path => [...path.owners].every(([id, old]) => {
        const current = this.pending.currentPlacement(id); return current === undefined || current === old;
      }));
      const requested = latest(); if (!requested.length) return;
      const states = await (await this.runtime.store).readStates({refs: [...new Set(requested.flatMap(path => [path.ref, ...path.refs]))],
        link_ids: [...new Set(requested.flatMap(path => [...path.links]))], anchor_ids: [], source_refs: []});
      const live = new Set(states.resources.filter(row => isVisible(row.touch_vv, row.delete_vv)).map(row => row.ref));
      const linked = new Set(states.links.filter(link => isVisible(link.add_vv, link.remove_vv)).map(link => link.link_id));
      for (const path of latest()) if (live.has(path.ref) && ([...path.links].some(id => !linked.has(id)) ||
        [...path.refs].some(ref => /^(note_block|highlight|page):/u.test(ref) && !live.has(ref))))
        this.reportDisplaced(path.id, path.ref, "its outline placement is no longer visible.");
    }).catch(error => {if (this.active) {this.error = error; this.notify();}});
  }
  private body(row_id: string): NoteBody {
    const pending = this.pending.fields.get(row_id);
    if (pending?.pending) return pending.body;
    const row = this.rows.get(row_id), document = row?.ref ? this.documents.get(row.ref)?.document : null;
    if (document) return row?.kind === "title" ? bodyText(document.doc.getText("title").toString()) : readBody(document.doc);
    return row?.kind === "title" ? bodyText(row.resource?.title ?? "") : emptyBody();
  }
  private field(row_id: string, supplied?: WritingDocument): OutlineBindingField {
    const row = this.rows.get(row_id) ?? this.pending.fields.get(row_id);
    const document = supplied ?? this.pending.document(row_id) ?? (row?.ref ? this.writing(row.ref) : null);
    const origin = row?.origin ?? this.origin(row_id);
    return {kind: row?.kind === "title" ? "title" : "body", document, origin, body: () => this.body(row_id),
      admitText: (baseline, write) => {if (document) this.history.editor(document, origin).admitText(baseline, write);},
      checkFirstNote: body => {
        if (!row || !("seed" in row) || !row.seed || !bodyHasContent(body)) return;
        const parent = this.writing(row.parent_ref);
        if (!parent) throw new Error("the blank outline has no writing owner");
        if (!this.commandFits(1, 3 * noteEncodingBound(body))) throw new CommandTooLargeError();
        parent.checkFirstNoteSize(body, this.history.origin.credit());
      },
      deferRefresh: () => this.reading?.rows.has(row_id) === true || [...this.embedded].some(([id, embedded]) => embedded.projection !== null && embedded.owner === row_id && this.protectedDescendants(id))};
  }
  private detached(row_id: string): boolean {
    let parent: string | null = row_id;
    while (parent) {if (this.embedded.get(parent)?.projection === null) return true; parent = this.parent(parent);}
    return false;
  }
  private protectedRows(includePlacements = true, unfiled?: string): Set<string> {
    const protectedRows = new Set([...this.pending.fields.values()].filter(row => row.pending || includePlacements && row.relocating && !this.detached(row.parent_id ?? row.row_id)).map(row => row.row_id));
    for (const id of this.reading?.rows.keys() ?? []) protectedRows.add(id);
    for (const id of this.nativeSelection?.rows ?? []) protectedRows.add(id);
    for (const anchor of this.anchorDemands) {
      let parent = anchor.parent;
      if (parent !== this.pending.root_id) protectedRows.add(parent);
      for (const link of anchor.path) {
        const id = this.id(parent, link);
        if (!this.rows.has(id)) break;
        protectedRows.add(id); parent = id;
      }
    }
    for (const id of this.selected) if (this.rows.has(id)) protectedRows.add(id);
    if (this.view?.hasFocus() && this.selectionRow && !(this.seedMembership && this.rows.get(this.selectionRow)?.seed)) protectedRows.add(this.selectionRow);
    if (this.preparing) protectedRows.add(this.preparing.row_id);
    if (this.annotationRow && this.annotations.get(this.annotationRow)?.attachment?.ownsFocus()) protectedRows.add(this.annotationRow);
    for (const id of [...protectedRows]) {if (id === unfiled) continue; let parent = this.parent(id); while (parent) {protectedRows.add(parent); parent = this.parent(parent);}}
    return protectedRows;
  }
  /** Why these rows cannot leave view now, or null: writing not yet saved, else a block selection
   * among them, else the caret in one. */
  private keepReason(rows: ReadonlySet<string>): string | null {
    const ids = [...rows];
    if (ids.some(id => this.pending.fields.get(id)?.pending || this.pending.fields.get(id)?.relocating)) return "it has writing that isn’t saved yet.";
    if (ids.some(id => this.selected.has(id))) return "items in it are selected.";
    return this.view?.hasFocus() && this.selectionRow !== null && rows.has(this.selectionRow) ? "the caret is in it." : null;
  }
  private protectedDescendants(parent_id: string): boolean {
    for (const id of this.protectedRows()) {let parent = this.parent(id); while (parent) {if (parent === parent_id) return true; parent = this.parent(parent);}}
    return false;
  }
  private hasPendingWriting(): boolean {return [...this.pending.fields.values()].some(row => row.pending && row.placementSequence === undefined);}
  private rootResource(window: OutlineWindow | undefined): ResourceProjection | null {
    const resource = window?.rootResource ?? null;
    if (this.canonicalRoot === null) return resource;
    return resource && resource.kind === this.canonicalRoot && resource.visible && resource.ref === this.rootRef ? resource : null;
  }
  private refs(windows?: ReadonlyMap<string, OutlineWindow>): Set<string> {
    const current = windows ?? this.reservedWindows ?? this.windows;
    const missingRoot = this.canonicalRoot !== null && !this.rootResource(current.get(this.pending.root_id));
    const refs = new Set([...this.binding.capturedDocuments().map(document => document.ref), ...[...this.documents].filter(([, held]) => held.captureBytes > 0).map(([ref]) => ref), ...(this.rootField && !missingRoot ? [this.rootRef] : []), ...[...current.values()].flatMap(window => [...window.editableRefs]),
      ...[...this.pending.retainedRefs()].filter(ref => /^(note_block|page):/u.test(ref)), ...[...this.protectedRows()].flatMap(id => {const row = this.rows.get(id); return row?.ref && !row.oversized && /^(note_block|page):/u.test(row.ref) ? [row.ref] : [];}),
      ...[...this.annotations.values()].flatMap(value => value.attachment && value.document ? [value.document.ref] : []), ...(this.preparing ? [this.preparing.ref] : []),
      ...this.history.retainedHistoryDocuments().map(document => document.ref), ...(windows === undefined ? [...this.documents.keys(), ...this.settlingRefs] : [])]);
    if (missingRoot && !this.documents.has(this.rootRef)) refs.delete(this.rootRef);
    return refs;
  }
  private baselineRefs(windows: ReadonlyMap<string, OutlineWindow>): Map<string, string> {
    const fields = new Map<string, string>();
    for (const [parent, window] of windows) for (const item of window.rows) {
      if (!item.link || window.oversizedRefs.has(item.resource.ref) || item.resource.kind !== "note" && item.resource.kind !== "page" ||
        classifyOutlineOccurrence({branch: window.branch, targetRef: item.resource.ref, edgeId: item.link.link_id}).kind !== "resource") continue;
      fields.set(this.id(parent, item.link.link_id), item.resource.ref);
    }
    for (const field of this.pending.fields.values()) if (!field.hidden && field.kind !== "reference" && field.ref &&
      (field.parent_id === null || windows.has(field.parent_id) || this.opened.has(field.parent_id))) fields.set(field.row_id, field.ref);
    for (const id of this.protectedRows()) {const row = this.rows.get(id); if (row?.ref && !row.root && row.kind !== "reference") fields.set(id, row.ref);}
    return fields;
  }
  private captureDocument(ref: string): Promise<void> {
    const held = this.documents.get(ref); if (!held) return Promise.resolve();
    const bytes = Y.encodeStateAsUpdate(held.document.doc).byteLength;
    held.captureBytes += bytes;
    return held.document.capture().then(() => {}).finally(() => {held.captureBytes -= bytes;});
  }
  private capturedBytes(): number {return [...this.documents.values()].reduce((bytes, held) => bytes + held.captureBytes, this.pending.encodedBytes());}
  private navigationValid(parent: string): boolean {
    const request = this.requests.get(parent);
    if (!request?.navigation || request.navigation.lease()) return true;
    if (this.admissionFailures.get(parent)?.request === request) return false;
    this.observed.delete(request.navigation.previous);
    this.requests.set(parent, request.navigation.previous); this.versions.set(parent, (this.versions.get(parent) ?? 0) + 1); this.proposals.delete(parent); this.notify();
    return false;
  }
  private commandFits(count: number, extraBytes: number): boolean {
    const refs = new Set([...this.protectedRows()].flatMap(id => {const row = this.rows.get(id) ?? this.pending.fields.get(id); return row?.ref ? [row.ref] : [];}));
    if (this.rootDocument) refs.add(this.rootRef);
    for (const ref of this.pending.retainedRefs()) refs.add(ref);
    return refs.size + this.pending.provisionalCount() + count <= MAX_REFS && this.capturedBytes() + extraBytes <= MAX_BYTES;
  }
  private admitNew(count = 1, extraBytes = 0): boolean {
    if (this.commandFits(count, extraBytes)) {this.error = null; return true;}
    this.refuse(AT_LIMIT, "couldn’t add more writing here."); return false;
  }

  private currentWindow(id: string): OutlineWindow | null {
    const request = this.requests.get(id);
    return request ? this.observed.get(request) ?? null : null;
  }
  /** A retained edge may keep its chevron during a read. Publishing a target or using a child proof needs a fresh window. */
  private occurrenceWindow(row: OutlineRow, fresh: boolean): OutlineWindow | null {
    if (!row.parent_id || !row.ref || !row.link || row.terminal) return null;
    const request = this.requests.get(row.parent_id);
    if (!request) return null;
    const window = fresh ? this.currentWindow(row.parent_id) : this.observed.get(request) ?? this.windows.get(row.parent_id);
    if (!window || row.parent_ref !== window.ref || row.branch !== window.branch ||
      !window.childAvailability.has(row.link.link_id) || this.identities.get(`${row.parent_id}/${row.link.link_id}`)?.id !== row.row_id) return null;
    const {endpoint_a, endpoint_b} = row.link;
    return endpoint_a === row.ref && endpoint_b === row.parent_ref || endpoint_b === row.ref && endpoint_a === row.parent_ref ? window : null;
  }
  private childProof(row: OutlineRow): boolean | null {
    return this.occurrenceWindow(row, true)?.childAvailability.get(row.link!.link_id) ?? null;
  }
  private occurrenceScope(row: OutlineRow, fresh: boolean): string | null {
    let owner = row;
    while (owner.parent_id) {
      const field = this.pending.fields.get(owner.row_id), window = this.occurrenceWindow(owner, fresh);
      if (!window || field && (field.hidden || field.parent_id !== owner.parent_id || field.ref !== owner.ref)) return null;
      if ((field?.pending || field?.relocating) && (!field.settledRevision || BigInt(window.data.store_revision) < BigInt(field.settledRevision))) return null;
      if (owner.parent_id === this.pending.root_id || this.embedded.get(owner.parent_id)?.projection) return owner.parent_id;
      const parent = this.rows.get(owner.parent_id);
      if (!parent?.open || parent.ref !== owner.parent_ref) return null;
      owner = parent;
    }
    return null;
  }
  private returnTarget(row: OutlineRow, fresh = true): OutlineTarget | null {
    if (!this.primaryWriting || !row.resource?.visible || this.occurrenceScope(row, fresh) !== this.pending.root_id) return null;
    const prior = classifyOutlineOccurrence({branch: row.branch, targetRef: row.parent_ref, edgeId: null});
    if (prior.kind !== "reference" || (prior.target.kind === "root" ? this.pending.root_id : prior.target.key) !== row.parent_id) return null;
    return prior.target;
  }
  private returnLine(row: OutlineRow): OutlineRowChrome["returnLine"] {
    const target = row.open && !this.filter.trim() && this.childProof(row) === false &&
      !this.localChildren(row.row_id) && !this.branchRead(row.row_id).pending ? this.returnTarget(row) : null;
    return target ? {kind: "return", target, label: this.labelOf(row.parent_id)} : {kind: "absent"};
  }
  private canDisclose(row: OutlineRow): boolean {
    return !row.terminal && (row.open || this.requests.has(row.row_id) || this.childProof(row) === true ||
      !this.filter.trim() && this.returnTarget(row, false) !== null);
  }
  private admittedWindow(row: OutlineRow): OutlineWindow | null {
    const window = this.currentWindow(row.row_id), request = this.requests.get(row.row_id);
    if (!window || this.windows.get(row.row_id) !== window || request?.parentBranch !== row.branch ||
      this.admittedRequests.get(row.row_id) !== request || this.occurrenceScope(row, true) === null || this.childProof(row) === false) return null;
    const read = this.branchRead(row.row_id);
    return read.pending || read.error !== null ? null : window;
  }
  private compatibleWindow(parent_id: string, window: OutlineWindow): boolean {
    const request = this.requests.get(parent_id);
    return !!request && window.ref === request.ref && window.branch === request.branch;
  }
  private unobservedCaretPlacement(): {parent_id: string; link_id: string; sequence: bigint} | null {
    const field = this.view?.hasFocus() && !this.blockRange && this.selectionRow ? this.pending.fields.get(this.selectionRow) : null;
    if (!field?.link || field.hidden || field.parent_id === null || !field.placementSequence) return null;
    const previous = this.windows.get(field.parent_id);
    const sequence = BigInt(field.placementSequence);
    return previous && BigInt(previous.data.command_seq) < sequence ? {parent_id: field.parent_id, link_id: field.link.link_id, sequence} : null;
  }
  private sourceConfirmed(field: PendingOutlineField, candidate: ReadonlyMap<string, OutlineWindow>): boolean {
    if (field.placementSequence !== undefined) {
      const sequence = field.placementSequence, source = field.previousParent ? candidate.get(field.previousParent) : null;
      return !source || sequence !== null && BigInt(source.data.command_seq) >= BigInt(sequence);
    }
    const source = field.previousParent;
    if (!source || source === field.parent_id && field.previousParentRef === field.parent_ref) return true;
    const admitted = this.windows.get(source);
    if (!admitted || !admitted.rows.some(row => row.resource.ref === field.ref)) return true;
    const proof = candidate.get(source);
    // An atomic ancestor update can withdraw the entire admitted source window.
    if (!proof) return true;
    return proof.ref === field.previousParentRef && this.compatibleWindow(source, proof) && !!field.settledRevision &&
      BigInt(proof.data.store_revision) >= BigInt(field.settledRevision);
  }
  /** Target admission and its source proofs form one atomic window update.
   * Only dependencies join the batch; unrelated proposals retain their budget. */
  private placementWindows(parent_id: string, window: OutlineWindow): Map<string, OutlineWindow> | null {
    const selected = new Map([[parent_id, window]]);
    let expanded = true;
    while (expanded) {
      expanded = false;
      for (const field of this.pending.fields.values()) {
        const candidate = this.reachable(new Map([...this.windows, ...selected]));
        if (!field.relocating || field.placementSequence !== undefined || !field.parent_id || !selected.has(field.parent_id) || !candidate.has(field.parent_id) || this.sourceConfirmed(field, candidate)) continue;
        const source = field.previousParent!, proof = this.proposals.get(source);
        if (selected.has(source) || !proof || proof.data.store_revision !== window.data.store_revision || !this.compatibleWindow(source, proof)) return null;
        selected.set(source, proof); expanded = true;
      }
      const reachable = this.reachable(new Map([...this.windows, ...selected]));
      if (reachable.get(parent_id) !== window) return null;
      for (const [id, part] of selected) if (reachable.get(id) !== part) {selected.delete(id); expanded = true;}
    }
    return selected;
  }
  /** Background reconciliation resumes deferred admission, never a failed request. */
  private resumeAdmission(parent_id: string, window: OutlineWindow): void {
    const request = this.requests.get(parent_id);
    if (!request || this.admissionFailures.get(parent_id)?.request === request) return;
    this.accept(parent_id, window);
  }
  invalidate(request: BranchRequest): void {
    const id = request.parent_id;
    if (!this.active || this.requests.get(id) !== request) return;
    this.observed.delete(request);
    this.proposals.delete(id);
    this.versions.set(id, (this.versions.get(id) ?? 0) + 1);
  }
  acceptWindows(request: BranchRequest, windows: readonly OutlineWindow[]): {kind: "branch"} | {kind: "root"; observation: RootObservation} | null {
    const id = request.parent_id;
    if (!this.active || this.requests.get(id) !== request) return null;
    const window = mergeOutlineWindows(windows);
    this.observed.set(request, window);
    const root: RootObservation | null = id === this.pending.root_id
      ? {ref: request.ref, known: true, resource: this.rootResource(window), store_revision: window.data.store_revision}
      : null;
    // A missing canonical resource has metadata but no initial writing to admit.
    if (root === null || this.canonicalRoot === null || this.windows.has(id) || root.resource !== null) {
      this.proposedSlices.set(window, windows);
      this.accept(id, window);
    }
    return root === null ? {kind: "branch"} : {kind: "root", observation: root};
  }
  private accept(parent_id: string, window: OutlineWindow): void {
    if (this.currentWindow(parent_id) !== window) return;
    if (this.proposals.get(parent_id) !== window) {this.proposals.set(parent_id, window); this.versions.set(parent_id, (this.versions.get(parent_id) ?? 0) + 1);}
    if (this.scheduled.has(parent_id)) return;
    this.scheduled.add(parent_id);
    this.notify();
    this.drainAdmissions();
  }
  /** Prefer an explicit request when the admission chain reaches the next proof. */
  private drainAdmissions(individual: ReadonlyMap<string, OutlineWindow> | null = null): void {
    if (!this.active || this.drainingAdmissions || this.scheduled.size === 0) return;
    this.drainingAdmissions = true;
    this.admission = this.admission.then(async () => {
      if (!this.active) return;
      let next: {parent_id: string; window: OutlineWindow} | null = null;
      const pending = this.scheduled.size;
      for (const parent_id of this.scheduled) {
        const request = this.requests.get(parent_id), window = this.proposals.get(parent_id);
        if (!request || !window || this.observed.get(request) !== window) {this.scheduled.delete(parent_id); continue;}
        if (this.isDirectRequest(request)) {next = {parent_id, window}; break;}
        next ??= {parent_id, window};
      }
      if (this.scheduled.size !== pending) this.notify();
      if (next) {
        if (individual && ![...individual].some(([id, window]) => this.scheduled.has(id) && this.proposals.get(id) === window)) individual = null;
        const sibling = individual === null ? this.passiveSibling(next.parent_id, next.window) : null;
        const settled = await this.admit(next.parent_id, next.window, sibling);
        if (sibling && !settled) individual = new Map([[next.parent_id, next.window], sibling]);
      }
    }).finally(() => {
      this.drainingAdmissions = false;
      this.drainAdmissions(individual);
    });
  }
  private canBatchAdmissions(): boolean {
    return this.presentation && !this.focused && this.motion === "still" && !this.filter.trim() && this.structureFilter === "" &&
      this.pending.fields.size === 0 && !this.waiting && !this.preparing && this.anchorDemands.size === 0 &&
      !this.presentationProtected();
  }
  private passiveSibling(parent_id: string, window: OutlineWindow): [string, OutlineWindow] | null {
    const parent = this.rows.get(parent_id)?.parent_id;
    if (!parent || !this.canBatchAdmissions()) return null;
    const eligible = (id: string, part: OutlineWindow) => {
      const row = this.rows.get(id), request = this.requests.get(id);
      return row?.parent_id === parent && row.open && request?.parentBranch && request.parentBranch === row.branch &&
        !request.explicit && !request.navigation && !this.windows.has(id) &&
        this.admissionFailures.get(id)?.request !== request && this.currentWindow(id) === part &&
        part.data.scope_available && part.data.store_revision === window.data.store_revision;
    };
    if (!eligible(parent_id, window)) return null;
    const missing = (part: OutlineWindow) => [...part.editableRefs].filter(ref => !this.documents.has(ref));
    const firstRefs = missing(window);
    if (firstRefs.length > 2) return null;
    for (const id of this.scheduled) {
      const part = this.proposals.get(id);
      if (id !== parent_id && part && eligible(id, part) && new Set([...firstRefs, ...missing(part)]).size <= 2) return [id, part];
    }
    return null;
  }
  private async admit(parent_id: string, window: OutlineWindow, sibling: [string, OutlineWindow] | null): Promise<boolean> {
    const version = this.versions.get(parent_id)!;
    const request = this.requests.get(parent_id);
    let released = false, failed = false, retryAdmission = false;
    let outcome: "unpublished" | "refreshing" | "installed" = "unpublished";
    try {
      if (!this.active || !request || this.currentWindow(parent_id) !== window || !this.navigationValid(parent_id)) return false;
      if (this.windows.size && this.view && (this.hasPendingWriting() || !this.handle?.canReplaceProjection())) return false;
      const placements = [...this.pending.fields.values()].filter(field => field.relocating);
      if (placements.some(field => field.placementSequence === undefined && field.settledRevision === undefined)) return false;
      const selected = this.placementWindows(parent_id, window); if (!selected) return false;
      if (sibling) selected.set(...sibling);
      const accepted = [...selected].map(([id, part]) => ({id, window: part, request: this.requests.get(id), version: this.versions.get(id)}));
      const next = this.reachable(new Map([...this.windows, ...selected]));
      if (sibling && (next.size !== this.windows.size + selected.size || next.get(sibling[0]) !== sibling[1])) return false;
      const valid = () => {
        if (sibling && (!this.canBatchAdmissions() || accepted.some(part => part.request?.explicit || part.request?.navigation || this.windows.has(part.id)))) return false;
        if (!this.active || !accepted.every(part => {
          const row = this.rows.get(part.id);
          return this.requests.get(part.id) === part.request && this.versions.get(part.id) === part.version &&
            this.proposals.get(part.id) === part.window && this.currentWindow(part.id) === part.window && this.navigationValid(part.id) &&
            (!part.request?.parentBranch || !!row?.open && row.branch === part.request.parentBranch && this.occurrenceScope(row, true) !== null);
        })) return false;
        if (this.motion !== "still" && this.structureFilter === "" && accepted.some(part => {
          const before = this.windows.get(part.id);
          return before !== undefined && part.request?.navigation === undefined && before.data.store_revision !== part.window.data.store_revision;
        })) return false;
        const actual = this.reachable(new Map([...this.windows, ...selected]));
        if (actual.size !== next.size || [...actual].some(([id, part]) => next.get(id) !== part)) {retryAdmission = true; return false;}
        const caret = this.unobservedCaretPlacement();
        const branch = caret && accepted.find(part => part.id === caret.parent_id);
        const request = branch?.request, window = branch?.window;
        if (caret && request && window && !request.navigation && window.data.scope_available && BigInt(window.data.command_seq) >= caret.sequence &&
          window.rows.length < window.data.total && !window.rows.some(row => row.link?.link_id === caret.link_id)) {
          const ranges = request.ranges ?? [{start_rank: null, cursor: request.cursor, anchor_link_id: request.anchor, limit: request.limit}];
          if (!ranges.some(range => targetsLink(range, caret.link_id))) {
            // An incomplete first read would replace the optimistic caret's rank with a gap.
            this.request({...request, ranges: [...ranges, {start_rank: null, cursor: null, anchor_link_id: caret.link_id, limit: 48}]});
            this.notify();
            return false;
          }
        }
        return [...this.pending.fields.values()].filter(field => field.relocating).length === placements.length && placements.every(field => {
          const current = this.pending.fields.get(field.row_id);
          if (!current) return false;
          return current.relocating === field.relocating && current.receiptOwner === field.receiptOwner && current.settledRevision === field.settledRevision &&
            current.ref === field.ref && current.parent_id === field.parent_id && current.parent_ref === field.parent_ref &&
            current.previousParent === field.previousParent && current.previousParentRef === field.previousParentRef &&
            (field.placementSequence !== undefined || !field.parent_id || !selected.has(field.parent_id) || actual.get(field.parent_id) !== selected.get(field.parent_id) || this.sourceConfirmed(current, actual));
        });
      };
      if (!valid()) return false;
      const missingRefs = new Set([...this.refs(next)].filter(ref => !this.documents.has(ref)));
      if (sibling && (missingRefs.size > 2 || [...missingRefs].some(ref => !window.editableRefs.has(ref) && !sibling[1].editableRefs.has(ref)))) return false;
      const snapshot = missingRefs.size === 0 ? null
        : await (await this.runtime.store).readSnapshot({refs: [...missingRefs], link_ids: [], anchor_ids: [], source_refs: []});
      if (!valid()) return false;
      if (snapshot !== null && snapshot.replica.store_revision !== window.data.store_revision) {
        if (sibling) {
          outcome = "refreshing";
          for (const part of accepted) {
            if (!part.request || this.requests.get(part.id) !== part.request || this.versions.get(part.id) !== part.version) continue;
            const read = this.reads.get(part.id);
            this.invalidate(part.request);
            if (read?.request === part.request) read.value.retry();
          }
          return true;
        }
        this.reads.get(parent_id)?.value.retry();
        return false;
      }
      const keep = this.refs(next), retired = [...this.documents].filter(([ref]) => !keep.has(ref));
      if (sibling && retired.length) return false;
      const activeRow = this.selectionRow ? this.rows.get(this.selectionRow) : null;
      if (this.view?.hasFocus() && activeRow?.ref && retired.some(([ref]) => ref === activeRow.ref)) return false;
      this.reservedWindows = next;
      for (const [ref] of retired) this.settlingRefs.add(ref);
      for (const row of this.rows.values()) if (row.ref && retired.some(([ref]) => row.ref === ref)) this.blockedRows.add(row.row_id);
      for (const part of accepted) if (part.request?.navigation) for (const row of this.rows.values()) if (row.parent_id === part.id && !row.root) this.blockedRows.add(row.row_id);
      const retainedOccurrences = this.history.retainedOccurrences(), baselineRefs = this.baselineRefs(next);
      for (const row of this.rows.values()) if (!row.root && !baselineRefs.has(row.row_id) && !retainedOccurrences.has(row.row_id)) this.blockedRows.add(row.row_id);
      this.syncReadOnly();
      try {await Promise.all(retired.map(([ref]) => this.captureDocument(ref)));}
      catch (error) {this.blockedRows.clear(); this.syncReadOnly(); throw error;}
      this.settlingRefs.clear();
      if (!valid() || this.view && this.windows.size > 0 && (this.hasPendingWriting() || !this.handle?.canReplaceProjection())) {this.blockedRows.clear(); this.syncReadOnly(); return false;}
      const retainedFields = new Map<string, OutlineBindingField>();
      for (const row of this.rows.values()) if (!row.root && this.editableReady(row) && !this.blockedRows.has(row.row_id)) retainedFields.set(row.row_id, this.field(row.row_id));
      this.binding.update(retainedFields, this.history.retainedOccurrences());
      for (const [ref, held] of retired) if (held.captureBytes === 0) {held.release(); this.documents.delete(ref); this.historyLeases.get(ref)?.(); this.historyLeases.delete(ref);}
      released = retired.length > 0;
      const acquired: [string, Held][] = [];
      try {
        const editable = this.refs(next);
        for (const ref of editable) if (!this.documents.has(ref)) {
          // A branch can retire a held document while the selected root is being read.
          if (snapshot === null || !missingRefs.has(ref)) {retryAdmission = true; return false;}
          const resource = snapshot.states.resources.find(resource => resource.ref === ref);
          if (sibling && (!resource || resource.kind === "highlight")) return false;
          const prelude = ref === this.rootRef ? this.prelude : [];
          const document = await (resource && resource.kind !== "highlight"
            ? this.runtime.openDocumentFromState(resource, snapshot.replica.store_revision, prelude)
            : this.runtime.openDocument(ref, prelude));
          acquired.push([ref, {document, captureBytes: 0, release: document.retain()}]);
        }
        if (!valid() || this.view && this.windows.size > 0 && (this.hasPendingWriting() || !this.handle?.canReplaceProjection())) return false;
        if (this.canonicalRoot === "page" && selected.has(this.pending.root_id)) {
          const page = this.rootResource(next.get(this.pending.root_id));
          if (page) this.history.bindPageCredit(page.ref, page.local_date);
        }
        for (const [ref, held] of acquired.splice(0)) this.documents.set(ref, held);
        const initial = this.windows.size === 0;
        for (const part of accepted) this.observeOrders(part.window);
        this.windows.clear(); for (const [id, part] of next) this.windows.set(id, part);
        if (next.size) this.pending.observedThrough([...next.values()].reduce((min, window) => BigInt(window.data.command_seq) < min ? BigInt(window.data.command_seq) : min, BigInt(next.values().next().value!.data.command_seq)).toString());
        for (const part of accepted) {
          const slices = this.proposedSlices.get(part.window) ?? [part.window];
          this.slices.set(part.id, slices); if (part.request) this.admittedRequests.set(part.id, part.request);
        }
        for (const field of placements) if (!this.pending.rangeHeld(field.row_id) && field.parent_id && selected.has(field.parent_id) && next.get(field.parent_id) === selected.get(field.parent_id) && this.sourceConfirmed(field, next)) {
          const current = this.pending.fields.get(field.row_id)!;
          this.pending.fields.set(field.row_id, {...current, relocating: undefined, previousParent: undefined, previousParentRef: undefined});
        }
        for (const part of accepted) {
          if (part.request) {part.request.showPending = false; part.request.explicit = false;}
          if (this.proposals.get(part.id) === part.window) this.proposals.delete(part.id);
          this.attempted.delete(part.id);
        }
        for (const part of accepted) this.admissionFailures.delete(part.id);
        outcome = "installed";
        const entry = this.readingEntry;
        const entered = entry && this.reading?.token === entry.token ? accepted.find(part => part.id === entry.parent) : null;
        let refusedEntry = false;
        if (entry && entered && this.reading) {
          const held = this.reading.rows.get(entry.row);
          const rootAvailable = entered.window.rootResource?.visible === true || !this.reading.rootVisible && this.prelude.some(intent =>
            intent.kind === "restore_resource" && intent.ref === this.rootRef || intent.kind === "create_page" && intent.ref === this.rootRef && provesEmptyOutline(entered.window));
          let available = false;
          if (entry.row === this.pending.root_id) available = rootAvailable;
          else if (held?.seed) available = rootAvailable && provesEmptyOutline(entered.window);
          else if (held?.link) {const link = held.link.link_id; available = entered.window.rows.some(row => row.link?.link_id === link && row.resource.ref === held.ref);}
          this.readingEntry = null;
          if (available) {
            this.reading = null; this.binding.refresh(); this.changed("semantic");
            if (entry.lease()) void this.focus(entry.row, entry.selection, entry.lease, entry.reveal).then(entry.resolve); else entry.resolve();
          } else {refusedEntry = true; entry.resolve();}
        }
        this.blockedRows.clear(); this.error = refusedEntry ? new OutlineActionRefusal({fact: "that writing is no longer available here."}) : null;
        this.changed(initial ? "initial" : "projection");
        if (this.reading?.pending) {
          const part = this.slices.get(this.reading.parent)?.[0];
          const snapshot = part ? this.readingWindow(this.reading.parent, part, null) : null;
          if (snapshot) {
            this.reading = {...this.reading, ...snapshot, pending: false, rootVisible: this.windows.get(this.pending.root_id)?.rootResource?.visible === true};
            this.changed("semantic");
          }
        }
        const continuation = this.readingContinuation;
        const continued = continuation && accepted.find(part => part.request === continuation.request);
        if (continuation && continued && this.reading?.token === continuation.token) {
          const part = this.slices.get(continued.id)?.[0];
          const link = part ? continuationLink(part, continuation.edge, continuation.direction) : null;
          const target = link === null ? null : this.id(continued.id, link);
          const snapshot = target !== null && part ? this.readingWindow(continued.id, part, target) : null;
          const row = target === null ? null : snapshot?.rows.get(target), anchor = row ? this.anchorFor(row) : null;
          if (snapshot && anchor !== null && continuation.lease()) {
            this.reading = {...this.reading, ...snapshot}; this.changed("semantic");
            this.revealAnchor(anchor, true);
          } else if (continuation.lease()) this.error = new OutlineActionRefusal({fact: "that writing isn’t ready here."});
          this.readingContinuation = null;
        }
        for (const {request} of accepted) if (request) delete request.navigation;
        this.pending.resume(); this.presentationAllowance.changed();
      } finally {for (const [, held] of acquired) held.release(); this.blockedRows.clear(); if (this.active) this.rebuild(); this.syncReadOnly();}
    } catch (error) {
      failed = true;
      if (sibling) {
        // A shared snapshot can fail on either ref; the individual admission owns its failure.
        if (outcome === "installed" && this.active) {this.error = error; this.notify();}
      } else if (this.active && request && this.requests.get(parent_id) === request && this.versions.get(parent_id) === version) {
        const previous = this.admissionFailures.get(parent_id);
        this.admissionFailures.set(parent_id, {request, error, occurrence: previous?.request === request ? previous.occurrence : {}});
        this.tryFocus();
        this.notify();
      }
    } finally {
      const newer = this.proposals.get(parent_id);
      // A failed cohort leaves both proposals ready for individual admission.
      // A replacement that arrived during admission already owns its slot.
      if (!sibling || outcome !== "unpublished") {
        if (!newer || newer === window) this.scheduled.delete(parent_id);
        if (sibling && (!this.proposals.has(sibling[0]) || this.proposals.get(sibling[0]) === sibling[1])) this.scheduled.delete(sibling[0]);
      }
      if (this.active) this.notify();
      this.reservedWindows = null; this.settlingRefs.clear();
      if (outcome === "installed" && this.active) for (const [id, proposal] of this.proposals) this.resumeAdmission(id, proposal);
      else if (!sibling && retryAdmission && !failed && this.active && newer === window && this.versions.get(parent_id) === version) this.resumeAdmission(parent_id, window);
      else if (released && !failed && this.active && [...this.refs(this.windows)].some(ref => !this.documents.has(ref))) {
        const current = this.requests.get(parent_id);
        if (newer === window && current === request && this.handle?.canReplaceProjection() && !this.hasPendingWriting()) this.resumeAdmission(parent_id, window);
        else if (!newer && current === request?.navigation?.previous) {const retained = this.windows.get(parent_id); if (retained) this.resumeAdmission(parent_id, retained);}
      }
    }
    return outcome !== "unpublished";
  }
  private reachable(candidate: ReadonlyMap<string, OutlineWindow>, entered?: Set<string>): Map<string, OutlineWindow> {
    const result = new Map<string, OutlineWindow>();
    const visit = (parent: string) => {
      entered?.add(parent);
      const window = candidate.get(parent); if (!window || result.has(parent)) return;
      result.set(parent, window);
      for (const row of window.rows) {const id = this.id(parent, row.link!.link_id); if (this.opened.has(id) && classifyOutlineOccurrence({branch: window.branch, targetRef: row.resource.ref, edgeId: row.link!.link_id}).kind === "resource") visit(id); for (const [key, embed] of this.embedded) if (embed.projection !== null && embed.owner === id) visit(key);}
      for (const row of this.pending.fields.values()) if (row.parent_id === parent && !row.hidden && this.opened.has(row.row_id)) visit(row.row_id);
    };
    visit(this.pending.root_id); for (const [key, embed] of this.embedded) if (embed.projection !== null && embed.owner === this.pending.root_id) visit(key); return result;
  }
  private parent(id: string): string | null {
    const pending = this.pending.fields.get(id); if (pending) return pending.parent_id;
    return this.rows.get(id)?.parent_id ?? this.occurrences.get(id)?.parent_id ?? this.embedded.get(id)?.owner ?? null;
  }
  /** A pending row can appear without a filing. Only admitted relationships restore its structural commands. */
  private filedInView(id: string): boolean {
    while (id !== this.pending.root_id) {
      const embedded = this.embedded.get(id);
      if (embedded?.projection) {id = embedded.owner; continue;}
      const row = this.rows.get(id), link = row?.link?.link_id;
      if (!row?.parent_id || !link || !this.windows.get(row.parent_id)?.rows.some(item => item.link?.link_id === link && item.resource.ref === row.ref)) return false;
      id = row.parent_id;
    }
    return true;
  }
  private syncReadOnly(): void {
    for (const element of this.view?.dom.querySelectorAll<HTMLElement>("[data-outline-field]") ?? []) {
      const row = this.rows.get(element.dataset.outlineField!);
      const unbound = row && row.kind !== "reference" && !row.seed && !this.pending.fields.get(row.row_id)?.pending && this.binding.document(row.row_id) !== this.documents.get(row.ref ?? "")?.document;
      const ready = row?.kind === "reference" ? this.canEditReference(row) && this.referenceRow === row.row_id : row ? this.editableReady(row) : false;
      if (this.blockRange !== null || this.reading?.rows.has(element.dataset.outlineField!) || this.blockedRows.has(element.dataset.outlineField!) || !ready || unbound) element.contentEditable = "false";
      else if (element.getAttribute("contenteditable") === "false") element.removeAttribute("contenteditable");
    }
  }
  private editableReady(row: OutlineRow): boolean {return row.kind !== "reference" && (row.seed ? this.seedMembership === null : this.pending.fields.get(row.row_id)?.pending === true || row.ref !== null && this.documents.has(row.ref));}
  private canEditReference(row: OutlineRow): boolean {return this.rootField !== undefined && !this.filter.trim() && row.kind === "reference" && !row.gap && !row.oversized && row.ref !== null && row.link !== null && !this.pending.fields.get(row.row_id)?.hidden;}
  private activateReference(row_id: string): void {
    const row = this.rows.get(row_id);
    if (!row || !this.canEditReference(row) || !this.activeInput()?.settleNativeInput() || !this.handle?.canArrange()) return;
    this.referenceRow = row_id; this.annotationRow = null; this.blockRange = null; this.handle.setInputMode("text"); this.changed("semantic");
    void this.focus(row_id, "end");
  }
  private async convertReference(row: OutlineRow): Promise<void> {
    if (this.preparing || !this.canEditReference(row) || !row.link || !row.ref || this.removalBlocked(new Set([row.row_id]))) return;
    const lease = this.lease(), original = structuredClone(row.link), preparation = {row_id: row.row_id, ref: row.ref}, before = this.capture(), credit = this.history.origin.credit();
    this.preparing = preparation;
    try {
      await this.runtime.committedPrefix();
      const store = await this.runtime.store;
      const admitted = await store.withCommand(async () => {
        const current = (await store.readStates({refs: [], link_ids: [original.link_id], anchor_ids: [], source_refs: []})).links[0];
        if (!current || canonicalSerialization(current) !== canonicalSerialization(original) || !isVisible(current.add_vv, current.remove_vv) || this.rows.get(row.row_id)?.link?.link_id !== original.link_id) {this.refuse(rangeReasonMessage("changed")); return null;}
        const charge = await this.history.replaceWithNoteCharge({placement: {parent_ref: row.parent_ref, parent: this.writing(row.parent_ref), after_ref: null, before_ref: row.ref}, retiring: original});
        if (charge === null) {this.refuse("this replacement exceeds the local writing limit"); return null;}
        if (!lease() || this.runtime.snapshot().saving || !this.admitNew(1, charge)) return null;
        return this.pending.replaceWithNote(row.row_id, before, credit);
      });
      if (!admitted) {this.project("semantic"); return;}
      this.referenceRow = null; this.changed("semantic");
      if (lease()) void this.focus(admitted.row_id, {anchor: 1, head: 1}, lease);
      await admitted.committed;
    } catch (error) {this.error = error; this.notify();}
    finally {if (this.preparing === preparation) this.preparing = null;}
  }
  /** An empty field may take a reference. The write proves it has no children in the store. */
  private consumable(row: OutlineRow): boolean {
    return !row.root && !row.seed && !row.gap && row.kind === "body" && row.ref !== null && !this.filter.trim() && this.editableReady(row) &&
      !bodyHasContent(this.body(row.row_id)) && this.leaf(row) !== "has-children";
  }
  /** The store's question for an occurrence's children: the links on its resource, but for the edges that led to it. */
  private childQuery(row: OutlineRow, ref: string, link: LinkState): OutlineChildrenOccurrence {
    return {refs: [ref], excluded_link_ids: [...enterOutlineOccurrence({branch: row.branch, ref, target: {kind: "occurrence", key: row.row_id}, edgeIds: [link.link_id]}).traversedEdgeIds]};
  }
  private async replaceReference(row: OutlineRow, target: LinkTarget, label: string, credit = this.history.origin.credit()): Promise<boolean> {
    if (!(this.canEditReference(row) || this.consumable(row)) || !row.link || !row.ref) return false;
    const original = this.retained(row.row_id);
    if (!original || original.ref !== row.ref || original.link?.link_id !== row.link.link_id) {this.refuse(rangeReasonMessage("changed")); return false;}
    const source = this.pending.placementBookmark({...original, link: row.link});
    if (!source) return false;
    // a writing item taken in a reference's place: history holds its document for the inverse and rechecks it in the command.
    const held = row.kind === "body" ? this.writing(row.ref) : null;
    if (row.kind === "body" && !held) {this.refuse(rangeReasonMessage("changed")); return false;}
    const lease = this.lease(), replacement_id = crypto.randomUUID();
    let release: (() => void) | null = null;
    try {
      const writing = target.kind === "resource" && /^(note_block|page):/u.test(target.ref) && !row.branch.ancestors.has(target.ref) ? await this.runtime.openDocument(target.ref) : null;
      release = writing?.retain() ?? null;
      if (!lease()) return false;
      return await this.history.replaceReference({source: {...source, link: row.link}, parent: this.writing(row.parent_ref), target, label, row_id: replacement_id, before: this.capture(), document: writing,
        consumed: held ? {document: held, children: this.childQuery(row, row.ref, row.link)} : null,
        canRetain: () => {
          if (writing === null) return true;
          const retained = this.refs().has(writing.ref);
          return this.admitNew(retained ? 0 : 1, (retained ? 2 : 3) * Y.encodeStateAsUpdate(writing.doc).byteLength);
        },
        mayRetire: () => !this.removalBlocked(new Set([row.row_id])),
        // the retained occurrence, not the shown row: a newborn's shown row trails its link while its writing is pending.
        active: () => lease() && this.retained(row.row_id)?.link?.link_id === row.link!.link_id && this.rows.get(row.row_id)?.ref === row.ref,
        refused: this.refused,
        accepted: (ref, resource, admission, link) => {
          const kind = row.branch.ancestors.has(ref) ? "reference" : ref.startsWith("note_block:") ? "body" : ref.startsWith("page:") ? "title" : "reference";
          const body = writing === null ? emptyBody() : kind === "title" ? bodyText(writing.doc.getText("title").toString()) : readBody(writing.doc);
          const replacement: PendingOutlineField = {row_id: replacement_id, ref, resource, parent_id: row.parent_id, parent_ref: row.parent_ref, after_id: null, before_id: row.row_id,
            link: null, kind, body, hidden: false, pending: true, origin: this.history.typingOrigin()};
          this.pending.replaceReference({original: {...original, link: row.link}, replacement, admission, link, document: writing});
          // the caret follows the replacement only from the row it replaces. one that moved on while this settled stays.
          const here = this.selectionRow === row.row_id;
          if (here) {
            const end = kind === "reference" ? 2 : docFromBody(body).firstChild!.content.size + 1;
            this.referenceRow = replacement.kind === "reference" ? replacement_id : null;
            this.selectionRow = replacement_id; this.annotationRow = null; this.selection = {anchor: end, head: end};
          } else if (this.referenceRow === row.row_id) this.referenceRow = null;
          this.changed("semantic");
          if (here && writing) void this.focus(replacement_id, "end", lease);
        }}, credit);
    } catch (error) {this.error = error instanceof LinkInputRefusal ? new OutlineActionRefusal(error.line) : error; this.notify(); return false;}
    finally {release?.();}
  }
  private retireWithdrawnPlacements(): void {
    const entered = new Set<string>(), actual = this.reachable(this.windows, entered), protectedWriting = this.protectedRows(false);
    for (const [id, field] of this.pending.fields) {
      if (!field.relocating || this.pending.rangeHeld(id) || field.pending || !field.settledRevision || !field.parent_id || entered.has(field.parent_id) || protectedWriting.has(id) || !this.sourceConfirmed(field, actual)) continue;
      let ancestor = this.parent(field.parent_id);
      while (ancestor && !entered.has(ancestor)) ancestor = this.parent(ancestor);
      const proof = ancestor ? actual.get(ancestor) : null;
      // A visible parent with no first window proves nothing about its children.
      // An installed ancestor proof can retire projection intent, not membership.
      if (!ancestor || !proof || !this.compatibleWindow(ancestor, proof) || BigInt(proof.data.store_revision) < BigInt(field.settledRevision)) continue;
      this.pending.fields.set(id, {...field, relocating: undefined, previousParent: undefined, previousParentRef: undefined});
    }
  }
  private firstSight(row: OutlineRow, openNotes: ReadonlySet<string>): boolean {
    return this.primaryWriting && row.kind === "body" && row.ref !== null && !openNotes.has(row.ref) && this.childProof(row) === true;
  }
  private rebuild(reason: ProjectionReason = "projection"): void {
    this.retireWithdrawnPlacements();
    if (this.view && this.windows.size > 0 && reason === "projection" && (this.hasPendingWriting() || !this.handle?.canReplaceProjection())) {this.deferred = true; this.syncMetadata(); return;}
    this.deferred = false;
    for (const row of this.rows.values()) this.occurrences.set(row.row_id, row);
    this.gaps.clear();
    const protectedRows = this.protectedRows(), previousRows = new Map(this.rows), historyOccurrences = this.history.retainedOccurrences();
    const openNotes = new Set([this.rootRef]);
    if (this.opened.size > 0)
      for (const [parent, window] of this.reachable(this.windows))
        for (const {link, resource} of window.rows) {
          const id = link && this.identities.get(`${parent}/${link.link_id}`)?.id;
          if (id && resource.kind === "note" && this.opened.has(id)) openNotes.add(resource.ref);
        }
    const decisions = new Map<string, boolean>();
    const readingOutline = !this.filter.trim();
    for (const [id, field] of this.pending.fields) if (!field.pending && !field.relocating && field.link) {
      if (!field.hidden && field.settledRevision !== undefined) this.settleFold(id, field.parent_ref, field.link.link_id);
      const window = this.windows.get(field.parent_id!);
      const acknowledged = !!field.settledRevision && !!window && BigInt(window.data.store_revision) >= BigInt(field.settledRevision);
      const present = window?.rows.some(row => row.link?.link_id === field.link!.link_id) === true;
      const unused = field.settledRevision !== undefined && !previousRows.has(id) && !protectedRows.has(id) && !historyOccurrences.has(id);
      if (!this.pending.rangeHeld(id) && (unused || (field.hidden ? acknowledged : present))) this.pending.fields.delete(id);
    }
    this.rows.clear();
    const root = this.pending.root_id;
    const writableRoot = this.rootField && (this.canonicalRoot === null || this.rootResource(this.windows.get(root)) !== null);
    if (this.seedMembership?.revision && BigInt(this.windows.get(root)?.data.store_revision ?? "0") >= BigInt(this.seedMembership.revision)) this.seedMembership = null;
    if (writableRoot && (this.documents.has(this.rootRef) || this.pending.fields.get(root)?.pending)) this.rows.set(root, {row_id: root, ref: this.rootRef, link: null, parent_id: null, parent_ref: this.rootRef,
      depth: 0, branch: this.rootBranch, resource: this.windows.get(root)?.rootResource ?? null, kind: this.rootRef.startsWith("page:") ? "title" : "body", open: true, terminal: false, root: true, seed: false, origin: this.origin(root)});
    const collect = (parent_id: string, ref: string, branch: OutlineBranch, depth: number) => {
      const window = this.windows.get(parent_id), parent = this.rows.get(parent_id);
      const sequence = BigInt(window?.data.command_seq ?? "0");
      const overlay = [...this.pending.fields.values()].filter(field => !window || field.placementSequence == null ||
        BigInt(field.placementSequence) > sequence || this.pending.keepsCaret(field.row_id));
      const siblings: OutlineRow[] = (window?.rows ?? []).flatMap<OutlineRow>(item => {
        const link = item.link!, moving = overlay.find(row => row.relocating && row.parent_id === parent_id && row.ref === item.resource.ref);
        // Links are undirected: a window read through a request that excludes a former edge lists the parent's own entering edge. It is never a child.
        if (parent?.link?.link_id === link.link_id) return [];
        let id = moving?.row_id ?? this.id(parent_id, link.link_id);
        const terminal = classifyOutlineOccurrence({branch, targetRef: item.resource.ref, edgeId: link.link_id}).kind === "reference";
        const withdrawal = overlay.find(row => row.relocating && row.previousParent === parent_id && row.previousParentRef === ref && row.ref === item.resource.ref && row.parent_id !== parent_id);
        if (withdrawal && !this.sourceConfirmed(withdrawal, this.windows)) return [];
        const override = this.pending.fields.get(id);
        if (override && override.parent_id !== parent_id) {id = crypto.randomUUID(); this.identities.set(`${parent_id}/${link.link_id}`, {id, origin: this.history.typingOrigin()});}
        if (moving) this.identities.set(`${parent_id}/${link.link_id}`, {id, origin: moving.origin});
        const oversized = window!.oversizedRefs.has(item.resource.ref);
        const row: OutlineRow = {row_id: id, ref: item.resource.ref, link, parent_id, parent_ref: ref, depth, branch, resource: item.resource, oversized,
          kind: oversized || terminal || item.resource.kind !== "note" && item.resource.kind !== "page" ? "reference" : item.resource.kind === "page" ? "title" : "body",
          open: this.opened.has(id), terminal, root: false, seed: false, origin: this.origin(id)};
        return row;
      });
      for (const pending of overlay) if (pending.parent_id === parent_id) {
        const at = siblings.findIndex(row => row.row_id === pending.row_id);
        if (pending.hidden) {if (at >= 0) siblings.splice(at, 1); continue;}
        if (at >= 0 && !pending.relocating) continue;
        const existing = at >= 0 ? siblings.splice(at, 1)[0] : null;
        const after = pending.after_id === null ? siblings.length - 1 : siblings.findIndex(row => row.row_id === pending.after_id);
        const before = pending.before_id ? siblings.findIndex(row => row.row_id === pending.before_id) : -1;
        siblings.splice(before >= 0 ? before : after >= 0 ? after + 1 : siblings.length, 0, {row_id: pending.row_id, ref: pending.ref, link: pending.link, parent_id, parent_ref: pending.parent_ref, depth, branch,
          resource: pending.resource ?? existing?.resource ?? null, kind: existing?.oversized ? "reference" : pending.kind, oversized: existing?.oversized, open: this.opened.has(pending.row_id), terminal: existing?.terminal ?? false, root: false, seed: false, origin: pending.origin});
      }
      if (overlay.some(row => row.parent_id === parent_id && row.relocating)) {
        const rank = new Map(this.pending.order.map((id, index) => [id, index]));
        siblings.sort((a, b) => (rank.get(a.row_id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.row_id) ?? Number.MAX_SAFE_INTEGER));
      }
      const parts = window ? this.viewport.layout(parent_id, this.slices.get(parent_id) ?? [window]) : [];
      if (!window && this.branchHeights.has(parent_id)) {
        const row_id = `dormant:${parent_id}`, range = this.viewport.rangeFor(parent_id, 0.5) ?? {start_rank: null, cursor: null, anchor_link_id: null, limit: 32};
        const gap = {kind: "gap", key: row_id, height: this.branchHeights.get(parent_id)!, range, direction: "after", waiting: true} as const;
        this.gaps.set(row_id, gap);
        this.rows.set(row_id, {row_id, ref: null, link: null, parent_id, parent_ref: ref, depth, branch, resource: null, kind: "reference",
          open: false, terminal: false, root: false, seed: false, gap: "after", gapHeight: gap.height, origin: null});
      }
      const byLink = new Map(siblings.flatMap(row => {
        const field = this.pending.fields.get(row.row_id);
        return row.link && !(field?.relocating && overlay.includes(field)) ? [[row.link.link_id, row] as const] : [];
      }));
      const ordered: OutlineRow[] = [];
      for (const part of parts) {
        if (part.kind === "row") {const row = byLink.get(part.link); if (row) {ordered.push(row); byLink.delete(part.link);} continue;}
        const row_id = `gap:${part.key}`;
        this.gaps.set(row_id, part);
        ordered.push({row_id, ref: null, link: null, parent_id, parent_ref: ref, depth, branch, resource: null, kind: "reference",
          open: false, terminal: false, root: false, seed: false, gap: part.direction, gapHeight: part.height, origin: null});
      }
      for (const row of siblings) if (!ordered.includes(row)) {
        const at = siblings.indexOf(row), next = siblings.slice(at + 1).find(peer => ordered.includes(peer)), previous = siblings.slice(0, at).findLast(peer => ordered.includes(peer));
        ordered.splice(next ? ordered.indexOf(next) : previous ? ordered.indexOf(previous) + 1 : ordered.length, 0, row);
      }
      for (const row of ordered) {
        if (row.gap) {this.rows.set(row.row_id, row); continue;}
        const members = this.structure.get(parent_id);
        if (row.link && members && !members.has(row.link.link_id) && !this.pending.fields.has(row.row_id) &&
          !protectedRows.has(row.row_id)) continue;
        if (row.link && !row.terminal && readingOutline && !this.seen.has(row.row_id) && !this.pending.fields.get(row.row_id)?.pending) {
          row.open ||= this.foldMemory.get(row.parent_ref, row.link.link_id) ?? this.firstSight(row, openNotes);
          decisions.set(row.row_id, row.open);
        }
        if (row.open && row.kind === "body" && row.ref !== null) openNotes.add(row.ref);
        this.rows.set(row.row_id, row);
        for (const [id, embedded] of this.embedded) if (embedded.projection !== null && embedded.owner === row.row_id) collect(id, embedded.projection.ref, embedded.projection.branch, depth + 1);
        if (row.open && !row.terminal) collect(row.row_id, row.ref ?? row.parent_ref, this.disclosedBranch(row), depth + 1);
      }
      if (parent_id === root && writableRoot && window && provesEmptyOutline(window) && siblings.length === 0 &&
        !this.filter.trim() && !this.branchRead(root).pending && this.branchRead(root).error === null && this.seedMembership === null && !this.pending.fields.has(this.seedId) &&
        ![...this.pending.fields.values()].some(field => field.parent_id === root && (field.pending || field.relocating)))
        this.rows.set(this.seedId, {row_id: this.seedId, ref: null, link: null, parent_id, parent_ref: ref, depth, branch, resource: null,
          kind: "body", open: false, terminal: false, root: false, seed: true, origin: this.origin(this.seedId)});
    };
    collect(root, this.rootRef, this.rootBranch, 0);
    for (const [id, embedded] of this.embedded) if (embedded.projection !== null && embedded.owner === root) collect(id, embedded.projection.ref, embedded.projection.branch, 1);
    let requiredRows = protectedRows;
    const heldId = this.pending.heldCaret;
    if (heldId && this.filedInView(heldId)) {
      this.pending.holdCaret(null);
      if (this.originNotices.has(heldId)) this.originNotices.set(heldId, "watching");
    }
    const held = this.selectionRow && previousRows.get(this.selectionRow);
    if (held && !this.rows.has(held.row_id) && !held.root && !held.seed && held.kind !== "reference" && !this.pending.fields.get(held.row_id)?.hidden &&
      (this.pending.keepsCaret(held.row_id) || reason === "projection" && this.focused && !this.blockRange)) {
      this.pending.holdCaret(held.row_id);
      requiredRows = this.protectedRows(true, held.row_id);
      const previous = [...previousRows.keys()], ordered = [...this.rows.values()];
      const next = previous.slice(previous.indexOf(held.row_id) + 1).find(id => this.rows.has(id));
      ordered.splice(next ? ordered.findIndex(row => row.row_id === next) : ordered.length, 0, held);
      this.rows.clear(); for (const row of ordered) this.rows.set(row.row_id, row);
      if (heldId !== held.row_id && this.originNotices.get(held.row_id) === "watching" && held.ref) {
        const committed = this.pending.currentPlacement(held.row_id) ?? this.writing(held.ref)?.editsSettled();
        if (committed) this.observeOrigins([held.row_id], committed);
      }
    }
    if (this.reading) {
      const ordered = [...this.rows.values()], previous = [...previousRows.values()];
      for (const [id, row] of this.reading.rows) {
        const current = ordered.findIndex(item => item.row_id === id);
        if (current >= 0) ordered[current] = row;
        else {
          const at = previous.findIndex(item => item.row_id === id), next = previous.slice(at + 1).find(item => ordered.some(candidate => candidate.row_id === item.row_id));
          ordered.splice(next ? ordered.findIndex(item => item.row_id === next.row_id) : ordered.length, 0, row);
        }
      }
      // These are real controls at the frozen reading boundary, not estimates
      // of unloaded writing. Live viewport previews cannot move or remove them.
      for (const direction of ["before", "after"] as const) {
        const edge = this.reading[direction];
        if (!edge) continue;
        const held = [...this.reading.rows.values()], boundary = direction === "before" ? held[0] : held.at(-1);
        const at = boundary ? ordered.findIndex(row => row.row_id === boundary.row_id) : ordered.findIndex(row => row.row_id === this.reading!.parent) + 1;
        let insert = at;
        if (boundary && direction === "after") {insert++; while (insert < ordered.length && ordered[insert]!.depth > boundary.depth) insert++;}
        const parent = ordered.find(row => row.row_id === this.reading!.parent);
        const row_id = `reading:${this.reading.parent}:${direction}`;
        this.gaps.set(row_id, {kind: "gap", key: row_id, height: this.viewport.estimate, range: {start_rank: null, cursor: null, anchor_link_id: edge.link_id, limit: 32}, direction});
        ordered.splice(Math.max(0, insert), 0, {row_id, ref: null, link: null, parent_id: this.reading.parent,
          parent_ref: boundary?.parent_ref ?? parent?.ref ?? this.rootRef, depth: boundary?.depth ?? (parent && !parent.root ? parent.depth + 1 : 0),
          branch: boundary?.branch ?? parent?.branch ?? this.rootBranch, resource: null, kind: "reference",
          open: false, terminal: false, root: false, seed: false, gap: direction, gapHeight: this.viewport.estimate, origin: null});
      }
      this.rows.clear(); for (const row of ordered) this.rows.set(row.row_id, row);
    }
    if (reason === "projection" && [...requiredRows].some(id => previousRows.has(id) && !this.rows.has(id))) {
      this.rows.clear(); for (const [id, row] of previousRows) this.rows.set(id, row);
      for (const [id, open] of decisions) if (open && !this.opened.has(id)) this.retireBranch(id);
      this.deferred = true; return;
    }
    for (const [id, open] of decisions) {
      this.seen.add(id);
      if (open) this.opened.add(id);
    }
    for (const [id, request] of this.requests) {
      if (request.parentBranch && !this.rows.get(id)?.open) this.retireBranch(id);
    }
    if (reason === "semantic" && this.blockRange) {
      const previous = this.blockRange, row_ids = previous.row_ids.filter(id => this.rows.has(id) && !this.pending.fields.get(id)?.hidden);
      if (row_ids.length) {
        this.blockRange = {anchor_id: row_ids.includes(previous.anchor_id) ? previous.anchor_id : row_ids[0]!,
          head_id: row_ids.includes(previous.head_id) ? previous.head_id : row_ids[row_ids.length - 1]!, row_ids};
        this.selectionRow = this.blockRange.head_id;
        if (row_ids.length !== previous.row_ids.length) this.announceSelection();
      } else {
        this.blockRange = null; this.selectionRow = null; this.announcement = ""; this.handle?.setInputMode("text");
      }
    }
    this.pending.order = [...this.rows.values()].filter(row => !row.root).map(row => row.row_id).concat(this.pending.order.filter(id => !this.rows.has(id) && this.pending.fields.get(id)?.pending));
    const fields = new Map<string, OutlineBindingField>();
    for (const row of this.rows.values()) if (!row.root && this.editableReady(row) && !this.blockedRows.has(row.row_id)) fields.set(row.row_id, this.field(row.row_id));
    this.binding.update(fields, historyOccurrences);
    const keepRows = new Set([...this.rows.keys(), ...this.pending.fields.keys(), ...[...this.pending.fields.values()].flatMap(row => [row.parent_id, row.after_id, row.before_id].filter((id): id is string => id !== null && id !== undefined)),
      ...[...this.embedded.values()].filter(embed => embed.projection !== null).map(embed => embed.owner), ...this.binding.capturedRows(), ...this.history.retainedRows(), ...this.selected, ...(this.view?.hasFocus() && this.selectionRow ? [this.selectionRow] : [])]);
    for (const [id, ownerIds] of this.workOwners) {
      if (this.workGuard.hasWork({scopes: [], ownerIds})) keepRows.add(id);
      else if (!this.rows.has(id)) this.workOwners.delete(id);
    }
    for (const row of this.rows.values()) this.occurrences.set(row.row_id, row);
    for (const id of [...keepRows]) {let parent = this.parent(id); while (parent) {keepRows.add(parent); parent = this.parent(parent);}}
    for (const [id, embedded] of this.embedded) if (embedded.projection === null && !keepRows.has(id)) this.embedded.delete(id);
    for (const id of this.occurrences.keys()) if (!keepRows.has(id)) this.occurrences.delete(id);
    for (const id of this.originNotices.keys()) if (!keepRows.has(id)) this.originNotices.delete(id);
    for (const row of this.rows.values()) if (row.ref && this.documents.has(row.ref) && !this.historyLeases.has(row.ref))
      this.historyLeases.set(row.ref, this.history.editor(this.documents.get(row.ref)!.document).retain());
    this.incidence = new Map();
    const incident = (ref: string, link: string) => {const links = this.incidence.get(ref) ?? new Set<string>(); links.add(link); this.incidence.set(ref, links);};
    for (const window of this.windows.values()) for (const item of window.rows) if (item.link) incident(item.resource.ref, item.link.link_id);
    for (const field of this.pending.fields.values()) if (field.ref && !field.hidden) incident(field.ref, field.link?.link_id ?? field.row_id);
    const order = [...this.rows.keys()], previousOrder = [...previousRows.keys()];
    if (order.length !== previousOrder.length || order.some((id, at) => id !== previousOrder[at] || this.rows.get(id)!.depth !== previousRows.get(id)!.depth || this.rows.get(id)!.parent_id !== previousRows.get(id)!.parent_id)) this.epochCount++;
    this.project(reason); this.syncMetadata(); this.tryFocus();
  }
  private doc(): PMNode {
    return outlineEditorSchema.topNodeType.create(null, [...this.rows.values()].filter(row => !row.root).map(row => {
      const attrs = {row_id: row.row_id, depth: row.depth, token_active: this.referenceRow === row.row_id && this.canEditReference(row)};
      if (row.kind === "reference") return outlineEditorSchema.nodes.reference_row!.create(attrs, row.ref && !row.gap ? outlineEditorSchema.nodes.resource_embed!.create({resource_ref: row.ref, field: null, label: this.label(row)}) : null);
      const preserve = this.blockedRows.has(row.row_id) || !this.pending.fields.get(row.row_id)?.pending && !row.seed && (!this.editableReady(row) || this.binding.document(row.row_id) === null);
      const displayed = preserve && this.view ? fieldById(this.view.state.doc, row.row_id) : null;
      const body = displayed ? displayed.kind === "body" ? canonicalBody(displayed) : bodyText(plainTitle(displayed)) : this.pending.fields.get(row.row_id)?.pending ? this.body(row.row_id) : this.binding.body(row.row_id);
      return row.kind === "title" ? outlineEditorSchema.nodes.title_row!.create(attrs, clipboardPlainText(noteBodySchema.nodeFromJSON(body.body_pm_json).content) ? outlineEditorSchema.text(clipboardPlainText(noteBodySchema.nodeFromJSON(body.body_pm_json).content)) : null)
        : outlineEditorSchema.nodes.note_row!.create(attrs, outlineEditorSchema.nodeFromJSON(body.body_pm_json));
    }));
  }
  /** An eligible empty pane supplies its provisional tab entry; item text is entered explicitly.
   * Changing this hidden selection never focuses or creates another host. */
  private setNativeEntry(tr: Transaction): boolean {
    const row = [...this.rows.values()].find(row => row.seed && row.parent_id === this.pending.root_id && this.editableReady(row));
    const field = row ? fieldById(tr.doc, row.row_id) : null;
    if (!field) return false;
    this.selectionRow = field.row_id; this.selection = {anchor: 1, head: 1};
    tr.setSelection(TextSelection.create(tr.doc, field.from));
    return true;
  }
  private restoreNativeEntry(): void {
    if (!this.view || this.selected.size || !this.handle?.canArrange()) return;
    const tr = this.view.state.tr.setMeta(outlineTransactionSource, "projection");
    if (this.setNativeEntry(tr)) {this.view.dispatch(tr); this.armNativeEntry();}
  }
  /** initial view population bypasses input admission without being an edit.
   * semantic commands have already reconciled input; refresh must wait. */
  private project(reason: ProjectionReason = "projection"): void {
    if (!this.view || reason === "projection" && !this.handle?.canReplaceProjection()) return;
    const next = this.doc();
    const start = this.view.state.doc.content.findDiffStart(next.content);
    if (start === null) return;
    const end = this.view.state.doc.content.findDiffEnd(next.content)!, overlap = Math.max(0, start - Math.min(end.a, end.b));
    // Isolating row wrappers belong to this projection. A partial cross-row
    // slice enters the input fitter and can duplicate a wrapper's occurrence.
    const first = this.view.state.doc.resolve(start), oldEnd = this.view.state.doc.resolve(end.a + overlap), newEnd = next.resolve(end.b + overlap);
    const from = first.depth ? first.before(1) : start;
    const to = oldEnd.depth ? oldEnd.after(1) : end.a + overlap;
    const contentEnd = newEnd.depth ? newEnd.after(1) : end.b + overlap;
    const active = this.selectionRow, selection = this.selection;
    const tr = this.view.state.tr.replaceWith(from, to, next.content.cut(from, contentEnd)).setMeta(outlineTransactionSource, reason === "semantic" ? "semantic" : "projection");
    const field = active ? fieldById(tr.doc, active) : null;
    if (active && this.selected.size) {
      tr.doc.forEach((node, at) => {if (node.attrs.row_id === active) tr.setSelection(NodeSelection.create(tr.doc, at));});
    } else if (field) tr.setSelection(TextSelection.create(tr.doc, field.from + Math.min(field.to - field.from, selection.anchor - 1), field.from + Math.min(field.to - field.from, selection.head - 1)));
    else if (active === null && !this.selected.size && this.view.state.doc.childCount === 0) this.setNativeEntry(tr);
    const finish = this.layoutTransaction();
    try {this.view.dispatch(tr); this.publishLayout();} finally {finish();}
  }
  onEdit = (row_id: string, edit: NoteEdit): void => {
    const row = this.rows.get(row_id); if (!row) throw new Error("edited occurrence is not owned by this outline");
    if (row.seed && !this.pending.fields.has(row_id)) {
      if (!bodyHasContent(edit.after)) return;
      const ref = `note_block:${crypto.randomUUID()}`;
      const site: PreparedBirth = {ref, edge: this.runtime.firstNoteLink(row.parent_ref, ref), moves: [], requiredLinks: [],
        requiredRefs: [row.parent_ref], dependencies: this.pending.placementDependencies([row.parent_id])};
      const field: PendingOutlineField = {row_id, parent_id: row.parent_id, parent_ref: row.parent_ref, after_id: null,
        ref: site.ref, edge: site.edge, link: null, kind: "body", body: edit.after, hidden: false, pending: true, origin: row.origin};
      if (!this.stageNote(field, site, null, null, this.pending.bookmark(field, edit.selectionAfter), this.history.origin.credit())) return;
      this.seedId = crypto.randomUUID();
      return;
    }
    if (this.pending.fields.get(row_id)?.pending) this.pending.edit(row_id, edit);
    else {
      const document = row.ref ? this.documents.get(row.ref)?.document : null;
      if (!document) throw new Error("edited note is not retained");
      this.history.editor(document, row.origin).record(edit, undefined, this.pending.bookmark(this.retained(row_id)!, edit.selectionAfter) ?? undefined);
    }
    const document = this.binding.document(row_id);
    if (document) this.observeOrigins([row_id], document.editsSettled());
  };
  itemText = (row_id: string): boolean => {
    const row = this.rows.get(row_id);
    if (row?.kind === "reference") return this.referenceRow === row_id && this.canEditReference(row);
    return !!row && !row.root && !row.seed && !row.gap && !row.terminal;
  };
  private editableItem(row: OutlineRow): boolean {
    if (this.canEditReference(row)) return !this.blockedRows.has(row.row_id) && !!this.handle?.canArrange();
    return this.itemText(row.row_id) && !this.blockedRows.has(row.row_id) && !!this.handle?.canArrange() && this.editableReady(row) &&
      (this.pending.fields.get(row.row_id)?.pending === true || this.binding.document(row.row_id) === this.documents.get(row.ref ?? "")?.document);
  }
  keys = (row_id: string): StructuralKeys | null => {
    const row = this.rows.get(row_id); if (!row || row.root || row.gap || this.filter.trim() || this.blockedRows.has(row_id)) return null;
    const arranging = () => this.preparing !== null;
    const arrangement: StructuralKeys = row.seed ? {arranging} : {arranging, indent: () => this.runRange("indent", row_id), outdent: () => this.runRange("outdent", row_id),
      move: direction => this.runRange(direction === "up" ? "move_up" : "move_down", row_id), selectBlock: () => this.selectPrepared(row_id),
      collapse: open => {if (this.canDisclose(row)) this.toggle(row_id, open);}, extendBlock: direction => this.extendBlock(row_id, direction)};
    if (row.kind === "reference") return this.canEditReference(row) ? {...arrangement,
      enter: () => {if (this.admitNew()) {const id = this.born(row.parent_id!, row.parent_ref, row.row_id, {beside: row.row_id}); if (id) void this.focus(id, {anchor: 1, head: 1});}},
      emptyDelete: () => {void this.convertReference(row);}, selectBlock: () => {this.referenceRow = null; this.changed("semantic"); this.selectPrepared(row_id);}}
      : arrangement;
    return {...arrangement, taskPrefix: row.resource?.work?.designation.kind === "card" ? undefined : body_state => {
      const document = this.binding.document(row_id);
      if (document?.ref.startsWith("note_block:")) this.history.editor(document,row.origin).taskPrefix?.(body_state);
    }, split: (left, right, displayed) => {
      if (!this.admitNew()) return;
      if (row.seed && !this.pending.fields.has(row_id)) return;
      const size = docFromBody(this.binding.body(row_id)).firstChild!.content.size;
      const from = displayed?.from ?? docFromBody(left).firstChild!.content.size, to = displayed?.to ?? size - docFromBody(right).firstChild!.content.size;
      // Flat order: the text keeps its identity. A caret at the start births an empty item above and stays; one at the end births after.
      if (from === 0 && to === 0 && size > 0) {this.born(row.parent_id!, row.parent_ref, null, {before: row_id, stays: true, beside: row_id}); return;}
      if (from === to && to === size) {void this.appendAfter(row); return;}
      const source = this.binding.document(row_id), observed = displayed?.body_state ?? this.binding.bodyState(row_id);
      if (!source || observed === null) {this.refuse("the outline changed; split again"); return;}
      const site = this.birthSite(row.parent_id!, row.parent_ref, row_id, null, row_id);
      if (!site) return;
      try {
        const successor = this.pending.split(row_id, source, {body_state: observed, from, to}, site, bytes => this.admitNew(1, bytes), this.history.origin.credit());
        if (successor) {this.changed("semantic"); void this.focus(successor, {anchor: 1, head: 1});}
      } catch (error) {
        if (error instanceof CommandTooLargeError) this.refuse("this split exceeds the local writing limit");
        else {this.error = error; this.notify();}
      }
    }, enter: () => {void this.appendAfter(row);}, emptyEnter: () => {
      if (row.parent_id === this.pending.root_id) return;
      this.runRange("outdent", row_id);
    },
      emptyDelete: direction => {this.removeEmpty(row_id, direction);}, join: direction => {this.join(row_id, direction);}};
  };
  private physicalOrder(parent_id: string, ref: string, anchor: string | null): PlacementOrder | null {
    const merged = this.windows.get(parent_id), parts = this.slices.get(parent_id) ?? (merged ? [merged] : []);
    const slice = parts.find(part => anchor ? part.rows.some(row => row.link?.link_id === anchor) :
      part.afterEdge === null && (part.data.start_rank ?? 0) + part.rows.length >= part.data.total) ?? (parts.length === 1 ? parts[0] : undefined);
    const visible = new Map<string, PositionedEdge>();
    let sequence: string, first: boolean, last: boolean;
    if (slice) {
      const edges = [...slice.physicalEdges, slice.beforeEdge, slice.afterEdge].filter((edge): edge is LinkState => edge !== null);
      for (const row of this.rows.values()) if (row.link && slice.branch.traversedEdgeIds.has(row.link.link_id) &&
          (row.link.endpoint_a === ref || row.link.endpoint_b === ref)) edges.push(row.link);
      for (const edge of edges) visible.set(edge.link_id, positionedEdge(edge));
      sequence = slice.data.command_seq;
      first = slice.beforeEdge === null && (slice.data.start_rank ?? 0) === 0;
      last = slice.afterEdge === null && (slice.data.start_rank ?? 0) + slice.rows.length >= slice.data.total;
    } else {
      let baseline: {edge: LinkState; window: OutlineWindow} | undefined;
      for (const window of this.windows.values()) {
        const row = window.rows.find(row => row.resource.ref === ref && row.link);
        if (row?.link && (!baseline || BigInt(window.data.store_revision) > BigInt(baseline.window.data.store_revision))) baseline = {edge: row.link, window};
      }
      if (baseline) {
        if (!baseline.window.soleMembership.get(baseline.edge.link_id)) return null;
        visible.set(baseline.edge.link_id, positionedEdge(baseline.edge)); sequence = baseline.window.data.command_seq;
      }
      else if (this.pending.isNewborn(ref)) sequence = "0";
      else return null;
      first = true; last = true;
    }
    this.pending.projectEdges(visible, ref, sequence);
    return {edges: [...visible.values()], first, last};
  }
  private remember<V>(facts: Map<string, V>, key: string, value: V): void {
    facts.delete(key); facts.set(key, value);
    // A range can need a source and a destination proof per displayed row.
    const limit = 2 * Math.max(1, this.rows.size);
    while (facts.size > limit) facts.delete(facts.keys().next().value!);
  }
  private observeOrders(next: OutlineWindow): void {
    if (this.pairFacts.size) {
      const shown = new Map(next.physicalEdges.map(edge => [edge.link_id, edge]));
      const complete = next.data.scope_available && next.beforeEdge === null && next.afterEdge === null && next.rows.length === next.data.total;
      for (const [key, fact] of this.pairFacts) {
        if (BigInt(next.data.store_revision) < BigInt(fact.revision)) continue;
        const edge = shown.get(fact.id);
        if (edge) this.pairFacts.set(key, {id: fact.id, link: edge, revision: next.data.store_revision});
        // A covering window can retire the live edge without changing its stored pair binding.
        else if (complete && fact.link && (fact.link.endpoint_a === next.ref || fact.link.endpoint_b === next.ref) &&
          !next.branch.traversedEdgeIds.has(fact.id) && isVisible(fact.link.add_vv, fact.link.remove_vv))
          this.pairFacts.set(key, {id: fact.id, link: null, revision: next.data.store_revision});
      }
    }
    // A hidden third edge can move between unchanged neighbors while the visible slice stays identical.
    for (const [key, fact] of this.orderFacts)
      if (fact.ref === next.ref && BigInt(fact.revision) < BigInt(next.data.store_revision)) this.orderFacts.delete(key);
  }
  private insertionOrder(parent: string, ref: string, target: string, after: string | null, before: string | null, fresh: boolean): PlacementOrder | null {
    const order = this.physicalOrder(parent, ref, before ?? after);
    if (order && positionInOrder(order, ref, target, after, before)) return order;
    const key = JSON.stringify([ref, fresh ? null : target, after, before]), proof = this.orderFacts.get(key);
    if (proof) {
      const edges = new Map(proof.edges.map(edge => [edge.link_id, edge]));
      this.pending.projectEdges(edges, ref, proof.sequence);
      const projected = {...proof, edges: [...edges.values()]};
      if (positionInOrder(projected, ref, target, after, before)) {this.remember(this.orderFacts, key, proof); return projected;}
      this.orderFacts.delete(key);
    }
    if (this.loadingOrders.has(key)) return null;
    this.loadingOrders.add(key);
    void (async () => {
      const store = await this.runtime.store, anchor = before ?? after;
      const selected = {kind: "positions" as const, ref, exclude_link_id: target};
      const head = await store.readReplica();
      const found = await store.query({...selected, at: anchor === null ? {kind: "tail"} : {kind: "neighbors", link_id: anchor, side: before ? "before" : "after"}});
      const changed = () => {if (this.active) this.refuse("the adjacent items changed. repeat the command when ready.");};
      const edges = new Map(found.positions.map(link => [link.link_id, positionedEdge(link)]));
      if (anchor && !edges.has(anchor)) {if (this.active) this.refuse("the adjacent item moved. repeat the command in its current outline."); return;}
      const value = (edge: PositionedEdge) => edge.endpoint_a === ref ? edge.position_a : edge.position_b;
      const pair = [...edges.values()], left = pair.at(0), right = pair.at(1);
      let first = !left || before !== null && !right, last = anchor === null || after !== null && !right;
      if (left && right && value(left) === value(right)) {
        const position = value(left); let cursor: string | null = null, bytes = 0;
        do {
          const ties: import("@nexus/authored/types").QueryResult<"positions"> = await store.query({...selected, at: {kind: "tie", position, cursor, limit: 100}});
          if (ties.store_revision !== found.store_revision) return changed();
          for (const link of ties.positions) {const edge = positionedEdge(link); edges.set(link.link_id, edge); bytes += new TextEncoder().encode(JSON.stringify(edge)).byteLength;}
          if (bytes > MAX_BYTES) {if (this.active) this.refused("capacity"); return;}
          cursor = ties.next_cursor;
        } while (cursor !== null);
        const bounds = await store.query({...selected, at: {kind: "bounds", position}});
        if (bounds.store_revision !== found.store_revision) return changed();
        const outside = bounds.positions.map(positionedEdge); for (const edge of outside) edges.set(edge.link_id, edge);
        first = outside.every(edge => value(edge) >= position); last = outside.every(edge => value(edge) <= position);
      }
      if (this.active) {
        for (const window of this.windows.values()) if (window.ref === ref && BigInt(window.data.store_revision) > BigInt(found.store_revision)) return changed();
        this.remember(this.orderFacts, key, {ref, edges: [...edges.values()], first, last, sequence: head.command_seq, revision: found.store_revision}); this.announce("adjacent items ready");
      }
    })().catch(error => {if (this.active) {this.error = error; this.notify();}}).finally(() => this.loadingOrders.delete(key));
    return null;
  }
  private birthSite(parent_id: string, parent_ref: string, after: string | null, before: string | null, beside: string | null): PreparedBirth | null {
    const ref = `note_block:${crypto.randomUUID()}`, link = this.runtime.firstNoteLink(parent_ref, ref);
    const source = beside ? this.pending.edge(beside) : null;
    const afterLink = after ? this.pending.edge(after)?.link_id : null, beforeLink = before ? this.pending.edge(before)?.link_id : null;
    if (after && !afterLink || before && !beforeLink || beside && !source) {this.loadOrder(parent_id); return null;}
    const order = this.insertionOrder(parent_id, parent_ref, link.link_id, afterLink ?? null, beforeLink ?? null, true);
    const positions = order && positionInOrder(order, parent_ref, link.link_id, afterLink ?? null, beforeLink ?? null);
    if (!positions) {this.loadOrder(parent_id); return null;}
    const value = positions.find(item => item.link_id === link.link_id)!.position;
    const edge = {...link, ...(link.endpoint_a === parent_ref ? {position_a: value} : {position_b: value})};
    const moves = positions.filter(item => item.link_id !== link.link_id).map(item => ({
      edge: order!.edges.find(edge => edge.link_id === item.link_id)!, endpoint: parent_ref, value: item.position}));
    return {ref, edge, moves, requiredLinks: source ? [source.link_id] : [], requiredRefs: [...new Set([parent_ref, ...(beside ? [this.retained(beside)!.ref!] : [])])],
      dependencies: this.pending.placementDependencies([beside, after, before, parent_id])};
  }
  private born(parent_id: string, parent_ref: string, after_id: string | null, options: {before?: string; stays?: boolean; beside?: string} = {}, credit = this.history.origin.credit()): string | null {
    const site = this.birthSite(parent_id, parent_ref, after_id, options.before ?? null, options.beside ?? null); if (!site) return null;
    const id = crypto.randomUUID(), before = this.capture(), body = emptyBody();
    const row: PendingOutlineField = {row_id: id, parent_id, parent_ref, after_id, before_id: options.before, ref: site.ref, link: null, edge: site.edge, kind: "body", body, hidden: false, pending: true, origin: this.origin(id)};
    if (!this.stageNote(row, site, null, before, options.stays ? before : this.pending.bookmark(row, {anchor: 1, head: 1}), credit)) return null;
    this.changed("semantic"); return id;
  }
  private stageNote(row: PendingOutlineField, site: PreparedBirth, edit: {document: WritingDocument; update: Uint8Array | null} | null,
    before: InputBookmark, after: InputBookmark, credit: PageCredit): boolean {
    const admitted = this.history.stageBirths([{site, body: row.body}], [this.writing(row.parent_ref)], edit, {before, after: () => after,
      placements_after: () => [this.pending.placementBookmark(row, true)!]}, credit, bytes => this.admitNew(1, bytes));
    if (!admitted) return false;
    this.pending.installStaged([row], admitted, edit ? [edit.document] : []); return true;
  }
  /** Return at the end of an open loaded parent starts its first child; after_id null is last, so the first shown child anchors it. */
  private async appendAfter(row: OutlineRow): Promise<void> {
    if (!this.sameOccurrence(row) || !this.admitNew()) return;
    let id: string | null;
    const window = row.open ? this.admittedWindow(row) : null;
    if (window && window.data.total > 0) {
      if (window.beforeEdge || !window.rows.length) {this.loadOrder(row.row_id); return;}
      const first = [...this.rows.values()].find(child => child.parent_id === row.row_id && !child.gap && !child.seed);
      if (!first) {this.loadOrder(row.row_id); return;}
      id = this.born(row.row_id, row.ref!, null, {before: first.row_id, beside: row.row_id});
    } else id = this.born(row.parent_id!, row.parent_ref, row.row_id, {beside: row.row_id});
    if (id) await this.focus(id, {anchor: 1, head: 1});
  }
  private localChildren(row_id: string): boolean {
    return (this.windows.get(row_id)?.rows.length ?? 0) > 0 ||
      [...this.pending.fields.values()].some(field => field.parent_id === row_id && !field.hidden) ||
      [...(this.reading?.rows.values() ?? [])].some(row => row.parent_id === row_id && !row.gap && !row.seed);
  }
  /** A destructive command needs current evidence that a confirmed item has no children. */
  private leaf(row: OutlineRow): "empty" | "has-children" | "unknown" {
    const proof = this.childProof(row);
    if (proof === true || this.localChildren(row.row_id)) return "has-children";
    const field = this.pending.fields.get(row.row_id);
    return proof === false || !field?.relocating && (!row.link || field?.pending) ? "empty" : "unknown";
  }
  /** The preceding actual occurrence; a gap row returns as itself for its refusal. */
  private previousVisible(row: OutlineRow): OutlineRow | null {
    const order = [...this.rows.values()];
    for (let at = order.indexOf(row) - 1; at >= 0; at--) {const candidate = order[at]!; if (!candidate.seed && !candidate.root) return candidate;}
    return null;
  }
  /** An unloaded sibling is represented by the branch’s gap row. */
  private following(row: OutlineRow): OutlineRow | null {
    const siblings = [...this.rows.values()].filter(item => item.parent_id === row.parent_id && !item.seed && !item.root);
    return siblings[siblings.indexOf(row) + 1] ?? null;
  }
  private join(row_id: string, direction: "backward" | "forward"): void {
    const row = this.rows.get(row_id); if (!row || row.kind !== "body") return;
    const peer = direction === "backward" ? this.previousVisible(row) : this.following(row);
    if (peer?.gap) {this.refuse(rangeReasonMessage("gap")); return;}
    if (!peer || peer.kind !== "body" || peer.terminal || peer.ref !== null && peer.ref === row.ref) return;
    const destination = direction === "backward" ? peer : row, source = direction === "backward" ? row : peer;
    if (source.resource?.work || destination.resource?.work?.designation.kind === "card") {this.refuse("this note has work records. remove its outline link instead."); return;}
    const edge = this.pending.edge(source.row_id), window = this.windows.get(source.parent_id!);
    const sole = edge && window?.soleMembership.get(edge.link_id);
    if (sole === false) {this.refuse("this note has another link. remove its outline link instead."); return;}
    if (sole !== true && !this.pending.isNewborn(source.ref!)) {this.loadOrder(source.row_id); return;}
    const leaf = this.leaf(source);
    if (leaf !== "empty") {this.refuse(leaf === "has-children" ? "join its children first" : "wait for its linked items and join again"); return;}
    const order = this.physicalOrder(source.row_id, source.ref!, null);
    if (!order || !order.first || !order.last) {this.loadOrder(source.row_id); return;}
    if (order.edges.length !== 1 || order.edges[0]!.link_id !== edge?.link_id) {this.refuse("this note has another link. remove its outline link instead."); return;}
    const dest = this.binding.captureDisplayed(destination.row_id), src = this.binding.captureDisplayed(source.row_id);
    if (!dest || !src) {this.refuse("the outline changed. join again"); return;}
    const selection = this.pending.join(destination.row_id, source.row_id, this.capture(), {destination: dest, source: src}, reason => this.refuse(reason), this.history.origin.credit());
    if (selection) {this.changed("semantic"); void this.focus(destination.row_id, selection);}
  }
  private structuralScope(row: OutlineRow): string {
    for (let parent = row.parent_id; parent !== null; parent = this.parent(parent)) {
      if (this.embedded.has(parent)) return parent;
    }
    return this.pending.root_id;
  }
  rangeSnapshot(): RangeSnapshot {
    const rows = [...this.rows.values()].map(row => ({row_id: row.row_id, ref: row.ref, link_id: this.pending.fields.get(row.row_id)?.edge?.link_id ?? row.link?.link_id ?? null,
      parent_id: row.parent_id, parent_ref: row.parent_ref, scope_id: this.structuralScope(row), kind: row.kind, root: row.root, seed: row.seed,
      selectable: !row.root && !row.seed && !row.gap, eligible_parent: row.kind === "body" && !row.terminal && !row.gap,
      ready: !this.filter.trim() && !this.blockedRows.has(row.row_id) && (row.kind === "reference" || this.editableReady(row)), gap: row.gap === "before" || row.gap === "after"}));
    if (!this.rows.has(this.pending.root_id)) rows.push({row_id: this.pending.root_id, ref: this.rootRef, link_id: null, parent_id: null,
      parent_ref: this.rootRef, scope_id: this.pending.root_id, kind: "reference", root: true, seed: false, selectable: false, eligible_parent: false, ready: false, gap: false});
    for (const [id, embedded] of this.embedded) if (embedded.projection) rows.push({row_id: id, ref: embedded.projection.ref, link_id: null,
      parent_id: embedded.owner, parent_ref: embedded.projection.ref, scope_id: id, kind: "reference", root: true, seed: false, selectable: false, eligible_parent: false, ready: false, gap: false});
    return {rows};
  }
  select(row_id: string, extend = false): void {
    const input = this.activeInput();
    if (!input?.settleNativeInput() || !input.canArrange() || !this.handle?.canArrange()) return;
    this.selectPrepared(row_id, extend);
  }
  private activeInput(): TextEditorHandle | null {
    return [...this.annotations.values()].find(value => value.attachment?.ownsFocus())?.attachment?.handle
      ?? (this.annotationRow ? this.annotations.get(this.annotationRow)?.attachment?.handle : null)
      ?? (this.rootAttachment?.ownsFocus() ? this.rootAttachment.handle : this.handle);
  }
  private selectPrepared(row_id: string, extend = false): void {
    const snapshot = this.rangeSnapshot();
    const textRow = this.view?.hasFocus() && this.view.state.selection instanceof TextSelection ? fieldAt(this.view.state.doc, this.view.state.selection.anchor)?.row_id : null;
    const textAnchor = snapshot.rows.find(row => row.row_id === textRow && row.selectable)?.row_id;
    const anchor = extend ? this.blockRange?.anchor_id ?? textAnchor ?? row_id : row_id;
    const result = rangeSelection(snapshot, anchor, row_id);
    if (result.kind === "refusal") {this.refuse(rangeReasonMessage(result.reason)); return;}
    this.history.boundary(); this.setRange(result.selection);
  }
  private setRange(range: BlockRange, announce = true): void {
    this.blockRange = range; this.selectionRow = range.head_id; this.focused = true;
    this.handle?.setInputMode("blocks");
    if (this.view) {
      this.view.state.doc.forEach((node, at) => {if (node.attrs.row_id === range.head_id) this.view!.dispatch(this.view!.state.tr.setSelection(NodeSelection.create(this.view!.state.doc, at)));});
      this.view.dom.focus({preventScroll: true}); this.view.focus();
    }
    if (announce) this.announceSelection();
    this.syncMetadata(); this.notify();
  }
  private announce(message: string): void {this.announcement = message; this.announcementId++;}
  private announceSelection(): void {
    const count = this.blockRange?.row_ids.length ?? 0;
    this.announce(`${count} ${count === 1 ? "item" : "items"} selected`);
  }
  /** One spoken event per placement gesture; it replaces the selection count. */
  private placed(plan: RangePlan): string {
    const count = plan.changes.length, merged = plan.changes.filter(change => change.merged);
    if (plan.changes.some(change => change.mirror)) return count === 1 ? "linked here too" : `linked ${count} items here too`;
    if (!merged.length) return count === 1 ? "moved" : `moved ${count} items`;
    const parent = this.labelOf(merged[0]!.after!.parent_id);
    return count === 1 ? `moved; it was already under ${parent}` : `moved ${count} items; ${merged.length} already under ${parent}`;
  }
  private refuse(message: string, fact = "couldn’t change this outline."): void {
    if (message === rangeReasonMessage("gap")) {this.refuseSelection("gap"); return;}
    this.reportRefusal({fact, reason: message});
  }
  /** The adjacent selectable or gap row in the same scope. */
  private neighbour(row_id: string, direction: "up" | "down"): SelectionRow | undefined {
    const snapshot = this.rangeSnapshot(), scope = snapshot.rows.find(row => row.row_id === row_id)?.scope_id;
    const order = snapshot.rows.filter(row => row.scope_id === scope && (row.selectable || row.gap));
    return order[order.findIndex(row => row.row_id === row_id) + (direction === "up" ? -1 : 1)];
  }
  private extendBlock(row_id: string, direction: "up" | "down"): void {
    const next = this.neighbour(row_id, direction);
    if (next?.gap) {this.refuse(rangeReasonMessage("gap")); return;}
    this.selectPrepared(row_id);
    if (next) this.selectPrepared(next.row_id, true);
  }
  private selectAll(row_id: string): void {
    const snapshot = this.rangeSnapshot(), scope = snapshot.rows.find(row => row.row_id === row_id)?.scope_id;
    const shown = snapshot.rows.filter(row => row.scope_id === scope && row.selectable);
    if (!shown.length) return;
    if (snapshot.rows.some(row => row.scope_id === scope && row.gap)) {this.refuseSelection("gap"); return;}
    this.history.boundary(); this.setRange({anchor_id: shown[0]!.row_id, head_id: shown[shown.length - 1]!.row_id, row_ids: shown.map(row => row.row_id)});
  }
  private clearSelection(row_id = this.blockRange?.head_id ?? this.selectionRow): void {
    // controls retain a read-only host: firefox cannot keep glyph focus inside
    // an editable host. native tab admission or explicit text entry restores it.
    if (this.view) {
      const tr = this.view.state.tr.setMeta(outlineTransactionSource, "projection");
      if (this.setNativeEntry(tr)) this.view.dispatch(tr);
    }
    this.announcement = "";
    this.blockRange = null; this.handle?.setInputMode("controls"); this.focused = false; this.syncMetadata(); this.notify();
    if (row_id) this.mounts.get(row_id)?.leading.querySelector<HTMLElement>("[data-outline-bullet]")?.focus({preventScroll: true});
    this.armNativeEntry();
  }
  private runRange(command: RangeCommand, row_id = this.selectionRow): void {
    if (!this.handle || !row_id) return;
    const selection = this.capture();
    const plan = this.plan(command, selection ?? {kind: "blocks" as const, anchor_id: row_id, head_id: row_id, row_ids: [row_id]});
    if (plan) this.submitRange(plan);
  }
  private plan(command: RangeCommand, input: InputBookmark, destination?: Destination): RangePlan | null {
    const result = planRange(command, this.rangeSnapshot(), input, destination);
    if (result.kind === "plan") return result.plan;
    if (result.reason === "gap") {this.loadGap(result.gap_id, result.end); this.refuse("loading the adjacent items. repeat the command when ready."); return null;}
    this.refuse(rangeReasonMessage(result.reason)); return null;
  }
  private removeEmpty(row_id: string, direction: "backward" | "forward"): void {
    const row = this.rows.get(row_id); if (!row?.ref || row.root || row.seed || row.gap) return;
    const leaf = this.leaf(row);
    if (leaf !== "empty") {this.refuse(leaf === "has-children" ? "remove its children first" : "wait for its linked items and try again"); return;}
    const above = this.previousVisible(row), previous = above && !above.gap ? above : null, following = this.following(row);
    const next = direction === "backward" ? previous ?? following : following ?? previous;
    const result = planRange("remove", this.rangeSnapshot(), {kind: "text", row_id, ref: row.ref, range: this.selection, resolve: null});
    if (result.kind === "refusal") {this.refuse(rangeReasonMessage(result.reason)); return;}
    const selection_after: InputBookmark = next?.ref ? next.kind === "reference"
      ? {kind: "blocks", anchor_id: next.row_id, head_id: next.row_id, row_ids: [next.row_id]}
      : {kind: "text", row_id: next.row_id, ref: next.ref, range: direction === "forward" && next === following ? {anchor: 1, head: 1} : "end", resolve: null}
      : result.plan.selection_after;
    this.removalKey = this.removalPress;
    this.submitRange({...result.plan, selection_after});
  }
  private submitRange(plan: RangePlan, credit = this.history.origin.credit()): void {
    if (plan.command === "remove" && this.removalBlocked(new Set(plan.changes.map(change => change.before.row_id)))) return;
    const prepared = this.prepareRange(plan);
    if (prepared) this.pending.stageRange(prepared, reason => {
      if (reason === "changed") for (const row of prepared.rows) if (row.after) this.pairFacts.delete(this.runtime.firstNoteLink(row.after.parent_ref, row.after.ref).link_id);
      this.refused(reason);
    }, credit);
  }
  private prepareRange(plan: RangePlan): PreparedRange | null {
    const edits: EdgeEdit[] = [], required = new Map<string, ObservedEdge>(), refs = new Set<string>(), dependencies = new Set<string>();
    const finished: PreparedRange["rows"][number][] = [], placed = new Map<string, PositionedEdge>(), orders = new Map<string, PlacementOrder>();
    const observed = (id: string): ObservedEdge | null => {
      const edge = this.pending.edge(id), membership = this.pending.observedLink(id) ?? this.retained(id)?.link;
      return edge && membership ? {edge, membership, membershipBudget: this.retained(id)?.link?.add_vv ?? {}} : null;
    };
    const position = (edge: PositionedEdge, endpoint: string, value: string, neighbor?: true) => {
      const side = edge.endpoint_a === endpoint ? "position_a" : "position_b";
      const previous = edits.find(edit => edit.kind !== "unfile" && edit.edge.link_id === edge.link_id && (edit.kind === "file" || edit.endpoint === endpoint));
      if (previous?.kind === "file") previous.edge[side] = value;
      else if (previous?.kind === "position") {previous.value = value; previous.neighbor = previous.neighbor && neighbor;}
      else edits.push({kind: "position", edge, endpoint, value, neighbor});
      for (const row of finished) if (row.placed?.link_id === edge.link_id) row.placed = {...row.placed, [side]: value};
    };
    const insert = (id: string, ref: string, target: string, after: string | null, before: string | null): string | null => {
      const anchor = before ?? after;
      const order = (anchor && orders.get(ref + "/" + anchor)) || this.insertionOrder(id, ref, target, after, before, false);
      if (!order) return null;
      orders.set(ref + "/" + target, order);
      const visible = new Map(order.edges.map(edge => [edge.link_id, edge]));
      for (const edit of edits) {
        if (edit.kind === "position" && edit.endpoint !== ref) continue;
        const {link_id, edge} = rangeEdges(edit, true);
        if (edge === null) visible.delete(link_id);
        else if (edge.endpoint_a === ref || edge.endpoint_b === ref) visible.set(link_id, edge);
      }
      const positions = positionInOrder({...order, edges: [...visible.values()]}, ref, target, after, before);
      for (const item of positions ?? []) if (item.link_id !== target) position(visible.get(item.link_id)!, ref, item.position, true);
      return positions?.find(item => item.link_id === target)?.position ?? null;
    };
    for (const change of plan.changes) {
      const {before, after} = change, source = observed(before.row_id);
      if (!source) {this.refused("changed"); return null;}
      const window = this.windows.get(before.parent_id);
      const committed = window?.physicalEdges.find(edge => edge.link_id === source.edge.link_id);
      if (window && committed) this.notePair(this.runtime.firstNoteLink(before.ref, before.parent_ref).link_id,
        committed.link_id, committed, window.data.store_revision);
      required.set(source.edge.link_id, source); refs.add(before.ref); refs.add(before.parent_ref); dependencies.add(before.row_id); dependencies.add(before.parent_id);
      if (!after) {
        if (!edits.some(edit => edit.kind === "unfile" && edit.source.edge.link_id === source.edge.link_id)) edits.push({kind: "unfile", source});
        finished.push({before, after, original: source, placed: null, mirror: false}); continue;
      }
      refs.add(after.parent_ref); dependencies.add(after.parent_id);
      const resolve = (id: string | null) => {
        if (!id) return null;
        dependencies.add(id);
        return placed.get(id)?.link_id ?? this.pending.edge(id)?.link_id ?? null;
      };
      const following = resolve(after.before_id), preceding = resolve(after.after_id);
      const same = after.parent_ref === before.parent_ref;
      const existingRow = !same && [...this.rows.values()].find(row => row.parent_ref === after.parent_ref && row.ref === after.ref && !row.seed && !row.root);
      const existing = existingRow ? observed(existingRow.row_id) : null;
      if (existing && change.mirror) {this.refused("collision"); return null;}
      if (existing) required.set(existing.edge.link_id, existing);
      const canonical = this.runtime.firstNoteLink(after.parent_ref, after.ref);
      let destination = same ? source.edge : existing?.edge ?? null;
      let previous: PositionedEdge | null = null, id = destination?.link_id ?? canonical.link_id;
      if (!destination) {
        const cached = this.pairFacts.get(canonical.link_id);
        if (cached) {
          this.remember(this.pairFacts, canonical.link_id, cached);
          id = cached.id; previous = cached.link ? positionedEdge(cached.link) : null;
          if (cached.link && isVisible(cached.link.add_vv, cached.link.remove_vv) && this.pending.lastEdge(cached.id) !== null) {
            if (change.mirror) {this.pairFacts.delete(canonical.link_id); this.refused("collision"); return null;}
            destination = previous; required.set(id, {edge: previous!, membership: cached.link, membershipBudget: cached.link.add_vv});
          }
        } else if (!this.pending.isNewborn(after.ref) && !this.pending.isNewborn(after.parent_ref)) {
          void this.loadPair(canonical); this.refuse("loading this relationship. repeat the command when ready."); return null;
        }
      }
      if (!same && !change.mirror) edits.push({kind: "unfile", source});
      const alreadyAnchor = destination !== null && (id === preceding || id === following);
      const value = alreadyAnchor ? null : insert(after.parent_id, after.parent_ref, id, preceding, following);
      if (!alreadyAnchor && value === null) {this.loadOrder(after.parent_id); return null;}
      const side = canonical.endpoint_a === after.parent_ref ? "position_a" : "position_b";
      if (destination) {
        if (value !== null) {position(destination, after.parent_ref, value); destination = {...destination, [side]: value};}
      } else {
        const opposite = insert(before.row_id, after.ref, id, null, null);
        if (opposite === null) {this.loadOrder(before.row_id); return null;}
        destination = {link_id: id, endpoint_a: canonical.endpoint_a, endpoint_b: canonical.endpoint_b, position_a: opposite, position_b: opposite, [side]: value!};
        edits.push({kind: "file", edge: destination, previous});
      }
      placed.set(before.row_id, destination);
      finished.push({before, after, original: source, placed: destination, mirror: change.mirror === true});
    }
    return {plan, edits, rows: finished, required: [...required.values()], requiredRefs: [...refs], dependencies: this.pending.placementDependencies([...dependencies])};
  }
  private notePair(key: string, id: string, link: LinkState | null, revision: string): void {
    const prior = this.pairFacts.get(key);
    if (!prior || BigInt(prior.revision) <= BigInt(revision)) this.remember(this.pairFacts, key, {id, link, revision});
  }
  private async loadPair(edge: PositionedEdge): Promise<void> {
    try {
      const store = await this.runtime.store;
      const binding = await store.query({kind: "binding", key: {kind: "link", endpoint_a: edge.endpoint_a, endpoint_b: edge.endpoint_b}});
      const id = binding.binding_id ?? edge.link_id;
      const {states, replica} = await store.readSnapshot({refs: [], link_ids: [id], anchor_ids: [], source_refs: []});
      if (this.active) {
        if (binding.store_revision !== replica.store_revision) {this.refuse("the relationship changed. repeat the command when ready."); return;}
        this.notePair(edge.link_id, id, states.links.find(link => link.link_id === id) ?? null, replica.store_revision);
        this.announce("ready now. repeat the command."); this.notify();
      }
    } catch (error) {if (this.active) {this.error = error; this.notify();}}
  }
  private loadOrder(parent: string): void {
    const gap = [...this.rows.values()].find(row => row.parent_id === parent && row.gap);
    if (gap) this.loadGap(gap.row_id);
    else if (parent !== this.pending.root_id && !this.opened.has(parent)) this.toggle(parent, true);
    this.refuse("loading the adjacent links. repeat the command when ready.");
  }
  private refused = (reason: RangeReason): void => {if (this.active) this.refuse(rangeReasonMessage(reason));};
  private unlink(row_id: string): void {
    const row = this.rows.get(row_id);
    if (!row || row.root || row.seed || !row.link && !this.pending.fields.has(row_id)) return;
    if (this.removalBlocked(new Set([row_id]))) return;
    const plan = this.plan("remove", {kind: "blocks", anchor_id: row_id, head_id: row_id, row_ids: [row_id]});
    if (plan) this.submitRange(plan);
  }
  private removalBlocked(roots: ReadonlySet<string>): boolean {
    const pairs = new Set([...roots].flatMap(id => {const row = this.retained(id); return row?.ref ? [[row.ref, row.parent_ref].sort().join("\n")] : [];}));
    const affected = new Set(roots);
    for (const row of [...this.occurrences.values(), ...this.rows.values()])
      if (row.ref && pairs.has([row.ref, row.parent_ref].sort().join("\n"))) affected.add(row.row_id);
    for (const field of this.pending.fields.values()) {
      if (!field.pending || field.hidden || affected.has(field.row_id)) continue;
      let parent = field.parent_id;
      while (parent) {
        if (affected.has(parent)) {this.refuse("finish the writing in this branch before removing it"); return true;}
        parent = this.parent(parent);
      }
    }
    const owners = new Set<string>();
    for (const [id, ids] of this.workOwners) {
      let row: string | null = id;
      while (row) {if (affected.has(row)) {for (const owner of ids) owners.add(owner); break;} row = this.parent(row);}
    }
    return !this.workGuard.confirmLoss({scopes: [], ownerIds: [...owners]});
  }
  arrange(row_id: string, command: "indent" | "outdent" | "move_up" | "move_down"): void {
    const input = this.activeInput();
    if (!input?.settleNativeInput() || !input.canArrange() || !this.handle?.canArrange()) return;
    this.runRange(command, row_id);
  }
  canArrange(): boolean {return this.handle?.canArrange() === true;}
  place(rows: readonly string[], destination: Destination): void {
    if (!rows.length || !this.canArrange()) return;
    const parent = this.rows.get(destination.parent_id), credit = this.history.origin.credit();
    if (parent?.ref && !parent.root && !(parent.open && this.admittedWindow(parent))) {
      this.toggle(parent.row_id, true);
      if (!this.opened.has(parent.row_id)) return;
      if (this.childProof(parent) !== false) {this.refuse("loading the destination. drop the items again when ready."); return;}
    }
    const plan = this.plan("place", {kind: "blocks", anchor_id: rows[0]!, head_id: rows[rows.length - 1]!, row_ids: rows}, destination);
    if (plan) this.submitRange(plan, credit);
  }
  private pressFold(row_id: string, open: boolean): void {
    if (this.opened.has(row_id) === open) return;
    if (open) this.opened.add(row_id); else this.opened.delete(row_id);
    const row = this.rows.get(row_id);
    if (row?.link && !this.filter.trim() && (this.seen.has(row_id) || !this.pending.fields.get(row_id)?.pending)) {
      this.seen.add(row_id);
      this.foldMemory.set(row.parent_ref, row.link.link_id, open);
    }
  }
  /** A press on pending writing belongs to no device edge until its link settles. */
  private settleFold(row_id: string, parent_ref: string, link_id: string): void {
    if (!this.opened.has(row_id) || this.seen.has(row_id)) return;
    this.seen.add(row_id);
    this.foldMemory.set(parent_ref, link_id, true);
  }
  toggle(row_id: string, force?: boolean): void {
    const row = this.rows.get(row_id); if (!row?.ref || row.terminal) return;
    const open = force ?? !this.opened.has(row_id);
    if (open === this.opened.has(row_id)) return;
    if (!open) {
      const lease = this.lease(), descendants = this.descendants(row_id);
      const kept = this.keepReason(descendants);
      if (kept !== null) {this.error = new OutlineActionRefusal({fact: "couldn’t close this branch.", reason: kept}); this.notify(); return;}
      this.admission = this.admission.then(async () => {
        if (!this.active || !lease() || this.keepReason(descendants) !== null || !this.handle?.canArrange()) return;
        for (const id of descendants) this.blockedRows.add(id);
        this.syncReadOnly(); this.notify();
        try {
          const refs = new Set([...descendants].flatMap(id => {const ref = this.rows.get(id)?.ref; return ref ? [ref] : [];}));
          await Promise.all([...refs].map(ref => this.captureDocument(ref)));
          if (!this.active || !lease() || !this.sameOccurrence(row) || this.keepReason(descendants) !== null || !this.handle?.canArrange()) return;
          this.pressFold(row_id, false);
          for (const id of [row_id, ...descendants]) this.retireBranch(id);
          for (const [id, embed] of this.embedded) if (embed.projection !== null && descendants.has(embed.owner)) this.retireBranch(id);
          this.changed();
          const keep = this.refs(this.windows);
          for (const [ref, held] of this.documents) if (!keep.has(ref)) {held.release(); this.documents.delete(ref); this.historyLeases.get(ref)?.(); this.historyLeases.delete(ref);}
          this.changed();
        } finally {for (const id of descendants) this.blockedRows.delete(id); this.syncReadOnly(); this.notify();}
      }).catch(error => {if (this.active) {this.error = error; this.notify();}});
      return;
    }
    this.pressFold(row_id, true);
    this.disclosedBranch(row, true);
    this.changed();
  }
  /** The same gate admits a newly opened row and an open leaf whose parent now proves children. */
  private disclosedBranch(row: OutlineRow, explicit = false): OutlineBranch {
    const {row_id, ref, branch, link} = row;
    let request = this.requests.get(row_id);
    const needsWindow = this.childProof(row) !== false || this.returnTarget(row, false) === null;
    if (request && (!needsWindow || request.parentBranch !== branch || request.ref !== ref ||
      !link || !request.branch.traversedEdgeIds.has(link.link_id))) {
      this.retireBranch(row_id);
      request = undefined;
    }
    if (request) {
      if (explicit) {request.showPending = true; request.explicit = true;}
      return request.branch;
    }
    if (!needsWindow && this.branchHeights.has(row_id)) this.retireBranch(row_id);
    const entered = ref ? enterOutlineOccurrence({branch, ref, target: {kind: "occurrence", key: row_id}, edgeIds: link ? [link.link_id] : []}) : branch;
    if (needsWindow && ref && link && row.resource && !this.dormantBranches.has(row_id)) {
      const range = this.wakingRanges.get(row_id);
      this.wakingRanges.delete(row_id);
      this.requests.set(row_id, {parent_id: row_id, ref, parentBranch: branch, branch: entered, showPending: explicit, explicit, cursor: range?.cursor ?? null,
        anchor: range?.anchor_link_id ?? null, limit: range?.limit ?? 32, ranges: range ? [range] : undefined});
      this.attempted.add(row_id); this.notify();
    }
    return entered;
  }
  private retireBranch(id: string): void {
    this.viewport.forgetBranch(id); this.requests.delete(id); this.windows.delete(id); this.slices.delete(id);
    this.reads.delete(id); this.admissionFailures.delete(id); this.admittedRequests.delete(id); this.proposals.delete(id); this.versions.set(id, (this.versions.get(id) ?? 0) + 1);
    this.dormantBranches.delete(id); this.branchHeights.delete(id); this.wakingRanges.delete(id); this.attempted.delete(id);
  }
  private descendants(row_id: string): Set<string> {
    const descendants = new Set<string>();
    for (const candidate of this.rows.values()) {let parent = candidate.parent_id; while (parent) {if (parent === row_id) {descendants.add(candidate.row_id); break;} parent = this.parent(parent);}}
    return descendants;
  }
  private protectedBeneath(descendants: ReadonlySet<string>): boolean {
    return [...descendants].some(id => this.pending.fields.get(id)?.pending || this.pending.fields.get(id)?.relocating || this.selected.has(id) || this.view?.hasFocus() && this.selectionRow === id);
  }
  /** The fold chord addresses the topmost selection: descendants travel with their root and leave the selection first,
   * silently; then every root with children folds, closing all or nothing. */
  private foldSelection(open: boolean): void {
    const range = this.blockRange; if (!range) return;
    const roots = this.roots(), row_ids = roots.map(row => row.row_id);
    if (row_ids.length !== range.row_ids.length) this.setRange({anchor_id: row_ids.includes(range.anchor_id) ? range.anchor_id : row_ids[0]!,
      head_id: row_ids.includes(range.head_id) ? range.head_id : row_ids[row_ids.length - 1]!, row_ids}, false);
    const folding = roots.filter(row => row.ref && !row.terminal && this.canDisclose(row) && row.open !== open);
    if (!open && folding.some(root => this.protectedBeneath(this.descendants(root.row_id)))) {this.refuse("finish the writing in this branch before closing it"); return;}
    for (const root of folding) this.toggle(root.row_id, open);
  }
  /** The selected rows no selected row contains, in document order. */
  private roots(): OutlineRow[] {
    const selected = this.selected;
    return [...this.rows.values()].filter(row => {
      if (!selected.has(row.row_id)) return false;
      for (let parent = row.parent_id; parent; parent = this.parent(parent)) if (selected.has(parent)) return false;
      return true;
    });
  }
  load(parent_id: string, direction: "before" | "after"): void {
    const request = this.requests.get(parent_id);
    const held = this.reading?.parent === parent_id ? this.reading : null;
    const window = this.windows.get(parent_id);
    if (!request || !window || !this.handle?.canArrange()) return;
    const edge = held ? held[direction] : direction === "before" ? window.beforeEdge : window.afterEdge;
    if (!edge) return;
    const lease = this.lease();
    const range = {start_rank: null, cursor: null, anchor_link_id: edge.link_id, limit: 32};
    this.request({...request, ranges: [range], cursor: null, anchor: edge.link_id}, lease);
    if (held) this.readingContinuation = {request: this.requests.get(parent_id)!, token: held.token, direction, edge, lease};
    this.notify();
  }
  private loadGap(id: string, end?: "first" | "last"): void {
    const row = this.rows.get(id), gap = this.gaps.get(id);
    if (!row?.parent_id || !gap) return;
    if (this.reading?.parent === row.parent_id) {this.load(row.parent_id, gap.direction); return;}
    const request = this.requests.get(row.parent_id);
    if (!request) return;
    const range = this.viewport.rangeAt(row.parent_id, gap, end === "first" ? 0 : end === "last" ? gap.height : gap.height / 2, 32);
    this.request({...request, ranges: [range]}, true); this.notify();
  }

  private request(request: BranchRequest, navigation: boolean | (() => boolean) = false): void {
    const prior = this.requests.get(request.parent_id);
    if (prior && request.ranges === prior.ranges && (request.anchor !== prior.anchor || request.cursor !== prior.cursor || request.branch !== prior.branch)) request = {...request, ranges: undefined};
    if (navigation) {const previous = this.requests.get(request.parent_id)!; request = {...request, navigation: {lease: typeof navigation === "function" ? navigation : this.lease(), previous: previous.navigation?.previous ?? previous}};}
    request.showPending = true;
    this.requests.set(request.parent_id, request); this.attempted.add(request.parent_id); this.versions.set(request.parent_id, (this.versions.get(request.parent_id) ?? 0) + 1); this.proposals.delete(request.parent_id);
  }
  capture(): InputBookmark {
    if (this.blockRange) return {kind: "blocks", ...this.blockRange};
    if (this.annotationRow) return this.annotationBookmark(this.annotationRow);
    if (this.selectionRow === this.pending.root_id && this.rootAttachment) return {kind: "text", root: true, row_id: this.pending.root_id, ref: this.rootRef, range: this.selection, resolve: this.rootAttachment.handle.captureSelection()};
    const row = this.selectionRow ? this.retained(this.selectionRow) : null;
    return row?.ref ? {kind: "text", row_id: row.row_id, ref: row.ref, range: this.selection, resolve: row.kind === "reference" ? null : this.handle?.captureSelection() ?? null} : null;
  }

  focus(row_id: string | null, selection: FocusSelection | null | ((document: WritingDocument) => FocusSelection) = "end", lease = this.lease(), reveal?: "caret"): Promise<void> {
    if (row_id !== null && this.reading && (this.reading.rows.has(row_id) || row_id === this.pending.root_id) && selection !== null) {
      this.readingEntry?.resolve();
      return new Promise(resolve => {
        const parent = row_id === this.pending.root_id ? this.pending.root_id : this.reading!.parent;
        this.readingEntry = {token: this.reading!.token, parent, row: row_id, selection, lease, reveal, resolve};
        this.reads.get(parent)?.value.retry();
      });
    }
    this.waiting?.resolve(); return new Promise(resolve => {this.waiting = {row_id, selection, lease, reveal, resolve}; this.tryFocus();});
  }
  private tryFocus(): void {
    const request = this.waiting; if (!request) return;
    if (!request.lease()) {this.waiting = null; request.resolve(); return;}
    if (!this.view) return;
    if (request.row_id === null) {
      const first = [...this.rows.values()].find(row => !row.root && !row.gap && row.kind !== "reference");
      if (!first) return;
      this.waiting = null;
      request.resolve(this.focus(first.row_id, request.selection, request.lease, request.reveal));
      return;
    }
    const row = this.rows.get(request.row_id);
    if (request.annotation) {
      const value = this.annotations.get(request.row_id), attachment = value?.attachment;
      if (!value || !attachment?.visible || !value.document) {attachment?.reveal(); return;}
      const selection = typeof request.selection === "function" ? request.selection(value.document) : request.selection ?? "end";
      this.waiting = null; this.selectionRow = request.row_id; this.annotationRow = request.row_id; this.referenceRow = null; this.blockRange = null;
      attachment.reveal(); attachment.handle.focus(selection); request.resolve(); this.notify(); return;
    }
    if (request.row_id === this.pending.root_id && this.rootAttachment) {
      const root = this.rootAttachment;
      if (!root?.visible || !this.rootDocument) {root?.reveal(); return;}
      if (!root.handle.canArrange()) return;
      this.waiting = null; this.selectionRow = request.row_id; this.blockRange = null; this.announcement = ""; this.handle?.setInputMode("text");
      root.handle.focus(request.selection ?? "end"); request.resolve(); this.notify(); return;
    }
    if (!row) {
      const retained = this.occurrences.get(request.row_id), anchor = retained ? this.anchorFor(retained) : null;
      if (anchor !== null && this.frame?.position(anchor).kind === "failed") {this.waiting = null; request.resolve(); return;}
      if (anchor !== null && this.missingAnchors.has(anchor)) {
        this.waiting = null; request.resolve(); void this.restoreInput(null, request.lease);
      }
      return;
    }
    if (this.view.dom.getClientRects().length === 0) return;
    if (request.native) {
      const field = fieldById(this.view.state.doc, request.row_id);
      if (!row || !row.seed || row.ref !== request.native.ref || field?.kind !== request.native.kind) {
        this.waiting = null; request.resolve(); return;
      }
      if (!this.view.hasFocus() || !this.handle?.canArrange()) return;
    }
    if (!this.handle?.canArrange()) return;
    if (typeof request.selection === "function") {
      const document = row?.ref ? this.documents.get(row.ref)?.document : null;
      if (!document) return;
      request.selection = request.selection(document);
    }
    if (row && row.kind !== "reference" && (!this.editableReady(row) || !row.seed && !this.pending.fields.get(row.row_id)?.pending && this.binding.document(row.row_id) !== this.documents.get(row.ref ?? "")?.document)) return;
    if (request.selection === null || row?.kind === "reference" && !this.canEditReference(row)) {
      let at: number | null = null;
      this.view.state.doc.forEach((node, offset) => {if (node.attrs.row_id === request.row_id) at = offset;});
      if (at === null) return;
      this.waiting = null; this.setRange({anchor_id: request.row_id, head_id: request.row_id, row_ids: [request.row_id]}); request.resolve(); return;
    }
    if (row?.kind === "reference" && this.referenceRow !== row.row_id) {this.referenceRow = row.row_id; this.annotationRow = null; this.changed("semantic"); return;}
    const view = this.view;
    let field = fieldById(view.state.doc, request.row_id);
    if (!field || !this.editableReady(row) && !(row.kind === "reference" && this.referenceRow === row.row_id && this.canEditReference(row))) return;
    this.blockRange = null; this.handle?.setInputMode("text"); this.syncReadOnly();
    if (request.reveal === "caret" && !view.hasFocus()) {
      view.focus();
      if (this.waiting !== request || this.view !== view) return;
      field = fieldById(view.state.doc, request.row_id);
      if (!field) return;
    }
    const at = request.selection === "end" ? {anchor: field.to, head: field.to} : {anchor: field.from + request.selection.anchor - 1, head: field.from + request.selection.head - 1};
    this.waiting = null; this.selectionRow = request.row_id; this.selection = request.selection === "end" ? {anchor: field.to - field.from + 1, head: field.to - field.from + 1} : request.selection;
    const transaction = view.state.tr.setSelection(TextSelection.create(view.state.doc, Math.min(field.to, at.anchor), Math.min(field.to, at.head)));
    view.dispatch(request.reveal === "caret" ? transaction.scrollIntoView() : transaction);
    view.focus(); request.resolve();
  }
  revealRoot(): void {this.rootAttachment?.reveal();}
  async focusRoot(resolve?: (document: WritingDocument) => FocusSelection, mayFocus?: () => boolean): Promise<void> {
    const lease = this.lease();
    if (mayFocus && !mayFocus()) return;
    this.revealRoot(); await this.focus(this.pending.root_id, resolve ?? "end", () => lease() && (mayFocus?.() ?? true));
  }
  async append(): Promise<void> {
    const parent_id = this.pending.root_id, credit = this.history.origin.credit(), lease = this.lease();
    const request = this.requests.get(parent_id), window = this.windows.get(parent_id);
    if (!lease() || !request || !window?.data.scope_available || this.preparing || this.filter.trim()) return;
    try {
      const tail = window.tailEdge?.link_id ?? null;
      if (window.afterEdge || tail !== null && !window.rows.some(row => row.link?.link_id === tail)) {
        if (tail === null) {this.refuse(rangeReasonMessage("gap")); return;}
        this.request({...request, cursor: null, anchor: tail, ranges: undefined,
          navigation: {lease, previous: request.navigation?.previous ?? request}});
        this.refuse("loading the end of the outline. add the item again when ready.");
        return;
      }
      if (!this.admitNew()) return;
      const id = this.born(parent_id, request.ref, null, {}, credit);
      if (id) await this.focus(id, {anchor: 1, head: 1}, lease);
    } catch (error) {this.error = error; this.notify();}
  }
  async focusNote(ref: string, signal?: AbortSignal): Promise<boolean> {
    const lease = this.lease(); signal?.throwIfAborted();
    const row = [...this.rows.values()].find(row => row.ref === ref);
    if (row) {
      const anchor = this.anchorFor(row);
      if (anchor !== null && lease()) this.revealAnchor(anchor, false);
      await this.focus(row.row_id, "end", () => lease() && !signal?.aborted); return true;
    }
    const store = await this.runtime.store, binding = await store.query({kind: "binding", key: {kind: "link", endpoint_a: [this.rootRef, ref].sort()[0]!, endpoint_b: [this.rootRef, ref].sort()[1]!}});
    if (!lease() || signal?.aborted || binding.binding_id === null) return false;
    const states = await store.readStates({refs: [], link_ids: [binding.binding_id], anchor_ids: [], source_refs: []});
    if (!lease() || signal?.aborted || !states.links.some(link => link.link_id === binding.binding_id && isVisible(link.add_vv, link.remove_vv))) return false;
    const request = this.requests.get(this.pending.root_id)!; this.request({...request, anchor: binding.binding_id, cursor: null}, () => lease() && !signal?.aborted);
    this.revealAnchor(binding.binding_id, false); this.notify();
    await this.focus(this.id(this.pending.root_id, binding.binding_id), "end", () => lease() && !signal?.aborted); return true;
  }
  focusFirst(mayFocus?: () => boolean): Promise<void> {
    const lease = this.lease();
    const valid = () => lease() && (mayFocus?.() ?? true) && this.branchRead(this.pending.root_id).error === null;
    // Enter from the title can also select a leading reference. A writing arrival needs a text field.
    const first = [...this.rows.values()].find(row => !row.root && !row.gap && (row.kind !== "reference" || !mayFocus));
    return this.focus(first?.row_id ?? null, first?.kind === "reference" ? null : {anchor: 1, head: 1}, valid);
  }
  attachEmbedded(prefix: string, ref: string, branch: OutlineBranch, owner: string | null): () => void {
    if (!owner) throw new Error("embedded outline must name its containing occurrence");
    const id = `embed:${prefix}`;
    const registration: EmbeddedBranch = {owner, projection: {ref, branch}};
    this.embedded.set(id, registration);
    this.requests.set(id, {parent_id: id, ref, branch, cursor: null, anchor: null, limit: 32});
    this.notify();
    return () => {
      if (this.embedded.get(id) !== registration) return;
      registration.projection = null;
      this.requests.delete(id); this.windows.delete(id); this.slices.delete(id); this.admittedRequests.delete(id); this.proposals.delete(id); this.versions.set(id, (this.versions.get(id) ?? 0) + 1); this.changed();
      const retired = [...this.documents].filter(([ref]) => !this.refs(this.windows).has(ref));
      for (const [ref] of retired) this.settlingRefs.add(ref);
      this.admission = this.admission.then(async () => {
        try {
          await Promise.all(retired.map(([ref]) => this.captureDocument(ref)));
          const keep = this.refs(this.windows);
          for (const [ref, held] of retired) if (!keep.has(ref) && this.documents.get(ref) === held && held.captureBytes === 0) {held.release(); this.documents.delete(ref); this.historyLeases.get(ref)?.(); this.historyLeases.delete(ref);}
          if (this.active) this.changed();
        } finally {for (const [ref] of retired) this.settlingRefs.delete(ref);}
      }).catch(error => {if (this.active) {this.error = error; this.notify();}});
    };
  }
  private async beforeCollapseEmbedded(scope: string): Promise<boolean> {
    const id = `embed:${scope}`, branch = this.embedded.get(id), lease = this.lease();
    if (!branch?.projection) return true;
    const descendants = new Set<string>();
    for (const row of [...this.rows.values(), ...this.pending.fields.values()]) {
      let parent = row.parent_id;
      while (parent) {if (parent === id) {descendants.add(row.row_id); break;} parent = this.parent(parent);}
    }
    const kept = this.keepReason(descendants);
    if (kept !== null || !this.handle?.canArrange()) {this.error = new OutlineActionRefusal(kept !== null ? {fact: "couldn’t close this preview.", reason: kept} : {fact: "couldn’t close this preview."}); this.notify(); return false;}
    try {
      const refs = new Set([...descendants].flatMap(row => {const ref = this.rows.get(row)?.ref; return ref ? [ref] : [];}));
      await Promise.all([...refs].map(ref => this.captureDocument(ref)));
      return this.active && lease() && this.embedded.get(id) === branch && branch.projection !== null && this.keepReason(descendants) === null && !!this.handle?.canArrange();
    } catch (error) {if (this.active) {this.error = error; this.notify();} return false;}
  }
  commandState(command: OutlineCommand) {
    if (command === "image") return {enabled: !this.blockRange && !!this.activeInput()?.imagePicker?.(), reason: null};
    if (command === "undo" || command === "redo") {
      const handle = this.activeInput();
      const local = handle?.localHistory(command); if (local) return {enabled: local.enabled, reason: null};
      return {enabled: !!handle?.canArrange() && (command === "undo" ? this.history.canUndo() : this.history.canRedo()), reason: null};
    }
    const row = this.selectionRow ? this.rows.get(this.selectionRow) : null;
    if (!row || !this.handle?.canArrange()) return {enabled: false, reason: "select one item to arrange"};
    const input = this.blockRange ? {kind: "blocks" as const, ...this.blockRange} : {kind: "text" as const, row_id: row.row_id, ref: row.ref ?? row.parent_ref, range: this.selection, resolve: null};
    const result = planRange(command, this.rangeSnapshot(), input);
    return {enabled: result.kind === "plan" || result.reason === "gap", reason: result.kind === "refusal" ? rangeReasonMessage(result.reason) : null};
  }
  publication() {return this.focused || this.selected.size ? {session: `outline:${this.pending.root_id}`, touchVisible: this.selected.size > 0 || !this.touchCommandsDismissed, commandState: (command: OutlineCommand) => this.commandState(command), executeCommand: (command: OutlineCommand) => {
    if (!this.commandState(command).enabled) return;
    if (command === "image") {this.activeInput()?.imagePicker?.()?.(); return;}
    if (command === "undo" || command === "redo") {const handle = this.activeInput();
      if (!handle?.settleNativeInput()) return;
      const local = handle?.localHistory(command); if (local) local.execute(); else if (command === "undo") this.history.undo(); else this.history.redo();}
    else if (this.selectionRow) this.arrange(this.selectionRow, command); this.notify();
  }} : null;}
  private answerToParent(row: OutlineRow): (() => Promise<void>) | null {
    const {ref: answer, parent_ref: ref, parent_id} = row;
    if (!row.link || !row.resource?.visible || answer === null || answer === ref || !ref.startsWith("note_block:") ||
      !/^(note_block|highlight|passage_anchor):/u.test(answer)) return null;
    return async () => {
      if (!this.sameOccurrence(row)) {this.refuse("the outline changed; choose its answer again"); return;}
      const parent = parent_id === null ? null : this.rows.get(parent_id)?.resource ?? this.windows.get(parent_id)?.rootResource;
      const repoint = {kind: "set_card_answer" as const, ref, answer};
      await this.history.work(parent?.work?.designation.kind === "card" ? repoint : [
        {kind: "set_work_designation", ref, designation: {kind: "card", enabled: true}, answer},
        repoint,
      ]).result.catch(() => {});
    };
  }
  chrome(): ReadonlyMap<string, OutlineRowChrome> {
    return new Map([...this.rows.values()].filter(row => !row.root && !row.seed && !row.gap).map(row => [row.row_id, {row_id: row.row_id, ref: row.ref, resource: row.resource, kind: row.kind === "body" ? "note" : row.kind,
      depth: row.depth, parent_id: row.parent_id, label: this.label(row), href: this.href(row), mirrors: this.mirrors(row),
      parentRef: row.parent_ref, parentLabel: this.labelOf(row.parent_id), day: this.day(row), oversized: row.oversized === true,
      childrenAvailable: this.canDisclose(row), returnLine: this.returnLine(row), read: this.branchRead(row.row_id), open: row.open, terminal: row.terminal, selected: this.selected.has(row.row_id),
      touchDisclose: this.primaryWriting && this.structuralScope(row) === this.pending.root_id,
      workOwners: owners => this.workOwners.set(row.row_id, owners),
      annotation: row.resource?.kind === "highlight" && !row.oversized && !row.terminal && !this.filter.trim() ? this.annotation(row.row_id) : null,
      toggle: (force?: boolean) => {if (this.sameOccurrence(row)) {this.toggle(row.row_id, force); this.focused = false; this.notify();}},
      select: () => {if (this.sameOccurrence(row)) this.select(row.row_id);},
      extend: this.blockRange ? () => this.select(row.row_id, true) : null, answerToParent: this.answerToParent(row),
      unlink: () => {if (this.sameOccurrence(row)) this.unlink(row.row_id);}, reveal: target => {
        if (target) {
          const lease = this.lease();
          const valid = () => {
            const current = this.rows.get(row.row_id);
            if (!lease() || !current || current.branch !== row.branch || !this.sameOccurrence(row)) return false;
            const back = this.returnLine(current);
            return back.kind === "return" && back.target.kind === target.kind && (target.kind === "root" || target.key === current.parent_id);
          };
          if (!valid()) return;
          if (target.kind === "root") {
            if (this.revealHostRoot) this.revealHostRoot(); else void this.focusRoot(() => ({anchor: 1, head: 1}), valid);
          } else {
            const parent = this.rows.get(target.key), anchor = parent && this.anchorFor(parent);
            if (anchor) this.revealAnchor(anchor, false);
            if (valid()) this.mounts.get(target.key)?.leading.focus({preventScroll: true});
          }
          return;
        }
        if (row.ref) {const ancestor = row.branch.ancestors.get(row.ref); if (ancestor?.kind === "root" && this.rootField) void this.focusRoot();
          else if (ancestor?.kind === "occurrence" && this.rows.has(ancestor.key)) void this.focus(ancestor.key); else if (ancestor) this.revealExternal?.(ancestor);}
      }}]));
  }
  /** A shown row's label; the outline's root for null. An unloaded parent reads its window's resource. */
  labelOf(row_id: string | null): string {
    const id = row_id ?? this.pending.root_id, row = this.rows.get(id), resource = this.windows.get(id)?.rootResource;
    return row ? this.label(row) : resource ? localResourceLabel(resource) : "this outline";
  }
  /** The day a row stands under: its nearest dated ancestor page, the root included; null under none. An ancestor
   * with no row of its own (the root of a host that shows no title, or before its title loads) is read from its window. */
  private day(row: OutlineRow): string | null {
    for (let id = row.parent_id; id; id = this.parent(id)) {
      const resource = this.rows.get(id)?.resource ?? this.windows.get(id)?.rootResource;
      if (resource?.kind === "page" && resource.local_date !== null) return resource.local_date;
    }
    return null;
  }
  private href(row: OutlineRow): string | null {
    return row.resource ? localResourceHref(row.resource) : row.ref ? `/${row.kind === "title" ? "pages" : "notes"}/${row.ref.split(":")[1]}` : null;
  }
  /** Visible links on the row's resource across the loaded windows and the pending fields; 1 when unknown. */
  private mirrors(row: OutlineRow): number {return row.ref ? Math.max(1, this.incidence.get(row.ref)?.size ?? 0) : 1;}
  private label(row: OutlineRow): string {
    if (row.oversized) return "item too large to display";
    if (row.kind !== "reference" && (this.documents.has(row.ref ?? "") || this.pending.fields.get(row.row_id)?.pending)) {
      const text = clipboardPlainText(noteBodySchema.nodeFromJSON(this.body(row.row_id).body_pm_json).content).split("\n")[0]?.trim();
      if (text) return text;
      return row.kind === "title" ? pageTitle("", row.resource?.local_date ?? null) : "empty note";
    }
    return row.resource ? localResourceLabel(row.resource) : row.root ? this.rootField?.label ?? "outline" : "empty note";
  }
  private nodeView = (node: PMNode): NodeView => {
    const id = String(node.attrs.row_id), dom = document.createElement("div"), guides = document.createElement("div"), head = document.createElement("div"), leading = document.createElement("div"), disclose = document.createElement("div"), body = document.createElement("div"), content = document.createElement("div"), presentation = document.createElement("div"), annotation = document.createElement("div"), trailing = document.createElement("div");
    dom.className = rowStyles.row; head.className = rowStyles.head; leading.className = rowStyles.leading; trailing.className = rowStyles.trailing; body.className = rowStyles.content;
    trailing.dataset.leafTail = "";
    leading.contentEditable = "false"; disclose.contentEditable = "false"; trailing.contentEditable = "false"; guides.contentEditable = "false"; presentation.contentEditable = "false"; annotation.contentEditable = "false"; content.dataset.outlineField = id;
    annotation.dataset.outlineAnnotation = "true";
    disclose.dataset.outlineDisclose = "true"; guides.dataset.outlineGuides = "true";
    leading.append(disclose); body.append(content, presentation, annotation); head.append(leading, body, trailing); dom.append(guides, head);
    let press: {x: number; y: number} | null = null;
    dom.addEventListener("pointerdown", event => {
      const target = event.target, row = this.rows.get(id);
      if (event.button !== 0 || !(target instanceof Element) || target.closest(".ProseMirror") !== this.view?.dom || target.closest("[data-outline-occurrence]") !== dom || !row || row.gap) return;
      const control = target.closest("a[href], button, input, textarea, select, [role='button'], .note-object-embed, [data-outline-annotation]");
      // a task's sign is a button, and a press on a control is the control's. shift on it ranges to its row, as on the
      // row's words: by its click the text anchor would be gone. the drag refuses shift, so it loses no mouse-down.
      const sign = event.shiftKey && control !== null && leading.contains(control) && control.matches('[data-outline-bullet][role="checkbox"]');
      if (control && !sign) return;
      if (this.reading?.rows.has(id) && !event.shiftKey && content.contains(target)) {
        event.preventDefault(); event.stopPropagation(); void this.focus(id, "end"); return;
      }
      if (!event.shiftKey && this.canEditReference(row) && this.referenceRow !== id) press = {x: event.clientX, y: event.clientY};
      if (event.shiftKey) {
        if (row.seed) return;
        if (!sign && !this.blockRange && this.view?.hasFocus() && this.view.state.selection instanceof TextSelection && fieldAt(this.view.state.doc, this.view.state.selection.anchor)?.row_id === id) return;
        event.preventDefault(); event.stopPropagation(); this.select(id, true);
      } else if (this.view?.editable === false && (this.editableItem(row) || row.seed && !this.blockedRows.has(id) && this.editableReady(row))) {
        if (!this.handle?.settleNativeInput()) {event.preventDefault(); return;}
        this.blockRange = null; this.announcement = ""; this.handle.setInputMode("text"); this.selectionRow = id;
        // The standing block range is ours. Retire it before this press starts a new native text gesture.
        const view = this.view, field = fieldById(view.state.doc, id);
        if (view.state.selection instanceof NodeSelection && field) view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, field.from)));
        this.syncMetadata(); this.notify();
      }
    }, true);
    dom.addEventListener("pointermove", event => {if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 8) press = null;}, true);
    dom.addEventListener("pointercancel", () => {press = null;}, true);
    dom.addEventListener("click", event => {
      const activating = press; press = null;
      if (!activating || !(event.target instanceof Element) || event.target.closest("[data-outline-occurrence]") !== dom ||
        event.target.closest("a[href], button, input, textarea, select, [role='button'], .note-object-embed, [data-outline-annotation]") || window.getSelection()?.isCollapsed === false) return;
      this.activateReference(id);
    });
    head.addEventListener("keydown", event => {
      const target = event.target, row = this.rows.get(id);
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.altKey || event.ctrlKey || event.metaKey ||
        !(target instanceof Element) || target.closest("[data-outline-occurrence]") !== dom || content.contains(target) || !row || !this.handle?.canArrange()) return;
      if (event.key === "F2" && !event.shiftKey && this.editableItem(row)) {
        event.preventDefault(); event.stopPropagation();
        if (!event.repeat) {this.blockRange = null; this.handle?.setInputMode("text"); void this.focus(id, "end"); this.syncMetadata(); this.notify();}
      } else if (event.key === " " && !event.shiftKey && (target === leading || target.matches('[data-outline-bullet]:not([role="checkbox"])'))) {
        event.preventDefault(); event.stopPropagation(); if (!event.repeat) this.select(id);
      } else if (event.key === "Escape" && !event.shiftKey && this.selected.size) {
        event.preventDefault(); event.stopPropagation(); this.clearSelection(id);
      } else if (event.key === "Tab" && !this.selected.size) this.restoreNativeEntry();
    }, true);
    const sync = () => {
      const row = this.rows.get(id); if (!row) return;
      dom.dataset.outlineRow = id; dom.dataset.outlineOccurrence = id; dom.dataset.outlineKind = row.kind === "body" ? "note" : row.kind;
      dom.dataset.depth = String(row.depth); dom.style.setProperty("--outline-depth", String(row.depth));
      leading.hidden = !!row.gap;
      if (this.childProof(row) === true) leading.dataset.fold = row.open ? "open" : "shut"; else delete leading.dataset.fold;
      leading.tabIndex = -1;
      if (!leading.hidden && !row.seed) {
        leading.dataset.outlineTarget = "true"; leading.dataset.rowFocusable = "true"; leading.setAttribute("role", "group"); leading.setAttribute("aria-label", `outline item: ${this.label(row)}`);
      } else {delete leading.dataset.outlineTarget; delete leading.dataset.rowFocusable; leading.removeAttribute("role"); leading.removeAttribute("aria-label");}
      if (this.editableItem(row)) leading.setAttribute("aria-keyshortcuts", "F2"); else leading.removeAttribute("aria-keyshortcuts");
      // Hand focus back to the bullet before React removes its focused chevron.
      if (disclose.contains(document.activeElement) && !this.canDisclose(row))
        leading.querySelector<HTMLElement>("[data-outline-bullet]")?.focus({preventScroll: true});
      if (row.resource?.kind === "highlight" && row.resource.color !== null) dom.dataset.highlightColor = row.resource.color; else delete dom.dataset.highlightColor;
      if (row.ref) dom.dataset.resourceRef = row.ref; else delete dom.dataset.resourceRef;
      if (row.parent_id) dom.dataset.parentRow = row.parent_id;
      const ancestors: OutlineRow[] = [];
      for (let parent = row.parent_id ? this.rows.get(row.parent_id) : undefined; parent && !parent.root; parent = parent.parent_id ? this.rows.get(parent.parent_id) : undefined) ancestors.unshift(parent);
      // the return anchor is the occurrence's link path: unique when a parent shows twice, stable across a remount.
      if (row.link) dom.dataset.noteBlockId = [...ancestors.map(ancestor => ancestor.link?.link_id ?? ancestor.row_id), row.link.link_id].join("/"); else delete dom.dataset.noteBlockId;
      // one guide per ancestor at the ancestor's depth; a click closes that ancestor. none is accessible: the chevron is.
      const chain = ancestors.map(ancestor => ancestor.row_id).join("/");
      if (guides.dataset.chain !== chain) {
        guides.dataset.chain = chain;
        guides.replaceChildren(...ancestors.map(ancestor => {
          const guide = document.createElement("span");
          guide.dataset.outlineGuide = ancestor.row_id; guide.style.setProperty("--outline-guide-depth", String(ancestor.depth)); guide.setAttribute("aria-hidden", "true");
          guide.onclick = () => {this.toggle(ancestor.row_id, false); this.focused = false; this.notify();};
          return guide;
        }));
      }
      if (row.seed) {
        dom.dataset.outlineInput = "true"; dom.dataset.outlineSeed = "true";
        if (!leading.querySelector("[data-seed-bullet]")) {const bullet = document.createElement("span"); bullet.className = rowStyles.bullet; bullet.dataset.seedBullet = "true"; bullet.dataset.marker = "note"; bullet.setAttribute("aria-hidden", "true"); leading.append(bullet);}
        content.dataset.empty = String(node.firstChild?.content.size === 0); content.dataset.placeholder = "write or @ to link";
      } else {delete dom.dataset.outlineInput; delete dom.dataset.outlineSeed; delete content.dataset.empty; delete content.dataset.placeholder; leading.querySelector("[data-seed-bullet]")?.remove();}
      if (this.pending.fields.get(id)?.pending) dom.dataset.outlinePending = "true"; else delete dom.dataset.outlinePending;
      if (this.selected.has(id)) {dom.dataset.selected = "true"; dom.style.setProperty("--outline-selection-depth", String(this.selectionDepth));}
      else {delete dom.dataset.selected; dom.style.removeProperty("--outline-selection-depth");}
      if (this.focused && !this.blockRange && this.selectionRow === id) dom.dataset.outlineActive = "true"; else delete dom.dataset.outlineActive;
      if (row.gap && content.dataset.gap !== row.gap) {
        content.dataset.gap = row.gap;
        content.contentEditable = "false"; const button = document.createElement("button"); button.type = "button";
        button.className = rowStyles.control;
        button.textContent = row.gap === "before" ? "earlier writing" : "later writing";
        button.onclick = () => this.loadGap(id);
        if (this.gaps.get(id)?.waiting) {presentation.replaceChildren(); dom.setAttribute("aria-busy", "true");}
        else {presentation.replaceChildren(button); dom.removeAttribute("aria-busy");}
      }
      if (row.gap) dom.style.minHeight = `${row.gapHeight ?? this.viewport.estimate}px`; else dom.style.removeProperty("min-height");
      const held = this.motion !== "still" && row.parent_id !== null && row.link !== null
        ? this.viewport.rowHeight(row.parent_id, row.link.link_id) : null;
      dom.style.blockSize = held === null ? "" : `${held}px`;
      dom.style.overflow = held === null ? "" : "clip";
      if (row.kind === "reference") {
        const editing = this.referenceRow === id && this.canEditReference(row);
        content.hidden = !editing; content.contentEditable = editing ? "true" : "false";
        presentation.hidden = editing || !!row.gap && this.reading?.parent === row.parent_id && !id.startsWith("reading:");
        if (this.canEditReference(row)) dom.dataset.referenceEditable = "true"; else delete dom.dataset.referenceEditable;
        content.setAttribute("aria-label", `edit reference to ${this.label(row)}`);
      } else {content.hidden = false; presentation.hidden = true; content.removeAttribute("contenteditable");}
    };
    const mount: OutlineRowMount & {sync(): void} = {row_id: id, dom, leading, disclose, trailing, content, presentation, annotation, openMenu: null, sync};
    sync(); this.mounts.set(id, mount); this.notify();
    return {dom, contentDOM: content, update: next => {if (next.type !== node.type || next.attrs.row_id !== id) return false; node = next; sync(); return true;},
      stopEvent: event => event.target instanceof Node && (leading.contains(event.target) || trailing.contains(event.target) || guides.contains(event.target) || presentation.contains(event.target) || annotation.contains(event.target) ||
        event.target instanceof Element && event.target.closest("[data-outline-return]") !== null || this.rows.get(id)?.kind === "reference" && (this.referenceRow !== id || !content.contains(event.target))),
      ignoreMutation: mutation => mutation.type !== "selection" && (!content.contains(mutation.target) || mutation.type === "attributes" && mutation.target === content),
      destroy: () => {if (this.mounts.get(id) === mount) {this.mounts.delete(id); this.notify();}}};
  };
  inertInput(event: Event): boolean {
    if (!this.blockRange || !(event.target instanceof Element) || event.target.closest(".ProseMirror") !== this.view?.dom ||
      event.target.closest("button, a[href], input, textarea, select, .note-object-embed")) return false;
    if (event instanceof InputEvent) return event.inputType !== "historyUndo" && event.inputType !== "historyRedo";
    if (!(event instanceof KeyboardEvent)) return false;
    if (outlineHistoryCommand(event, this.platform) || outlineStructuralCommand(event, this.platform) || outlineFoldCommand(event, this.platform)) return false;
    if (event.shiftKey && ["Delete", "Backspace", "Escape", "F2"].includes(event.key)) return true;
    const active = this.selectionRow ? this.rows.get(this.selectionRow) : null;
    if (event.key === "F2" && (!active || !this.editableItem(active))) return true;
    if (["ArrowUp", "ArrowDown", "Delete", "Backspace", "Escape", "F2"].includes(event.key) && !event.metaKey && !event.ctrlKey && !event.altKey) return false;
    const primary = usesMeta(this.platform) ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
    if (primary && event.shiftKey && !event.altKey && ["ArrowLeft", "ArrowRight"].includes(event.key)) return false;
    if (!usesMeta(this.platform) && event.altKey && !event.metaKey && !event.ctrlKey && ["ArrowLeft", "ArrowRight", "Home"].includes(event.key)) return false;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown", "Backspace", "Delete", "Enter"].includes(event.key)) return true;
    return !event.metaKey && !event.ctrlKey && !event.altKey || primary && !event.altKey && (event.shiftKey
      ? event.key.toLowerCase() === "s" : ["a", "b", "i", "u", "e", "c"].includes(event.key.toLowerCase()));
  }
  private releaseKeys = (event?: Event): void => {
    this.pasteKey = null;
    if (!(event instanceof KeyboardEvent) || event.key === this.removalKey || event.key === this.removalPress) {this.removalKey = null; this.removalPress = null;}
  };
  private removalFence = (event: Event): void => {
    if (!this.removalKey || !(event.target instanceof Element) || !event.target.closest(`[data-outline-session="${this.pending.root_id}"]`)) return;
    if (event instanceof KeyboardEvent ? event.key === this.removalKey : event instanceof InputEvent && event.inputType.startsWith("delete")) {
      event.preventDefault(); event.stopImmediatePropagation();
    }
  };
  private refuseSelection(reason: "gap" | "scope" | "field"): void {
    this.error = new OutlineActionRefusal(reason === "gap" ? {fact: "that selection crosses writing that isn’t shown.", reason: "select a smaller range."} : reason === "field" ? ACROSS_FIELDS : {fact: "select within one day."});
    this.notify();
  }
  private selectionCrossesGap(doc: PMNode, from: number, to: number): boolean {
    let gap = false;
    doc.forEach((node, offset) => {if (offset < to && offset + node.nodeSize > from && this.rows.get(String(node.attrs.row_id))?.gap) gap = true;});
    return gap;
  }
  private nativeRangeRefusal(): "scope" | "gap" | "field" | null {
    const view = this.view, selection = window.getSelection();
    if (!view || !selection || selection.isCollapsed || !selection.anchorNode || !selection.focusNode) return null;
    const element = (node: Node) => node instanceof Element ? node : node.parentElement;
    const anchor = element(selection.anchorNode)?.closest(".ProseMirror"), head = element(selection.focusNode)?.closest(".ProseMirror");
    const session = (node: Element | null | undefined) => node?.closest<HTMLElement>("[data-outline-session]")?.dataset.outlineSession ?? null;
    const active = document.activeElement instanceof Element ? session(document.activeElement) : null;
    if (active !== null ? active !== this.pending.root_id : session(anchor) !== this.pending.root_id) return null;
    if (session(anchor) !== this.pending.root_id || session(head) !== this.pending.root_id) return "scope";
    if (anchor !== head) return "field";
    if (anchor !== view.dom) return null;
    const from = view.posAtDOM(selection.anchorNode, selection.anchorOffset), to = view.posAtDOM(selection.focusNode, selection.focusOffset);
    return this.selectionCrossesGap(view.state.doc, Math.min(from, to), Math.max(from, to)) ? "gap" : null;
  }
  private restoreNativeSelection(): void {
    const view = this.view;
    if (!view || view.composing) return;
    const input = [...this.annotations.values()].find(value => value.attachment?.ownsFocus())?.attachment?.handle
      ?? (this.rootAttachment?.ownsFocus() ? this.rootAttachment.handle : null);
    if (input) {if (input.canArrange()) input.focus(input.readSelection(), true); return;}
    if (view.hasFocus()) {view.focus(); return;}
    const prior = this.nativeSelection;
    if (prior?.anchor.isConnected && prior.head.isConnected) window.getSelection()?.setBaseAndExtent(prior.anchor, prior.anchorOffset, prior.head, prior.headOffset);
  }
  private readNativeSelection = (): void => {
    const view = this.view, selection = window.getSelection();
    if (!view) return;
    const reason = this.nativeRangeRefusal();
    if (reason) {this.refuseSelection(reason); this.restoreNativeSelection(); return;}
    const own = selection?.anchorNode && selection.focusNode && view.dom.contains(selection.anchorNode) && view.dom.contains(selection.focusNode) && !selection.isCollapsed;
    if (!own) {if (this.nativeSelection) {this.nativeSelection = null; this.notify();} return;}
    const from = view.posAtDOM(selection.anchorNode!, selection.anchorOffset), to = view.posAtDOM(selection.focusNode!, selection.focusOffset), rows: string[] = [];
    view.state.doc.forEach((node, offset) => {if (offset < Math.max(from, to) && offset + node.nodeSize > Math.min(from, to)) rows.push(String(node.attrs.row_id));});
    this.nativeSelection = {anchor: selection.anchorNode!, anchorOffset: selection.anchorOffset, head: selection.focusNode!, headOffset: selection.focusOffset, rows};
    this.notify();
  };
  private blockInput = (event: Event): void => {
    const reason = this.nativeRangeRefusal();
    if (reason) {event.preventDefault(); event.stopImmediatePropagation(); this.refuseSelection(reason); this.restoreNativeSelection(); return;}
    if (!this.blockRange || !(event.target instanceof Element) || event.target.closest(".ProseMirror") !== this.view?.dom) return;
    if (event.target.closest("button, a[href], input, textarea, select, .note-object-embed")) return;
    event.preventDefault(); event.stopImmediatePropagation();
    if (event instanceof InputEvent && (event.inputType === "historyUndo" || event.inputType === "historyRedo")) {
      if (event.inputType === "historyUndo") this.history.undo(); else this.history.redo();
    }
  };
  /** With items selected the focused outline owns the clipboard wherever the browser aims its events; cancelling a
   * before-event is what lets chromium fire copy, cut and paste over read-only rows. */
  private blockClipboard = (event: Event): void => {
    const active = document.activeElement, view = this.view?.dom;
    if (active?.matches("[data-outline-return]") && active.closest(".ProseMirror") === view) {
      event.preventDefault(); event.stopImmediatePropagation(); return;
    }
    const reason = this.nativeRangeRefusal();
    if (reason) {event.preventDefault(); event.stopImmediatePropagation(); this.refuseSelection(reason); this.restoreNativeSelection(); return;}
    if (!this.blockRange || !active || !view?.contains(active)) return;
    // A field or embedded outline keeps the standing block selection off its clipboard.
    const inner = active.closest("input, textarea, select, .note-object-embed");
    if (inner && view.contains(inner)) return;
    if (event.type.startsWith("before")) {event.preventDefault(); return;}
    if (!(event instanceof ClipboardEvent)) return;
    if (event.type === "paste") this.paste(event);
    else if (event.type === "copy") {const count = this.copy(event); if (count) {this.announce(count === 1 ? "copied" : `copied ${count} items`); this.notify();}}
    else {
      // a cut plans its remove before it writes, so a refused one leaves the clipboard as it was; the remove's receipt speaks for both.
      const cut = this.capture(), plan = this.plan("remove", cut);
      if (!plan || this.removalBlocked(new Set(plan.changes.map(change => change.before.row_id)))) event.preventDefault();
      else if (this.copy(event)) {this.cutting = cut; this.submitRange(plan);}
    }
    event.stopImmediatePropagation();
  };
  private blockKey = (event: KeyboardEvent): void => {
    if (!(event.target instanceof Element) || event.target.closest(".ProseMirror") !== this.view?.dom || event.target.closest("button, a[href], input, textarea, select, .note-object-embed")) return;
    const key = event.key.toLowerCase(), primary = usesMeta(this.platform) ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
    this.pasteKey = null;
    if (primary && !event.altKey && key === "v" && !event.isComposing && event.keyCode !== 229) {
      this.pasteKey = event.shiftKey ? "single" : "paragraphs";
      return;
    }
    if (!event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey && (event.key === "Delete" || event.key === "Backspace")) this.removalPress = event.key;
    if (!this.blockRange) return;
    const history = outlineHistoryCommand(event, this.platform), structural = outlineStructuralCommand(event, this.platform), fold = outlineFoldCommand(event, this.platform);
    if (event.metaKey || event.ctrlKey || event.altKey) {
      if (!history && !structural && !fold && (!this.inertInput(event) || key === "c")) return;
    }
    if (["Shift", "Control", "Meta", "Alt", "AltGraph"].includes(event.key)) return;
    event.preventDefault(); event.stopImmediatePropagation();
    if (event.isComposing || event.keyCode === 229) return;
    if (history) {if (!event.repeat) {if (history === "undo") this.history.undo(); else this.history.redo();} return;}
    if (structural) {if (!event.repeat && this.selectionRow) this.arrange(this.selectionRow, structural); return;}
    if (fold) {if (!event.repeat) this.foldSelection(fold === "expand"); return;}
    if (primary && !event.altKey && !event.shiftKey && key === "a") {if (!event.repeat) this.selectAll(this.blockRange.head_id); return;}
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey && event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    if (event.key === "Delete" || event.key === "Backspace") {
      if (!event.repeat) {this.removalKey = event.key; this.runRange("remove");}
      return;
    }
    if (event.key === "Escape") {this.clearSelection(); return;}
    if (event.key === "Enter") {
      const row = this.rows.get(this.blockRange.row_ids[0]!);
      if (!event.repeat && row && this.editableItem(row)) {this.announcement = ""; void this.focus(row.row_id, "end");}
      return;
    }
    if (event.key === "F2") {
      const row = this.selectionRow ? this.rows.get(this.selectionRow) : null;
      if (!event.repeat && row && this.editableItem(row)) {this.announcement = ""; void this.focus(row.row_id, "end");}
      return;
    }
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      const next = this.neighbour(this.blockRange.head_id, event.key === "ArrowUp" ? "up" : "down");
      if (next?.gap) this.refuse(rangeReasonMessage("gap")); else if (next) this.selectPrepared(next.row_id, event.shiftKey);
    }
  };
  private syncMetadata(): void {
    this.selectionDepth = (this.blockRange?.row_ids ?? []).reduce((depth, id) => Math.min(depth, this.rows.get(id)?.depth ?? depth), Infinity);
    for (const mount of this.mounts.values()) mount.sync(); this.syncReadOnly();
  }
  private consumeSeed(committed: Promise<LocalCommit>): void {
    this.seedId = crypto.randomUUID();
    const membership: {revision: string | null} = {revision: null}; this.seedMembership = membership;
    this.syncReadOnly();
    void committed.then(receipt => {
      if (this.seedMembership === membership) {membership.revision = receipt.store_revision; this.changed();}
    }, () => {
      if (this.seedMembership === membership) {this.seedMembership = null; this.changed();}
    });
  }
  readonly projection: NoteEditorProjection = {
    schema: outlineEditorSchema, doc: () => this.doc(), binding: this.binding,
    allowTransaction: transaction => {
      const selection = transaction.selection;
      const reason = this.nativeRangeRefusal();
      if (reason) {this.refuseSelection(reason); this.restoreNativeSelection(); return false;}
      if (this.selectionCrossesGap(transaction.doc, selection.from, selection.to)) {this.refuseSelection("gap"); this.restoreNativeSelection(); return false;}
      if (transaction.docChanged && this.reading) {
        const field = fieldAt(transaction.before, selection.anchor);
        if (field && this.reading.rows.has(field.row_id)) {void this.focus(field.row_id, "end"); return false;}
      }
      return true;
    },
    nodeViews: {note_row: this.nodeView, title_row: this.nodeView, reference_row: this.nodeView},
    imageEditable: id => {
      const row = this.rows.get(id);
      return !!row && row.kind === "body" && !row.gap && !row.terminal && !this.blockRange && !this.filter.trim() &&
        !this.blockedRows.has(id) && !this.reading?.rows.has(id) && this.editableReady(row) &&
        (row.seed || this.pending.fields.get(id)?.pending === true || !!row.ref?.startsWith("note_block:"));
    },
    paste: event => this.paste(event), keys: this.keys, itemText: this.itemText, onFocus: () => {if (this.waiting?.native) this.tryFocus();},
    onEdit: this.onEdit, onSelectionChange: this.onSelectionChange, onViewReady: view => this.setView(view),
    context: row_id => {
      const row = this.rows.get(row_id), parent = row?.branch ?? this.rootBranch;
      const branch = row?.ref && !parent.ancestors.has(row.ref) ? enterOutlineOccurrence({branch: parent, ref: row.ref, target: {kind: "occurrence", key: row_id}, edgeIds: row.link ? [row.link.link_id] : []}) : parent;
      return {branch, occurrenceKey: row_id, containingNoteRef: row?.ref ?? null, beforeCollapse: scope => this.beforeCollapseEmbedded(scope)};
    },
    reference: row_id => {
      const row = this.rows.get(row_id); if (!row) return null;
      const parent_ref = row.root ? this.rootRef : row.parent_ref;
      if (row.kind === "reference") {
        if (!this.canEditReference(row) || !row.link) return null;
        const frozen = {...row, link: structuredClone(row.link)};
        return {source_ref: parent_ref, label: this.label(row), replacement: {occurrence_key: row.row_id, link_id: row.link.link_id}, onSelected: (target, item) => this.replaceReference(frozen, target, item.label)};
      }
      const insert = (target: LinkTarget, item: ResourceItem, credit = this.history.origin.credit()) => {
        const bookmark = this.capture(), child_id = crypto.randomUUID(), parent_id = row.root ? this.pending.root_id : row.parent_id!;
        const admitted = this.history.insertReference({placement: {parent_ref, parent: this.writing(parent_ref),
          after_ref: row.root || row.seed ? null : row.ref, before_ref: null}, target, label: item.label,
          occurrence: {row_id: child_id, parent_id, after_id: row.root || row.seed ? null : row.row_id, before_id: null},
          change: {before: bookmark, after: bookmark}}, credit);
        void admitted.link.then(link => {if (this.active && link) {this.transfer(child_id, parent_id, link.link_id, this.origin(child_id)); this.changed();}}, () => {});
        void admitted.result.catch(error => {this.error = error; this.notify();});
        if (row.seed) this.consumeSeed(admitted.committed);
      };
      // the host stays an insertion's: its context is frozen when the query begins, before a newborn has its link.
      // an empty item takes the reference in its own place and settles as a replacement does: true closes the query,
      // false leaves it standing after a refusal. every true has placed the reference or said why it could not.
      const source_materialized = !(parent_ref === this.rootRef &&
        this.windows.get(this.pending.root_id)?.rootResource?.visible !== true &&
        this.prelude.some(intent => intent.kind === "create_page" && intent.ref === parent_ref));
      return {source_ref: parent_ref, source_materialized, label: parent_ref, replacement: null, onSelected: insert, consume: (target, item) => {
        const observed = this.consumable(row) ? this.pending.observedLink(row_id) ?? row.link : null;
        if (observed === null) return null;
        const lease = this.lease(), birth = this.pending.birthAttempt(row_id), credit = this.history.origin.credit();
        // the item stays, and the reference lands after it as an insertion would; one that is gone says so.
        const beside = () => {
          if (!lease()) return false;
          if (this.rows.get(row_id)?.ref === row.ref) insert(target, item, credit); else this.refuse(rangeReasonMessage("changed"));
          return true;
        };
        // an item still being born waits for its link, and is read again after the wait. a birth whose first attempt
        // failed keeps the item, even once a retry has written it: the reference then lands beside it, on a real link.
        return Promise.resolve(observed).then(async link => {
          const current = this.rows.get(row_id);
          if (link === null || !lease() || !current?.ref || current.ref !== row.ref || !this.consumable(current) || birth?.failed) return beside();
          const children = (await (await this.runtime.store).query({kind: "outline_children", occurrences: [this.childQuery(current, current.ref, link)]})).children[0];
          return children === false && lease() ? this.replaceReference({...current, link}, target, item.label, credit) : beside();
        }, beside).catch(error => {this.error = error; this.notify(); return false;});
      }};
    },
  };
  /** Writes the selection by reference with indented text for other apps; the count is of its topmost items. */
  private copy(event: ClipboardEvent): number {
    if (!this.selected.size || !event.clipboardData) return 0;
    const rows = [...this.rows.values()].filter(row => this.selected.has(row.row_id) && !row.seed && !row.gap && (row.kind === "body" || row.ref)), items: ClipItem[] = [];
    for (const row of rows) {
      const parent = rows.findIndex(candidate => candidate.row_id === row.parent_id);
      items.push(row.kind === "body" ? {kind: "note", ref: row.ref, body: this.pending.fields.get(row.row_id)?.pending ? this.body(row.row_id) : this.binding.body(row.row_id), parent: parent < 0 ? null : parent}
        : {kind: "resource", ref: row.ref!, label: row.resource ? this.label(row) : row.ref!, parent: parent < 0 ? null : parent});
    }
    event.preventDefault(); writeOutlineClipboard(event.clipboardData, items, this.runtime.accountId); return items.filter(item => item.parent === null).length;
  }
  /** A keyboard paste can make siblings at the caret. Paste from a native menu stays
   * in the field. Copied resource identities still link at an empty or selected item. */
  private paste(event: ClipboardEvent): boolean {
    const view = this.view, data = event.clipboardData, block = this.blockRange !== null;
    const key = this.pasteKey;
    this.pasteKey = null;
    if (!view || !data || this.filter.trim()) return false;
    let range: {from: number; to: number} | null = null;
    let at = block ? this.roots().at(-1) : undefined;
    if (!block) {
      const identity = data.types.includes(OUTLINE_CLIPBOARD) || data.types.includes(RESOURCE_CLIPBOARD_TYPE);
      if (key === "single" || key !== "paragraphs" && !identity) return false;
      const selection = view.state.selection, field = fieldAt(view.state.doc, selection.from);
      if (field?.kind !== "body" || selection.from < field.from || selection.to > field.to || identity && field.from !== field.to) return false;
      at = this.rows.get(field.row_id);
      if (!at || this.blockedRows.has(at.row_id) || !this.editableReady(at) || !at.seed && !this.itemText(at.row_id)) return false;
      range = {from: selection.from - field.from, to: selection.to - field.from};
    }
    if (!at?.parent_id) return false;
    let items: ClipItem[];
    try {
      if (key === "single") {
        const text = data.getData("text/plain");
        if (!text) return false;
        items = [{kind: "note", ref: null, parent: null, body: plainClipboardBody(text)}];
      } else items = readOutlineClipboard(data, block, this.runtime.accountId);
    }
    catch {event.preventDefault(); this.refuse("this clipboard content cannot be inserted here"); return true;}
    const lines = items.flatMap(item => item.kind === "note" && item.ref === null ? [item] : []);
    if (!items.length || !block && items.length === 1 && lines.length === 1) return false;
    event.preventDefault();
    const before = this.capture();
    const accepted = lines.length === items.length ? this.pasteLines(lines, at, range, before)
      : items.every(item => item.ref !== null) ? this.pasteLinks(items, at, block, before) : null;
    if (accepted) void accepted.catch(error => {if (this.active) {this.error = error; this.notify();}});
    else this.refuse("this clipboard content cannot be inserted here");
    return true;
  }
  private sameOccurrence(at: OutlineRow): boolean {
    const row = this.rows.get(at.row_id);
    return !!row && row.ref === at.ref && row.parent_ref === at.parent_ref && row.parent_id === at.parent_id &&
      (at.link === null || row.link?.link_id === at.link.link_id) && row.seed === at.seed;
  }
  /** Links the clipboard's roots under the destination's parent (descendants travel with their root's link) in one
   * command, after the last selected, above an empty item or at the write row's place. Pairs already here are skipped;
   * when every pair is, nothing changes. */
  private async pasteLinks(items: readonly ClipItem[], at: OutlineRow, block: boolean, before: InputBookmark): Promise<void> {
    const parent_ref = at.parent_ref, roots = items.flatMap(item => item.parent === null ? [item.ref!] : []), credit = this.history.origin.credit();
    // the planner's rule: no root lands beneath itself.
    const above = [parent_ref];
    for (let row = this.rows.get(at.parent_id!); row?.parent_id; row = this.rows.get(row.parent_id)) above.push(row.parent_ref);
    if (roots.some(ref => above.includes(ref))) {this.refuse(rangeReasonMessage("invalid_parent")); return;}
    const unique = [...new Set(roots)], first = block ? {after: at.ref, before: null} : {after: null, before: at.seed ? null : at.ref};
    let fresh: string[] = [], rows: string[] = [], skipped = 0;
    const admitted = await this.history.linkMany({refs: async store => {
      const bindings = await Promise.all(unique.map(ref => {const [a, b] = [parent_ref, ref].sort(); return store.query({kind: "binding", key: {kind: "link", endpoint_a: a!, endpoint_b: b!}});}));
      const known = bindings.flatMap(binding => binding.binding_id === null ? [] : [binding.binding_id]);
      const here = new Set(known.length ? (await store.readStates({refs: [], link_ids: known, anchor_ids: [], source_refs: []})).links
        .filter(link => isVisible(link.add_vv, link.remove_vv)).map(link => link.link_id) : []);
      if (!this.active) return [];
      if (!this.sameOccurrence(at)) {this.refuse("the outline changed; paste again"); return [];}
      fresh = unique.filter((_, index) => bindings[index]!.binding_id === null || !here.has(bindings[index]!.binding_id!));
      skipped = roots.length - fresh.length;
      if (!fresh.length) {this.refuse(skipped === 1 ? "already here" : `all ${skipped} already here`); return [];}
      rows = fresh.map(() => crypto.randomUUID());
      return fresh;
    },
      active: () => this.sameOccurrence(at), refused: reason => this.refuse(reason),
      parent: {parent_ref, parent: this.writing(parent_ref), after_ref: first.after, before_ref: first.before}, change: {before, after: () => before, placements_after: (_documents, links) => fresh.map((ref, index) => ({row_id: rows[index]!, ref, link: links[index]!,
        placement: {row_id: rows[index]!, ref, parent_id: at.parent_id!, parent_ref, after_id: index ? rows[index - 1]! : block ? at.row_id : null, before_id: !index && !block && !at.seed ? at.row_id : null}}))}}, credit);
    if (!admitted) return;
    if (at.seed) this.consumeSeed(admitted.committed);
    void Promise.all(admitted.links).then(links => {
      if (!this.active) return;
      for (const [index, link] of links.entries()) this.transfer(rows[index]!, at.parent_id!, link.link_id, this.origin(rows[index]!));
      this.changed();
    }, () => {});
    void admitted.committed.then(receipt => {
      if (!this.active) return;
      if (receipt.placement?.kind === "skipped") {this.refuse(receipt.placement.reason); return;}
      this.announce(`${fresh.length === 1 ? "linked" : `linked ${fresh.length} items`}${skipped ? `; ${skipped} already here` : ""}`); this.notify();
    }, () => {});
  }
  /** The current note keeps the prefix and first paragraph. The final paragraph
   * takes the suffix, with the caret between them. All writing and links undo together. */
  private async pasteLines(lines: readonly Extract<ClipItem, {kind: "note"}>[], at: OutlineRow, range: {from: number; to: number} | null, before: InputBookmark): Promise<void> {
    const source = range && !at.seed ? this.binding.document(at.row_id) : null;
    const body_state = source ? this.binding.bodyState(at.row_id) : null;
    if (range && !at.seed && (!source || body_state === null)) {this.refuse("the outline changed; paste again"); return;}
    const first = source ? 1 : 0, count = lines.length - first;
    if (!this.admitNew(count)) return;
    const bodies = lines.map(line => line.body), last = bodies.length - 1;
    const caret = docFromBody(bodies[last]!).firstChild!.content.size + 1, end = {anchor: caret, head: caret};
    const cut = range && body_state !== null ? splitDisplayed({...range, body_state}, bodies[0]) : null;
    if (cut?.suffix.body_pm_json.content?.length) {
      const tail = bodies[last]!.body_pm_json;
      bodies[last] = parseBody({...tail, content: [...(tail.content ?? []), ...cut.suffix.body_pm_json.content]});
    }
    const refs = lines.map((_, index) => index < first ? source!.ref : `note_block:${crypto.randomUUID()}`);
    const ids = lines.map((_, index) => index < first ? at.row_id : crypto.randomUUID());
    const existingEdge = at.seed ? null : this.pending.edge(at.row_id);
    if (!at.seed && !existingEdge) {this.refuse("the outline changed; paste again"); return;}
    const outer = at.parent_id!;
    const orders = new Map<string, PlacementOrder>();
    const staged: {site: PreparedBirth; row: PendingOutlineField; body: NoteBody}[] = [];
    const previous = new Map<string, {row: string; link: string}>();
    if (existingEdge) previous.set(outer, {row: at.row_id, link: existingEdge.link_id});
    const dependencies = this.pending.placementDependencies([at.row_id, outer]);
    for (let index = first; index < lines.length; index++) {
      const parent = lines[index]!.parent, ref = refs[index]!, row_id = ids[index]!;
      const parent_id = parent === null ? outer : ids[parent]!, parent_ref = parent === null ? at.parent_ref : refs[parent]!;
      const after = previous.get(parent_id);
      const link = this.runtime.firstNoteLink(parent_ref, ref);
      const order = orders.get(parent_id) ?? this.insertionOrder(parent_id, parent_ref, link.link_id, after?.link ?? null, null, true);
      const positions = order && positionInOrder(order, parent_ref, link.link_id, after?.link ?? null, null);
      if (!positions) {
        const following = this.following(at);
        if (following?.gap) this.loadGap(following.row_id);
        this.refuse("load the adjacent items, then paste again");
        return;
      }
      const value = positions.find(item => item.link_id === link.link_id)!.position;
      const setPosition = (edge: PositionedEdge, value: string): PositionedEdge => edge.endpoint_a === parent_ref
        ? {...edge, position_a: value} : {...edge, position_b: value};
      const edge = setPosition(link, value);
      const updates = new Map(positions.map(item => [item.link_id, item.position]));
      const moves = order.edges.flatMap(edge => {
        const value = updates.get(edge.link_id);
        return value === undefined ? [] : [{edge, endpoint: parent_ref, value}];
      });
      orders.set(parent_id, {...order, edges: [...order.edges.map(edge => updates.has(edge.link_id) ? setPosition(edge, updates.get(edge.link_id)!) : edge), edge]});
      orders.set(row_id, {first: true, last: true, edges: [edge]});
      previous.set(parent_id, {row: row_id, link: link.link_id});
      const body = bodies[index]!;
      const site: PreparedBirth = {ref, edge, moves, requiredRefs: [parent_ref, ...(source ? [source.ref] : [])],
        requiredLinks: source && existingEdge ? [existingEdge.link_id] : [], dependencies};
      staged.push({site, row: {row_id, parent_id, parent_ref, after_id: after?.row ?? null, ref, link: null, edge,
        kind: "body", body, hidden: false, pending: true, origin: this.origin(row_id)}, body});
    }
    const rows = staged.map(value => value.row), final = rows.at(-1)!;
    const after = range ? this.pending.bookmark(final, end) : before;
    let admitted;
    try {
      admitted = this.history.stageBirths(staged, [this.writing(at.parent_ref)], source && cut ? {document: source, update: cut.update} : null,
        {before, after: () => after, placements_after: () => rows.map(row => this.pending.placementBookmark(row, true)!)},
        this.history.origin.credit(), bytes => this.admitNew(count, bytes));
    } catch (error) {
      if (error instanceof CommandTooLargeError) {this.refuse("this paste exceeds the local writing limit"); return;}
      throw error;
    }
    if (!admitted) return;
    if (at.seed) this.consumeSeed(admitted.committed);
    for (const index of new Set(lines.flatMap(line => line.parent === null ? [] : [line.parent]))) {
      const id = ids[index]!;
      this.pressFold(id, true);
      const parent = staged[index - first];
      if (parent) void admitted.links[index - first]!.then(link => {
        if (link) this.settleFold(id, parent.row.parent_ref, link.link_id);
      }, () => {});
    }
    this.pending.installStaged(rows, admitted, source ? [source] : []);
    this.announce(count === 1 ? "added" : `added ${count} items`);
    if (range) void this.focus(final.row_id, end, undefined, "caret");
  }
  close(): void {
    this.setView(null); this.leavePresentationAllowance(); this.binding.close(); this.active = false; this.revoke(); this.disconnect?.(); this.unbindFocus?.(); this.view = null;
    this.workOwners.clear();
    this.annotations.clear();
    for (const held of this.documents.values()) held.release(); this.documents.clear();
    for (const release of this.historyLeases.values()) release(); this.historyLeases.clear();
  }
}

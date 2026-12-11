/** Shared authored state and replication vocabulary. Decimal counters are exact signed
 * 64-bit SQL values. Patches carry causal evidence, never replacement projections. */
import type { FrozenExcerpt, ExcerptView } from "./excerpt.ts";
export const FORMAT_REVISION = 10;
export const MAX_PAGE_WORK_AT_MS = 253402300799999;
export const MAX_COMMAND_BYTES = 2 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
export const MAX_IMAGE_DIMENSION = 4096;
export const MAX_IMAGE_PIXELS = 12_000_000;
export function authoredImageFits(width: unknown, height: unknown): boolean {
  return typeof width === "number" && typeof height === "number" &&
    Number.isInteger(width) && Number.isInteger(height) &&
    width >= 1 && height >= 1 && width <= MAX_IMAGE_DIMENSION && height <= MAX_IMAGE_DIMENSION &&
    width * height <= MAX_IMAGE_PIXELS;
}
export function encodedAuthoredBytes(value: Change | PassageCapture): number {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}
/** Each materialized endpoint embeds its whole capture in a larger change. */
export function capturesLeaveCommandRoom(bytes: number): boolean {
  return bytes < MAX_COMMAND_BYTES;
}
// Refs, 512 encoded label bytes, and fixed work facts bound native rank slices.
export const AUTHORED_INDEX_RANGE = 6_144;
export class CommandTooLargeError extends TypeError {
  constructor() { super("this selection is too large to save. select a shorter passage."); this.name = "CommandTooLargeError"; }
}
export class WorkConversionError extends TypeError {
  constructor() { super("use a new note to change work type while completion history exists"); this.name = "WorkConversionError"; }
}
export class WorkJoinError extends TypeError {
  constructor() { super("join would remove independent work history"); this.name = "WorkJoinError"; }
}
export class WorkUnavailableError extends TypeError {
  constructor() { super("this note is no longer available"); this.name = "WorkUnavailableError"; }
}
export class HighlightCaptureRefusal extends TypeError {
  constructor(readonly reason: "Deleted" | "Changed") {
    super(reason === "Deleted" ? "this highlight was deleted." : "the passage changed. select it again.");
    this.name = "HighlightCaptureRefusal";
  }
}
export type Counter = string;
export type ResourceRef = string;
export type PageCredit = { ref: ResourceRef; at_ms: number } | null;
export type Vector = Readonly<Record<string, Counter>>;
export interface Stamp { lamport: Counter; replica_id: string }
export interface Register<T> { value: T; stamp: Stamp }
export type LocalDate = string;
export interface WorkDesignation { kind: "todo" | "habit" | "card"; enabled: boolean }
export type TodoState = "backlog" | "next_up" | "doing_now" | "blocked" | "done" | "cancelled";
export interface TodoLifecycle { state: TodoState; completed_on: LocalDate | null }
export interface WorkSelection {
  ref: ResourceRef;
  captured: Stamp;
  designation: Register<WorkDesignation>;
  imported_created_at: string | null;
  imported_updated_at: string | null;
}
export interface TodoRow { ref: ResourceRef; lifecycle: Register<TodoLifecycle> | null; due_date: Register<LocalDate | null> | null }
export interface HabitRow { ref: ResourceRef }
export interface HabitCheck extends HabitRow { local_date: LocalDate; checked: Register<boolean> }
export type Grade = 1 | 2 | 3 | 4;
export interface CardRow { ref: ResourceRef; answer: Register<ResourceRef> }
export interface CardReview { ref: ResourceRef; id: string; local_date: LocalDate; at_ms: number; grade: Register<Grade | null> }
export interface CardView {
  answer: ResourceRef;
  due_on: LocalDate | null;
  first_on: LocalDate | null;
  last_on: LocalDate | null;
  last_at_ms: number | null;
}
export interface WorkRows {
  work_selections: WorkSelection[];
  todos: TodoRow[];
  habits: HabitRow[];
  habit_checks: HabitCheck[];
  cards: CardRow[];
  card_reviews: CardReview[];
}
export const WORK_TABLES = ["work_selections", "todos", "habits", "habit_checks", "cards", "card_reviews"] as const;
export function emptyCorpus(): Corpus {
  return { resources: [], links: [], passages: [], source_stubs: [], work_selections: [], todos: [], habits: [], habit_checks: [], cards: [], card_reviews: [] };
}
export interface WorkView {
  captured: Stamp;
  designation: WorkDesignation;
  lifecycle: TodoLifecycle | null;
  due_date: LocalDate | null;
  habit_dates: LocalDate[];
  card: CardView | null;
}
export type Publication = { kind: "reader"; generation: number } | { kind: "note_text"; sha256: string } | { kind: "x_capture"; capture_id: string };
export interface QuoteSelector extends Record<string, unknown> { exact: string; prefix: string | null; suffix: string | null }
export interface Quad { x1: number; y1: number; x2: number; y2: number; x3: number; y3: number; x4: number; y4: number }
export type Locator =
  | { type: "x_capture_offsets"; capture_id: string; fragment_id: string; start_offset: number; end_offset: number; text_quote_selector: QuoteSelector | null }
  | { type: "web_text_offsets"; media_id: string; fragment_id: string; start_offset: number; end_offset: number; media_kind: string | null; text_quote_selector: QuoteSelector | null }
  | { type: "epub_fragment_offsets"; media_id: string; section_id: string | null; fragment_id: string; start_offset: number; end_offset: number; media_kind: string | null; text_quote_selector: QuoteSelector | null }
  | { type: "highlight_annotation_offsets"; highlight_id: string; start_offset: number; end_offset: number; text_quote_selector: QuoteSelector; body_sha256: string | null }
  | { type: "note_block_offsets"; block_id: string; start_offset: number; end_offset: number; text_quote_selector: QuoteSelector | null; body_version: number | null }
  | { type: "pdf_page_geometry"; media_id: string; page_number: number; quads: Quad[]; exact: string; prefix: string | null; suffix: string | null; text_quote_selector: QuoteSelector | null; projection: "proportional_text_offsets" | null }
  | { type: "pdf_page"; media_id: string; page_number: number }
  | { type: "transcript_time_range"; media_id: string; t_start_ms: number; t_end_ms: number; text_quote_selector: QuoteSelector | null }
  | { type: "audio_time_range" | "video_time_range"; media_id: string; t_start_ms: number; t_end_ms: number }
  | { type: "message_offsets"; message_id: string; start_offset: number; end_offset: number; message_seq: number | null; text_quote_selector: QuoteSelector | null }
  | { type: "external_url"; url: string; title: string | null; display_url: string | null; accessed_at: string | null };
export type HighlightColor = "yellow" | "green" | "blue" | "pink" | "purple";
export type HighlightLocator = Extract<Locator, {type:"x_capture_offsets" | "web_text_offsets" | "epub_fragment_offsets" | "pdf_page_geometry"}>;
export interface SelectionCapture { excerpt: FrozenExcerpt; publication: Publication | null; locator: HighlightLocator; quote_exact: string; prefix: string | null; suffix: string | null; passage_ref: ResourceRef | null }
interface ResourceCausality { ref: ResourceRef; touch_vv: Vector; delete_vv: Vector }
export interface NotePatch extends ResourceCausality { kind: "note"; body_update: string | null; wake_invalidation_vv: Vector }
export interface PagePatch extends ResourceCausality { kind: "page"; local_date: string | null; title_update: string | null; last_work_at_ms: number | null }
export interface HighlightPatch extends ResourceCausality { kind: "highlight"; source_ref: ResourceRef; selection: Register<SelectionCapture>; color: Register<HighlightColor>; body_update: string | null }
export type ResourcePatch = NotePatch | PagePatch | HighlightPatch;
export interface NoteState extends ResourceCausality { kind: "note"; body_state: string; wake_invalidation_vv: Vector }
export interface PageState extends ResourceCausality { kind: "page"; local_date: string | null; title_state: string; last_work_at_ms: number | null }
export interface HighlightState extends ResourceCausality { kind: "highlight"; source_ref: ResourceRef; selection: Register<SelectionCapture>; color: Register<HighlightColor>; body_state: string }
export type ResourceState = NoteState | PageState | HighlightState;
export interface LinkState { link_id: string; endpoint_a: ResourceRef; endpoint_b: ResourceRef; add_vv: Vector; remove_vv: Vector; position_a: Register<string> | null; position_b: Register<string> | null }
export interface PassageCapture { excerpt: FrozenExcerpt; quote_exact: string; publication: Publication | null; locator: Locator | null }
export interface PassageState { anchor_id: string; source_ref: ResourceRef; normalized_exact: string; prefix: string; suffix: string; capture: Register<PassageCapture> }
export interface SourceCapture { kind: string; label: string; publication: Publication | null }
export interface SourceStub { source_ref: ResourceRef; capture: Register<SourceCapture> }
export interface Change extends WorkRows { command_seq: Counter; lamport: Counter; resources: ResourcePatch[]; links: LinkState[]; passages: PassageState[]; source_stubs: SourceStub[] }
export interface Corpus extends WorkRows { resources: ResourceState[]; links: LinkState[]; passages: PassageState[]; source_stubs: SourceStub[] }
export type SelectionLocation = Omit<SelectionCapture, "excerpt">;
export interface ResourceProjection { excerpt: ExcerptView | null; capture_revision: string | null; authored_by_viewer: boolean; ref: ResourceRef; kind: ResourceState["kind"] | "source"; visible: boolean; body_pm_json: import("./body.ts").BodyJson | null; body_text: string | null; title: string | null; local_date: string | null; last_work_at_ms: number | null; source_ref: ResourceRef | null; source_publication: Publication | null; selection: SelectionLocation | null; color: HighlightColor | null; embedded_refs: string[]; work: WorkView | null }
/** Local read metadata, absent unless this passage names an authored source. */
export interface QueriedResourceProjection extends ResourceProjection { local_source_available?: boolean }
export interface MergeResult extends Corpus { projections: ResourceProjection[] }
export interface FeedChange { server_seq: Counter; replica_id: string; change: Change }
export interface ReplicaState { account_id: string; replica_id: string; command_seq: Counter; store_revision: Counter; lamport: Counter; server_cursor: Counter; format_revision: number; provisioning_complete: boolean }
export type SyncStatus = "preparing" | "saving" | "offline" | "syncing" | "current" | "sign_in_required" | "update_required" | "local_error" | "sync_error";
/** Writing replication's standing failure, worker to page only; never persisted, never on the
 * wire. Refused will not heal by repetition, Retrying may. `since` is its kind's onset. */
export type SyncFailure = { kind: "Retrying" | "Refused"; since: number } | null;
export type SemanticKey =
  | { kind: "daily"; local_date: string }
  | { kind: "link"; endpoint_a: string; endpoint_b: string }
  | { kind: "passage"; source_ref: string; normalized_exact: string; prefix: string; suffix: string };
export type PositionQuery =
  | { kind: "tail" }
  | { kind: "neighbors"; link_id: string; side: "before" | "after" }
  | { kind: "tie"; position: string; cursor: string | null; limit: number }
  | { kind: "bounds"; position: string };
export interface OutlineChildrenOccurrence { refs: ResourceRef[]; excluded_link_ids: string[] }
/** Raw rows own their projections. The root, oversized occurrences and boundary
 * links come from the same serialized SQL read. */
export interface OutlineWindowProof { root: ResourceProjection | null; oversized_refs: ResourceRef[]; before: LinkState | null; after: LinkState | null; tail: LinkState | null }
export interface DailyIndexEntry { local_date: LocalDate; ref: ResourceRef | null; recorded: boolean }
/** Structural rows contain occurrence identity and bounded presentation. A missing label is resolved only for a mounted row. */
export interface HabitIndexItem {ref: ResourceRef; label: string | null; enabled: boolean}
export interface WorkIndexItem {ref: ResourceRef; label: string | null; work: WorkView}
export interface RegisterItem { ref: ResourceRef; group: string; label: string | null; last_work_at_ms: number | null }
export type RankedIndexDemand = {kind: "range"; start: number; limit: number} | {kind: "locate"; refs: ResourceRef[]};
type RankedIndexRequest =
  | {at: {kind: "describe"}; expected_revision: null}
  | {at: RankedIndexDemand; expected_revision: Counter};
export type RankedIndexResult<Row, Description extends object = object> =
  | {kind: "changed"}
  | ({kind: "description"; total: number; groups: number[]; items: Row[]} & Description)
  | {kind: "range"; start: number; items: Row[]}
  | {kind: "locations"; items: (Row & {rank: number})[]};
export type CapturedIndexDemand =
  | {at: {kind: "retain"; token: string}; expected_revision: Counter}
  | {at: {kind: "held"; token: string; start: number; limit: number}; expected_revision: Counter}
  | {at: {kind: "successor"; token: string; ref: ResourceRef | null} | {kind: "landing"; token: string; rank: number};
    expected_revision: Counter}
  | {at: {kind: "release"; token: string}; expected_revision: null};
export type CapturedIndexResult<Row> =
  | {kind: "retained"}
  | {kind: "held"; start: number; items: (Row | null)[]}
  | {kind: "successor"; from_rank: number | null; occurrence: {ref: ResourceRef; rank: number} | null};
export type CapturedIndexSource =
  | {kind: "page_register"; text: string; order: "worked" | "title"}
  | {kind: "habits"}
  | {kind: "mentions"; ref: ResourceRef}
  | WorkRegisterSource;
export type PageRegisterRequest = Extract<CapturedIndexSource, {kind: "page_register"}> & (RankedIndexRequest | CapturedIndexDemand);
/** Groups are consecutive run lengths in register order. Each slice owns its labels. */
export type PageRegisterResult = RankedIndexResult<RegisterItem, {source_total: number}> | CapturedIndexResult<RegisterItem>;
export type DailyIndexSource = {kind: "daily_index"; arrival: LocalDate; retained: LocalDate[]};
export type DailyIndexRequest = DailyIndexSource & (
  | {at: {kind: "describe"}; expected_revision: null}
  | {at: {kind: "range"; start: number; limit: number} | {kind: "locate"; dates: LocalDate[]}; expected_revision: Counter}
);
export type DailyIndexResult = RankedIndexResult<DailyIndexEntry, {
  months: [month: string, days: number][];
  attachments: (DailyIndexEntry & {rank: number})[];
}>;
export type HabitIndexRequest = Extract<CapturedIndexSource, {kind: "habits"}> & (RankedIndexRequest | CapturedIndexDemand);
export type MentionIndexRequest = Extract<CapturedIndexSource, {kind: "mentions"}> & (RankedIndexRequest | CapturedIndexDemand);
export type MentionIndexResult = RankedIndexResult<{ref: ResourceRef}> | CapturedIndexResult<{ref: ResourceRef}>;
export type WorkRegisterSource = {local_date: LocalDate} & (
  | {kind: "work_agenda"}
  | {kind: "work_waiting"}
  | {kind: "work_habits"}
  | {kind: "work_record"; today: LocalDate}
);
export type WorkPlacement = {ref: ResourceRef; doing: 0 | 1; due: LocalDate; captured: Stamp};
export type WorkRegisterRequest = (WorkRegisterSource & (RankedIndexRequest | CapturedIndexDemand)) | {
  kind: "work_agenda" | "work_waiting"; local_date: LocalDate; expected_revision: Counter;
  at: {kind: "place"; rows: WorkPlacement[]};
};
export type WorkWaiting = {backlog: number; blocked: number};
export type WorkRegisterResult<K extends WorkKind = WorkKind> = RankedIndexResult<WorkIndexItem,
  K extends "work_agenda" ? {waiting: WorkWaiting; all_kept?: never}
    : K extends "work_habits" ? {waiting?: never; all_kept: boolean}
    : {waiting?: never; all_kept?: never}> | CapturedIndexResult<WorkIndexItem> |
  {kind: "placements"; items: {ref: ResourceRef; rank: number; present: boolean}[]} |
  {kind: "row"; item: WorkIndexItem | null};
export interface OutlineIndexItem { link_id: string; other_ref: ResourceRef; matched: boolean }
export type OutlineFilterResult = {kind: "changed"} | {kind: "range"; total: number; start: number; items: OutlineIndexItem[]};
export type OutlineFilterRequest = {kind: "outline_filter"; parent_ref: ResourceRef; text: string; start: number; limit: number; expected_revision: Counter | null};
export interface OutlineRange { start_rank: number | null; cursor: string | null; anchor_link_id: string | null; limit: number }
export interface OutlineWindowSlice { total: number; start_rank: number | null; rows: QueryRow[]; children: (boolean | null)[]; sole_membership: boolean[]; next_cursor: string | null; previous_cursor: string | null; proof: OutlineWindowProof }
export type AuthoredQuery =
  | PageRegisterRequest
  | {kind: "register_label"; ref: ResourceRef}
  | OutlineFilterRequest
  | DailyIndexRequest
  | WorkRegisterRequest
  | {kind: "work_row"; ref: ResourceRef; local_date: LocalDate | null}
  | {kind: "cards_due"; local_date: LocalDate; new_per_day: number}
  | HabitIndexRequest
  | {kind: "habit_days"; ref: ResourceRef; year: number}
  | {kind: "latest_habit_date"}
  | MentionIndexRequest
  | { kind: "outline_windows"; ref: ResourceRef; ranges: OutlineRange[]; excluded_link_ids: string[]; entering_link_id: string | null }
  | { kind: "outline_children"; occurrences: OutlineChildrenOccurrence[] }
  | { kind: "positions"; ref: ResourceRef; exclude_link_id: string | null; at: PositionQuery }
  | { kind: "binding"; key: SemanticKey }
  | { kind: "resource"; ref: ResourceRef }
  | { kind: "excerpt"; ref: ResourceRef; reading_ref: string | null }
  | { kind: "source_alias"; ref: ResourceRef }
  | { kind: "adjacency"; ref: ResourceRef; cursor: string | null; limit: number }
  | { kind: "daily"; local_date: string }
  | { kind: "annotations"; source_ref: ResourceRef; cursor: string | null; limit: number }
  | { kind: "backlinks"; ref: ResourceRef; cursor: string | null; limit: number }
  | { kind: "search"; text: string; link_from: ResourceRef | null; cursor: string | null; limit: number; scopes: import("./scope.ts").SearchScope[]; families: import("./scope.ts").SearchFamily[] | null }
  | { kind: "search_preview"; text: string; limit: number; scopes: import("./scope.ts").SearchScope[]; families: import("./scope.ts").SearchFamily[] | null }
  | { kind: "search_admission"; text: string; targets: {ref: ResourceRef; field: "annotation" | null}[]; scopes: import("./scope.ts").SearchScope[]; families: import("./scope.ts").SearchFamily[] | null }
  | { kind: "resolve"; refs: ResourceRef[] };
export interface QueryRow { resource: QueriedResourceProjection; link: LinkState | null; match_text: string | null; activation_ref: ResourceRef | null; matched_field: "quote" | "annotation" | null; activation_field: "annotation" | null }
export type QueryKind = AuthoredQuery["kind"];
type PageAnswer = {rows: QueryRow[]; next_cursor: string | null; scope_available: boolean};
type PageKind = "resource" | "adjacency" | "daily" | "annotations" | "backlinks" | "resolve" | "search" | "search_preview" | "search_admission";
type WorkKind = WorkRegisterSource["kind"] | "work_row";
export function isWorkRegisterKind(kind: QueryKind): kind is WorkRegisterSource["kind"] {
  return kind === "work_agenda" || kind === "work_waiting" || kind === "work_habits" || kind === "work_record";
}
export function isCapturedIndexQuery(query: AuthoredQuery): query is Extract<AuthoredQuery, {kind: CapturedIndexSource["kind"]}> {
  return query.kind === "page_register" || query.kind === "habits" || query.kind === "mentions" || isWorkRegisterKind(query.kind);
}
type FieldAnswers = {
  daily_index: DailyIndexResult; page_register: PageRegisterResult | null; mentions: MentionIndexResult | null;
  habits: RankedIndexResult<HabitIndexItem> | CapturedIndexResult<HabitIndexItem> | null;
  register_label: {label: string | null; oversized: boolean} | null;
  cards_due: {total: number; head: ResourceRef | null};
  outline_filter: OutlineFilterResult; habit_days: LocalDate[]; latest_habit_date: LocalDate | null;
};
type Answers = {[K in keyof FieldAnswers]: Record<K, FieldAnswers[K]>} &
  Record<PageKind, PageAnswer> & {[K in WorkKind]: {work_index: WorkRegisterResult<K> | null}} & {
    binding: {binding_id: string | null}; positions: {positions: LinkState[]; next_cursor: string | null};
    outline_children: {children: (boolean | null)[]}; outline_windows: {outline_windows: OutlineWindowSlice[]; scope_available: boolean; command_seq: Counter};
    excerpt: Pick<PageAnswer, "rows" | "scope_available">;
    /** Published source identity grants no permission to read the source. */
    source_alias: {canonical_source_ref: ResourceRef | null};
  };
export type QueryResult<K extends QueryKind = "resource"> = {store_revision: Counter} & Answers[K];

type IndexKind = CapturedIndexSource["kind"] | "daily_index";
type IndexFields = Pick<FieldAnswers, "daily_index" | "page_register" | "habits" | "mentions"> & {work_index: WorkRegisterResult | null};
type IndexField<K extends IndexKind> = K extends WorkKind ? "work_index" : K;
export type IndexRow<K extends IndexKind> = Extract<NonNullable<IndexFields[IndexField<K>]>, {kind: "range"}>["items"][number];

/** A previous worker may include inactive fields. The requested source selects the answer. */
export function indexValue<K extends IndexKind>(source: {kind: K}, result: QueryResult<IndexKind>):
  RankedIndexResult<IndexRow<K>> | CapturedIndexResult<IndexRow<K>> | null;
export function indexValue(source: {kind: IndexKind}, result: Partial<IndexFields>) {
  const key = isWorkRegisterKind(source.kind) ? "work_index" : source.kind;
  const value = result[key];
  return value?.kind === "placements" || value?.kind === "row" ? null : value ?? null;
}

export type CommandKey = Pick<ReplicaState, "account_id" | "replica_id" | "command_seq">;
export interface SaveEvidence { protected: boolean; pending: boolean }
export type SyncListener = (status: SyncStatus, detail: string | null, failure: SyncFailure, evidence: SaveEvidence) => void;
export interface CapturedImage { id: string; sha256: string; mime: import("./body.ts").ImageMime; width: number; height: number; bytes: ArrayBuffer }
export interface CommitFrame { expected_store_revision: Counter; replica_id: string; change: Change; images?: readonly CapturedImage[] }
export type CommandSnapshot = {replica:ReplicaState; states:Corpus};
/** In-process result of mergeChanges(snapshot.states, [change]). The selection names the actual snapshot request. */
export interface CommitPreparation {
  snapshot: CommandSnapshot & {selection:StateSelection};
  change: Change;
  merged: MergeResult;
}
export type CommitResult = { kind: "committed"; command_seq: Counter; store_revision: Counter } | { kind: "stale"; store_revision: Counter };
export interface StateSelection { refs: string[]; link_ids: string[]; anchor_ids: string[]; source_refs: string[]; incident_refs?: string[] }
export type DeviceLane = "cursor" | "activity" | "activity_device" | "playback" | "fold";
export interface DeviceRow {
  key: string;
  revision: string;
  status: "clean" | "pending" | "blocked";
  body: string;
}
export interface AuthoredStore {
  /** Ask the existing replication scheduler for another pass. */
  wake(): void;
  /** Device work lives in the account database, outside the authored replication stream. */
  deviceRows(lane: DeviceLane, filter: { key: string } | { prefix:string } | { status: DeviceRow["status"] }): Promise<DeviceRow[]>;
  deviceChange(lane: DeviceLane, key: string, expected: string | null, row: Omit<DeviceRow, "key"> | null): Promise<boolean>;
  withCommand<T>(work: (initial?: CommandSnapshot) => Promise<T>, selection?: StateSelection): Promise<T>;
  readSnapshot(selection: StateSelection): Promise<CommandSnapshot>;
  readReplica(): Promise<ReplicaState>;
  readStates(selection: StateSelection): Promise<Corpus>;
  whenUploaded(key: CommandKey, signal: AbortSignal): Promise<void>;
  query<K extends QueryKind>(query: AuthoredQuery & {kind: K}): Promise<QueryResult<K>>;
  /** The next delivery after invalidated includes the change that retired the prior read.
   * Passive outline reads may wait before entering the store queue. Priority is sampled when scheduling each read. */
  subscribe<K extends QueryKind>(query: AuthoredQuery & {kind: K}, listener: (result: QueryResult<K>) => void, failed: (error: unknown) => void, invalidated?: () => void, passiveOutline?: () => boolean): () => void;
  /** Causal state changed outside this document's own command receipts. The caller owns the initial read. */
  onResourceChange(ref: string, listener: () => void): () => void;
  commit(frame: CommitFrame, preparation?: CommitPreparation): Promise<CommitResult>;
  readImage(id: string, width: number, height: number, sha256: string, signal: AbortSignal): Promise<Blob | null>;
  imageDebt(): Promise<{owed:boolean;refused:boolean}>;
  retryRefusedImages(): Promise<boolean>;
  exportImagesForRecovery(): Promise<void>;
  imageRecoveryFrozen(): Promise<boolean>;
  resumeImageRecovery(): Promise<void>;
  /** Derived evidence changes independently of canonical authored content. */
  evidence_changed(listener: () => void): () => void;
  sync_status(listener: SyncListener): () => void;
  close(): Promise<void>;
}

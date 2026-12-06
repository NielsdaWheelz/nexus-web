/** Runtime validation at the shared semantic boundary. Host schemas close the
 * transport; these checks own identity agreement and content invariants. */
import { validateExcerpt } from "./excerpt.ts";
import { isResourceRef, normalizeQuote, validateLocalDate } from "./identity.ts";
import { canonicalQuads } from "./geometry.ts";
import { counter } from "./merge.ts";
import type { Change, Locator, Publication, Register, SelectionCapture, Stamp, TodoLifecycle, Vector } from "./types.ts";
import { MAX_PAGE_WORK_AT_MS, WORK_TABLES } from "./types.ts";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
export function uuid(value: string): void {
  if (typeof value !== "string" || !UUID.test(value)) throw new TypeError("Expected canonical UUID");
}
function vector(value: Vector): void {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError("Expected version vector");
  for (const [replica, sequence] of Object.entries(value)) { uuid(replica); counter(sequence); }
}
function stamp(value: Stamp): void {
  if (!value || typeof value !== "object") throw new TypeError("Expected register stamp");
  uuid(value.replica_id);
  if (counter(value.lamport) < 1n) throw new TypeError("Register lamport must be positive");
}
function register<T>(value: Register<T>): void {
  if (!value || typeof value !== "object") throw new TypeError("Expected stamped register");
  stamp(value.stamp);
}
export function validatePageWorkTime(value: number | null, local_date: string | null): void {
  if (value !== null && (local_date !== null || !Number.isSafeInteger(value) || value < 1 || value > MAX_PAGE_WORK_AT_MS)) {
    throw new TypeError("Page work time requires positive UTC epoch milliseconds on an undated page");
  }
}
export function validateCardAnswer(ref: string, answer: string): void {
  if (!isResourceRef(answer) || answer === ref || !["note_block", "highlight", "passage_anchor"].includes(answer.split(":")[0]!))
    throw new TypeError("Card answer requires a distinct note, highlight, or passage");
}
export function validateTodoLifecycle(value: TodoLifecycle): void {
  if (!value || !["backlog", "next_up", "doing_now", "blocked", "done", "cancelled"].includes(value.state))
    throw new TypeError("Invalid todo state");
  if (value.completed_on !== null) {
    if (value.state !== "done") throw new TypeError("Only done todos carry a completion date");
    validateLocalDate(value.completed_on);
  }
}
function utcInstant(value: string): void {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/u.test(value) || !Number.isFinite(Date.parse(value)))
    throw new TypeError("Expected UTC import instant");
  validateLocalDate(value.slice(0, 10));
}
function publication(value: Publication | null): void {
  if (value === null) return;
  if (value.kind === "reader") {
    if (!Number.isSafeInteger(value.generation) || value.generation < 1) throw new TypeError("Invalid reader generation");
  } else if (value.kind === "x_capture") {
    uuid(value.capture_id);
  } else if (value.kind !== "note_text" || !/^[0-9a-f]{64}$/u.test(value.sha256)) throw new TypeError("Invalid note publication");
}
function integer(value: number, minimum = 0): void {
  if (!Number.isSafeInteger(value) || value < minimum) throw new TypeError("Invalid locator integer");
}
function range(start: number, end: number): void {
  integer(start); integer(end);
  if (end <= start) throw new TypeError("Locator range must be nonempty");
}
function literal(value: string | null): void {
  if (value !== null && typeof value !== "string") throw new TypeError("Expected literal text or null");
}
export function validatePassageLocator(locator: Locator, source_ref: string): void {
  if (!locator || typeof locator !== "object") throw new TypeError("Expected typed locator");
  if (!isResourceRef(source_ref)) throw new TypeError("Invalid locator source");
  if ("media_id" in locator) {
    if (!source_ref.startsWith("media:")) throw new TypeError("Locator media requires a media source");
    uuid(locator.media_id);
  }
  switch (locator.type) {
    case "x_capture_offsets":
      uuid(locator.capture_id); uuid(locator.fragment_id);
      if (source_ref !== `fragment:${locator.fragment_id}`) throw new TypeError("Locator fragment disagrees with immutable source");
      range(locator.start_offset, locator.end_offset);
      break;
    case "web_text_offsets":
    case "epub_fragment_offsets":
      uuid(locator.fragment_id);
      range(locator.start_offset, locator.end_offset);
      if (locator.type === "epub_fragment_offsets" && locator.section_id !== null) uuid(locator.section_id);
      break;
    case "highlight_annotation_offsets":
      uuid(locator.highlight_id);
      if (source_ref !== `highlight:${locator.highlight_id}`) throw new TypeError("Annotation locator disagrees with highlight owner");
      range(locator.start_offset, locator.end_offset);
      if (!locator.text_quote_selector || !locator.text_quote_selector.exact) throw new TypeError("Annotation text evidence requires its quote selector");
      if (locator.body_sha256 !== null && !/^[0-9a-f]{64}$/u.test(locator.body_sha256)) throw new TypeError("Invalid annotation body hash");
      break;
    case "note_block_offsets":
      if (source_ref !== `note_block:${locator.block_id}`) throw new TypeError("Locator note disagrees with immutable source");
      range(locator.start_offset, locator.end_offset);
      if (locator.body_version !== null) integer(locator.body_version, 1);
      break;
    case "pdf_page_geometry":
      integer(locator.page_number, 1);
      if (!Array.isArray(locator.quads) || locator.quads.length < 1 || locator.quads.length > 512) throw new TypeError("Invalid PDF geometry");
      for (const quad of locator.quads) for (const key of ["x1", "y1", "x2", "y2", "x3", "y3", "x4", "y4"] as const) if (!Number.isFinite(quad[key])) throw new TypeError("Nonfinite PDF coordinate");
      literal(locator.exact); literal(locator.prefix); literal(locator.suffix);
      break;
    case "pdf_page": integer(locator.page_number, 1); break;
    case "transcript_time_range":
    case "audio_time_range":
    case "video_time_range": range(locator.t_start_ms, locator.t_end_ms); break;
    case "message_offsets":
      uuid(locator.message_id);
      if (source_ref !== `message:${locator.message_id}`) throw new TypeError("Locator message disagrees with source");
      range(locator.start_offset, locator.end_offset);
      break;
    case "external_url":
      if (typeof locator.url !== "string") throw new TypeError("Invalid external URL locator");
      break;
    default: throw new TypeError("Unknown locator kind");
  }
  if ("text_quote_selector" in locator && locator.text_quote_selector !== null) {
    if (typeof locator.text_quote_selector.exact !== "string") throw new TypeError("Invalid quote selector");
    literal(locator.text_quote_selector.prefix); literal(locator.text_quote_selector.suffix);
  }
}
function selection(value: SelectionCapture, source_ref: string): void {
  if (value.locator.type === "x_capture_offsets") {
    if (value.publication !== null && (value.publication.kind !== "x_capture" || value.publication.capture_id !== value.locator.capture_id)) throw new TypeError("Capture publication disagrees with locator");
  } else {
    if (!source_ref.startsWith("media:") || !["web_text_offsets", "epub_fragment_offsets", "pdf_page_geometry"].includes(value.locator.type)) throw new TypeError("Highlight selections require media text or PDF geometry");
    if (value.publication !== null && value.publication.kind !== "reader") throw new TypeError("Highlight publication must identify a reader generation");
  }
  if (value.locator.type === "pdf_page_geometry") {
    const quads=value.locator.quads;
    const canonical = canonicalQuads(quads);
    const keys = ["x1", "y1", "x2", "y2", "x3", "y3", "x4", "y4"] as const;
    if (canonical.some((quad, index) => keys.some(key => quad[key] !== quads[index]![key]))) throw new TypeError("PDF selection geometry must be canonical before commit");
    if ([...value.quote_exact].length > 2000) throw new TypeError("PDF quote exceeds 2000 codepoints");
  }
  validateExcerpt(value.excerpt);
  publication(value.publication);
  validatePassageLocator(value.locator, source_ref);
  if ("media_id" in value.locator && source_ref !== `media:${value.locator.media_id}`) throw new TypeError("Locator media disagrees with immutable source");
  if (typeof value.quote_exact !== "string") throw new TypeError("Expected literal quote");
  literal(value.prefix); literal(value.suffix);
  if (value.passage_ref !== null && (!isResourceRef(value.passage_ref) || !value.passage_ref.startsWith("passage_anchor:"))) throw new TypeError("Invalid selection passage");
}
export function validateChange(change: Change, origin: "fresh" | "accepted_feed"): void {
  if (counter(change.command_seq) < 1n || counter(change.lamport) < 1n) throw new TypeError("Command counters must be positive");
  for (const resource of change.resources) {
    if (!isResourceRef(resource.ref)) throw new TypeError("Invalid resource ref");
    vector(resource.touch_vv); vector(resource.delete_vv);

    if (resource.kind === "highlight") {
      if (!isResourceRef(resource.source_ref)) throw new TypeError("Invalid highlight source");
      register(resource.selection); register(resource.color);
      selection(resource.selection.value, resource.source_ref);
      if (!["yellow", "green", "blue", "pink", "purple"].includes(resource.color.value)) throw new TypeError("Unknown highlight color");
    } else if (resource.kind === "page") {
      if (resource.local_date !== null) validateLocalDate(resource.local_date);
      validatePageWorkTime(resource.last_work_at_ms, resource.local_date);
    } else if (resource.kind === "note") vector(resource.wake_invalidation_vv);
    else throw new TypeError("Unknown resource kind");
  }
  const notePatches = new Set(change.resources.filter(row => row.kind === "note").map(row => row.ref));
  for (const table of WORK_TABLES) for (const row of change[table]) {
    if (!notePatches.has(row.ref)) throw new TypeError("Work writes require their note patch");
  }
  for (const row of change.work_selections) {
    stamp(row.captured); register(row.designation);
    const value = row.designation.value;
    if (!value || !["todo", "habit", "card"].includes(value.kind) || typeof value.enabled !== "boolean") throw new TypeError("Invalid work designation");
    if ((row.imported_created_at === null) !== (row.imported_updated_at === null)) throw new TypeError("Import times must be paired");
    if (row.imported_created_at !== null) { utcInstant(row.imported_created_at); utcInstant(row.imported_updated_at!); }
  }
  for (const row of change.todos) {
    if (row.lifecycle !== null) { register(row.lifecycle); validateTodoLifecycle(row.lifecycle.value); }
    if (row.due_date !== null) { register(row.due_date); if (row.due_date.value !== null) validateLocalDate(row.due_date.value); }
  }
  for (const row of change.habit_checks) {
    validateLocalDate(row.local_date); register(row.checked);
    if (typeof row.checked.value !== "boolean") throw new TypeError("A habit date is checked or unchecked");
  }
  for (const row of change.cards) {
    register(row.answer);
    validateCardAnswer(row.ref, row.answer.value);
  }
  for (const row of change.card_reviews) {
    uuid(row.id);
    validateLocalDate(row.local_date);
    if (!Number.isSafeInteger(row.at_ms) || row.at_ms < 1 || row.at_ms > MAX_PAGE_WORK_AT_MS)
      throw new TypeError("Review time requires positive UTC epoch milliseconds");
    register(row.grade);
    if (row.grade.value !== null && ![1, 2, 3, 4].includes(row.grade.value)) throw new TypeError("Unknown review grade");
  }
  for (const link of change.links) {
    uuid(link.link_id); vector(link.add_vv); vector(link.remove_vv);
    for (const position of [link.position_a, link.position_b]) if (position !== null) {
      register(position);
      if (typeof position.value !== "string" || position.value.length === 0) throw new TypeError("Invalid position key");
    }
  }
  for (const passage of change.passages) {
    uuid(passage.anchor_id);
    if (!isResourceRef(passage.source_ref)) throw new TypeError("Invalid passage source");
    for (const text of [passage.normalized_exact, passage.prefix, passage.suffix]) if (typeof text !== "string" || (origin === "fresh" && normalizeQuote(text) !== text)) throw new TypeError("Passage binding must be normalized");
    validateExcerpt(passage.capture.value.excerpt);
    register(passage.capture); publication(passage.capture.value.publication);
    if (typeof passage.capture.value.quote_exact !== "string") throw new TypeError("Expected literal passage quote");
    if (origin === "fresh" && normalizeQuote(passage.capture.value.quote_exact) !== passage.normalized_exact) throw new TypeError("Passage quote disagrees with semantic binding");
    if (passage.capture.value.publication?.kind === "x_capture" && passage.capture.value.locator?.type !== "x_capture_offsets") throw new TypeError("Capture publication requires a capture locator");
    // A media passage keys its reading slice; placement must prove that slice's relation to the locator's physical source.
    if (passage.capture.value.locator !== null) {
      validatePassageLocator(passage.capture.value.locator, passage.source_ref);
      const locator = passage.capture.value.locator;
      if (locator.type === "x_capture_offsets" && (passage.capture.value.publication?.kind !== "x_capture" || passage.capture.value.publication.capture_id !== locator.capture_id)) throw new TypeError("Capture publication disagrees with locator");
    }
  }
  for (const stub of change.source_stubs) {
    if (!isResourceRef(stub.source_ref)) throw new TypeError("Invalid captured source ref");
    register(stub.capture); publication(stub.capture.value.publication);
    if (typeof stub.capture.value.label !== "string" || typeof stub.capture.value.kind !== "string") throw new TypeError("Invalid source capture");
  }
}

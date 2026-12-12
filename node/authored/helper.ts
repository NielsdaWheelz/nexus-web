/** One-shot semantic process. This boundary closes request/command keys and
 * scalar shapes. Python producers supply nested semantic records; shared merge
 * validation and Python's closed result decoder admit their published effects.
 * Exit 2 rejects input, 3 exceeds the input budget, and 1 reports an unexpected
 * failure. Stderr is diagnostic only. The platform owns SQL publication. */
import { ready } from "./src/rules.ts";
import { Buffer } from "node:buffer";
import { readSync } from "node:fs";
import { StringDecoder } from "node:string_decoder";
import { excerptSourceWindows, type ExcerptSourceEvent, ExcerptCaptureError, captureExcerpt, scopeExcerpt, captureRevision, excerptCanonicalProof, excerptSourceSelection, excerptTextParts, excerptView, validateExcerpt, validateExcerptBody, type ExcerptCapture, type ExcerptScope } from "./src/excerpt.ts";
import { mergeChanges, isVisible } from "./src/merge.ts";
import * as Y from "yjs";
import { applyBodyEdits, bodyInline, encodeBytes, hydrateNote, readBody } from "./src/documents.ts";
import { createHighlightIntent, createNoteIntent, foldPageCredit, prepareChange, type CommandContext, type Intent } from "./src/commands.ts";
import { bodyHasContent, parseBody, type InlineNode } from "./src/body.ts";
import { dailyId, linkId, validateBindings } from "./src/identity.ts";
import { generateKeyBetween } from "fractional-indexing";
import type { Change, Corpus, PageCredit } from "./src/types.ts";
type ServerCommand =
  | Exclude<Intent, { kind: "create_note" | "create_highlight" | "add_link" | "batch" | "require_highlight_capture" }>
  | { kind: "create_note"; ref: string; body_pm_json: unknown }
  | (Omit<Extract<Intent, {kind:"create_highlight"}>, "body_update"> & {body_pm_json:unknown})
  | { kind: "clear_annotation"; ref: string }
  | { kind: "edit_work_text"; ref: string; from: number; to: number; content: InlineNode[] }
  | (Omit<Extract<Intent, { kind: "add_link" }>, "link_id" | "position_a" | "position_b"> & { link_id: null; position_a: string | null; position_b: string | null })
  | { kind: "batch"; intents: ServerCommand[] };
const commandKeys = new Map<string, string>(Object.entries({
  create_note: "ref body_pm_json", create_page: "ref title local_date",
  edit_body: "ref body_update", edit_title: "ref title_update",
  edit_work_text: "ref from to content",
  delete_resource: "ref observed_touch", delete_joined_note: "ref destination_ref observed_touch", restore_resource: "ref",
  add_link: "link_id endpoint_a endpoint_b position_a position_b", restore_link: "link_id",
  unlink: "link_id observed_add", restore_position: "link_id endpoint_ref expected position",
  move_link: "link_id endpoint_ref position", create_highlight: "ref source_ref selection color body_pm_json", clear_annotation: "ref",
  update_highlight: "ref selection color", capture_source: "source_ref capture",
  capture_passage: "anchor_id source_ref normalized_exact prefix suffix capture",
  batch: "intents",
  set_work_designation: "ref designation", set_todo: "ref lifecycle today",
  set_habit_completion: "ref local_date completed today",
  restore_work_designation: "ref expected designation", restore_todo_lifecycle: "ref expected lifecycle",
  restore_todo_due_date: "ref expected due_date",
  restore_habit_completion: "ref expected local_date completed",
  set_card_answer: "ref answer", review_card: "ref review_id local_date at_ms grade today",
  restore_card_answer: "ref expected answer", restore_card_review: "ref review_id expected grade",
} satisfies Record<ServerCommand["kind"], string>));
function object(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new TypeError("Expected semantic object");
  // justify-type-assertion: JSON object shape was checked; fields remain unknown.
  return value as Record<string, unknown>;
}
function closed(value: unknown, fields: string): Record<string, unknown> {
  const record = object(value), expected = fields.split(" ");
  if (Object.keys(record).length !== expected.length || expected.some(key => !Object.hasOwn(record, key))) throw new TypeError("Unknown or missing semantic field");
  return record;
}
function text(value: unknown): string {
  if (typeof value !== "string") throw new TypeError("Expected semantic text");
  return value;
}
function serverCommand(value: unknown): ServerCommand {
  const command = object(value), kind = text(command.kind);
  const fields = commandKeys.get(kind);
  if (fields === undefined) throw new TypeError("Unknown semantic command kind");
  const optional = kind === "set_work_designation" ? ["imported_created_at", "imported_updated_at", "answer"] : kind === "set_todo" ? ["due_date"] : [];
  closed(command, ["kind", fields, ...optional.filter(field => field in command)].join(" "));
  for (const field of ["ref", "title", "body_update", "title_update", "endpoint_a", "endpoint_b", "endpoint_ref", "destination_ref", "position", "source_ref", "anchor_id", "normalized_exact", "prefix", "suffix", "answer", "review_id"]) if (field in command) text(command[field]);
  for (const field of ["local_date", "position_a", "position_b", "due_date", "imported_created_at", "imported_updated_at"]) if (field in command && command[field] !== null) text(command[field]);
  if (kind === "add_link") { if (command.link_id !== null) throw new TypeError("Server link identity must be unresolved"); }
  else if ("link_id" in command) text(command.link_id);
  if ("color" in command && !(kind === "update_highlight" && command.color === null)) text(command.color);
  for (const field of ["observed_touch", "observed_add", "capture"]) if (field in command) object(command[field]);
  if ("selection" in command && !(kind === "update_highlight" && command.selection === null)) object(command.selection);
  if ("designation" in command) object(command.designation);
  if ("lifecycle" in command && command.lifecycle !== null) closed(command.lifecycle, "state completed_on");
  if ("today" in command) text(command.today);
  if ("completed" in command && typeof command.completed !== "boolean") throw new TypeError("Expected completion boolean");
  if ("expected" in command) { const stamp = closed(command.expected, "lamport replica_id"); text(stamp.lamport); text(stamp.replica_id); }
  if (kind === "batch" && !Array.isArray(command.intents)) throw new TypeError("Expected semantic batch intents");
  if (kind === "edit_work_text" && (!Number.isSafeInteger(command.from) || !Number.isSafeInteger(command.to) || !Array.isArray(command.content)))
    throw new TypeError("Expected an inline text range");
  // justify-type-assertion: keys/scalars are checked above; nested records are trusted Python inputs, whose effects shared merge and the closed Python result decoder validate.
  return command as ServerCommand;
}
function corpus(value: unknown): Corpus {
  const states = closed(value, "resources links passages source_stubs work_selections todos habits habit_checks cards card_reviews");
  if (Object.values(states).some(items => !Array.isArray(items))) throw new TypeError("Expected semantic state arrays");
  // justify-type-assertion: Python's closed Corpus decoder owns these nested state records.
  return states as unknown as Corpus;
}
function serverIntent(value: unknown, states: Corpus, account_id: string, context: CommandContext): Intent {
  const command = serverCommand(value);
  if (command.kind === "batch") {
    const intents: Intent[] = [];
    let observed = states;
    for (const child of command.intents) {
      const intent = serverIntent(child, observed, account_id, context);
      intents.push(intent);
      observed = mergeChanges(observed, [prepareChange(context, intent, observed)]);
    }
    return { kind: "batch", intents };
  }
  if (command.kind === "create_note") return createNoteIntent(command.ref, parseBody(command.body_pm_json));
  if (command.kind === "create_highlight") return createHighlightIntent(command.ref,command.source_ref,command.selection,command.color,parseBody(command.body_pm_json));
  if (command.kind === "edit_work_text") {
    const note = states.resources.find(row => row.ref === command.ref);
    if (note?.kind !== "note" || !isVisible(note.touch_vv,note.delete_vv)) throw new TypeError("Text edit requires a visible note");
    const doc = hydrateNote(note.body_state);
    try {
      const before = Y.encodeStateVector(doc);
      const content = parseBody({type:"body",content:command.content}).body_pm_json.content ?? [];
      if (content.some(node => node.type !== "text" && node.type !== "hard_break")) throw new TypeError("Work edits insert only text and line breaks");
      applyBodyEdits(doc,[{kind:"replace",from:command.from,to:command.to,content}]);
      return {kind:"edit_body",ref:note.ref,body_update:encodeBytes(Y.encodeStateAsUpdate(doc,before))};
    } finally { doc.destroy(); }
  }
  if (command.kind === "clear_annotation") {
    const resource=states.resources.find(item=>item.ref===command.ref);
    if (!resource) return {kind:"batch",intents:[]};
    if (resource.kind!=="highlight") throw new TypeError("Annotation clear addresses a highlight");
    if (!isVisible(resource.touch_vv,resource.delete_vv)) return {kind:"batch",intents:[]};
    const doc=hydrateNote(resource.body_state);
    try {
      if (!bodyHasContent(readBody(doc))) return {kind:"batch",intents:[]};
      const before=Y.encodeStateVector(doc);
      applyBodyEdits(doc,[{kind:"replace",from:0,to:bodyInline(doc).length,content:[]},{kind:"presentation",value:"prose"}]);
      return {kind:"edit_body",ref:resource.ref,body_update:encodeBytes(Y.encodeStateAsUpdate(doc,before))};
    } finally { doc.destroy(); }
  }
  if (command.kind === "add_link") {
    const a = command.endpoint_a, b = command.endpoint_b;
    const known = states.links.find(link => link.endpoint_a === a && link.endpoint_b === b);
    const lastPosition = (ref: string): string | null => {
      const keys = states.links.filter(link => [link.endpoint_a,link.endpoint_b].every(ref => { const resource=states.resources.find(resource=>resource.ref===ref);return !resource||isVisible(resource.touch_vv,resource.delete_vv); }) && isVisible(link.add_vv, link.remove_vv) && (link.endpoint_a === ref || link.endpoint_b === ref)).flatMap(link => {
        const position = link.endpoint_a === ref ? link.position_a : link.position_b;
        return position === null ? [] : [position.value];
      }).sort();
      return keys.at(-1) ?? null;
    };
    return { kind: "add_link", link_id: known?.link_id ?? linkId(account_id, a, b), endpoint_a: a, endpoint_b: b, position_a: command.position_a === null ? generateKeyBetween(lastPosition(a), null) : command.position_a, position_b: command.position_b === null ? generateKeyBetween(lastPosition(b), null) : command.position_b };
  }
  return command;
}
function excerptScope(value: unknown): ExcerptScope {
  const scope = object(value);
  if (scope.kind === "capture" || scope.kind === "selection") { closed(scope,"kind"); return {kind:scope.kind}; }
  if (scope.kind !== "interval") throw new TypeError("Invalid excerpt scope");
  closed(scope,"kind start_offset end_offset");
  if (typeof scope.start_offset !== "number" || typeof scope.end_offset !== "number" || !Number.isSafeInteger(scope.start_offset) || !Number.isSafeInteger(scope.end_offset)) throw new TypeError("Invalid excerpt interval");
  return {kind:"interval",start_offset:scope.start_offset,end_offset:scope.end_offset};
}
/** Python supplies a seekable temporary stdin file; frames never retain a source tree. */
function* sourceInputEvents(start: number, end: number): Generator<ExcerptSourceEvent> {
  const buffer = Buffer.allocUnsafe(65536), decoder = new StringDecoder("utf8");
  let position = start, pending = "";
  while (position < end) {
    const count = readSync(0, buffer, 0, Math.min(buffer.length, end - position), position);
    if (!count) throw new TypeError("Incomplete source event stream");
    position += count;
    pending += decoder.write(buffer.subarray(0, count));
    let newline: number;
    while ((newline = pending.indexOf("\n")) !== -1) {
      // justify-type-assertion: this private boundary consumes the same-deploy Python owner's event file.
      yield JSON.parse(pending.slice(0, newline)) as ExcerptSourceEvent;
      pending = pending.slice(newline + 1);
    }
  }
  if (pending || decoder.end()) throw new TypeError("Incomplete source event frame");
}
declare const __NEXUS_TEXT_BYTES__: string;
await ready(Buffer.from(__NEXUS_TEXT_BYTES__, "base64"));

async function main(): Promise<void> {
  if (process.argv[2] === "--source-windows") {
    const headerSize = Buffer.alloc(4);
    if (readSync(0, headerSize, 0, 4, 0) !== 4) throw new TypeError("Missing source window header");
    const header = Buffer.alloc(headerSize.readUInt32LE());
    if (readSync(0, header, 0, header.length, 4) !== header.length) throw new TypeError("Incomplete source window header");
    const groups: unknown = JSON.parse(header.toString("utf8"));
    if (!Array.isArray(groups)) throw new TypeError("Invalid source window groups");
    let position = 4 + header.length;
    const outcomes = groups.map(raw => {
      const group = closed(raw, "bytes items");
      if (typeof group.bytes !== "number" || !Number.isSafeInteger(group.bytes) || group.bytes < 1 || !Array.isArray(group.items)) throw new TypeError("Invalid source window group");
      const selections = group.items.map(raw => {
        const selection = closed(raw, "start end");
        if (typeof selection.start !== "number" || typeof selection.end !== "number" || !Number.isSafeInteger(selection.start) || !Number.isSafeInteger(selection.end) || selection.start < 0 || selection.end < selection.start) throw new TypeError("Invalid source selection");
        return {start: selection.start, end: selection.end};
      });
      const start = position;
      position += group.bytes;
      return excerptSourceWindows(() => sourceInputEvents(start, position), selections);
    });
    process.stdout.write(JSON.stringify(outcomes));
    return;
  }
  let input = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) {
    input += chunk;
    if (Buffer.byteLength(input) > 12 * 1024 * 1024) {
      console.error("Semantic input exceeds process budget");
      process.exitCode = 3;
      return;
    }
  }
  const request = object(JSON.parse(input));
  let result;
  switch (request.op) {
    case "excerpt_text_parts": {
      closed(request,"op items");
      if (!Array.isArray(request.items)) throw new TypeError("Expected excerpt text bodies");
      result = {items:request.items.map(body => {validateExcerptBody(body);return excerptTextParts(body);})}; break;
    }
    case "excerpt_capture_proofs": {
      closed(request,"op items");
      if (!Array.isArray(request.items)) throw new TypeError("Expected source capture proofs");
      result={items:request.items.map(excerpt => {
        validateExcerpt(excerpt);
        return {...excerptCanonicalProof(excerpt),text_parts:excerptTextParts(excerpt)};
      })}; break;
    }
    case "capture_source_excerpts": {
      closed(request, "op items");
      if (!Array.isArray(request.items)) throw new TypeError("Expected source captures");
      result = {items: request.items.map(value => {
        const item = closed(value, "body start_offset end_offset unsupported_paths source_extent");
        validateExcerptBody(item.body);
        if (typeof item.start_offset !== "number" || typeof item.end_offset !== "number" || !Array.isArray(item.unsupported_paths)) throw new TypeError("Invalid source selection coordinates");
        const paths = item.unsupported_paths.map(path => {
          if (!Array.isArray(path) || path.some(index => !Number.isSafeInteger(index) || index < 0)) throw new TypeError("Invalid unsupported source path");
          return path;
        });
        const mapping = excerptSourceSelection(item.body, item.start_offset, item.end_offset, paths);
        if (mapping.selection === null) return {...mapping, excerpt: null, error: null};
        const candidate = {...item.body, selection: mapping.selection, source_extent: item.source_extent, truncated_before: false, truncated_after: false};
        validateExcerpt(candidate);
        const extent = candidate.source_extent;
        // The source owner compares the exact emitted text before inspecting the capture.
        if (extent !== null && mapping.length !== extent.end_offset - extent.start_offset) {
          return {...mapping, excerpt: null, error: null};
        }
        try { return {...mapping, excerpt: captureExcerpt(candidate), error: null}; }
        catch (error) {
          if (error instanceof ExcerptCaptureError) return {...mapping, excerpt: null, error: error.message};
          throw new Error("Owned source excerpt violates capture invariants", {cause: error});
        }
      })};
      break;
    }
    case "scope_excerpts": {
      closed(request,"op items");
      if (!Array.isArray(request.items)) throw new TypeError("Expected excerpt scope items");
      result = {items: request.items.map(raw => {
        const item = closed(raw,"excerpt scope"); validateExcerpt(item.excerpt);
        return scopeExcerpt(item.excerpt,excerptScope(item.scope));
      })};
      break;
    }
    case "project_excerpts": {
      closed(request, "op items");
      if (!Array.isArray(request.items)) throw new TypeError("Expected excerpt projection items");
      result = {items: request.items.map(raw => {
        const item = closed(raw, "source_ref capture mode scope");
        if (item.source_ref !== null) text(item.source_ref);
        if (item.mode !== "compact" && item.mode !== "full") throw new TypeError("Invalid excerpt mode");
        const tagged = closed(item.capture, "kind value");
        const value = object(tagged.value);
        let excerpt: unknown;
        if (tagged.kind === "selection") { closed(value,"publication locator quote_exact prefix suffix passage_ref excerpt"); excerpt = value.excerpt; }
        else if (tagged.kind === "passage") { closed(value,"quote_exact publication locator excerpt"); excerpt = value.excerpt; }
        else if (tagged.kind === "evidence") {
          closed(value,"quote source target completion_ref");
          if (value.completion_ref !== null) text(value.completion_ref);
          excerpt = closed(value.quote,"exact prefix suffix color excerpt").excerpt;
        }
        else throw new TypeError("Unknown excerpt capture kind");
        validateExcerpt(excerpt);
        const scope = excerptScope(item.scope);
        // justify-type-assertion: closed union tags and full excerpt were accepted above; capture metadata is supplied by the server's closed models.
        const capture = item.capture as ExcerptCapture;
        const view = excerptView(excerpt,item.mode,scope);
        return {view,text_parts:view.kind === "content" ? excerptTextParts(view.body) : null,capture_revision:captureRevision(item.source_ref === null ? null : text(item.source_ref),capture)};
      })};
      break;
    }
    case "daily_ref":
      closed(request, "op account_id local_date");
      result = { ref: `page:${dailyId(text(request.account_id), text(request.local_date))}` };
      break;
    case "prepare_server": {
      closed(request, "op account_id states replica_id command_seq lamport command page_credit");
      const account_id = text(request.account_id), states = corpus(request.states);
      const context = { replica_id: text(request.replica_id), command_seq: text(request.command_seq), lamport: text(request.lamport) };
      const command = serverIntent(request.command, states, account_id, context);
      let credit: PageCredit = null;
      if (request.page_credit !== null) {
        const {ref, at_ms} = closed(request.page_credit, "ref at_ms");
        if (typeof at_ms !== "number") throw new TypeError("Expected page work time");
        credit = {ref: text(ref), at_ms};
      }
      const change = foldPageCredit(prepareChange(context, command, states), states, credit);
      validateBindings(account_id, states, [change]);
      result = { change, states: mergeChanges(states, [change]) };
      break;
    }
    case "merge": {
      closed(request, "op account_id states changes");
      if (!Array.isArray(request.changes)) throw new TypeError("Expected semantic changes");
      const account_id = text(request.account_id), states = corpus(request.states);
      // justify-type-assertion: Python's closed Change decoder owns nested change shapes; shared merge validates semantic effects.
      const changes = request.changes as Change[];
      validateBindings(account_id, states, changes); result = mergeChanges(states, changes); break;
    }
    default: throw new TypeError("Unknown semantic operation");
  }
  process.stdout.write(JSON.stringify(result));
}
try { await main(); }
catch (error) {
  console.error(error);
  process.exitCode = error instanceof ExcerptCaptureError || error instanceof TypeError || error instanceof SyntaxError ? 2 : 1;
}

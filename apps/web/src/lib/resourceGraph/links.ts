/** User links belong to the local authored graph. Server-owned citation, machine
 * facts retain their existing query/removal owners. Unlink observes
 * only the selected edge's add vector and never deletes either endpoint. */
import { normalize, passage_id } from "../../../node_modules/@nexus/authored/src/rules.ts";
import { apiFetch } from "@/lib/api/client";
import type { ApiJson, Schema } from "@/lib/api/wire";
import type { Line } from "@/components/feedback/stage";
import { createHighlightIntent, createNoteIntent, insertionPositions, type Intent } from "@nexus/authored/commands";
import { bodyText, emptyBody, parseBody, type InlineNode } from "@nexus/authored/body";
import { isVisible } from "@nexus/authored/merge";
import { linkId, sortedEndpoints } from "@nexus/authored/identity";
import type { ResourceItem } from "@/lib/resources/items";
import type { HighlightColor, PassageCapture, SelectionCapture } from "@nexus/authored/types";
import type { LinkState } from "@nexus/authored/types";
import { type WritingRuntime, selectStates } from "@/lib/notes/runtime";
import { parseResourceRef, resourceTypeLabel } from "./resourceRef";
import { RESOURCE_CAPABILITIES } from "@/lib/resources/resourceCapabilities";
import { createRandomId } from "@/lib/createRandomId";
import type { OutlineHistory } from "@/lib/notes/structure";
export type ResolvedConnection = Schema<"ResolvedConnectionOut">;
export type ConnectionMutation = NonNullable<ResolvedConnection["mutation"]>;
export type ConnectionCommand = { kind: "unlink"; link_id: string } | { kind: "remove_fact"; edge_id: string };
export type LinkTarget = { kind: "resource"; ref: string } | { kind: "passage"; candidate_ref: string; passage_target: Schema<"CapturedPassageTarget"> | null; capture: PassageCapture | null };
/** Frozen at menu activation. A native passage without a captured target must
 * prove the displayed occurrence before its endpoint can be prepared. */
export interface ItemLinkSource {
  readonly ref: string;
  readonly label: string;
  readonly target?: LinkTarget;
  readonly passage?: {readonly revision: string | null; readonly readingMediaId: string | null};
  readonly journalDate?: string;
}
export interface Position { after: string | null; before?: string | null; prelude?: readonly Intent[] }
export interface LinkRequest { source_ref: string; target_ref: string; source_label: string | null; target_label: string | null; after: string | null; before?: string | null; prelude?: readonly Intent[] }
export function directLinkSource(ref: string | null, label: string): ItemLinkSource | null {
  const parsed = ref === null ? null : parseResourceRef(ref);
  return ref !== null && parsed && RESOURCE_CAPABILITIES[parsed.scheme].link_mode === "direct"
    ? {ref, label, target: {kind: "resource", ref}} : null;
}
export function itemLinkSource(item: ResourceItem, readingRef: string | null = null): ItemLinkSource | null {
  if (item.missing) return null;
  const direct = directLinkSource(item.ref, item.label);
  if (direct) return direct;
  const parsed = parseResourceRef(item.ref), body = item.preview.body;
  if (!parsed || RESOURCE_CAPABILITIES[parsed.scheme].link_mode !== "materialize_passage" || body.kind !== "passage") return null;
  const reading = readingRef ?? body.reading_ref;
  return {ref: item.ref, label: item.label, passage: {revision: body.link_revision,
    readingMediaId: reading?.startsWith("media:") ? reading.slice(6) : null}};
}
/** Fetch only the adjacent keys. A collision expands to its observed tie run,
 * never to the endpoint's resource bodies or unrelated relationships. */
export async function preparePosition(runtime: WritingRuntime, ref: string, id: string, after: string | null, before: string | null): Promise<{ value: string; moves: Extract<Intent, {kind: "move_link"}>[]; previous: LinkState[] }> {
  const prepared = await preparePositions(runtime, ref, [{link_id: id, after, before}]);
  if (prepared.kind === "refusal") {
    switch (prepared.reason) {
      case "unavailable": throw new Error("The selected insertion position is no longer available");
      case "capacity": throw new Error("The selected insertion position exceeds this editing window");
    }
  }
  return {value: prepared.values.get(id)!, moves: prepared.moves, previous: prepared.previous};
}
/** Allocate a complete destination batch against one bounded original graph.
 * Planned anchors enter only the virtual order; no placement is published here. */
export async function preparePositions(runtime: WritingRuntime, ref: string,
  insertions: readonly {link_id: string; after: string | null; before: string | null}[],
): Promise<{kind: "ready"; values: ReadonlyMap<string, string>; moves: Extract<Intent, {kind: "move_link"}>[]; previous: LinkState[]} | {kind: "refusal"; reason: "unavailable" | "capacity"}> {
  const store = await runtime.store, original = new Map<string, LinkState>(), planned = new Set(insertions.map(item => item.link_id));
  const requested = new Set<string>(), ties = new Set<string>();
  const key = (link: LinkState) => (link.endpoint_a === ref ? link.position_a : link.position_b)!.value;
  let bytes = 2;
  const remember = (links: readonly LinkState[]) => {
    for (const link of links) if (!planned.has(link.link_id) && !original.has(link.link_id)) {
      original.set(link.link_id, link); bytes += new TextEncoder().encode(JSON.stringify(link)).byteLength + 1;
    }
    return bytes <= 16 * 1024 * 1024;
  };
  for (const item of insertions) {
    const anchor = item.before ?? item.after;
    if (anchor !== null && planned.has(anchor)) continue;
    const request = item.before !== null ? "before:" + item.before : item.after !== null ? "after:" + item.after : "tail";
    if (requested.has(request)) continue;
    requested.add(request);
    const at = item.before !== null ? {kind: "neighbors" as const, link_id: item.before, side: "before" as const}
      : item.after !== null ? {kind: "neighbors" as const, link_id: item.after, side: "after" as const} : {kind: "tail" as const};
    const neighbors = (await store.query({kind: "positions", ref, exclude_link_id: item.link_id, at})).positions;
    if (anchor !== null && !neighbors.some(link => link.link_id === anchor)) return {kind: "refusal", reason: "unavailable"};
    if (!remember(neighbors)) return {kind: "refusal", reason: "capacity"};
    const index = item.before !== null ? neighbors.findIndex(link => link.link_id === item.before)
      : item.after !== null ? neighbors.findIndex(link => link.link_id === item.after) + 1 : neighbors.length;
    if (index > 0 && index < neighbors.length && key(neighbors[index - 1]!) === key(neighbors[index]!)) {
      const position = key(neighbors[index]!);
      if (ties.has(position)) continue;
      ties.add(position);
      let cursor: string | null = null;
      do {
        const page: import("@nexus/authored/types").QueryResult<"positions"> = await store.query({kind: "positions", ref, exclude_link_id: item.link_id, at: {kind: "tie", position, cursor, limit: 100}});
        if (!remember(page.positions)) return {kind: "refusal", reason: "capacity"};
        cursor = page.next_cursor;
      } while (cursor !== null);
      if (!remember((await store.query({kind: "positions", ref, exclude_link_id: item.link_id, at: {kind: "bounds", position}})).positions))
        return {kind: "refusal", reason: "capacity"};
    }
  }
  const order = [...original.values()].sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : a.link_id < b.link_id ? -1 : 1)
    .map(link => ({link_id: link.link_id, position: key(link)}));
  const values = new Map<string, string>();
  for (const item of insertions) {
    const anchor = item.before ?? item.after;
    const index = item.before !== null ? order.findIndex(link => link.link_id === item.before)
      : item.after !== null ? order.findIndex(link => link.link_id === item.after) + 1 : order.length;
    if (anchor !== null && !order.some(link => link.link_id === anchor)) return {kind: "refusal", reason: "unavailable"};
    const positions = insertionPositions(order, index, item.link_id);
    for (const position of positions) {
      const current = order.find(link => link.link_id === position.link_id);
      if (current) current.position = position.position;
      else order.splice(index, 0, position);
    }
  }
  for (const item of insertions) values.set(item.link_id, order.find(link => link.link_id === item.link_id)!.position);
  const moves: Extract<Intent, {kind: "move_link"}>[] = order.flatMap(item => {
    const previous = original.get(item.link_id);
    return previous && item.position !== key(previous) ? [{kind: "move_link" as const, link_id: item.link_id, endpoint_ref: ref, position: item.position}] : [];
  });
  return {kind: "ready", values, moves, previous: [...original.values()]};
}
/** Append the first edge of a note created in the same command. A tail has no
 * right neighbor, so the append never re-keys a tie. */
export async function prepareNewNoteAppend(runtime: WritingRuntime, parent: string, note: string): Promise<Extract<Intent, {kind: "add_link"}>> {
  const link = runtime.firstNoteLink(parent, note);
  const {value} = await preparePosition(runtime, parent, link.link_id, null, null);
  return link.endpoint_a === parent ? {...link, position_a: value} : {...link, position_b: value};
}
export async function prepareLink(runtime: WritingRuntime, input: LinkRequest, sourcePlacement?: {value:string;moves:Intent[]}): Promise<{ link_id: string; intents: Intent[] }> {
  const store = await runtime.store;
  const [a, b] = sortedEndpoints(input.source_ref, input.target_ref);
  const binding = await store.query({ kind: "binding", key: { kind: "link", endpoint_a: a, endpoint_b: b } });
  const id = binding.binding_id ?? linkId(runtime.accountId, a, b);
  const known = (await store.readStates(selectStates({ link_ids: [id] }))).links[0];
  const intents: Intent[] = [];
  if (!known || !isVisible(known.add_vv, known.remove_vv)) {
    const [sourcePosition, targetPosition] = await Promise.all([
      sourcePlacement ?? preparePosition(runtime, input.source_ref, id, input.after, input.before ?? null),
      preparePosition(runtime, input.target_ref, id, null, null),
    ]);
    intents.push(...sourcePosition.moves, ...targetPosition.moves, {
      kind: "add_link", link_id: id, endpoint_a: a, endpoint_b: b,
      position_a: a === input.source_ref ? sourcePosition.value : targetPosition.value,
      position_b: b === input.source_ref ? sourcePosition.value : targetPosition.value,
    });
  }
  let capturedSources: Awaited<ReturnType<typeof store.readStates>> | undefined;
  for (const [ref, label] of [[input.source_ref, input.source_label], [input.target_ref, input.target_label]] as const) {
    if (/^(note_block|page|highlight):/u.test(ref)) continue;
    const parsed = parseResourceRef(ref);
    if (!parsed) throw new TypeError("Invalid link endpoint");
    if(parsed.scheme==="passage_anchor")continue;
    capturedSources ??= await store.readStates(selectStates({source_refs:[input.source_ref,input.target_ref]}));
    const existing=capturedSources.source_stubs.find(source=>source.source_ref===ref);
    if (existing && (label === null || existing.capture.value.label === label)) continue;
    intents.push({ kind: "capture_source", source_ref: ref, capture: { kind: parsed.scheme, label: label ?? resourceTypeLabel(parsed.scheme), publication: existing?.capture.value.publication??null } });
  }
  return { link_id: id, intents };
}
export async function createLink(runtime: WritingRuntime, input: LinkRequest): Promise<string> {
  const prepared = await prepareLink(runtime, input);
  const intents = [...input.prelude ?? [], ...prepared.intents];
  if (intents.length) await runtime.run({ kind: "batch", intents });
  return prepared.link_id;
}

export type LinkedTodoPassage =
  | { kind: "highlight"; ref: string; revision: string }
  | { kind: "selection"; sourceRef: string; selection: SelectionCapture; color: HighlightColor; sourceLabel: string | null };
export type LinkedWorkKind = "todo" | "card";

/** Equal quotations can have the same semantic key on different pages. A highlight
 * addresses the selected occurrence, including its fragment offsets or PDF quads. */
export async function captureLinkedWork(history: OutlineHistory, passage: LinkedTodoPassage, kind: LinkedWorkKind, text: string): Promise<void> {
  if (!text.trim()) return;
  const runtime = history.runtime;
  const ref = `note_block:${createRandomId()}`;
  const source = passage.kind === "highlight" ? passage.ref : `highlight:${createRandomId()}`;
  const intents: Intent[] = [];
  if (passage.kind === "selection") {
    const store = await runtime.store;
    const known = await store.readStates(selectStates({source_refs: [passage.sourceRef]}));
    if (!known.source_stubs.length) {
      const owner = parseResourceRef(passage.sourceRef);
      if (!owner) throw new TypeError("invalid reader source");
      intents.push({kind: "capture_source", source_ref: passage.sourceRef, capture: {kind: owner.scheme,
        label: passage.sourceLabel ?? resourceTypeLabel(owner.scheme), publication: passage.selection.publication}});
    }
    intents.push(createHighlightIntent(source, passage.sourceRef, passage.selection, passage.color, emptyBody()));
  } else {
    const row = (await (await runtime.store).query({kind: "resource", ref: source})).rows[0];
    if (row?.resource.capture_revision !== passage.revision) throw new LinkInputRefusal();
  }
  const link = await prepareLink(runtime, {source_ref: ref, target_ref: source, source_label: null, target_label: null, after: null});
  const content: InlineNode[] = [];
  if (kind === "card") for (const [index, line] of text.split(/\r\n?|\n/u).entries()) {
    if (index > 0) content.push({type: "hard_break"});
    if (line !== "") content.push({type: "text", text: line});
  }
  const body = kind === "card" ? parseBody({type: "body", content}) : bodyText(text);
  intents.push(createNoteIntent(ref, body), {kind: "set_work_designation", ref, designation: {kind, enabled: true},
    ...(kind === "card" ? {answer: source} : {})}, ...link.intents);
  await history.captureLinkedNote(ref, link.link_id, intents);
}
export async function deleteLink(runtime: WritingRuntime, { linkId }: { linkId: string }): Promise<void> {
  const state = await (await runtime.store).readStates(selectStates({ link_ids: [linkId] }));
  const link = state.links.find(link => link.link_id === linkId);
  if (!link) return;
  await runtime.run({ kind: "unlink", link_id: linkId, observed_add: link.add_vv });
}
export async function deleteResource(runtime: WritingRuntime, { ref }: { ref: string }): Promise<import("@/lib/notes/runtime").LocalCommit> {
  let observed_touch;
  if (ref.startsWith("note_block:") || ref.startsWith("page:")) {
    observed_touch = (await (await runtime.openDocument(ref)).capture()).observed_touch;
  } else {
    const states = await (await runtime.store).readStates(selectStates({ refs: [ref] }));
    const resource = states.resources.find(resource => resource.ref === ref);
    if (!resource) throw new Error("This resource is unavailable on this device");
    observed_touch = resource.touch_vv;
  }
  return runtime.run({ kind: "delete_resource", ref, observed_touch });
}
export async function queryConnections(input: Schema<"ConnectionQueryRequest">, signal?: AbortSignal): Promise<Schema<"ConnectionIndexOut">> {
  return (await apiFetch<ApiJson<"/resource-graph/connections/query", "post">>("/api/resource-graph/connections/query", {
    method: "POST", signal, body: JSON.stringify(input),
  })).data;
}
export async function resolveConnections(input: Schema<"ConnectionResolveRequest">, signal?: AbortSignal): Promise<Schema<"ConnectionResolveOut">> {
  return (await apiFetch<ApiJson<"/resource-graph/connections/resolve", "post">>("/api/resource-graph/connections/resolve", {
    method: "POST", signal, body: JSON.stringify(input),
  })).data;
}
export async function mutateConnection(runtime: WritingRuntime, command: ConnectionCommand, signal?: AbortSignal): Promise<void> {
  if (command.kind === "unlink") return deleteLink(runtime, { linkId: command.link_id });
  if (command.kind === "remove_fact") { await apiFetch(`/api/resource-graph/facts/${command.edge_id}`, { method: "DELETE", signal }); return; }
}

const PASSAGE_REFUSAL: Line = { fact: "couldn’t link this passage.", reason: "its quote or location is missing." };
/** A passage picker result carries its own quote/locator baseline. Known semantic
 * bindings survive deletion; no server reread is substituted during acceptance. A passage
 * missing its retained quote or location is refused, and `line` says so. */
export class LinkInputRefusal extends Error {
  readonly line = PASSAGE_REFUSAL;
  constructor() { super(`${PASSAGE_REFUSAL.fact} ${PASSAGE_REFUSAL.reason}`); }
}
export async function prepareTarget(runtime: WritingRuntime, target: LinkTarget): Promise<{ ref: string; intents: Intent[] }> {
  if (target.kind === "resource") return { ref: target.ref, intents: [] };
  const capture = target.capture;
  const capturedTarget = target.passage_target;
  if (capture === null || capturedTarget === null) throw new LinkInputRefusal();
  const locator = capture.locator;
  if (locator === null) throw new LinkInputRefusal();
  const selector = "text_quote_selector" in locator ? locator.text_quote_selector : null;
  const quote_exact = capture.quote_exact;
  if (!quote_exact || !quote_exact.isWellFormed()) throw new LinkInputRefusal();
  const store = await runtime.store;
  const prefix = normalize(selector?.prefix ?? (locator.type === "pdf_page_geometry" ? locator.prefix ?? "" : "")).text;
  const suffix = normalize(selector?.suffix ?? (locator.type === "pdf_page_geometry" ? locator.suffix ?? "" : "")).text;
  const normalized_exact = normalize(quote_exact).text;
  const source_ref = capturedTarget.owner_ref;
  const replica = await store.readReplica();
  const known = await store.query({ kind: "binding", key: { kind: "passage", source_ref, normalized_exact, prefix, suffix } });
  const anchor_id = known.binding_id ?? passage_id(replica.account_id, source_ref, normalized_exact, prefix, suffix);
  const publication = capture.publication;
  const source = parseResourceRef(source_ref);
  if (!source) throw new TypeError("Invalid passage source");
  const sources=await store.readStates(selectStates({source_refs:[source_ref]}));
  const stub:Intent[] = /^(note_block|page|highlight):/u.test(source_ref) || sources.source_stubs.some(stub=>stub.source_ref===source_ref) ? [] : [{kind:"capture_source",source_ref,capture:{kind:source.scheme,label:resourceTypeLabel(source.scheme),publication}}];
  return { ref: `passage_anchor:${anchor_id}`, intents: [
    ...stub,
    { kind: "capture_passage", anchor_id, source_ref, normalized_exact, prefix, suffix, capture },
  ] };
}

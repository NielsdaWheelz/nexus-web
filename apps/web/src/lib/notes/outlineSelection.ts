/** Selection names displayed occurrences; plans change their incoming placements. */
import type {FocusSelection} from "./editorTypes";
import type {WritingDocument} from "./runtime";
import type {LocalCommit} from "./runtime";
import {insertionPositions, type OrderedLink} from "@nexus/authored/commands";
import type {LinkState, Vector} from "@nexus/authored/types";

/** Order for the two ends of a relationship. Local positions have values immediately,
 * while membership and register stamps belong to the writer's eventual receipt. */
export interface PositionedEdge {link_id: string; endpoint_a: string; endpoint_b: string; position_a: string; position_b: string}
export function positionedEdge(link: LinkState): PositionedEdge {
  if (!link.position_a || !link.position_b) throw new Error("a stored outline relationship is missing its order");
  return {link_id: link.link_id, endpoint_a: link.endpoint_a, endpoint_b: link.endpoint_b, position_a: link.position_a.value, position_b: link.position_b.value};
}
export interface PlacementOrder {edges: readonly PositionedEdge[]; first: boolean; last: boolean}
export interface ObservedEdge {edge: PositionedEdge; membership: LinkState | Promise<LinkState | null>; membershipBudget: Vector}
export type EdgeEdit = {kind: "unfile"; source: ObservedEdge} | {kind: "file"; edge: PositionedEdge; previous: PositionedEdge | null}
  | {kind: "position"; edge: PositionedEdge; endpoint: string; value: string; neighbor?: true};
export type EdgeView = {link_id: string; edge: PositionedEdge | null; endpoint?: string};
export interface PreparedRange {
  plan: RangePlan;
  edits: readonly EdgeEdit[];
  requiredRefs: readonly string[];
  required: readonly ObservedEdge[];
  dependencies: readonly Promise<LocalCommit>[];
  rows: readonly {before: Placement; after: Placement | null; original: ObservedEdge; placed: PositionedEdge | null; mirror: boolean}[];
}
export function rangeEdges(edit: EdgeEdit, forward: boolean): EdgeView {
  if (edit.kind === "unfile") return {link_id: edit.source.edge.link_id, edge: forward ? null : edit.source.edge};
  if (edit.kind === "file") return {link_id: edit.edge.link_id, edge: forward ? edit.edge : null};
  const key = edit.endpoint === edit.edge.endpoint_a ? "position_a" : "position_b";
  return {link_id: edit.edge.link_id, endpoint: edit.endpoint, edge: forward ? {...edit.edge, [key]: edit.value} : edit.edge};
}
export function positionInOrder(order: PlacementOrder, endpoint: string, link_id: string, after: string | null, before: string | null): OrderedLink[] | null {
  const siblings = order.edges.filter(edge => edge.link_id !== link_id).map(edge => ({link_id: edge.link_id,
    position: edge.endpoint_a === endpoint ? edge.position_a : edge.position_b}))
    .sort((a, b) => a.position < b.position ? -1 : a.position > b.position ? 1 : a.link_id < b.link_id ? -1 : 1);
  const anchor = before ?? after, at = anchor === null ? siblings.length : siblings.findIndex(peer => peer.link_id === anchor);
  if (at < 0) return null;
  const index = after !== null && before === null ? at + 1 : at;
  const left = siblings[index - 1]?.position, right = siblings[index]?.position;
  if (left === undefined && !order.first || right === undefined && !order.last) return null;
  // Rekeying a tie requires both outside bounds, including the start/end of the whole order.
  if (left !== undefined && left === right && (!order.first && siblings[0]!.position === left || !order.last && siblings.at(-1)!.position === left)) return null;
  return insertionPositions(siblings, index, link_id);
}

export const ACROSS_FIELDS = {fact: "couldn’t change text across fields.", reason: "select the items to change them together."};

export type BlockRange = {anchor_id: string; head_id: string; row_ids: readonly string[]};
export type InputBookmark = {kind: "text"; row_id: string; ref: string; range: FocusSelection; root?: true; annotation?: true;
  resolveBefore?: (document: WritingDocument) => FocusSelection;
  resolve: ((document: WritingDocument) => FocusSelection) | null} | ({kind: "blocks"} & BlockRange) | null;
export type Placement = {row_id: string; ref: string; parent_id: string; parent_ref: string; after_id: string | null; before_id: string | null};
/** A mirror keeps its source occurrence and adds a second link at `after`; history marks a
 * delta `merged` when the destination pair already had a visible link, naming its former row. */
export type PlacementDelta = {before: Placement; after: Placement | null; mirror?: true; merged?: {former: string | null}};
export type RangeCommand = "indent" | "outdent" | "remove" | "move_up" | "move_down" | "place";
export type Destination = {parent_id: string; after_id: string | null; before_id: string | null; mirror: boolean};
export type RangePlan = {command: RangeCommand; changes: readonly PlacementDelta[]; selection_before: InputBookmark; selection_after: InputBookmark; destination?: Destination};
export type RangeReason = "unavailable" | "gap" | "scope" | "no_preceding" | "top_level" | "invalid_parent" | "shared_edge" | "collision" | "changed" | "capacity" | "retired" | "edge_first" | "edge_last";
export interface SelectionRow {
  row_id: string; ref: string | null; link_id: string | null; parent_id: string | null; parent_ref: string; scope_id: string;
  kind: "body" | "title" | "reference"; root: boolean; seed: boolean; selectable: boolean; eligible_parent: boolean; ready: boolean; gap: boolean;
}
export type RangeSnapshot = {rows: readonly SelectionRow[]};
type Refusal = {kind: "refusal"; reason: Exclude<RangeReason, "gap">} | {kind: "refusal"; reason: "gap"; gap_id: string; end: "first" | "last"};

export function rangeSelection(snapshot: RangeSnapshot, anchor_id: string, head_id: string): {kind: "selection"; selection: BlockRange} | Refusal {
  const anchor = snapshot.rows.find(row => row.row_id === anchor_id), head = snapshot.rows.find(row => row.row_id === head_id);
  if (!anchor?.selectable || !head?.selectable) return {kind: "refusal", reason: "unavailable"};
  if (anchor.scope_id !== head.scope_id) return {kind: "refusal", reason: "scope"};
  const order = snapshot.rows.filter(row => row.scope_id === anchor.scope_id), from = order.indexOf(anchor), to = order.indexOf(head);
  const rows = order.slice(Math.min(from, to), Math.max(from, to) + 1);
  const gap = rows.find(row => row.gap);
  if (gap) return {kind: "refusal", reason: "gap", gap_id: gap.row_id, end: "first"};
  return {kind: "selection", selection: {anchor_id, head_id, row_ids: rows.filter(row => row.selectable).map(row => row.row_id)}};
}

/** Topmost selected rows are the roots; descendants travel with their root's link.
 * Indent, outdent and remove keep the flat order of visible lines: an outdented
 * run adopts the siblings below it. A move passes one unselected sibling per run
 * and names only that neighbour as its anchor. A place lands every root after
 * the previous under `destination`. */
export function planRange(command: RangeCommand, snapshot: RangeSnapshot, selection: InputBookmark, destination?: Destination): {kind: "plan"; plan: RangePlan} | Refusal {
  const ids = selection?.kind === "blocks" ? selection.row_ids : selection ? [selection.row_id] : [];
  const rows = new Map(snapshot.rows.map(row => [row.row_id, row])), selected = new Set(ids);
  const members = ids.flatMap(id => {const row = rows.get(id); return row ? [row] : [];});
  if (!members.length || members.length !== ids.length || members.some(row => !row.selectable || !row.ready || row.ref === null || row.parent_id === null))
    return {kind: "refusal", reason: "unavailable"};
  if (members.some(row => row.scope_id !== members[0]!.scope_id)) return {kind: "refusal", reason: "scope"};
  const span = snapshot.rows.filter(row => row.scope_id === members[0]!.scope_id);
  const selectedAt = members.map(row => span.indexOf(row));
  const gap = span.slice(Math.min(...selectedAt), Math.max(...selectedAt) + 1).find(row => row.gap);
  if (gap) return {kind: "refusal", reason: "gap", gap_id: gap.row_id, end: "first"};
  const beneath = (row: SelectionRow, ancestors: ReadonlySet<string>) => {
    let parent = row.parent_id;
    while (parent !== null) {if (ancestors.has(parent)) return true; parent = rows.get(parent)?.parent_id ?? null;}
    return false;
  };
  const roots = snapshot.rows.filter(row => selected.has(row.row_id) && !beneath(row, selected));
  const placement = (row: SelectionRow): Placement => {
    const siblings = snapshot.rows.filter(peer => peer.parent_id === row.parent_id && peer.selectable), at = siblings.indexOf(row);
    return {row_id: row.row_id, ref: row.ref!, parent_id: row.parent_id!, parent_ref: row.parent_ref,
      after_id: siblings[at - 1]?.row_id ?? null, before_id: siblings[at + 1]?.row_id ?? null};
  };
  const changes: PlacementDelta[] = [];
  if (command === "remove") for (const row of roots) changes.push({before: placement(row), after: null});
  else {
    const rootIds = new Set(roots.map(row => row.row_id));
    const runs: SelectionRow[][] = [], outdentedAfter = new Map<string, string>();
    if (command === "place") runs.push(roots);
    else for (const row of roots) {
      const siblings = snapshot.rows.filter(peer => peer.parent_id === row.parent_id && (peer.selectable || peer.gap));
      const previous = siblings[siblings.indexOf(row) - 1], run = runs[runs.length - 1];
      if (run && previous === run[run.length - 1]) run.push(row); else runs.push([row]);
    }
    for (const run of runs) {
      const first = run[0]!, last = run[run.length - 1]!;
      const siblings = snapshot.rows.filter(row => row.parent_id === first.parent_id && (row.selectable || row.gap));
      const at = siblings.indexOf(first), preceding = siblings[at - 1], parent = rows.get(first.parent_id!);
      let target: SelectionRow, after_id: string | null, before_id: string | null;
      if (command === "indent") {
        if (preceding?.gap) return {kind: "refusal", reason: "gap", gap_id: preceding.row_id, end: "last"};
        if (!preceding || rootIds.has(preceding.row_id)) return {kind: "refusal", reason: "no_preceding"};
        if (!preceding.eligible_parent || !preceding.ready || preceding.ref === null) return {kind: "refusal", reason: "invalid_parent"};
        target = preceding; after_id = null; before_id = null;
      } else if (command === "outdent") {
        if (!parent?.parent_id || parent.root) return {kind: "refusal", reason: "top_level"};
        const grandparent = rows.get(parent.parent_id);
        if (!grandparent?.ref) return {kind: "refusal", reason: "unavailable"};
        const peers = snapshot.rows.filter(row => row.parent_id === parent.parent_id && (row.selectable || row.gap));
        const next = peers[peers.indexOf(parent) + 1];
        if (next?.gap) return {kind: "refusal", reason: "gap", gap_id: next.row_id, end: "first"};
        target = grandparent; after_id = outdentedAfter.get(parent.row_id) ?? parent.row_id; before_id = next?.row_id ?? null;
      } else if (command === "move_up" || command === "move_down") {
        if (!parent?.ref) return {kind: "refusal", reason: "unavailable"};
        const neighbour = command === "move_up" ? preceding : siblings[siblings.indexOf(last) + 1];
        if (!neighbour) return {kind: "refusal", reason: command === "move_up" ? "edge_first" : "edge_last"};
        if (neighbour.gap) return {kind: "refusal", reason: "gap", gap_id: neighbour.row_id, end: command === "move_up" ? "last" : "first"};
        target = parent; after_id = command === "move_up" ? null : neighbour.row_id; before_id = command === "move_up" ? neighbour.row_id : null;
      } else {
        if (!destination) return {kind: "refusal", reason: "unavailable"};
        const into = rows.get(destination.parent_id);
        if (!into?.ref || !(into.root || into.selectable && into.eligible_parent && into.ready)) return {kind: "refusal", reason: "invalid_parent"};
        for (const id of [destination.after_id, destination.before_id]) {
          if (id === null) continue;
          const anchor = rows.get(id);
          if (anchor?.gap) return {kind: "refusal", reason: "gap", gap_id: anchor.row_id, end: id === destination.before_id ? "first" : "last"};
          if (!anchor || rootIds.has(id) || beneath(anchor, rootIds)) return {kind: "refusal", reason: "invalid_parent"};
        }
        target = into; after_id = destination.after_id; before_id = destination.before_id;
      }
      for (const row of run) {
        if (target.ref === row.ref || target.row_id === row.row_id || beneath(target, new Set([row.row_id])))
          return {kind: "refusal", reason: "invalid_parent"};
        changes.push({before: placement(row), after: {row_id: row.row_id, ref: row.ref!, parent_id: target.row_id, parent_ref: target.ref!, after_id, before_id},
          ...(command === "place" && destination!.mirror ? {mirror: true as const} : {})});
        after_id = row.row_id;
      }
      if (command === "outdent") {
        // Flat order: the siblings below the run become the last root's children, after its own; a gap there hides siblings.
        const following = siblings.slice(siblings.indexOf(last) + 1).filter(row => !rootIds.has(row.row_id));
        const gap = following.find(row => row.gap);
        if (gap) return {kind: "refusal", reason: "gap", gap_id: gap.row_id, end: "first"};
        let adopted: string | null = null;
        for (const row of following) {
          if (last.ref === row.ref) return {kind: "refusal", reason: "invalid_parent"};
          changes.push({before: placement(row), after: {row_id: row.row_id, ref: row.ref!, parent_id: last.row_id, parent_ref: last.ref!, after_id: adopted, before_id: null}});
          adopted = row.row_id;
        }
        outdentedAfter.set(first.parent_id!, last.row_id);
      }
    }
  }
  const edges = new Map<string, PlacementDelta>(), pairs = new Map<string, string>();
  for (const change of changes) {
    const edge = rows.get(change.before.row_id)!.link_id;
    if (edge !== null && !change.mirror) {
      const other = edges.get(edge);
      if (other && (other.after !== null || change.after !== null) && (other.before.ref !== change.before.ref || other.before.parent_ref !== change.before.parent_ref || other.after?.parent_ref !== change.after?.parent_ref ||
        (other.after?.after_id ? rows.get(other.after.after_id)?.ref : null) !== (change.after?.after_id ? rows.get(change.after.after_id)?.ref : null) ||
        (other.after?.before_id ? rows.get(other.after.before_id)?.ref : null) !== (change.after?.before_id ? rows.get(change.after.before_id)?.ref : null)))
        return {kind: "refusal", reason: "shared_edge"};
      edges.set(edge, change);
    }
    if (change.after) {
      const pair = [change.after.ref, change.after.parent_ref].sort().join("\n"), other = pairs.get(pair);
      if (other !== undefined && (edge === null || other !== edge)) return {kind: "refusal", reason: "collision"};
      pairs.set(pair, edge ?? change.before.row_id);
    }
  }
  let selection_after = selection;
  if (command === "remove") {
    const removed = new Set(roots.map(row => row.row_id));
    const survives = (row: SelectionRow) => !removed.has(row.row_id) && !beneath(row, removed);
    const first = snapshot.rows.indexOf(roots[0]!), last = snapshot.rows.reduce((at, row, index) => row.root || survives(row) ? at : index, first);
    const following = snapshot.rows.slice(last + 1).find(row => row.scope_id === members[0]!.scope_id && row.selectable && survives(row));
    const previous = snapshot.rows.slice(0, first).reverse().find(row => row.scope_id === members[0]!.scope_id && row.selectable && survives(row));
    const fallback = snapshot.rows.find(row => row.scope_id === members[0]!.scope_id && row.seed && row.parent_id === row.scope_id && row.ready && survives(row))
      ?? snapshot.rows.find(row => row.scope_id === members[0]!.scope_id && row.root && row.ready);
    const target = following ?? previous ?? fallback;
    selection_after = target ? target.kind === "reference" ? {kind: "blocks", anchor_id: target.row_id, head_id: target.row_id, row_ids: [target.row_id]}
      : {kind: "text", row_id: target.row_id, ref: target.ref ?? target.parent_ref, range: target === following || target === fallback ? {anchor: 1, head: 1} : "end", resolve: null} : null;
  } else if (command !== "indent" && command !== "outdent" && selection?.kind === "blocks")
    selection_after = {kind: "blocks", anchor_id: roots[0]!.row_id, head_id: roots[roots.length - 1]!.row_id, row_ids: roots.map(row => row.row_id)};
  return {kind: "plan", plan: {command, changes, selection_before: selection, selection_after, ...(destination && command === "place" ? {destination} : {})}};
}

export function rangeReasonMessage(reason: RangeReason): string {
  switch (reason) {
    case "unavailable": return "select an available item";
    case "gap": return "that selection crosses writing that isn’t shown.";
    case "scope": return "select items in the same outline";
    case "no_preceding": return "no preceding item to nest under";
    case "top_level": return "already at the top level";
    case "invalid_parent": return "this item cannot be nested under that parent";
    case "shared_edge": return "two selected items share a link. arrange one.";
    case "collision": return "an item is already linked under that parent";
    case "changed": return "the outline changed; try again";
    case "capacity": return "close a branch or select fewer items";
    case "retired": return "this outline is no longer open";
    case "edge_first": return "already first under its parent";
    case "edge_last": return "already last under its parent";
  }
}

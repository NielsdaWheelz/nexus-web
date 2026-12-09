/** One coherent set of data-only branch proofs. Only the root session admits
 * writing; disclosed branches never open documents independently. */
import type {LinkState, QueryResult, QueryRow, ResourceProjection, OutlineWindowSlice} from "@nexus/authored/types";
import {classifyOutlineOccurrence, type OutlineBranch} from "@/lib/resources/outlineProjection";

export interface OutlineWindow {
  readonly ref: string;
  readonly branch: OutlineBranch;
  data: Pick<QueryResult<"outline_windows">, "store_revision" | "command_seq" | "scope_available"> & Pick<OutlineWindowSlice, "total" | "start_rank" | "next_cursor" | "previous_cursor"> & {hasRawRows: boolean};
  rows: QueryRow[];
  physicalEdges: readonly LinkState[];
  beforeEdge: LinkState | null;
  afterEdge: LinkState | null;
  tailEdge: LinkState | null;
  childAvailability: ReadonlyMap<string, boolean | null>;
  soleMembership: ReadonlyMap<string, boolean>;
  rootResource: ResourceProjection | null;
  editableRefs: ReadonlySet<string>;
  oversizedRefs: ReadonlySet<string>;
}
/** Decode the same bounded proof for a reactive read and an explicit destination admission. */
export function projectOutlineWindow(result: QueryResult<"outline_windows">, ref: string, branch: OutlineBranch, index: number): OutlineWindow {
  // justify-service-invariant-check: the closed query owns slice completeness and raw-row alignment.
  const slice = result.outline_windows?.[index];
  if (!slice) throw new Error("outline window slice is missing");
  const {proof, total, start_rank, next_cursor, previous_cursor} = slice;
  if (slice.children.length !== slice.rows.length || slice.sole_membership.length !== slice.rows.length) throw new Error("outline membership result length mismatch");
  const rows: QueryRow[] = [];
  const childAvailability = new Map<string, boolean | null>();
  const soleMembership = new Map<string, boolean>();
  const editableRefs = new Set<string>();
  const oversizedRefs = new Set(proof.oversized_refs);
  for (const [index, row] of slice.rows.entries()) {
    if (row.link === null) throw new Error("outline row is missing its link");
    const kind = classifyOutlineOccurrence({branch, targetRef: row.resource.ref, edgeId: row.link.link_id}).kind;
    if (kind === "omit") continue;
    rows.push(row);
    childAvailability.set(row.link.link_id, slice.children[index]!);
    soleMembership.set(row.link.link_id, slice.sole_membership[index]!);
    if (kind === "resource" && (row.resource.kind === "note" || row.resource.kind === "page") && !oversizedRefs.has(row.resource.ref))
      editableRefs.add(row.resource.ref);
  }
  if (start_rank === null ? rows.length !== 0 : rows.length === 0 || start_rank + rows.length > total)
    throw new Error("outline slice ranks disagree with admitted rows");
  const data = {store_revision: result.store_revision, command_seq: result.command_seq, scope_available: result.scope_available, total, start_rank,
    next_cursor, previous_cursor, hasRawRows: slice.rows.length > 0};
  return {ref, branch, data, rows, physicalEdges: slice.rows.map(row => row.link!), beforeEdge: proof.before, afterEdge: proof.after, tailEdge: proof.tail,
    childAvailability, soleMembership, rootResource: proof.root, editableRefs, oversizedRefs};
}

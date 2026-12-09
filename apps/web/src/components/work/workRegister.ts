"use client";

import {useLayoutEffect, useMemo, useRef} from "react";
import type {WorkIndexItem, WorkPlacement, WorkRegisterResult, WorkRegisterSource} from "@nexus/authored/types";
import {useAuthoredAccountId} from "@/lib/authored/provider";
import type {RankedIndex} from "@/lib/collections/measuredIndexWindow";
import {useCapturedOrder, type CapturedOrder} from "@/lib/notes/capturedIndex";
import {useAuthoredQuery} from "@/lib/notes/hooks";
import {useRankedAuthoredWindow} from "@/lib/notes/rankedAuthoredWindow";
import {usePaneScrollMotion, type ReturnOrder} from "@/lib/workspace/paneReturnMemento";

type Placement = Extract<WorkRegisterResult, {kind: "placements"}>["items"][number];
type WorkRanks = Omit<RankedIndex, "heads" | "returnOrder"> & {
  returnOrder?: ReturnOrder & Pick<CapturedOrder<WorkIndexItem>, "find">;
};

const EMPTY_SOURCE = {kind:"work_habits", local_date:"0001-01-01"} as const;

export function useWorkRegister(source: WorkRegisterSource | null, presented = true) {
  const account = useAuthoredAccountId();
  const read = useAuthoredQuery(source === null ? null : {...source, at: {kind: "describe"}, expected_revision: null});
  const published = presented ? read.data : null;
  const answer = published?.work_index;
  const description = answer?.kind === "description" ? answer : null;
  const revision = published?.store_revision ?? null;
  const count = description?.total ?? 0;
  const sparse = description !== null && count > description.items.length;
  const motion = usePaneScrollMotion();
  const demand = source ?? EMPTY_SOURCE;
  const order = useCapturedOrder(demand, sparse ? revision : null);
  const returnOrder = useMemo(() => order.data === null ? undefined : {...order.data, prefix: [], scopedRevision: true as const},
    [order.data]);
  const window = useRankedAuthoredWindow(demand, revision, description);
  const items = useMemo(() => sparse ? window.items : new Map(description?.items.map((item, rank) => [rank, item])),
    [description, sparse, window.items]);
  const rows = useMemo(() => new Map([...items.values()].map(row => [row.ref, row])), [items]);
  const ranks = useMemo(() => new Map([...items].map(([rank, row]) => [row.ref, rank])), [items]);
  const ranked: WorkRanks | undefined = !sparse ? undefined : {
    count, revision: revision ?? "", failed: window.error !== null,
    idAt: rank => items.get(rank)?.ref,
    rankOf: ref => ranks.get(ref) ?? window.positions?.get(ref),
    request: (ranks, refs) => {if (motion === "still") window.request(ranks, refs);},
    returnOrder,
  };
  const next = revision === null || sparse && order.data === null ? null : {account, source, revision, count, ranked};
  const prior = useRef<typeof next>(null);
  const presentation = next ?? (presented && prior.current?.account === account && prior.current.source === source ? prior.current : null);
  useLayoutEffect(() => {if (!presented || next !== null) prior.current = next;});
  return {read, description, revision, sparse, rows, presentation,
    error: order.error ?? window.error, retry: order.error === null ? window.retry : order.retry};
}

/** Local dwell, undo and focused editors are the only rows that can amend the
 * register. Their positions name gaps in one canonical revision. */
export function useWorkOrder(base: WorkRanks | undefined, placements: readonly Placement[] | null,
  retained: ReadonlyMap<string, WorkIndexItem>, expired: ReadonlySet<string>) {
  const overlay = useMemo(() => {
    if (placements === null || placements.length === 0) return null;
    const members = placements.filter(p => p.present);
    const placed = new Map(members.map(p => [p.ref, p.rank]));
    const placedAt = new Map(members.map(p => [p.rank, p.ref]));
    const added = new Map(placements.filter(p => !p.present && !expired.has(p.ref)).map(p => [p.ref, p.rank]));
    const removed = new Set(placements.filter(p => p.present && expired.has(p.ref)).map(p => p.ref));
    const edits = placements.filter(p => added.has(p.ref) || removed.has(p.ref)).sort((a, b) =>
      a.rank - b.rank || Number(a.present) - Number(b.present) || compareWork(retained.get(a.ref)!, retained.get(b.ref)!));
    let shift = 0;
    const events = edits.map(edit => {
      const displayed = edit.rank + shift;
      shift += edit.present ? -1 : 1;
      if (!edit.present) added.set(edit.ref, displayed);
      return {...edit, displayed};
    });
    function slotAt(rank: number) {
      let original = rank;
      for (const event of events) {
        if (event.displayed > rank) break;
        if (!event.present && event.displayed === rank) return {added: event.ref, original: event.rank} as const;
        original += event.present ? 1 : -1;
      }
      return {original} as const;
    }
    function displayedAt(rank: number) {
      return rank + events.reduce((shift, event) => shift +
        (event.rank < rank || event.rank === rank && !event.present ? event.present ? -1 : 1 : 0), 0);
    }
    return {placed, placedAt, added, removed, events, shift, slotAt, displayedAt};
  }, [placements, retained, expired]);
  const order = base?.returnOrder;
  const returnOrder = useMemo(() => {
    if (order === undefined || overlay === null || overlay.events.length === 0) return order;
    const resolve = async (anchor: Parameters<typeof order.find>[0], revision: string, present: (id: string) => boolean) => {
      const displayed = "rank" in anchor ? anchor.rank : anchor.ref === null ? undefined : overlay.added.get(anchor.ref);
      const proof = await order.find(displayed === undefined ? anchor : {rank: overlay.slotAt(displayed).original}, revision);
      if (proof === undefined) return undefined;
      const from = displayed ?? (proof.from_rank === null ? null : overlay.displayedAt(proof.from_rank));
      if (from === null) return null;
      const occurrence = proof.occurrence;
      const canonical = occurrence === null ? null : {ref: occurrence.ref, rank: overlay.displayedAt(occurrence.rank)};
      const live = overlay.events.filter(event => !event.present && present(event.ref));
      const next = live.find(event => event.displayed >= from);
      if (next !== undefined && (canonical === null || canonical.rank < from || next.displayed < canonical.rank)) return next.ref;
      if (canonical !== null && canonical.rank >= from) return canonical.ref;
      const previous = live.findLast(event => event.displayed < from);
      return previous !== undefined && (canonical === null || previous.displayed > canonical.rank) ? previous.ref : canonical?.ref ?? null;
    };
    return {...order,
      land: (rank, revision, present) => resolve({rank}, revision, present),
      successor: (ref, revision, present) => resolve({ref}, revision, present),
    } satisfies typeof order;
  }, [order, overlay]);
  if (base === undefined || overlay === null) return base;
  const {placed, placedAt, added, removed, events, shift, slotAt, displayedAt} = overlay;
  return {
    ...base, count: base.count + shift,
    revision: events.length === 0 ? base.revision : JSON.stringify([base.revision, events.map(({ref, present}) => [ref, present])]),
    idAt(rank: number) {
      const slot = slotAt(rank);
      return "added" in slot ? slot.added : base.idAt(slot.original) ?? placedAt.get(slot.original);
    },
    rankOf(ref: string) {
      if (removed.has(ref)) return null;
      if (added.has(ref)) return added.get(ref)!;
      const rank = placed.get(ref) ?? base.rankOf(ref);
      if (rank == null) return rank;
      return displayedAt(rank);
    },
    request(ranks: readonly number[], refs: readonly string[]) {
      base.request(ranks.flatMap(rank => {
        const slot = slotAt(rank);
        return "added" in slot ? [] : [slot.original];
      }), refs.filter(ref => !added.has(ref) && !removed.has(ref)));
    },
    returnOrder,
  };
}

export function workPlacement({ref, work}: WorkIndexItem): WorkPlacement {
  return {ref, doing: work.lifecycle?.state === "doing_now" ? 0 : 1, due: work.due_date ?? "9999-12-31", captured: work.captured};
}

export function compareWork(left: WorkIndexItem, right: WorkIndexItem) {
  const a = workPlacement(left), b = workPlacement(right);
  return a.doing - b.doing || compare(a.due, b.due) || compareCapturedWork(left, right);
}

export function compareCapturedWork(left: WorkIndexItem, right: WorkIndexItem) {
  const a = left.work.captured, b = right.work.captured;
  return compare(BigInt(a.lamport), BigInt(b.lamport)) || compare(a.replica_id, b.replica_id) || compare(left.ref, right.ref);
}

function compare<T extends bigint | string>(left: T, right: T) {return left < right ? -1 : left > right ? 1 : 0;}

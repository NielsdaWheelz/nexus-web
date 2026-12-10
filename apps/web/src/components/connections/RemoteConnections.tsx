"use client";

import { useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import {useVariableIndex} from "@/lib/collections/variableIndex";
import { Fact, Failed } from "@/components/feedback/Fact";
import ResourceOutlineList, { ResourceBranch } from "@/components/resources/ResourceOutlineList";
import ResourceOutlineRow from "@/components/resources/ResourceOutlineRow";
import { usePaneFreeServerValue } from "@/lib/api/serverState";
import { useChangeStamp } from "@/lib/api/changes";
import { FactRemovalsContext, useFactRemovals } from "@/lib/resourceGraph/useFactRemovals";
import { queryConnections, resolveConnections } from "@/lib/resourceGraph/links";
import { OpenOutlineScopes, ParentOutlineScope, remoteConnectionScope } from "@/lib/resourceGraph/openOutlineScopes";
import { PaneRefreshAnchor, usePaneScrollMotion } from "@/lib/workspace/paneReturnMemento";
import styles from "./ConnectionsSurface.module.css";

export function useRemoteConnections(ownerRef: string, refresh = "", enabled = true) {
  const stamp = useChangeStamp("Metadata", "Entries", "Libraries", "Feeds", "PodcastEpisodes");
  const load = useCallback((signal: AbortSignal) => queryConnections({...remoteConnectionScope(ownerRef), match_text: null}, signal), [ownerRef]);
  return usePaneFreeServerValue({key: enabled ? `connections:remote:${ownerRef}` : null, stale: `${refresh}:${stamp}`, load});
}

export default function RemoteConnections({ ownerRef, occurrencePrefix, list, onChanged, label }: {
  ownerRef: string;
  label?: string;
  occurrencePrefix: string;
  list: ReturnType<typeof useRemoteConnections>;
  onChanged: () => void;
}) {
  const branch = useContext(ResourceBranch);
  const search = useContext(OpenOutlineScopes);
  const filtering = Boolean(search?.filter);
  const match = filtering ? search?.results?.get(occurrencePrefix) : null;
  const removals = useFactRemovals(occurrencePrefix);
  const filtered = useMemo(() => match?.kind === "ready" ? [...match.ids] : null, [match]);
  const order = filtering ? filtered : list.status === "ready" ? list.data.edge_ids : null;
  const ids = useMemo(() => order?.filter(id => !branch.traversedEdgeIds.has(id)) ?? [], [order, branch]);
  const element = useRef<HTMLUListElement | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const pins = useMemo(() => new Set(pinned === null ? [] : [pinned]), [pinned]);
  const scope = `remote:${occurrencePrefix}`;
  const index = useVariableIndex({scope, ids, list: element, estimate: 80, pinned: pins, windowed: true});
  const current = useMemo(() => new Set(ids), [ids]);
  const motion = usePaneScrollMotion();
  const admitted = useRef({ids: [] as string[], generation: ""});
  let demand = admitted.current;
  if (motion === "still" && index.viewport !== null) {
    const generation = list.status === "ready" ? String(list.generation) : "";
    const slots = index.slots.filter(slot => current.has(slot.id)).map(slot => slot.id);
    if (slots.length === 0 || generation !== demand.generation || slots.some(id => !demand.ids.includes(id))) {
      // A collapsed outline head is at least 24px. Include the rows a landing
      // can expose when its estimates shrink, plus the measured window's overscan.
      const capacity = Math.min(100, Math.ceil(index.viewport.height / 24) + 8);
      const first = Math.max(0, Math.min(index.viewport.first - 4, ids.length - capacity));
      demand = {ids: slots.length === 0 ? [] : [...new Set([...slots, ...ids.slice(first, first + capacity)])].slice(0, 100), generation};
    }
  }
  useLayoutEffect(() => {admitted.current = demand;});
  const key = JSON.stringify([ownerRef, demand.ids]);
  const load = (signal: AbortSignal) => resolveConnections({...remoteConnectionScope(ownerRef), edge_ids: demand.ids}, signal);
  const details = usePaneFreeServerValue({key: demand.ids.length ? key : null, stale: demand.generation, load});
  const items = useMemo(() => new Map(details.status === "ready" ? details.data.items.map(row => [row.edge_id, row]) : []), [details]);
  const refetched = useRef<string | null>(null);
  if (refetched.current !== null && refetched.current !== key) refetched.current = null;
  useLayoutEffect(() => {
    if (motion !== "still" || details.status !== "ready" || !details.fresh || items.size === demand.ids.length || refetched.current === key) return;
    refetched.current = key;
    if (filtering) search?.retry(occurrencePrefix);
    else void list.refetch().catch(() => undefined);
  }, [motion, details, items.size, demand.ids.length, key, list, filtering, search, occurrencePrefix]);
  return <FactRemovalsContext value={removals}><ParentOutlineScope value={occurrencePrefix}>
    {match?.kind === "failed" ? <Fact line={{fact: `couldn’t search links in ${label ?? "this item"}.`}}
      verbs={[{label: "retry", commandKey: "RetryOutlineLinks", run: () => search?.retry(occurrencePrefix)}]}/> : null}
    {!filtering && list.status === "failed" ? <Failed error={list.error} noun="other connections" retry={{run: list.refetch, busy: list.retrying}}/> : null}
    {index.count > 0 ? <section aria-label="other connections">
      <h3 className={styles.subtitle}>other connections</h3>
      {details.status === "failed" ? <Failed error={details.error} noun="visible connections"
        retry={{run: details.refetch, busy: details.retrying}}/> : null}
      <PaneRefreshAnchor identity={occurrencePrefix} value={order} ready>
        <ResourceOutlineList scope={scope} ariaLabel="other connections" ancestorRef={ownerRef}
          listProps={{ref: element, style: {height: index.height}, onBlur: event => {
            if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setPinned(null);
          }}}>
          {index.slots.map(({id, rank, top, size}) => {
            const connection = current.has(id) ? items.get(id) : undefined;
            const style = {position: "absolute", insetInline: 0, top, blockSize: size, overflow: size === undefined ? undefined : "clip"} as const;
            return connection === undefined ? <li key={id} aria-hidden="true" role="presentation" style={style}
              data-collection-row-id={id}/>
              : <ResourceOutlineRow key={id} item={connection.other} rowRef={index.measure}
                occurrenceKey={`${occurrencePrefix}/${id}`} connection={connection}
                rootProps={{style, "data-index": rank, "aria-posinset": rank + 1, "aria-setsize": index.count,
                  "data-collection-row-id": id, onFocus: () => setPinned(id)}}
                incoming={{kind: "edge", edge_id: id, origin: connection.origin, mutation: connection.mutation, creation: connection.creation}}
                historical={connection.origin === "citation" && connection.ordinal !== null} onChanged={onChanged}
                revalidate={() => details.revalidate({passive: true})}/>;
          })}
        </ResourceOutlineList>
      </PaneRefreshAnchor>
    </section> : null}
    {removals.holds}
  </ParentOutlineScope></FactRemovalsContext>;
}

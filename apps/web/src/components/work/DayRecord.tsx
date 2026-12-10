"use client";

import {useContext, useMemo, useRef, useState, type ComponentPropsWithRef, type CSSProperties} from "react";
import type {WorkIndexItem} from "@nexus/authored/types";
import AuthoredReadFailure from "@/components/notes/AuthoredReadFailure";
import WorkCheckbox from "@/components/notes/WorkCheckbox";
import {IndexRowWindow} from "@/lib/collections/indexRowWindow";
import {useVariableIndex} from "@/lib/collections/variableIndex";
import {formatDay} from "@/lib/localDate";
import {useAccountToday} from "@/lib/notes/accountDay";
import {useWorkLabel} from "@/lib/notes/hooks";
import type {OutlineHistory} from "@/lib/notes/structure";
import {WorkHistoryContext} from "@/lib/notes/work";
import {routeFor} from "@/lib/resources/localResource";
import {useActionFocusRecovery} from "@/lib/ui/useActionFocusRecovery";
import {PaneRefreshAnchor, usePaneIndexRevision} from "@/lib/workspace/paneReturnMemento";
import type {useWorkRegister} from "./workRegister";
import {WorkRowMenu} from "./WorkRowMenu";
import styles from "./dayRecord.module.css";

type Register = ReturnType<typeof useWorkRegister>;

export default function DayRecord({date, work}:{date:string; work:Register}) {
  const history = useContext(WorkHistoryContext);
  const presentation = work.presentation;
  const scope = `record:${date}`;
  usePaneIndexRevision(scope, presentation?.revision ?? null,
    presentation !== null || work.error !== null || work.read.error !== null);
  if (!history || (presentation?.count ?? 0) === 0) return null;
  return <RecordRows date={date} work={work} history={history} scope={scope}/>;
}

function RecordRows({date, work, history, scope}: {date:string; work:Register; history:OutlineHistory; scope:string}) {
  const today = useAccountToday();
  const list = useRef<HTMLUListElement>(null);
  const article = useRef<HTMLElement | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const pins = useMemo(() => new Set(focused === null ? [] : [focused]), [focused]);
  const ids = useMemo(() => [...work.rows.keys()], [work.rows]);
  const ranked = work.presentation?.ranked;
  const index = useVariableIndex({scope, list, ids, ranked, windowed:ranked !== undefined, estimate:32, pinned:pins});
  const {demand} = index;
  const rowWindow = useMemo(() => ({interact: () => {}, pin: demand}), [demand]);
  useActionFocusRecovery(list, () => article.current);
  const layout = useMemo(() => ({read:work.read.data, windowed:index.windowed}), [work.read.data, index.windowed]);
  return <PaneRefreshAnchor identity={scope} value={layout} ready={work.revision !== null}>
    <ul ref={element => {list.current = element; if (element) article.current = element.closest("article");}}
      className={styles.record} data-pane-return-scope={scope} aria-label={`record on ${formatDay(date,today).toLowerCase()}`}
      data-windowed={index.windowed || undefined} style={index.windowed ? {height:index.height} : undefined}
      onBlur={event => {if (!event.currentTarget.contains(event.relatedTarget)) setFocused(null);}}>
      {index.slots.map(({id, rank, top, size}) => {
        const row = work.rows.get(id);
        if (row === undefined) return null;
        const style:CSSProperties | undefined = top === undefined ? undefined :
          {position:"absolute", insetInline:0, top, blockSize:size, overflow:size === undefined ? undefined : "clip"};
        return <IndexRowWindow key={id} window={rowWindow} id={id}>
          <RecordItem row={row} date={date} today={today} history={history} recover={() => article.current}
            rowProps={{ref:index.measure, "aria-posinset":index.windowed ? rank + 1 : undefined,
              "aria-setsize":index.windowed ? index.count : undefined, onFocus:() => setFocused(id), style}}
            rank={rank}/>
        </IndexRowWindow>;
      })}
    </ul>
  </PaneRefreshAnchor>;
}

function RecordItem({row, date, today, history, recover, rowProps, rank}: {
  row:WorkIndexItem; date:string; today:string | null; history:OutlineHistory; recover():HTMLElement | null;
  rowProps:ComponentPropsWithRef<"li">; rank:number;
}) {
  const {label, read} = useWorkLabel(row);
  const habit = row.work.designation.kind === "habit";
  const href = habit ? undefined : routeFor(row.ref) ?? undefined;
  const displayed = {...row, label};
  const staticRow = href === undefined && !row.work.designation.enabled;
  return <WorkRowMenu resource={displayed} history={history} href={href} recover={recover}>
    {(rowMenu, signMenu) => <li {...rowMenu} {...rowProps} data-index={rank} data-collection-row-id={row.ref}
      data-habit={habit || undefined} className={styles.row} tabIndex={staticRow ? 0 : undefined}
      aria-haspopup={staticRow ? signMenu["aria-haspopup"] : undefined}>
      <span className={styles.sign}><WorkCheckbox resource={displayed} today={today} date={date} history={history} menu={signMenu}/></span>
      {href === undefined ? <span>{label}</span> : <a href={href} data-row-focusable="true" aria-haspopup={signMenu["aria-haspopup"]}>{label}</a>}
      <AuthoredReadFailure {...read} noun="this note name"/>
    </li>}
  </WorkRowMenu>;
}

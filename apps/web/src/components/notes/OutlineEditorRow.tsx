"use client";

/** React owns native controls and passive reference bodies in stable node-view
 * slots. Editable prose remains ProseMirror's contentDOM. */
import HighlightAnnotation from "./HighlightAnnotation";
import {createPortal} from "react-dom";
import {useRef, type HTMLAttributes, type ReactNode, type MouseEvent as ReactMouseEvent} from "react";
import type {ResourceProjection} from "@nexus/authored/types";
import {useThingMenu} from "@/components/menus/useThingMenu";
import OverflowMenuButton from "@/components/ui/OverflowMenuButton";
import {ItemPassage, lemma} from "@/components/resources/Passage";
import ResourceMetadata from "@/components/resources/ResourceMetadata";
import {Fact, Failed} from "@/components/feedback/Fact";
import {authoredItem} from "@/lib/notes/presentation";
import {mediaBibliographyMetadata} from "@/lib/resources/metadata";
import {useMediaSummaryIds} from "@/lib/media/MediaSummaryProvider";
import {useRemoteAdmission} from "@/lib/native/admissionHooks";
import {useCatalogState} from "@/lib/catalog/provider";
import {catalogMedia} from "@/lib/catalog/selectors";
import {catalogLine} from "@/lib/catalog/copy";
import {useActionFocusRecovery} from "@/lib/ui/useActionFocusRecovery";
import * as Icon from "@/lib/ui/icons";
import type {BranchRead, OutlineAnnotationCapability} from "@/lib/notes/outlineController";
import type {OutlineTarget} from "@/lib/resources/outlineProjection";
import AuthoredReadFailure from "./AuthoredReadFailure";
import {resolveResourceItem, type ResourceItem} from "@/lib/resources/items";
import {usePaneFreeServerValue} from "@/lib/api/serverState";
import {useChangeStamp} from "@/lib/api/changes";
import {directLinkSource} from "@/lib/resourceGraph/links";
import {useAuthoredThing} from "@/lib/menus/useAuthoredThing";
import {quoted} from "@/lib/menus/catalog";
import type {Point} from "@/lib/menus/machine";
import type {HereRow} from "@/lib/menus/subject";
import {ResourceTypeIcon} from "@/components/resources/ResourceType";
import {usePaneRuntime} from "@/lib/panes/paneRuntime";
import {activateTargetLink} from "@/lib/panes/targetLinkActivation";
import {workspaceTargetActivationIntent} from "@/lib/ui/targetActivation";
import {parseResourceRef} from "@/lib/resourceGraph/resourceRef";
import {resourceType, resourceTypeName} from "@/lib/resources/type";
import {findPaneLandmarkFocusTarget} from "@/lib/workspace/paneDom";
import styles from "./OutlineEditorRow.module.css";
import factualStyles from "@/components/resources/ResourceContent.module.css";
import type {OutlineHistory} from "@/lib/notes/structure";
import {useAccountToday} from "@/lib/notes/accountDay";
import {formatDay} from "@/lib/localDate";
import {useResolvedRefs} from "@/lib/notes/hooks";
import {useOpenHabitHistory, useWorkCheck, workChecked} from "@/lib/notes/work";
import HabitWeek from "@/components/work/HabitWeek";
import WorkTail from "@/components/work/WorkTail";
import {useTouchCapable} from "@/lib/renderEnvironment/provider";
import {useOutlineDragContact} from "./OutlineDrag";

/** What a row's sign is. Written on the bullet as `data-marker`; the css reads it, never the drawing. */
type Marker = "terminal" | "todo" | "habit" | "card" | "note" | "page" | "day" | "highlight" | "passage" | "other";

/** A task's or a live habit's sign is its row's bullet. A plain click or Space checks it; a modified click is the
 * selection's; Enter opens the item, as its bullet's link did; a press and drag lifts the row, so no press is cancelled.
 * It names a check, not a menu: the menu still opens by context menu and Shift+F10. */
function WorkSign({resource, today, date, history, context, anchorRef, className, marker, href, label, extended}: {
  resource: ResourceProjection; today: string | null; date: string | null; history: OutlineHistory; context: HTMLAttributes<HTMLElement>;
  anchorRef(node: HTMLElement | null): void; className: string; marker: Marker; href: string | null; label: string;
  extended(event: ReactMouseEvent): boolean;
}) {
  const runtime = usePaneRuntime();
  const check = useWorkCheck({ref: resource.ref, work: resource.work, label}, today, history, date);
  if (check === null) return null;
  return <button {...context} ref={anchorRef} type="button" role="checkbox" aria-checked={workChecked(check.sign)} aria-disabled={check.disabled || check.busy || undefined}
    aria-busy={check.busy} aria-label={check.label} className={className} tabIndex={0} data-outline-bullet="true" data-row-focusable="true" data-marker={marker}
    data-work-state={check.sign.kind === "todo" ? check.sign.state : undefined}
    onClick={event => {if (!extended(event) && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey) void check.toggle();}}
    onKeyDown={event => {
      context.onKeyDown?.(event);
      if (event.defaultPrevented) return;
      // read before the check cancels Enter: a cancelled key is no one's to open.
      const activation = workspaceTargetActivationIntent(event, "activate");
      check.onKeyDown(event);
      if (activation.kind === "Open" && href !== null)
        runtime?.activateTarget({target: {href, labelHint: label}, disposition: {kind: activation.intent === "new_pane" ? "Fork" : "Follow"}});
    }}><Icon.Work sign={check.sign} className={styles.glyph}/></button>;
}

/** Accepted live identities remain; cold offline references read the saved catalog. */
function EpisodeBibliography({mediaId, returnFocus}: {mediaId: string; returnFocus: () => HTMLElement | null}) {
  const live = useRemoteAdmission() === "Ready";
  const catalog = useCatalogState();
  const summaries = useMediaSummaryIds([mediaId]);
  const observed = summaries.resolve(mediaId);
  const showingLive = live || !summaries.pending(mediaId);
  const summary = showingLive ? observed : catalog.data === null ? null : catalogMedia(catalog.data, mediaId);
  const error = showingLive ? summaries.error : catalog.error;
  const line = error === null ? null : catalogLine(error);
  const names = useRef<HTMLSpanElement>(null);
  useActionFocusRecovery(names, returnFocus);
  return <>
    <span ref={names} className={factualStyles.bibliography}>
      {summary?.media_kind === "podcast_episode" ? <><span aria-hidden="true"> · </span>
        <ResourceMetadata parts={mediaBibliographyMetadata(summary)} linkSource/></> : null}
    </span>
    {error === null ? null : line !== null ? <Fact line={line}/> : <Failed error={error} noun="source metadata"
      retry={{run: showingLive ? summaries.retry : catalog.refresh, busy: showingLive ? summaries.retrying : catalog.loading}}/>}
  </>;
}

export interface OutlineRowChrome {
  row_id: string;
  ref: string | null;
  resource: ResourceProjection | null;
  kind: "note" | "title" | "reference";
  label: string;
  href: string | null;
  parentRef: string;
  parentLabel: string;
  childrenAvailable: boolean;
  touchDisclose: boolean;
  read: BranchRead;
  open: boolean;
  returnLine: {kind: "absent"} | {kind: "return"; label: string; target: OutlineTarget};
  terminal: boolean;
  oversized: boolean;
  /** visible links on the row's resource; 1 when unknown. */
  mirrors: number;
  /** the day the row stands under: its nearest dated ancestor page; null under none. */
  day: string | null;
  workOwners(owners: readonly string[]): void;
  annotation: OutlineAnnotationCapability | null;
  toggle(force?: boolean): void;
  select(): void;
  /** extends the standing item selection to this row; null while nothing is selected. */
  extend: (() => void) | null;
  answerToParent: (() => Promise<void>) | null;
  unlink(): void;
  reveal(target?: OutlineTarget): void;
}
/** `openMenu` is the bullet menu's opener while the bullet is mounted; a touch hold released in place calls it. */
export interface OutlineRowMount {row_id: string; dom: HTMLElement; leading: HTMLElement; disclose: HTMLElement; trailing: HTMLElement; content: HTMLElement; presentation: HTMLElement; annotation: HTMLElement; openMenu: ((opener: HTMLElement, point: Point) => void) | null}

function OutlineMenu({mount, row, history, today, day, checked, marker, glyph, identity, excerpt, sourceMissing}: {
  mount: OutlineRowMount; row: OutlineRowChrome; history: OutlineHistory; today: string | null; day: string | null;
  checked: boolean; marker: Marker; glyph: ReactNode; identity: string; excerpt: ResourceProjection["excerpt"]; sourceMissing: boolean;
}) {
  const runtime = usePaneRuntime();
  const authored = useAuthoredThing(row.resource, history);
  const dragOwns = useOutlineDragContact();
  const {href, label} = row;
  const lang = excerpt?.kind === "content" ? excerpt.body.lang ?? undefined : undefined;
  const head = excerpt ? lemma(label, lang, 6, 2).head : null;
  const target = href !== null ? {href, labelHint: label} : null;
  const {thing, more, releaseHold} = useThingMenu(() => {
    const here: HereRow[] = [];
    const sign = checked || row.terminal;
    if (target && sign && runtime) {
      const open = (kind: "Follow" | "Fork") => {runtime.activateTarget({target, disposition: {kind}});};
      here.push({kind: "Available", verb: "Open", run: () => open("Follow")},
        {kind: "Available", verb: "OpenBeside", run: () => open("Fork")});
    }
    if (row.answerToParent) here.push({kind: "Available", verb: "AnswerToParent", run: row.answerToParent});
    here.push({kind: "Available", verb: "SelectItem", run: row.select});
    if (row.childrenAvailable) here.push({kind: "Available", verb: row.open ? "Collapse" : "Expand", run: () => row.toggle(!row.open)});
    if (row.ref !== null) here.push(row.parentRef.startsWith("page:") ? {kind: "Available", verb: "RemoveFromPage", run: row.unlink}
      : {kind: "Available", verb: "UnlinkFrom", word: `unlink from ${quoted(row.parentLabel)}`, run: row.unlink});
    return {head: {title: label}, thing: authored.thing(), here, revalidate: authored.revalidate,
      open: !sign && target && runtime ? {originPaneId: runtime.paneId, target} : null,
      link: row.resource?.visible && !sourceMissing ? directLinkSource(row.resource.ref, label) : null};
  }, {returnFocus: () => mount.leading.querySelector<HTMLElement>("[data-outline-bullet]") ?? findPaneLandmarkFocusTarget(runtime?.paneId)});
  const context: HTMLAttributes<HTMLElement> = {
    ...thing, "aria-haspopup": more["aria-haspopup"],
    onPointerDown(event) {
      if (dragOwns(event.nativeEvent)) return;
      thing.onPointerDown?.(event);
    },
  };
  const anchorRef = (node: HTMLElement | null) => {
    mount.openMenu = node === null ? null : (opener, point) => {if (opener === node) releaseHold(opener, point);};
  };
  const bullet = `${styles.control} ${styles.bullet}`;
  const extended = (event: ReactMouseEvent) => {
    if (!row.extend || !(event.nativeEvent instanceof PointerEvent) || event.nativeEvent.pointerType !== "touch") return false;
    event.preventDefault(); row.extend(); return true;
  };
  const activate = (event: Parameters<typeof activateTargetLink>[0]["event"]) => {
    if (target !== null) activateTargetLink({event, runtime, target});
  };
  return <>{createPortal(<span onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}
    onPointerDown={event => event.stopPropagation()} onPointerMove={event => event.stopPropagation()}
    onPointerUp={event => event.stopPropagation()} onPointerCancel={event => event.stopPropagation()}
    onContextMenu={event => event.stopPropagation()}>
    {row.terminal ? <button {...context} ref={anchorRef} type="button" className={bullet} tabIndex={0} data-outline-bullet="true" data-row-focusable="true" data-marker={marker}
      aria-label={`show earlier occurrence of ${label}`} onClick={event => {if (!extended(event)) row.reveal();}}>{glyph}</button>
    : checked && row.resource ? <WorkSign resource={row.resource} today={today} date={day} history={history} context={context} anchorRef={anchorRef}
      className={bullet} marker={marker} href={href} label={label} extended={extended}/>
    : href ? <a {...context} ref={anchorRef} className={bullet} href={href} tabIndex={0} data-outline-bullet="true" data-row-focusable="true" data-marker={marker}
      aria-label={head ?? `open ${identity}: ${label}`} lang={lang} data-workspace-rich-target="true"
      onClick={event => {if (!extended(event)) activate(event);}}
      onKeyDown={event => {context.onKeyDown?.(event); if (!event.defaultPrevented) activate(event);}}>{glyph}</a>
    : <button {...context} ref={anchorRef} type="button" className={bullet} tabIndex={0} data-outline-bullet="true" data-marker={marker}
      data-row-focusable="true" aria-label={`actions for ${identity}: ${head ?? label}`} lang={lang} onClick={extended}>{glyph}</button>}
  </span>, mount.leading)}{createPortal(<OverflowMenuButton {...more} className={styles.menu} aria-label={`more actions for ${head ?? label}`} lang={lang}/>, mount.trailing)}</>;
}

function ReturnLine({back, mount, reveal}: {back: Extract<OutlineRowChrome["returnLine"], {kind: "return"}>; mount: OutlineRowMount; reveal(target: OutlineTarget): void}) {
  const button = useRef<HTMLButtonElement>(null);
  useActionFocusRecovery(button, () => mount.leading.querySelector<HTMLElement>("[data-outline-bullet]"));
  return <button ref={button} type="button" contentEditable={false} data-outline-return=""
    className={`${styles.control} ${styles.returnLine}`} aria-label={`show earlier occurrence of ${back.label}`}
    onKeyDown={event => event.stopPropagation()} onClick={event => {event.stopPropagation(); reveal(back.target);}}>
    <Icon.Locate className={styles.glyph} aria-hidden="true"/><span className={styles.content}>{back.label}</span><span className={styles.tail} data-leaf-tail="">see above</span>
  </button>;
}

export default function OutlineEditorRows({mounts, rows, history}: {mounts: readonly OutlineRowMount[]; rows: ReadonlyMap<string, OutlineRowChrome>; history: OutlineHistory}) {
  const runtime = usePaneRuntime();
  const today = useAccountToday();
  const coarse = useTouchCapable();
  // A node view can unmount while its row stays in the session. The admitted rows own the
  // source set, so scrolling past a citation does not by itself restart its subscription.
  const citations = new Map<string, Citation[]>();
  for (const {resource, oversized} of rows.values()) {
    if (!oversized && resource?.kind === "highlight" && resource.source_ref !== null) citations.set(resource.source_ref, []);
  }
  const openHabitHistory = useOpenHabitHistory();
  const renderRow = (mount: OutlineRowMount, row: OutlineRowChrome, sourceMissing = false) => {
    const parsed = row.ref === null ? null : parseResourceRef(row.ref);
    // justify-defect: only uncommitted drafts lack a canonical resource ref.
    if (row.ref !== null && parsed === null) throw new Error(`invalid canonical resource ref: ${row.ref}`);
    const scheme = parsed === null ? "note_block" : parsed.scheme;
    const type = resourceType(scheme, null);
    const identity = resourceTypeName(type);
    const resource = row.resource;
    const excerpt = row.oversized ? null : resource?.excerpt ?? null;
    const workView = resource?.kind === "note" ? resource.work : null;
    const work = workView?.designation.kind === "card" && !workView.designation.enabled ? null : workView?.designation.kind ?? null;
    const day = row.day ?? today;
    const check = !row.terminal && (work === "todo" || work === "habit");
    const marker: Marker = row.terminal ? "terminal" : work ?? (scheme === "note_block" ? "note" : scheme === "page" ? resource?.local_date ? "day" : "page"
      : scheme === "highlight" ? "highlight" : ["evidence_span", "content_chunk", "fragment", "passage_anchor", "oracle_passage_anchor"].includes(scheme) ? "passage" : "other");
    const glyph = marker === "terminal" ? <Icon.Locate className={styles.glyph} aria-hidden="true"/> : marker === "note" ? null
      : marker === "day" ? <Icon.Today className={styles.glyph} aria-hidden="true"/>
      : marker === "highlight" ? <Icon.Highlight className={`${styles.glyph} ${styles.forced}`} aria-hidden="true"/> : <ResourceTypeIcon type={type}/>;
    const discloseInert = coarse && !row.touchDisclose;
    const disclose = row.childrenAvailable ? <button type="button" className={styles.control} inert={discloseInert} data-row-focusable={discloseInert ? undefined : "true"}
      data-outline-touch-disclose={row.touchDisclose ? "" : undefined}
      aria-label={`${row.open ? "collapse" : "expand"} ${row.label}`} aria-expanded={row.open} aria-busy={row.read.pending}
      onKeyDown={event => event.stopPropagation()} onClick={event => {event.stopPropagation(); row.toggle();}}><Icon.Disclose open={row.open} size={12}/></button> : null;
    const back = row.returnLine;
    const returnLine = back.kind === "return" && (row.parentRef.startsWith("message:")
      ? <LinkedMessage subject={row.parentRef}>{item =>
        <ReturnLine back={item ? {...back, label: item.label} : back} mount={mount} reveal={row.reveal}/>}</LinkedMessage>
      : <ReturnLine back={back} mount={mount} reveal={row.reveal}/>);
    // tails never change on hover. a repeat's figure is a floor: the links loaded here, not all there are.
    const due = workView?.card?.due_on;
    const trailing = <>
      {work || row.terminal || row.mirrors > 1 ? <span className={styles.tail}>
        {resource !== null && workView !== null && work === "habit" ? <HabitWeek day={day} dates={workView.habit_dates} label={row.label}
          onOpen={day => openHabitHistory(resource.ref, day, history)}/>
          : workView !== null && work === "todo" ? <WorkTail work={workView} today={today}/>
          : work === "card" ? <span>{due == null ? "card" : `due ${due === today ? "today" : formatDay(due, today).toLowerCase()}`}</span> : null}
        {row.terminal ? <span>see above</span> : null}
        {row.mirrors > 1 ? <span className={styles.repeat}><Icon.Repeat size={12} aria-hidden="true"/><span aria-hidden="true">{row.mirrors}+</span>
          <span className="sr-only">appears under at least {row.mirrors} parents</span></span> : null}
      </span> : null}
      <AuthoredReadFailure {...row.read} noun="linked items"/>
    </>;
    if (!row.oversized && row.kind === "reference" && resource?.kind === "highlight" && resource.source_ref !== null) {
      const locator = resource.selection?.locator;
      const citation = {mount, href: row.href, page: locator?.type === "pdf_page_geometry" ? locator.page_number : null};
      citations.get(resource.source_ref)!.push(citation);
    }
    return [<OutlineMenu key={`${row.row_id}:menu`} mount={mount} row={row} history={history} today={today} day={day}
      checked={check} marker={marker} glyph={glyph} identity={identity} excerpt={excerpt} sourceMissing={sourceMissing}/>,
      createPortal(disclose, mount.disclose, `${row.row_id}:disclose`), createPortal(trailing, mount.trailing, `${row.row_id}:trailing`),
      ...(returnLine ? [createPortal(returnLine, mount.dom, `${row.row_id}:return`)] : []),
      ...(row.kind === "reference" && row.ref !== null ? [createPortal(<>
        {excerpt && resource ? <div className={resource.kind === "highlight" ? styles.excerpt : undefined}>
          <ItemPassage item={authoredItem(resource, null, row.href)} lines={4}/>
        </div>
          : row.href ? <a href={row.href} data-workspace-rich-target="true" onClick={event => activateTargetLink({event, runtime, target: {href: row.href!, labelHint: row.label}})}>{row.label}</a> : row.label}
        {scheme === "media" ? <EpisodeBibliography mediaId={parsed!.id} returnFocus={() => mount.leading.querySelector<HTMLElement>("[data-row-focusable]")}/> : null}
      </>, mount.presentation, `${row.row_id}:content`), ...(!row.oversized && resource?.kind === "highlight" ? [createPortal(<HighlightAnnotation highlightRef={resource.ref} resource={resource} occurrenceKey={row.row_id} editable={row.annotation !== null} outline={row.annotation} onWorkOwners={row.workOwners}/>, mount.annotation, `${row.row_id}:annotation`)] : [])] : [])];
  };
  const portals = mounts.flatMap(mount => {
    const row = rows.get(mount.row_id);
    if (!row) return [];
    if (row.resource?.kind === "source" && row.ref?.startsWith("message:")) {
      return [<LinkedMessage key={row.row_id} subject={row.ref}>{item => renderRow(mount, item
        ? {...row, href: item.activation.href, label: item.label} : row, item?.missing)}</LinkedMessage>];
    }
    return renderRow(mount, row);
  });
  const sources = [...citations.keys()].sort();
  const batches = [];
  for (let start = 0; start < sources.length; start += 100) {
    batches.push(<HighlightCitations key={start} sources={sources.slice(start, start + 100)} citations={citations}/>);
  }
  return <>{portals}{batches}</>;
}

/** A saved message stub retains its label. Its server-owned turn decides
 * whether the reader can still open it; removing the turn leaves the link. */
function LinkedMessage({subject, children}: {subject: string; children(item: ResourceItem | null): ReactNode}) {
  const remote = usePaneFreeServerValue({key: `/resource-items/${subject}`, stale: useChangeStamp("Chats"),
    load: signal => resolveResourceItem(subject, signal)});
  return children(remote.status === "ready" ? remote.data : null);
}

type Citation = {mount: OutlineRowMount; page: number | null; href: string | null};

/** Each local resolve admits up to 100 distinct sources. Keep the excerpt and annotation mounted
 * when a source enters or leaves a batch. Only its citation depends on this read; a citation already
 * shown holds its line while a new source's read is pending. */
function HighlightCitations({sources, citations}: {sources: string[]; citations: ReadonlyMap<string, Citation[]>}) {
  const read = useResolvedRefs(sources);
  return <>
    <AuthoredReadFailure {...read} noun="highlight sources"/>
    {[...read.resources.values()].flatMap(resource => {
      const title = resource.title?.trim();
      if (!title) return [];
      return (citations.get(resource.ref) ?? []).map(({mount, page, href}) => createPortal(
        <span className={styles.citation}><span dir="auto">{title}</span>{href === null || page !== null ? <><span aria-hidden="true"> · </span>{href === null ? "source not on this device" : `page ${page}`}</> : null}</span>,
        mount.presentation, mount.row_id,
      ));
    })}
  </>;
}

"use client";

// One occurrence of a resource in an outline branch. Historical items render their
// supplied evidence; ordinary authored refs render from the local store, or from a
// projection the host already holds. Other refs render their server item; by ref
// they show the local source stub's literal label until it arrives.
// The occurrence owns relationship actions. Structure, selection and ordering
// belong to the containing outline.
import {directLinkSource, itemLinkSource, type ItemLinkSource} from "@/lib/resourceGraph/links";
import {useCallback, useContext, useId, useLayoutEffect, useMemo, useRef, useState, type HTMLAttributes, type ReactNode, type Ref} from "react";
import * as Icon from "@/lib/ui/icons";
import MachineText from "@/components/ui/MachineText";
import {Fact, Failed} from "@/components/feedback/Fact";
import AuthoredReadFailure from "@/components/notes/AuthoredReadFailure";
import HighlightAnnotation from "@/components/notes/HighlightAnnotation";
import {useThingMenu} from "@/components/menus/useThingMenu";
import BoundNoteEditor from "@/components/notes/BoundNoteEditor";
import BoundPageTitleEditor from "@/components/notes/BoundPageTitleEditor";
import NoteBodyPreview from "@/components/notes/NoteBodyPreview";
import {parseBody} from "@nexus/authored/body";
import type {ResourceProjection} from "@nexus/authored/types";
import {selectedExcerpt, type ExcerptView} from "@nexus/authored/excerpt";
import LocalOutline from "@/components/notes/LocalOutline";
import OverflowMenuButton from "@/components/ui/OverflowMenuButton";
import {useChangeStamp} from "@/lib/api/changes";
import {useIndexRowWindow} from "@/lib/collections/indexRowWindow";
import {usePaneFreeServerValue} from "@/lib/api/serverState";
import type {Schema} from "@/lib/api/wire";
import {useMediaRevalidate, useMediaSummaryIds} from "@/lib/media/MediaSummaryProvider";
import {useResolvedResourceItem, type MediaSummary} from "@/lib/media/mediaSummary";
import {quoted} from "@/lib/menus/catalog";
import type {HereRow, OpenTarget} from "@/lib/menus/subject";
import {useAuthoredThing} from "@/lib/menus/useAuthoredThing";
import {useAuthoredQuery, useWritingRuntime} from "@/lib/notes/hooks";
import {isAuthoredStorageFailure} from "@/lib/notes/runtime";
import type {OutlineAnnotationCapability, OutlineController} from "@/lib/notes/outlineController";
import {usePaneRuntime} from "@/lib/panes/paneRuntime";
import {activateTargetLink, workspaceTargetHref} from "@/lib/panes/targetLinkActivation";
import {type ConnectionMutation, type ResolvedConnection} from "@/lib/resourceGraph/links";
import {FactRemovalsContext} from "@/lib/resourceGraph/useFactRemovals";
import {hasAuthoredContent, parseResourceRef} from "@/lib/resourceGraph/resourceRef";
import {resolveResourceItem} from "@/lib/resources/items";
import {localResourceHref, localResourceLabel} from "@/lib/resources/localResource";
import {resourceMetadata} from "@/lib/resources/metadata";
import {itemMediaKind, resourceType, resourceTypeName} from "@/lib/resources/type";
import {classifyOutlineOccurrence, enterOutlineOccurrence} from "@/lib/resources/outlineProjection";
import {suppressSelectionActivation, type TargetActivationEvent} from "@/lib/ui/targetActivation";
import {cx} from "@/lib/ui/cx";
import {isEditableTarget, isInteractiveTarget} from "@/lib/ui/eventTarget";
import {OpenOutlineScopes, ParentOutlineScope} from "@/lib/resourceGraph/openOutlineScopes";
import {OutlineEmbeddingOccurrence} from "@/lib/notes/editorHost";
import {findPaneLandmarkFocusTarget} from "@/lib/workspace/paneDom";
import RemoteConnections, {useRemoteConnections} from "@/components/connections/RemoteConnections";
import { FullResourceBody } from "./ExcerptDisclosure";
import {PreparedResourcesContext} from "@/lib/resources/preparedResources";
import { authoredItem } from "@/lib/notes/presentation";
import ReaderExcerpt from "./ReaderExcerpt";
import excerptStyles from "./ReaderExcerpt.module.css";
import {ResourceTypeIcon} from "./ResourceType";
import ResourceMetadata from "./ResourceMetadata";
import {outlineRowFocusTarget, ResourceBranch, ResourceOutlineContext} from "./ResourceOutlineList";
import styles from "./ResourceOutline.module.css";
import factualStyles from "./ResourceContent.module.css";

type Item = Schema<"ResourceItemOut">;
/** How the occurrence entered its branch: a local user link, a server fact, or a root.
 * The outline rendering a local link owns its unlink: execution, undo, focus, and any
 * failed commit's retry at the outline root, which outlives this row. */
export type Incoming =
  | {kind: "link"; linkId: string; parentLabel: string; unlink(): void | Promise<void>}
  | {kind: "edge"; edge_id: string; origin: ResolvedConnection["origin"]; mutation: ConnectionMutation | null;
    creation: ResolvedConnection["creation"]}
  | null;
type Shared = {
  occurrenceKey: string;
  incoming: Incoming;
  connection?: ResolvedConnection;
  occurrenceLabel?: string;
  onChanged?: () => void;
  revalidate?: () => void;
  /** The host shows this passage already: the row is its quote, with no provenance. */
  inSource?: boolean;
  resourceDetails?: ReactNode;
  details?: ReactNode;
  rootProps?: HTMLAttributes<HTMLElement> & {"data-active"?: boolean; "data-selected"?: boolean; "data-index"?: number; "data-collection-row-id"?: string};
  rowRef?: Ref<HTMLLIElement>;
  authoredByViewer?: boolean;
  historical?: boolean;
  readingRef?: string | null;
  linkSource?: ItemLinkSource | null;
  /** Local note editing; terminal and historical occurrences never edit. */
  editable?: boolean;
  /** The owning flat editor settles or refuses removal of its disclosed fields. */
  beforeCollapse?: () => Promise<boolean>;
  annotationFocusRequest?: number | null;
  onAnnotationClose?: () => void;
  openAnnotation?: () => void;
  /** The body of a containing outline row, which owns the leading column: this row's controls trail its content. */
  inRow?: boolean;
  /** Initial disclosure only; retained user choices take precedence. */
  defaultOpen?: boolean;
};
type Props = Shared & (
  | {item: Item; resourceRef?: never; resource?: never; historical?: boolean}
  | {resourceRef: string; item?: never; resource?: never; historical?: false}
  | {resource: ResourceProjection; item?: never; resourceRef?: never; historical?: false}
);
/** What the shared occurrence chrome shows for one resource. */
interface Presentation {
  linkSource?: ItemLinkSource | null;
  ref: string;
  /** null: nothing names it yet, so the row names its type, never its raw ref. */
  label: string | null;
  href: string | null;
  marker?: string | null;
  noteHome?: string | null;
  primary: ReactNode;
  actionRef?: string;
  activation?: Item["activation"];
  missing?: boolean;
  owner?: {kind: "Media"; summary: MediaSummary} | {kind: "Authored"; resource: ResourceProjection};
  mediaKind?: ReturnType<typeof itemMediaKind>;
  readingKey?: string;
  /** A local highlight's id; its annotation body remains distinct from related resources. */
  highlightId: string | null;
  status: ReactNode;
  annotation?: {resource: ResourceProjection; editable: boolean};
}

export default function ResourceOutlineRow({item, resourceRef, resource, ...shared}: Props) {
  shared.readingRef = item?.preview.body.kind === "passage" ? shared.readingRef ?? item.preview.body.reading_ref : shared.readingRef ?? null;
  if(item!==undefined&&shared.historical)return <RemoteRow {...shared} item={item}/>;
  if(item!==undefined)return item.authored_by_viewer&&hasAuthoredContent(item.ref)?<LocalRow {...shared} authoredByViewer subject={item.ref}/>:<RemoteRow {...shared} item={item}/>;
  // a link's projection can be a source stub.
  if(resource!==undefined)return resource.authored_by_viewer?<AuthoredRow {...shared} subject={resource.ref} resource={resource} answered excerptAlreadyRead={false} status={null}/>:<ReferenceRow {...shared} subject={resource.ref}/>;
  return <LocalRow {...shared} subject={resourceRef!}/>;
}

export function ResourceOutlineNoteRow({reference, marker, href, home, children, ...props}: Shared & {
  reference: Schema<"ReaderEvidenceSourceReferenceOut">;
  marker: string | null;
  href: string | null;
  home: string | null;
  children: ReactNode;
}) {
  const {resource_ref: ref, action_ref: actionRef, label, activation} = reference;
  return <Occurrence {...props} presentation={{
    ref, label, href, actionRef, activation: href === null ? undefined : {...activation, kind: "route", href, unavailable_reason: null},
    marker, noteHome: home, highlightId: null, primary: children, status: null,
  }}/>;
}

function LocalRow(props:Shared&{subject:string}){
  const readingRef=props.readingRef && /^(highlight|passage_anchor):/u.test(props.subject) ? props.readingRef : null;
  const read=useAuthoredQuery(readingRef === null ? {kind:"resource",ref:props.subject} : {kind:"excerpt",ref:props.subject,reading_ref:readingRef});
  const resource=read.data?.rows[0]?.resource??null;
  const [ownedRef,setOwnedRef]=useState<string|null>(null);
  useLayoutEffect(()=>{if(resource?.authored_by_viewer)setOwnedRef(props.subject);},[resource?.authored_by_viewer,props.subject]);
  // A storage failure speaks only until the row has shown; a defect throws whenever it comes.
  if(read.error!==null&&!isAuthoredStorageFailure(read.error))throw read.error;
  const type=resourceTypeName(resourceType(parseResourceRef(props.subject)!.scheme,null));
  const status=read.data === null ? <AuthoredReadFailure {...read} noun={`this ${type}`}/> : null;
  if(props.authoredByViewer||resource?.authored_by_viewer||ownedRef===props.subject)return <AuthoredRow {...props} resource={resource} answered={read.data?.scope_available===true} excerptAlreadyRead={readingRef !== null} status={status}/>;
  if(read.data)return <ReferenceRow {...props}/>;
  return <Occurrence {...props} presentation={{ref:props.subject,label:null,href:null,highlightId:null,primary:<span data-resource-primary className={styles.pending}/>,status}}/>;
}

/** The row's one link to its resource; a null href renders its children alone. */
function PrimaryLink({href, label, quote = false, children}: {href: string | null; label: string; quote?: boolean; children: ReactNode}) {
  const runtime = usePaneRuntime();
  if (href === null) return children;
  const activate = (event: TargetActivationEvent) => activateTargetLink({event, runtime, target: {href, labelHint: label}});
  return <a className={cx(styles.primaryLink, quote && styles.quote)} href={href} draggable={quote ? false : undefined}
    aria-label={`open ${label}`} data-workspace-rich-target="true"
    onClick={event => {
      if (!quote || !suppressSelectionActivation(event)) activate(event);
    }}
    onKeyDown={activate}>{children}</a>;
}

function SelectedQuote({excerpt, color, href, label}: {excerpt: ExcerptView; color: string | null; href: string | null; label: string}) {
  return <PrimaryLink href={href} label={label} quote><ReaderExcerpt excerpt={selectedExcerpt(excerpt)} color={color}/></PrimaryLink>;
}

/** A server item's presentation; shared so a by-ref row keeps one Occurrence while its item arrives. */
function remotePresentation(item: Item, props: Shared): Presentation {
  const metadata = resourceMetadata({item, occurrenceLabel: props.occurrenceLabel});
  const activation = item.activation, body = item.preview.body;
  const unavailable = activation.unavailable_reason === "location_unavailable" ? "quoted location unavailable"
    : activation.unavailable_reason === "source_unavailable" ? "source unavailable" : null;
  const content = <FullResourceBody item={item} historical={props.historical || props.connection !== undefined}/>;
  const quote = props.inSource && body.kind === "passage" ? body : null;
  const title = item.preview.source?.title?.trim();
  const parts = metadata.parts.filter(({key}) => quote ? key !== "source" && key !== "location"
    : key !== "source" || body.kind !== "passage" || activation.href === null || !title);
  return {
    ref: item.ref, label: item.label, href: activation.href, actionRef: item.action_ref,
    activation, missing: item.missing, mediaKind: itemMediaKind(item), highlightId: null,
    owner: body.kind === "media" && item.action_ref === `media:${body.media_summary.media_id}`
      ? {kind: "Media", summary: body.media_summary} : undefined,
    linkSource: itemLinkSource(item, props.readingRef),
    ...(body.kind === "passage" && !item.ref.startsWith("passage_anchor:") ? {
      readingKey: JSON.stringify([item.action_ref, item.preview.source?.ref ?? null, body.excerpt, body.capture_revision, activation]),
    } : {}),
    primary: quote ? quote.excerpt.kind === "content"
      ? <SelectedQuote excerpt={quote.excerpt} color={quote.color} href={activation.href} label={item.label}/> : content
      : <div className={styles.reference}>
        {body.kind !== "passage" || activation.href ? <PrimaryLink href={activation.href} label={item.label}>
          {body.kind === "passage" ? title || item.label : content}</PrimaryLink> : null}
        {body.kind === "passage" ? content : null}
        {metadata.bibliography.length ? <span className={factualStyles.bibliography}><span className={styles.separator} aria-hidden="true"> · </span>
          <ResourceMetadata parts={metadata.bibliography} linkSource/></span> : null}
      </div>,
    status: <>
      {parts.length ? <div className={styles.metadata}><ResourceMetadata parts={parts} linkSource/></div> : null}
      {unavailable ? <p className={styles.status}>{unavailable}</p> : null}
    </>,
  };
}

function RemoteRow(props: Shared & {item: Item}) {
  const item = useResolvedResourceItem(props.item, props.historical || props.connection !== undefined);
  return <Occurrence {...props} presentation={remotePresentation(item, props)}/>;
}

/** A non-authored ref: the stub's literal capture until the server item arrives, in one Occurrence. */
function ReferenceRow(props: Shared & {subject: string}) {
  const remote = usePaneFreeServerValue<Item>({key: `/resource-items/${props.subject}`, stale: useChangeStamp("Metadata"),
    load: signal => resolveResourceItem(props.subject, signal)});
  const local = useAuthoredQuery(remote.status === "ready" ? null : {kind: "resource", ref: props.subject});
  // The stub read is auxiliary: its storage failure says nothing, its defect throws.
  if (local.error !== null && !isAuthoredStorageFailure(local.error)) throw local.error;
  const stub = local.data?.rows[0]?.resource ?? null;
  // Absent locally and still being read remotely is not yet "unavailable": the row names its type, never its ref.
  const failed = remote.status === "failed";
  const label = stub ? localResourceLabel(stub) : failed ? "unavailable resource" : null;
  if(remote.status==="ready"&&remote.data.authored_by_viewer&&hasAuthoredContent(props.subject))return <LocalRow {...props} authoredByViewer/>;
  return <Occurrence {...props} revalidate={() => remote.revalidate({passive: true})}
    presentation={remote.status === "ready" ? {...remotePresentation(remote.data, props), ref: props.subject} : {
    ref: props.subject, label,
    href: stub ? localResourceHref(stub) : null, highlightId: null,
    primary: label === null ? <span data-resource-primary className={styles.pending}/> : <span data-resource-primary className={factualStyles.named}>{label}</span>,
    status: remote.status === "failed" ? <Failed error={remote.error} noun="this item’s details" retry={{run: remote.refetch, busy: remote.retrying}}/> : null,
  }}/>;
}

/** `answered`: the host has proved absence, so a null resource is gone rather than pending. */
function AuthoredRow({resource, answered, excerptAlreadyRead, status, ...props}: Shared & {subject: string; resource: ResourceProjection | null; answered: boolean; excerptAlreadyRead: boolean; status: ReactNode}) {
  const prepared = useContext(PreparedResourcesContext);
  const sourceRef = !props.inSource && resource?.kind === "highlight" ? resource.source_ref : null;
  const heldSource = sourceRef !== null && (prepared?.has(sourceRef) ?? false);
  const source = useAuthoredQuery(sourceRef && !heldSource ? {kind: "resource", ref: sourceRef} : null);
  const branch = useContext(ResourceBranch);
  const parsed = parseResourceRef(props.subject)!;
  const type = resourceTypeName(resourceType(parsed.scheme, null));
  const label = resource ? localResourceLabel(resource) : type;
  const terminal = classifyOutlineOccurrence({branch, targetRef: props.subject, edgeId: null}).kind === "reference";
  const editable = (props.editable ?? true) && !props.historical && !terminal;
  const href = resource ? localResourceHref(resource, { activationRef: props.readingRef ?? null }) : null;
  const sourceLabel = heldSource ? prepared!.get(sourceRef!)?.resource : source.data?.rows[0]?.resource;
  const primary = !resource ? answered ? <Fact line={{fact: `this ${type} isn’t on this device.`}}/> : null
    : resource.kind === "note" ? editable ? <BoundNoteEditor noteRef={props.subject} label={`edit note: ${label}`} editable/>
      : <NoteBodyPreview body={parseBody(resource.body_pm_json)}/>
    : resource.kind === "page" ? editable ? <BoundPageTitleEditor pageRef={props.subject} label={`edit page title: ${label}`} editable
      placeholder={resource.local_date ?? "untitled page"}/> : <span data-resource-primary className={factualStyles.named}>{label}</span>
    : resource.excerpt !== null ? <div className={props.inSource ? styles.quotation : styles.reference}>
      {props.inSource ? <SelectedQuote excerpt={resource.excerpt} color={resource.color} href={href} label={label}/> : <>
        {sourceLabel || href ? <PrimaryLink href={href} label={label}>{sourceLabel ? localResourceLabel(sourceLabel) : "highlight"}</PrimaryLink> : null}
        {excerptAlreadyRead ? <ReaderExcerpt excerpt={resource.excerpt} color={resource.color} full />
          : <FullResourceBody item={authoredItem(resource, props.readingRef ?? null, href)} />}
      </>}
    </div>
    : <span data-resource-primary className={factualStyles.named}>{label}</span>;
  return <Occurrence {...props} presentation={{
    ref: props.subject, label, href, primary,
    owner: resource === null ? undefined : {kind: "Authored", resource},
    linkSource: resource?.visible ? directLinkSource(resource.ref, label) : null,
    highlightId: resource?.kind === "highlight" ? parsed.id : null,
    ...(resource?.kind === "highlight" ? {annotation: {resource, editable}} : {}),
    status,
  }}/>;
}

function Occurrence({presentation, occurrenceKey, incoming, connection, onChanged, revalidate,
  resourceDetails, details, rootProps, rowRef,
  historical = false, annotationFocusRequest = null, onAnnotationClose, openAnnotation, inRow = false, ...props}: Shared & {presentation: Presentation}) {
  const {ref, href, actionRef, activation, missing, highlightId, owner} = presentation;
  const parsed = parseResourceRef(ref);
  // justify-defect: every occurrence names a canonical displayed resource.
  if (parsed === null) throw new Error(`invalid canonical resource ref: ${ref}`);
  const type = resourceType(parsed.scheme, presentation.mediaKind ?? null);
  const identity = resourceTypeName(type);
  const label = presentation.label ?? identity;
  const hasMark = presentation.marker != null;
  const marker = hasMark ? <span>{presentation.marker}</span> : parsed.scheme === "note_block" ? "•" : <ResourceTypeIcon type={type}/>;
  const bulletStyle = cx(styles.control, styles.bullet, hasMark && styles.mark, hasMark && excerptStyles.excerpt);
  const runtime = usePaneRuntime();
  const authored = useAuthoredThing(owner?.kind === "Authored" ? owner.resource : null);
  const seed = owner?.kind === "Media" ? owner.summary : null;
  const action = parseResourceRef(actionRef ?? ref);
  const mediaId = missing !== true && action?.scheme === "media" ? action.id : null;
  const media = useMediaSummaryIds(mediaId !== null && seed === null ? [mediaId] : []);
  const summary = mediaId === null ? null : seed ?? media.resolve(mediaId);
  const revalidateMedia = useMediaRevalidate();
  const writing = useWritingRuntime();
  const outline = useContext(ResourceOutlineContext);
  const branch = useContext(ResourceBranch);
  const disclosureDisabled = outline?.viewLocked ?? false;
  const enteringEdgeId = incoming?.kind === "link" ? incoming.linkId : incoming?.kind === "edge" ? incoming.edge_id : null;
  const projection = classifyOutlineOccurrence({branch, targetRef: ref, edgeId: enteringEdgeId});
  const terminal = projection.kind === "reference";
  const childrenBranch = useMemo(() => enterOutlineOccurrence({branch, ref, target: {kind: "occurrence", key: occurrenceKey},
    edgeIds: enteringEdgeId === null ? [] : [enteringEdgeId]}),
    [branch, ref, occurrenceKey, enteringEdgeId]);
  const [localOpen, setLocalOpen] = useState<boolean | null>(null);
  const [annotationActive, setAnnotationActive] = useState(false);
  const [annotationOutline, setAnnotationOutline] = useState<OutlineAnnotationCapability | null>(null);
  const showChildren = useRef<() => void>(() => {});
  showChildren.current = () => {if (outline) outline.toggle(occurrenceKey, true); else setLocalOpen(true);};
  const childController = useCallback((controller: OutlineController | null) => {
    const capability = controller?.annotation(controller.pending.root_id) ?? null;
    setAnnotationOutline(capability === null ? null : {...capability, split: async (document, displayed) => {
      const admitted = await capability.split(document, displayed);
      if (admitted) showChildren.current();
      return admitted;
    }});
  }, []);
  const removals = useContext(FactRemovalsContext);
  const pendingRemoval = removals?.pending.get(occurrenceKey);
  const busy = pendingRemoval?.running ?? false;
  const rowWindow = useIndexRowWindow();
  const unsettled = busy || (pendingRemoval?.unknown ?? 0) > 0;
  useLayoutEffect(() => unsettled ? rowWindow?.pin() : undefined, [rowWindow, unsettled]);
  const element = useRef<HTMLLIElement | null>(null);
  const attachRow = useCallback((node: HTMLLIElement | null) => {
    element.current = node;
    if (typeof rowRef === "function") rowRef(node); else if (rowRef) rowRef.current = node;
  }, [rowRef]);
  const arrow = useRef<HTMLButtonElement | null>(null);
  const lostArrowFocus=useRef(false);
  const attachDisclosure=useCallback((node:HTMLButtonElement|null)=>{
    if(node===null&&arrow.current===document.activeElement)lostArrowFocus.current=true;
    arrow.current=node;
  },[]);
  const excludedEdgeIds=useMemo(()=>[...childrenBranch.traversedEdgeIds].sort(),[childrenBranch]);
  const descriptor=projection.kind==="resource"&&missing!==true?{
    resource_ref:ref,excluded_edge_ids:excludedEdgeIds,
    identity:JSON.stringify([ref,excludedEdgeIds,presentation.readingKey??null]),
  }:null;
  const latestDescriptor=useRef(descriptor);latestDescriptor.current=descriptor;
  const descriptorIdentity=descriptor?.identity??null;
  const registerChildren=outline?.registerChildren;
  useLayoutEffect(()=>{
    if(registerChildren&&latestDescriptor.current!==null)return registerChildren(occurrenceKey,latestDescriptor.current);
  },[registerChildren,occurrenceKey,descriptorIdentity]);
  const proof=outline?.childAvailability.get(occurrenceKey);
  const compatible=descriptor!==null&&proof?.identity===descriptor.identity?proof:null;
  const hasChildren=compatible?.value===true;
  const hasControl=terminal||hasChildren;
  // A highlight opens its related resources until someone folds it. One the host already
  // shows latches open at its first child, so removing the last keeps its history and focus.
  if (props.inSource && hasChildren && localOpen === null) setLocalOpen(true);
  const open = projection.kind === "resource" &&
    (outline?.view.folds.get(occurrenceKey) ?? localOpen ?? props.defaultOpen ?? (highlightId !== null && !props.inSource));
  useLayoutEffect(()=>{
    if(!hasControl&&lostArrowFocus.current&&element.current)outlineRowFocusTarget(element.current).focus({preventScroll:true});
    lostArrowFocus.current=false;
  },[hasControl]);
  const childrenId = useId();
  const openScopes = useContext(OpenOutlineScopes);
  const embeddingOwner = useContext(OutlineEmbeddingOccurrence);
  const parentScope = useContext(ParentOutlineScope);
  const rememberScope = openScopes?.remember;
  const enteringFact = incoming?.kind === "edge" ? incoming.edge_id : null;
  useLayoutEffect(() => {
    if (open && hasChildren && rememberScope) rememberScope(occurrenceKey, {
      ref, label, owner: embeddingOwner, parent: parentScope, entering: enteringFact,
      excluded: excludedEdgeIds,
    });
  }, [open, hasChildren, rememberScope, occurrenceKey, ref, label, embeddingOwner, parentScope, excludedEdgeIds, enteringFact]);
  // one way, so a row flown past reads none of its children.
  const rested = useRef(false); rested.current ||= outline?.settled(occurrenceKey) ?? true;
  const childrenStarted = useRef(false);
  childrenStarted.current ||= annotationActive || open && hasChildren && rested.current;
  async function toggle() {
    if (disclosureDisabled) return;
    if (open && props.beforeCollapse && !await props.beforeCollapse()) return;
    if (open && element.current?.contains(document.activeElement)) arrow.current?.focus({preventScroll: true});
    if (open) openScopes?.close(occurrenceKey);
    if (outline) outline.toggle(occurrenceKey, !open); else setLocalOpen(!open);
  }
  function removeFact(owner: NonNullable<typeof removals>, edgeId: string) {
    const row = element.current;
    const fallback = row?.closest("[data-outline-scope]")?.querySelector<HTMLElement>('ul[tabindex="-1"]');
    const neighbours = fallback && row?.parentElement !== fallback ? [fallback]
      : [row?.nextElementSibling, row?.previousElementSibling, row?.parentElement?.closest("li")].flatMap(node => node
        ? [outlineRowFocusTarget(node as HTMLElement)] : []);
    if (fallback && !neighbours.includes(fallback)) neighbours.push(fallback);
    return owner.remove(occurrenceKey, {kind: "remove_fact", edge_id: edgeId}, untouched => {
      const ownsFocus = untouched && (row?.contains(document.activeElement) || document.activeElement === document.body);
      onChanged?.();
      outline?.refreshChildren();
      if (ownsFocus) neighbours.find(node => node.isConnected)?.focus({preventScroll: true});
    });
  }
  const here: HereRow[] = [];
  const noteHome = workspaceTargetHref(presentation.noteHome ?? null);
  if (noteHome && noteHome !== href && runtime) here.push({kind: "Destination", verb: "NoteHome",
    target: {originPaneId: runtime.paneId, target: {href: noteHome}}, beside: {href: noteHome}});
  if (incoming?.kind === "link" && !historical) here.push({kind: "Available", verb: "UnlinkFrom",
    word: `unlink from ${quoted(incoming.parentLabel)}`, run: () => incoming.unlink()});
  if (incoming?.kind === "edge" && incoming.mutation && removals && writing !== null && !historical) {
    here.push(unsettled ? {kind: "Blocked", verb: "RemoveSuggestion", reason: busy ? "removing." : "it may not have gone through."}
      : {kind: "Available", verb: "RemoveSuggestion", run: () => removeFact(removals, incoming.edge_id)});
  }
  const made = incoming?.kind === "edge" ? incoming.creation : null;
  if (made && runtime) {
    const creation = made.message_id
      ? `/librarian?message=${made.message_id}`
      : `/settings/librarian?generation_id=${made.generation_id}&tool_call_id=${made.tool_call_id}#writes`;
    here.push({kind: "Available", verb: "ViewCreation", run: () => {
      runtime.activateTarget({target: {href: creation}, disposition: {kind: "Follow"}});
    }});
  }
  if (hasChildren) here.push(disclosureDisabled || missing === true
    ? {kind: "Blocked", verb: open ? "Collapse" : "Expand", reason: "linked resources are unavailable here."}
    : {kind: "Available", verb: open ? "Collapse" : "Expand", run: toggle});
  const route = workspaceTargetHref(href);
  const destination: OpenTarget | null = activation?.kind === "external" && href ? {kind: "External", href}
    : runtime && route ? {originPaneId: runtime.paneId, target: {href: route, labelHint: label}} : null;
  const link = props.linkSource === undefined ? presentation.linkSource ?? null : props.linkSource;
  const hasMenu = here.length > 0 || authored.owned || summary !== null || destination !== null || link !== null;
  const {thing, more} = useThingMenu(() => hasMenu ? {
    head: {title: label}, open: destination, link, here,
    thing: summary === null ? authored.thing(openAnnotation && {kind: "EditHighlightAnnotation", open: openAnnotation})
      : {kind: "Media", summary, href: `/media/${summary.media_id}`, playbackSource: null, knownDescriptor: null},
    revalidate: authored.owned ? authored.revalidate : summary !== null && seed === null ? media.retry
      : revalidate ?? (() => {if (mediaId !== null) revalidateMedia([mediaId]);}),
  } : null, {returnFocus: () => element.current ? outlineRowFocusTarget(element.current) : findPaneLandmarkFocusTarget(runtime?.paneId)});
  const context: HTMLAttributes<HTMLElement> = hasMenu ? {...thing, "aria-haspopup": more["aria-haspopup"]} : {};
  const ownsRowMenu = (target: EventTarget | null): target is Element => target instanceof Element
    && target.closest("[data-outline-occurrence]") === element.current && !isEditableTarget(target);
  const anchor = href ? <a
    {...context} data-outline-bullet="true" className={bulletStyle} href={href}
    aria-label={`open ${identity}: ${label}`} data-workspace-rich-target="true" data-row-focusable="true"
    onClick={event => activateTargetLink({event, runtime, target: {href, labelHint: label}})}
    onKeyDown={event => {context.onKeyDown?.(event); if (!event.defaultPrevented)
      activateTargetLink({event, runtime, target: {href, labelHint: label}});}}>{marker}</a>
    : <button {...context} type="button" disabled={!hasMenu} data-outline-bullet="true"
      className={bulletStyle} aria-label={`actions for ${identity}: ${label}`} data-row-focusable="true">{marker}</button>;
  const disclosure = terminal ? <button ref={attachDisclosure} type="button" className={styles.control}
    disabled={disclosureDisabled} aria-label={`show earlier occurrence of ${label}`}
    onClick={() => outline?.reveal(projection.target)} data-row-focusable="true"><Icon.Locate size={14}/></button>
    : hasChildren ? <button ref={attachDisclosure} type="button" className={styles.control}
      aria-label={`${open ? "collapse" : "expand"} linked resources for ${label}`} aria-expanded={open}
      aria-controls={open ? childrenId : undefined} disabled={missing === true || disclosureDisabled}
      onClick={toggle} data-row-focusable="true"><Icon.Disclose open={open} size={14}/></button>
    : null;
  if (projection.kind === "omit") return null;
  return <ResourceBranch value={childrenBranch}>
    <li {...rootProps} ref={attachRow} className={cx(styles.row, props.inSource && styles.inSource, inRow && styles.inRow, rootProps?.className)}
      tabIndex={rootProps?.tabIndex ?? 0} aria-label={rootProps?.["aria-label"] ?? `outline item: ${label}`}
      aria-keyshortcuts={hasMenu ? "Shift+F10" : undefined}
      onContextMenu={event => {
        rootProps?.onContextMenu?.(event);
        if (ownsRowMenu(event.target)) context.onContextMenu?.(event);
      }}
      onKeyDown={event => {
        rootProps?.onKeyDown?.(event);
        if (ownsRowMenu(event.target)) context.onKeyDown?.(event);
      }}
      onPointerDown={event => {
        rootProps?.onPointerDown?.(event);
        if (ownsRowMenu(event.target) && !isInteractiveTarget(event.target, event.currentTarget)
            && !event.target.closest("[data-resource-primary]")) context.onPointerDown?.(event);
      }}
      data-outline-occurrence={occurrenceKey} data-resource-ref={ref}>
      <div className={styles.head}>
        {inRow ? null : anchor}
        <div className={styles.content}>
          {presentation.primary}
          {presentation.annotation ? <HighlightAnnotation highlightRef={ref} resource={presentation.annotation.resource}
            rest={rested.current} occurrenceKey={occurrenceKey} editable={presentation.annotation.editable}
            focusRequest={annotationFocusRequest} onFocused={onAnnotationClose} outline={annotationOutline}
            onPrepareOutline={() => setAnnotationActive(true)}/> : null}
          {presentation.status}
          {resourceDetails}
          {connection?.rationale ? <div className={styles.details}><MachineText variant="inline" origin={{label: "librarian"}}>
            {connection.rationale}</MachineText></div> : null}
          {details}

        </div>
        <div className={styles.actions}>{hasMenu ? <OverflowMenuButton {...more} data-row-actions-control=""
          aria-label={`more actions for ${label}`}/> : null}
          {inRow ? anchor : null}{disclosure}</div>
      </div>
      {childrenStarted.current ? <div className={styles.children} data-outline-children="true"><section id={childrenId} aria-label="linked resources">
        <LocalOutline rootRef={ref} occurrencePrefix={occurrenceKey} onControllerReady={presentation.annotation?.editable ? childController : undefined} childrenVisible={open}/>
        {open && rested.current ? <Children ownerRef={ref} label={label} localOwnerRef={compatible?.local_ref??null} occurrenceKey={occurrenceKey}/> : null}</section></div> : null}
    </li>
  </ResourceBranch>;
}

/** An expanded occurrence: its local links, then its separately failable server facts. */
function Children({ownerRef, label, localOwnerRef, occurrenceKey}: {ownerRef: string; label: string; localOwnerRef:string|null; occurrenceKey: string}) {
  const branch=useContext(ResourceBranch);
  const search = useContext(OpenOutlineScopes);
  const remote = useRemoteConnections(ownerRef, "", !search?.filter);
  return <>
    {localOwnerRef&&localOwnerRef!==ownerRef?<ResourceBranch value={enterOutlineOccurrence({branch,ref:localOwnerRef,target:{kind:"occurrence",key:occurrenceKey},edgeIds:[]})}><LocalOutline rootRef={localOwnerRef} occurrencePrefix={`${occurrenceKey}/owner`}/></ResourceBranch>:null}
    <RemoteConnections ownerRef={ownerRef} label={label} occurrencePrefix={occurrenceKey} list={remote}
      onChanged={() => void remote.refetch().catch(() => undefined)}/>
  </>;
}

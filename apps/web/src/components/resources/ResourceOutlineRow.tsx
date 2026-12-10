"use client";

// One occurrence of a resource in an outline branch. Historical items render their
// supplied evidence; ordinary authored refs render from the local store, or from a
// projection the host already holds. Other refs render their server item; by ref
// they show the local source stub's literal label until it arrives.
// The occurrence owns only its relationship menu (its outline's unlink, server-fact
// removal); structure keys, selection and ordering belong to the outline's rootProps.
// Rows also disclose server facts.
// Local occurrence actions never wait for a remote resource menu.
import {directLinkSource, itemLinkSource, type ItemLinkSource} from "@/lib/resourceGraph/links";
import {useCallback, useContext, useId, useLayoutEffect, useMemo, useRef, useState, type HTMLAttributes, type ReactNode, type Ref} from "react";
import * as Icon from "@/lib/ui/icons";
import MachineText from "@/components/ui/MachineText";
import {Fact, Failed} from "@/components/feedback/Fact";
import AuthoredReadFailure from "@/components/notes/AuthoredReadFailure";
import HighlightAnnotation from "@/components/notes/HighlightAnnotation";
import BoundNoteEditor from "@/components/notes/BoundNoteEditor";
import BoundPageTitleEditor from "@/components/notes/BoundPageTitleEditor";
import NoteBodyPreview from "@/components/notes/NoteBodyPreview";
import {parseBody} from "@nexus/authored/body";
import type {ResourceProjection} from "@nexus/authored/types";
import type {ExcerptView} from "@nexus/authored/excerpt";
import LocalOutline from "@/components/notes/LocalOutline";
import type {ActionMenuContextAnchorProps} from "@/components/ui/ActionMenu";
import {useChangeStamp} from "@/lib/api/changes";
import {useIndexRowWindow} from "@/lib/collections/indexRowWindow";
import {usePaneFreeServerValue} from "@/lib/api/serverState";
import type {Schema} from "@/lib/api/wire";
import {useResolvedResourceItem} from "@/lib/media/mediaSummary";
import {useAuthoredQuery, useWritingRuntime} from "@/lib/notes/hooks";
import {isAuthoredStorageFailure} from "@/lib/notes/runtime";
import type {OutlineAnnotationCapability, OutlineController} from "@/lib/notes/outlineController";
import {usePaneRuntime} from "@/lib/panes/paneRuntime";
import { paneForkLink } from "@/lib/panes/paneForkLink";
import { useTouchCapable } from "@/lib/renderEnvironment/provider";
import {activateTargetLink} from "@/lib/panes/targetLinkActivation";
import {type ConnectionMutation, type ResolvedConnection} from "@/lib/resourceGraph/links";
import {FactRemovalsContext, type FactRemovalCommand} from "@/lib/resourceGraph/useFactRemovals";
import {hasAuthoredContent, parseResourceRef} from "@/lib/resourceGraph/resourceRef";
import {resolveResourceItem} from "@/lib/resources/items";
import {localReadingHref, localResourceLabel} from "@/lib/resources/localResource";
import {resourceMetadata, sourceBibliographyMetadata} from "@/lib/resources/metadata";
import {itemMediaKind, resourceType, resourceTypeName} from "@/lib/resources/type";
import {classifyOutlineOccurrence, enterOutlineOccurrence} from "@/lib/resources/outlineProjection";
import {assumeCanonicalResourceRef} from "@/lib/sharing/targets";
import type {ActionDescriptor} from "@/lib/ui/actionDescriptor";
import type {TargetActivationEvent} from "@/lib/ui/targetActivation";
import {cx} from "@/lib/ui/cx";
import {OpenOutlineScopes, ParentOutlineScope} from "@/lib/resourceGraph/openOutlineScopes";
import {OutlineEmbeddingOccurrence} from "@/lib/notes/editorHost";
import RemoteConnections, {useRemoteConnections} from "@/components/connections/RemoteConnections";
import ContextualActionMenu, {type ContextActionSection} from "./ContextualActionMenu";
import {useWholeSource} from "./ExcerptDisclosure";
import {lemma, Passage} from "./Passage";
import {PreparedResourcesContext} from "@/lib/resources/preparedResources";
import { authoredItem } from "@/lib/notes/presentation";
import ResourceBody from "./ResourceBody";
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
  | {kind: "link"; linkId: string; parentLabel: string; unlink(): void}
  | {kind: "edge"; edge_id: string; origin: ResolvedConnection["origin"]; mutation: ConnectionMutation | null;
    creation: ResolvedConnection["creation"]}
  | null;
type Shared = {
  occurrenceKey: string;
  incoming: Incoming;
  connection?: ResolvedConnection;
  occurrenceLabel?: string;
  onChanged?: () => void;
  /** The host shows this passage already: the row is its quote, with no provenance. */
  inSource?: boolean;
  /** Occurrence verbs for the right menu; `omitResourceActions` drops any resource verb they replace. */
  rowActions?: ContextActionSection["actions"];
  sourceContent?: ReactNode;
  resourceDetails?: ReactNode;
  details?: ReactNode;
  omitResourceActions?: readonly string[];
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
  passage?: ExcerptView;
  href: string | null;
  primary: ReactNode;
  actionRef?: string;
  activation?: Item["activation"];
  missing?: boolean;
  mediaKind?: ReturnType<typeof itemMediaKind>;
  readingKey?: string;
  /** A local highlight's id; its annotation body remains distinct from related resources. */
  highlightId: string | null;
  status: ReactNode;
  annotation?: {resource: ResourceProjection; editable: boolean};
}

/** A server fact's removal, when its owner offers one; local links unlink through their outline. */
function factRemoval(incoming: Extract<Incoming, {kind: "edge"}>): {id: string; label: string; command: FactRemovalCommand} | null {
  const mutation = incoming.mutation;
  if (mutation === null) return null;
  return {id: mutation.kind, label: "remove suggested connection",
    command: {kind: "remove_fact", edge_id: incoming.edge_id}};
}

export default function ResourceOutlineRow({item, resourceRef, resource, ...shared}: Props) {
  shared.readingRef = item?.preview.body.kind === "passage" ? shared.readingRef ?? item.preview.body.reading_ref : shared.readingRef ?? null;
  if(item!==undefined&&shared.historical)return <RemoteRow {...shared} item={item}/>;
  if(item!==undefined)return item.authored_by_viewer&&hasAuthoredContent(item.ref)?<LocalRow {...shared} authoredByViewer subject={item.ref}/>:<RemoteRow {...shared} item={item}/>;
  // a link's projection can be a source stub.
  if(resource!==undefined)return resource.authored_by_viewer?<AuthoredRow {...shared} subject={resource.ref} resource={resource} answered excerptAlreadyRead={false} status={null}/>:<ReferenceRow {...shared} subject={resource.ref}/>;
  return <LocalRow {...shared} subject={resourceRef!}/>;
}

/** A row whose host already holds the complete published source. */
export function ResourceOutlineSourceRow({item, identity, children, ...props}: Shared & {
  item: Schema<"ReaderEvidenceSourceItemOut">;
  identity: string;
  children: ReactNode;
}) {
  const {ref, action_ref: actionRef, label, activation, source} = item;
  const {href} = activation;
  const bibliography = sourceBibliographyMetadata(source);
  const location = href === null ? null : source?.location_label?.trim();
  return <Occurrence {...props} presentation={{
    ref, label, href, actionRef, activation, highlightId: null,
    readingKey: JSON.stringify([identity, actionRef, source?.ref ?? null, activation]),
    primary: <>
      <div className={styles.reference}>
        <PrimaryLink href={href} label={label}>{source?.title?.trim() || label}</PrimaryLink>
        {bibliography.length ? <span className={factualStyles.bibliography}><span className={styles.separator} aria-hidden="true"> · </span>
          <ResourceMetadata parts={bibliography} linkSource/></span> : null}
      </div>
      {children}
    </>,
    status: location ? <div className={styles.metadata}>{location}</div> : null,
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
function PrimaryLink({href, label, children}: {href: string | null; label: string; children: ReactNode}) {
  const runtime = usePaneRuntime();
  if (href === null) return children;
  const activate = (event: TargetActivationEvent) => activateTargetLink({event, runtime, target: {href, labelHint: label}});
  return <a className={styles.primaryLink} href={href} aria-label={`open ${label}`} data-workspace-rich-target="true"
    onClick={activate} onKeyDown={activate}>{children}</a>;
}

function OutlinePassage({item, historical, alreadyRead = false}: {item: Item; historical?: boolean; alreadyRead?: boolean}) {
  const whole = useWholeSource(item, historical || alreadyRead);
  const body = item.preview.body;
  if (body.kind !== "passage") throw new TypeError("outline passage requires a passage");
  const href = item.activation.href;
  return <Passage excerpt={body.excerpt} color={body.color} door={href === null ? null : {target: {href}}} density={{kind: "clamped", lines: 3, whole}}/>;
}

/** A server item's presentation; shared so a by-ref row keeps one Occurrence while its item arrives. */
function remotePresentation(item: Item, props: Shared): Presentation {
  const metadata = resourceMetadata({item, occurrenceLabel: props.occurrenceLabel});
  const activation = item.activation, body = item.preview.body;
  const unavailable = activation.unavailable_reason === "location_unavailable" ? "quoted location unavailable"
    : activation.unavailable_reason === "source_unavailable" ? "source unavailable" : null;
  const content = body.kind === "passage" ? <OutlinePassage item={item} historical={props.historical}/>
    : <ResourceBody body={body} full/>;
  const quote = props.inSource && body.kind === "passage" ? body : null;
  const title = item.preview.source?.title?.trim();
  const parts = metadata.parts.filter(({key}) => quote ? key !== "source" && key !== "location"
    : key !== "source" || body.kind !== "passage");
  return {
    ref: item.ref, label: item.label, href: activation.href, actionRef: item.action_ref,
    ...(body.kind === "passage" ? {passage: body.excerpt} : {}),
    activation, missing: item.missing, mediaKind: itemMediaKind(item), highlightId: null,
    linkSource: itemLinkSource(item, props.readingRef),
    ...(body.kind === "passage" && !item.ref.startsWith("passage_anchor:") ? {
      readingKey: JSON.stringify([item.action_ref, item.preview.source?.ref ?? null, body.excerpt, body.capture_revision, activation]),
    } : {}),
    primary: quote ? content : <div className={styles.reference}>
        {body.kind === "passage" ? <>{title ? <span dir="auto">{title}</span> : null}{content}</>
          : <PrimaryLink href={activation.href} label={item.label}>{content}</PrimaryLink>}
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
  return <Occurrence {...props} presentation={remote.status === "ready" ? {...remotePresentation(remote.data, props), ref: props.subject} : {
    ref: props.subject, label,
    href: stub ? localReadingHref(stub) : null, highlightId: null,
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
  const href = resource ? localReadingHref(resource, props.readingRef) : null;
  const sourceLabel = heldSource ? prepared!.get(sourceRef!)?.resource : source.data?.rows[0]?.resource;
  const primary = !resource ? answered ? <Fact line={{fact: `this ${type} isn’t on this device.`}}/> : null
    : resource.kind === "note" ? editable ? <BoundNoteEditor noteRef={props.subject} label={`edit note: ${label}`} editable/>
      : <NoteBodyPreview body={parseBody(resource.body_pm_json)}/>
    : resource.kind === "page" ? editable ? <BoundPageTitleEditor pageRef={props.subject} label={`edit page title: ${label}`} editable
      placeholder={resource.local_date ?? "untitled page"}/> : <span data-resource-primary className={factualStyles.named}>{label}</span>
    : resource.excerpt !== null ? <div className={props.inSource ? undefined : styles.reference}>
      {sourceLabel ? <span dir="auto">{localResourceLabel(sourceLabel)}</span> : null}
      <OutlinePassage item={authoredItem(resource, props.readingRef ?? null, href)} alreadyRead={excerptAlreadyRead || props.inSource}/>
    </div>
    : <span data-resource-primary className={factualStyles.named}>{label}</span>;
  return <Occurrence {...props} presentation={{
    ref: props.subject, label, href, primary,
    ...(resource?.excerpt ? {passage: resource.excerpt} : {}),
    linkSource: resource?.visible ? directLinkSource(resource.ref, label) : null,
    highlightId: resource?.kind === "highlight" ? parsed.id : null,
    ...(resource?.kind === "highlight" ? {annotation: {resource, editable}} : {}),
    status: <>{status}{resource?.excerpt && href === null ? <p className={styles.status}>source not on this device</p> : null}</>,
  }}/>;
}

function Occurrence({presentation, occurrenceKey, incoming, connection, onChanged,
  sourceContent, resourceDetails, details, rootProps, rowRef,
  historical = false, editable: _editable = true, annotationFocusRequest = null, onAnnotationClose, rowActions, inRow = false, ...props}: Shared & {presentation: Presentation}) {
  const {ref, href, actionRef, activation, missing, highlightId} = presentation;
  const parsed = parseResourceRef(ref);
  // justify-defect: every occurrence names a canonical displayed resource.
  if (parsed === null) throw new Error(`invalid canonical resource ref: ${ref}`);
  const type = resourceType(parsed.scheme, presentation.mediaKind ?? null);
  const identity = resourceTypeName(type);
  const label = presentation.label ?? identity;
  const passage = presentation.passage;
  const lang = passage?.kind === "content" ? passage.body.lang ?? undefined : undefined;
  const head = passage ? lemma(label, lang, 6, 2).head : null;
  const controlName = head ?? label;
  const marker = parsed.scheme === "note_block" ? "•" : <ResourceTypeIcon type={type}/>;
  const runtime = usePaneRuntime();
  const touch = useTouchCapable();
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
  const removal = incoming?.kind === "edge" && writing !== null && !historical ? factRemoval(incoming) : null;
  async function toggle() {
    if (disclosureDisabled) return;
    if (open && props.beforeCollapse && !await props.beforeCollapse()) return;
    if (open && element.current?.contains(document.activeElement)) arrow.current?.focus({preventScroll: true});
    if (open) openScopes?.close(occurrenceKey);
    if (outline) outline.toggle(occurrenceKey, !open); else setLocalOpen(!open);
  }
  function removeFact() {
    if (!removal || !removals) return;
    const row = element.current;
    const fallback = row?.closest("[data-outline-scope]")?.querySelector<HTMLElement>('ul[tabindex="-1"]');
    const neighbours = fallback && row?.parentElement !== fallback ? [fallback]
      : [row?.nextElementSibling, row?.previousElementSibling, row?.parentElement?.closest("li")].flatMap(node => node
        ? [outlineRowFocusTarget(node as HTMLElement)] : []);
    if (fallback && !neighbours.includes(fallback)) neighbours.push(fallback);
    removals.remove(occurrenceKey, removal.command, untouched => {
      const ownsFocus = untouched && (row?.contains(document.activeElement) || document.activeElement === document.body);
      onChanged?.();
      outline?.refreshChildren();
      if (ownsFocus) neighbours.find(node => node.isConnected)?.focus({preventScroll: true});
    });
  }
  const commands: ActionDescriptor[] = [];
  if (incoming?.kind === "link" && !historical) commands.push({kind: "command", id: "Resource.Relation.unlink",
    label: `Unlink from ${incoming.parentLabel}`, icon: <Icon.Remove size={16} aria-hidden="true" />, restoreFocusOnClose: false, onSelect: () => incoming.unlink()});
  if (removal) commands.push({kind: "command", id: `Resource.Relation.${removal.id}`, label: removal.label, icon: <Icon.Remove size={16} aria-hidden="true" />,
    disabled: unsettled, busy, disabledReason: busy ? "removing" : undefined,
    restoreFocusOnClose: false, onSelect: removeFact});
  const made = incoming?.kind === "edge" ? incoming.creation : null;
  if (made) commands.push({kind: "link", id: "Resource.Creation", label: "View creation", icon: null,
    href: made.message_id
      ? `/librarian?message=${made.message_id}`
      : `/settings/librarian?generation_id=${made.generation_id}&tool_call_id=${made.tool_call_id}#writes`});
  const bullet = (context: Partial<ActionMenuContextAnchorProps>) => href ? <a
    {...context} data-outline-bullet="true" className={cx(styles.control, styles.bullet)} href={href}
    aria-label={head ?? `open ${identity}: ${label}`} lang={lang} data-workspace-rich-target="true" data-row-focusable="true"
    onClick={event => activateTargetLink({event, runtime, target: {href, labelHint: label}})}
    onKeyDown={event => {context.onKeyDown?.(event); if (!event.defaultPrevented)
      activateTargetLink({event, runtime, target: {href, labelHint: label}});}}>{marker}</a>
    : <button {...context} type="button" disabled={commands.length === 0} data-outline-bullet="true"
      className={cx(styles.control, styles.bullet)} aria-label={`actions for ${identity}: ${controlName}`} lang={lang} data-row-focusable="true">{marker}</button>;
  const disclosure = terminal ? <button ref={attachDisclosure} type="button" className={styles.control}
    disabled={disclosureDisabled} aria-label={`show earlier occurrence of ${controlName}`}
    onClick={() => outline?.reveal(projection.target)} data-row-focusable="true"><Icon.Locate size={14}/></button>
    : hasChildren ? <button ref={attachDisclosure} type="button" className={styles.control}
      aria-label={`${open ? "collapse" : "expand"} linked resources for ${controlName}`} aria-expanded={open}
      aria-controls={open ? childrenId : undefined} disabled={missing === true || disclosureDisabled}
      onClick={toggle} data-row-focusable="true"><Icon.Disclose open={open} size={14}/></button>
    : null;
  const anchor = commands.length ? <ContextualActionMenu navigation={null} title={label} subjectKey={`relationship:${occurrenceKey}`}
    sections={[{id: "Occurrence", actions: commands}]}
    label={`relationship actions for ${controlName}`} renderContextAnchor={bullet}/> : bullet({});
  if (projection.kind === "omit") return null;
  return <ResourceBranch value={childrenBranch}>
    <li {...rootProps} ref={attachRow} className={cx(styles.row, props.inSource && styles.inSource, inRow && styles.inRow, rootProps?.className)}
      tabIndex={rootProps?.tabIndex ?? 0} aria-label={rootProps?.["aria-label"] ?? `outline item: ${passage ? identity : label}`}
      data-outline-occurrence={occurrenceKey} data-resource-ref={ref}>
      <div className={styles.head}>
        {inRow ? null : anchor}
        <div className={styles.content}>
          {presentation.primary}
          {presentation.annotation ? <HighlightAnnotation highlightRef={ref} resource={presentation.annotation.resource}
            rest={rested.current} occurrenceKey={occurrenceKey} editable={presentation.annotation.editable}
            focusRequest={annotationFocusRequest} onFocused={onAnnotationClose} outline={annotationOutline}
            onPrepareOutline={() => setAnnotationActive(true)}/> : null}
          {sourceContent}
          {presentation.status}
          {resourceDetails}
          {connection?.rationale ? <div className={styles.details}><MachineText variant="inline" origin={{label: "librarian"}}>
            {connection.rationale}</MachineText></div> : null}
          {details}

        </div>
        <div className={styles.actions}><ContextualActionMenu omitResourceActions={props.omitResourceActions}
          linkSource={props.linkSource === undefined ? presentation.linkSource ?? null : props.linkSource}
          title={label} subjectKey={occurrenceKey} resourceRef={assumeCanonicalResourceRef(actionRef ?? ref)}
          navigation={activation === undefined ? null : {
            key: `${occurrenceKey}:${JSON.stringify(activation)}`,
            fork: touch && runtime && activation.kind === "route" && activation.href !== null
              ? paneForkLink({ runtime, target: { href: activation.href, labelHint: label }, disabledReason: null }) : null,
          }} showSourceSubject={actionRef !== undefined && actionRef !== ref}
          sections={rowActions ? [{id: "Occurrence", actions: rowActions}] : []} label={`more actions for ${controlName}`}/>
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

"use client";
/** A single native editing host renders every disclosed authored occurrence.
 * Branch components read data only; the root controls document admission. */
import {createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode} from "react";
import {ResourceBranch, ResourceOutlineContext} from "@/components/resources/ResourceOutlineList";
import Dialog from "@/components/ui/Dialog";
import {useCopyFeedback} from "@/components/ui/useCopyFeedback";
import {Announcement} from "@/components/feedback/Announcement";
import {Hold, useOutcome} from "@/components/feedback/Feedback";
import {Fact} from "@/components/feedback/Fact";
import {Ruling} from "@/components/feedback/Ruling";
import {keepsNoticeTouchFocus} from "@/components/feedback/Slips";
import {useStage, type CommandVerb} from "@/components/feedback/stage";
import {OutlineEmbeddingOccurrence, useEditorDraft} from "@/lib/notes/editorHost";
import {useWordsAtRisk, useWritingRuntime} from "@/lib/notes/hooks";
import {useAuthoredAccountId, useAuthoredStore, useFoldMemory} from "@/lib/authored/provider";
import {OutlineController, OutlineActionRefusal, type BranchRequest, type OutlineSession, type RootField, type RootObservation} from "@/lib/notes/outlineController";
import {OutlinePendingInput} from "@/lib/notes/outlinePending";
import {OutlineHistory} from "@/lib/notes/structure";
import {projectOutlineWindow} from "@/lib/notes/outlineWindow";
import {OutlinePresentationAllowance} from "@/lib/notes/outlinePresentationAllowance";
import {OutlineHistoryAllowance} from "@/lib/notes/outlineHistoryAllowance";
import {OpenOutlineScopes, type OpenOutlineScope} from "@/lib/resourceGraph/openOutlineScopes";
import {useOpenScopeSearch} from "@/lib/notes/openScopeSearch";
import {WorkHistoryContext} from "@/lib/notes/work";
import {WorkConversionError, WorkJoinError, WorkUnavailableError} from "@nexus/authored/types";
import {usePaneAnchorGeometry, usePaneBeforeLayout, usePaneInputLease, usePaneRevealAnchor, usePaneScrollMotion, usePaneVisitRetained} from "@/lib/workspace/paneReturnMemento";
import {usePaneOutlineCommands} from "@/lib/panes/paneChrome";
import {activateTargetLink} from "@/lib/panes/targetLinkActivation";
import {useLatestWorkspace} from "@/lib/workspace/store";
import {routeFor} from "@/lib/resources/localResource";
import {useNativeKeyboardVisibility} from "@/lib/ui/useKeyboardInset";
import {ClipboardWriteUnavailableError} from "@/lib/ui/copyText";
import {useRenderEnvironment} from "@/lib/renderEnvironment/provider";
import {useReaderProfile} from "@/lib/reader/ReaderProfileContext";
import {readerType} from "@/lib/reader/typography";
import {useWorkGuard} from "@/lib/unsavedWork";
import {LocalCommitError, isAuthoredStorageFailure} from "@/lib/notes/runtime";
import {emptyBody} from "@nexus/authored/body";
import type {Intent} from "@nexus/authored/commands";
import type {FocusSelection} from "@/lib/notes/editorTypes";
import type {WritingDocument} from "@/lib/notes/runtime";
import NoteEditor, {type NoteEditorHandle} from "./NoteEditor";
import OutlineDrag from "./OutlineDrag";
import OutlineEditorRows from "./OutlineEditorRow";
import AuthoredReadFailure from "./AuthoredReadFailure";
import {useAuthoredPaneRoot, type RootPresentation} from "./AuthoredPaneRoot";
import styles from "./LocalOutline.module.css";

export interface LocalOutlineHandle {
  append(): Promise<void>;
  focusRoot(resolve?: (document: WritingDocument) => FocusSelection, mayFocus?: () => boolean): Promise<void>;
  focusNote(ref: string, signal?: AbortSignal): Promise<boolean>;
  focusFirst(mayFocus?: () => boolean): Promise<void>;
}
type Props = {rootRef: string; rootMode?: "canonical-page" | "canonical-note" | "page-authoring"; rootField?: RootField; prelude?: readonly Intent[]; apiRef?: React.RefObject<LocalOutlineHandle | null>;
  filter?: string; occurrencePrefix?: string; attached?: boolean; historyAllowance?: OutlineHistoryAllowance | null; presentationAllowance?: OutlinePresentationAllowance | null; rootPresentation?: RootPresentation; initialRows?: 1 | 32;
  onControllerReady?(controller: OutlineController | null): void; childrenVisible?: boolean; quietOpening?: boolean; revealHostRoot?(): void};
const EMPTY_INTENTS: readonly Intent[] = [];
const SharedOutline = createContext<OutlineController | null>(null);
type Session = OutlineSession & {input: OutlinePendingInput; revision: number; remoteScopes: ReadonlyMap<string, OpenOutlineScope>};
const pendingRisk = (value: {input: OutlinePendingInput}) => value.input.risk();

export default function LocalOutline(props: Props) {
  const inherited = useContext(SharedOutline);
  if (inherited) return props.childrenVisible === false ? null : <EmbeddedBranch controller={inherited} rootRef={props.rootRef} prefix={props.occurrencePrefix ?? props.rootRef}/>;
  return <OutlineRoot {...props}/>;
}

export type OutlineRootMetadata =
  | {ref: string; known: false; resource: null; store_revision: null}
  | RootObservation;
export interface LocalOutlineRoot {
  rootEditor: ReactNode | null;
  rootTitle: string | null;
  rootReady: boolean;
  rootRead: OutlineRootMetadata;
  opening: "pending" | "ready" | "failed";
  error: unknown | null;
  pending: boolean;
  retry(): void;
  /** The session's first content is on screen: every window it first requested, the root's and each open branch's, painted or
   * failed. A pane's return position waits for it; it stays true for the controller afterwards. */
  ready: boolean;
  controller: OutlineController | null;
  retainSession: boolean;
  showTitle(): void;
  view: ReactNode;
}
function OutlineRoot(props: Props) {return useLocalOutlineRoot({...props, primaryWriting: false}).view;}

/** The route and editing host consume one root read; descendants retain their
 * own collectors. Canonical root metadata survives paging and refresh failure. */
export function useLocalOutlineRoot({rootRef, rootMode, rootField, prelude = EMPTY_INTENTS, apiRef, filter = "", occurrencePrefix = rootRef, onControllerReady, childrenVisible = true,
  attached = true, historyAllowance = null, presentationAllowance = null, rootPresentation = "paper", initialRows = 32, quietOpening = false, revealHostRoot, primaryWriting}: Props & {primaryWriting: boolean}): LocalOutlineRoot {
  const canonicalRoot = rootMode === "canonical-page" ? "page" : rootMode === "canonical-note" ? "note" : null;
  const runtime = useWritingRuntime();
  const stage = useStage(), workspace = useLatestWorkspace();
  const {say: reportRefusal} = useOutcome();
  const onDisplacedNote = useCallback((ref: string, reason: string) => {
    const href = routeFor(ref);
    if (href === null) throw new Error("Displaced writing needs a permanent address");
    const key = `displaced-note:${ref}`;
    stage.hold({key, owner: {address: {kind: "Workspace"}}, frame: null, risk: false, attempt: 0,
      line: {fact: "the note is saved on this device.", reason}, verbs: [
        {label: "open note", href, onActivate: event => {
          const current = workspace();
          const result = activateTargetLink({event, target: {href}, runtime: {
            activateTarget: input => current.activateWorkspaceTarget({...input, originPaneId: current.state.active_primary_pane_id}),
          }});
          if (result === "handled-default" || result === "handled-new-pane") stage.dismiss(key);
          return result;
        }},
        {label: "dismiss", commandKey: "DismissDisplacedNote", run: () => stage.dismiss(key)},
      ]});
  }, [stage, workspace]);
  const guard = useWorkGuard();
  const accountId = useAuthoredAccountId();
  const foldMemory = useFoldMemory();
  const beforeLayout = usePaneBeforeLayout();
  const revealAnchor = usePaneRevealAnchor();
  const paneInputLease = usePaneInputLease();
  // Materializing a new page rekeys these pane callbacks within the same editing session.
  const pane = useRef({beforeLayout, revealAnchor, paneInputLease});
  useLayoutEffect(() => {pane.current = {beforeLayout, revealAnchor, paneInputLease};}, [beforeLayout, revealAnchor, paneInputLease]);
  const retained = usePaneVisitRetained();
  const inherited = useContext(ResourceBranch);
  const branch = useMemo(() => inherited.ancestors.has(rootRef) ? inherited
    : {...inherited, ancestors: new Map(inherited.ancestors).set(rootRef, {kind: "root"} as const)}, [inherited, rootRef]);
  const [revision, setRevision] = useState(0);
  const notify = useCallback(() => setRevision(value => value + 1), []);
  const pending = useEditorDraft<Session>(`Outline.Session:${occurrencePrefix}`, () => ({input: new OutlinePendingInput(), revision: 0, opened: new Set(), seen: new Set(), identities: new Map(), remoteScopes: new Map()}), pendingRisk);
  const setPending = pending.set;
  const changed = useCallback(() => setPending(value => ({...value, revision: value.revision + 1})), [setPending]);
  const [failure, setFailure] = useState<unknown | null>(null);
  const [mounted, setMounted] = useState<{id: string; controller: OutlineController} | null>(null);
  const [editor, setEditor] = useState<OutlineController | null>(null);
  const [painted, setPainted] = useState<OutlineController | null>(null);
  const [presented, setPresented] = useState(attached);
  const input = pending.value.input;
  const current = mounted?.controller.runtime === runtime && mounted.controller.pending === input && mounted.controller.rootRef === rootRef && mounted.controller.rootBranch === branch ? mounted : null;
  const [metadata, setMetadata] = useState<{accountId: string | null; root: OutlineRootMetadata}>(() => ({accountId, root: {ref: rootRef, resource: null, store_revision: null, known: false}}));
  const rootRead = metadata.accountId === accountId && metadata.root.ref === rootRef ? metadata.root : {ref: rootRef, resource: null, store_revision: null, known: false} as const;
  const received = useCallback((root: RootObservation) => {
    setMetadata(previous => previous.accountId === accountId && previous.root.ref === root.ref && previous.root.store_revision !== null &&
      BigInt(previous.root.store_revision) > BigInt(root.store_revision) ? previous : {accountId, root});
  }, [accountId]);
  const configuredField = useMemo(() => rootField?.inspection && rootField.inspection.text !== rootRead.resource?.body_text ? {...rootField, inspection: null} : rootField, [rootField, rootRead.resource?.body_text]);
  useLayoutEffect(() => {
    if (foldMemory === null) return;
    const history = new OutlineHistory(runtime, setFailure, historyAllowance ?? new OutlineHistoryAllowance(), notify,
      canonicalRoot === "page" ? {kind: "await-root", ref: rootRef} : {kind: "bound", ref: rootMode === "page-authoring" ? rootRef : null});
    const controller = new OutlineController(runtime, history, input, rootRef, branch, configuredField, prelude, notify, changed, guard, pending.value, presentationAllowance ?? new OutlinePresentationAllowance(notify),
      (anchor, focus) => pane.current.revealAnchor(`outline:${occurrencePrefix}`, anchor, focus), retained ? () => pane.current.paneInputLease() : null,
      initialRows, primaryWriting, foldMemory, canonicalRoot, reportRefusal, onDisplacedNote);
    controller.beforeLayout = () => pane.current.beforeLayout();
    setMounted({id: crypto.randomUUID(), controller});
    if (apiRef) apiRef.current = controller;
    return () => {if (apiRef?.current === controller) apiRef.current = null; controller.close(); history.close();};
    // Presentation and latent-page props update the mounted session below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runtime, input, rootRef, rootMode, canonicalRoot, branch, notify, changed, guard, historyAllowance, presentationAllowance, occurrencePrefix, retained, initialRows, primaryWriting, foldMemory, reportRefusal, onDisplacedNote]);
  const controller = current?.controller ?? null;
  useLayoutEffect(() => {if (controller) controller.revealHostRoot = revealHostRoot ?? null;}, [controller, revealHostRoot]);
  useLayoutEffect(() => {
    if (attached) setPresented(true);
    else if (!controller || controller.releasePresentation()) setPresented(false);
  }, [attached, controller, revision]);
  const presentation = useAuthoredPaneRoot(controller, configuredField, rootPresentation);
  const type = readerType(useReaderProfile());
  usePaneAnchorGeometry({scope: `outline:${occurrencePrefix}`, geometry: controller?.readLayout().geometry ?? null, ready: true});
  useLayoutEffect(() => {onControllerReady?.(controller); return () => onControllerReady?.(null);}, [controller, onControllerReady]);
  const rootAvailable = canonicalRoot === null || rootRead.resource !== null && controller?.rootDocument != null;
  const showChildren = childrenVisible && rootAvailable;
  useLayoutEffect(() => {controller?.refresh();}, [controller, showChildren]);
  const wrap = (node: ReactNode) => <SharedOutline value={controller}><ResourceBranch value={branch}>{node}</ResourceBranch></SharedOutline>;
  const rootEditor = presented && rootAvailable && presentation.rootEditor !== null ? wrap(presentation.rootEditor) : null;
  const view = current && presented ? <div hidden={!showChildren} className={rootField && rootPresentation === "paper" ? styles.paper : undefined}>
    <MountedOutline key={current.id} controller={current.controller} pending={pending}
    rootRef={rootRef} rootField={configuredField} filter={filter} occurrencePrefix={occurrencePrefix} failure={failure} setFailure={setFailure}
    received={received} onReady={setEditor} quietOpening={quietOpening}/></div>
    // Before the session mounts, its ruling stands in the session's own type, whatever hosts the outline.
    : presented && !quietOpening && canonicalRoot === null ? <div {...type}><Ruling/></div> : null;
  if (current && rootAvailable && painted !== current.controller && editor === current.controller && current.controller.structureReady &&
    [...current.controller.requests.keys()].every(id => current.controller.windows.has(id) || current.controller.branchRead(id).error !== null)) setPainted(current.controller);
  const read = controller?.branchRead(input.root_id);
  const opening = !presented ? "pending" : rootAvailable && controller?.windows.has(input.root_id) ? "ready" : read?.error != null ? "failed" : "pending";
  return {opening, rootEditor, rootTitle: presentation.rootTitle, rootReady: presentation.rootReady, rootRead, error: read?.error ?? null, pending: read?.pending ?? false,
    retry: () => read?.retry(), ready: current !== null && painted === current.controller, controller,
    retainSession: controller?.retainsSession() ?? false, showTitle: presentation.showTitle, view};
}

function MountedOutline({controller, pending, rootRef, rootField, filter, occurrencePrefix, failure, setFailure, received, onReady, quietOpening}: {
  controller: OutlineController; pending: ReturnType<typeof useEditorDraft<Session>>;
  rootRef: string; rootField: RootField | undefined; filter: string; occurrencePrefix: string; failure: unknown | null;
  setFailure: React.Dispatch<React.SetStateAction<unknown | null>>;
  received(root: RootObservation): void; onReady(controller: OutlineController | null): void; quietOpening: boolean;
}) {
  const resources = useContext(ResourceOutlineContext);
  const motion = usePaneScrollMotion();
  useLayoutEffect(() => controller.setMotion(motion), [controller, motion]);
  useLayoutEffect(() => controller.readLayout().geometry.refreshRange?.());
  controller.platform = useRenderEnvironment().platform;
  const {say} = useOutcome();
  const [manualCopy, setManualCopy] = useState<string | null>(null);
  const copied = useCopyFeedback(pending.owner);
  const copy = (text: string) => copied.copy(text).then(() => setManualCopy(null), (error: unknown) => {
    if (error instanceof ClipboardWriteUnavailableError) setManualCopy(text); else setFailure(error);
  });
  const history = controller.history;
  useLayoutEffect(() => {
    const geometry = controller.readLayout().geometry;
    const frame = geometry.read();
    if (!frame) return;
    const update = () => geometry.refreshRange?.();
    frame.scrollport.addEventListener("scroll", update, {passive: true});
    const resize = new ResizeObserver(update); resize.observe(frame.scrollport);
    update();
    return () => {frame.scrollport.removeEventListener("scroll", update); resize.disconnect();};
  }, [controller]);
  const editorReady = useCallback((handle: NoteEditorHandle | null) => {controller.setHandle(handle); onReady(handle ? controller : null);}, [controller, onReady]);
  useLayoutEffect(() => {controller.setFilter(filter); controller.revealExternal = resources?.reveal ?? null; controller.rootField = rootField; controller.refresh();}, [controller, filter, pending.value.revision, rootField, resources?.reveal]);
  const filterText = filter.trim(), disclosure = controller.disclosureKey();
  const setPending = pending.set;
  const remember = useCallback((id: string, scope: OpenOutlineScope) => setPending(value => {
    if (JSON.stringify(value.remoteScopes.get(id)) === JSON.stringify(scope)) return value;
    return {...value, remoteScopes: new Map(value.remoteScopes).set(id, scope)};
  }), [setPending]);
  const close = useCallback((id: string) => setPending(value => {
    const next = new Map(value.remoteScopes);
    for (const key of value.remoteScopes.keys()) {
      for (let parent: string | null = key; parent !== null; parent = value.remoteScopes.get(parent)?.parent ?? null) {
        if (parent === id) {next.delete(key); break;}
      }
    }
    return next.size === value.remoteScopes.size ? value : {...value, remoteScopes: next};
  }), [setPending]);
  const scopes = useMemo(() => new Map([...pending.value.remoteScopes].filter(([, scope]) => controller.scopeDisclosed(scope.owner))),
    // Disclosure keys include the controller's current open branches.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [controller, disclosure, pending.value.remoteScopes]);
  const remote = useOpenScopeSearch(filterText, scopes);
  const [structureAttempt, retryStructure] = useState(0);
  const [structureError, setStructureError] = useState<unknown | null>(null);
  const ownerKey = JSON.stringify([...remote.owners].sort());
  useEffect(() => controller.observeStructure(filterText, new Set(JSON.parse(ownerKey)), setStructureError),
    [controller, filterText, disclosure, ownerKey, structureAttempt]);
  useEffect(() => {
    const intent = (event: Event) => {
      if (!event.isTrusted || controller.inertInput(event)) return;
      controller.revoke();
      controller.revealTouchCommands(event);
      if (event instanceof KeyboardEvent && event.key === "Tab" && !event.altKey && !event.ctrlKey && !event.metaKey && !event.isComposing)
        controller.armNativeEntry();
      if (event instanceof PointerEvent && !keepsNoticeTouchFocus(event) && !controller.ownsInteraction(event.target))
        controller.withdraw();
    };
    document.addEventListener("pointerdown", intent, true); document.addEventListener("keydown", intent, true); document.addEventListener("beforeinput", intent, true);
    return () => {document.removeEventListener("pointerdown", intent, true); document.removeEventListener("keydown", intent, true); document.removeEventListener("beforeinput", intent, true);};
  }, [controller, pending.value.input.root_id]);
  const keyboard = useNativeKeyboardVisibility();
  const previousKeyboard = useRef(keyboard);
  useEffect(() => {
    const before = previousKeyboard.current; previousKeyboard.current = keyboard;
    if (keyboard === true) controller.setTouchCommandsVisible(true);
    else if (before === true && keyboard === false) controller.setTouchCommandsVisible(false);
  }, [controller, keyboard]);
  usePaneOutlineCommands(controller.publication());
  // A failed commit is the account's words at risk, not the outline's.
  const pendingError = pending.value.input.error instanceof LocalCommitError ? null : pending.value.input.error;
  const failed = failure instanceof LocalCommitError ? null : failure;
  const refusal = controller.error instanceof LocalCommitError ? null : controller.error;
  const pendingCopyAvailable = pendingError !== null && pending.value.input.copyText() !== null;
  const rootState = controller.branchRead(pending.value.input.root_id);
  const wordsAtRisk = useWordsAtRisk([rootRef, ...controller.documents.keys()]);
  // A command's outcome is one slip per error; no verb redoes a failed change, the person makes it
  // again. A failed change is said once and let go, so a later refusal speaks too. A refusal stands
  // while the controller holds it and retracts once it clears. Pending writing that failed is words
  // at risk, held below, and says nothing else meanwhile.
  useEffect(() => {
    if (failure === null || pendingError !== null) return;
    if (failed !== null) say({fact: failed instanceof WorkConversionError || failed instanceof WorkJoinError || failed instanceof WorkUnavailableError ? failed.message : "couldn’t change this outline on this device."});
    setFailure(null);
  }, [failure, failed, pendingError, say, setFailure]);
  useEffect(() => {
    if (refusal === null || pendingError !== null) return;
    return say(refusal instanceof OutlineActionRefusal ? refusal.line : {fact: "couldn’t change this outline on this device."});
  }, [refusal, pendingError, say]);
  // Caret movement can clear the controller's text without making a new occurrence.
  const announcementId = controller.announcementId;
  const announcement = useMemo(() => ({id: announcementId, text: controller.announcement}), [controller, announcementId]);
  const type = readerType(useReaderProfile());
  const defect = [pendingError, failed, refusal].find(error => error !== null && !(error instanceof OutlineActionRefusal) && !(error instanceof WorkConversionError) && !(error instanceof WorkJoinError) && !(error instanceof WorkUnavailableError) && !isAuthoredStorageFailure(error));
  if (defect !== undefined) throw defect;
  // A retry keeps its slip, and the caret its danger, until the retry settles.
  const retryPending: CommandVerb = {label: "retry", commandKey: "RetryPendingOutline", busy: pending.value.input.retrying, run: () => pending.value.input.retry()};
  const copyPending: CommandVerb = {label: "copy text", commandKey: "CopyPendingOutline", copied: copied.occurrence ?? undefined, run: () => {
    const text = pending.read().input.copyText();
    if (text !== null) void copy(text);
  }};
  return <WorkHistoryContext value={history}><SharedOutline value={controller}>
    <OpenOutlineScopes value={{filter: filterText, results: remote.results, remember, close, retry: remote.retry}}>
    <div {...type} className={styles.session} data-outline-session={pending.value.input.root_id} data-pane-return-scope={`outline:${occurrencePrefix}`} onFocusCapture={event => {
      if (event.target instanceof Element && event.target.matches('.ProseMirror') && event.target.closest("[data-reference-editor]")?.getAttribute("data-reference-editor") === `outline:${occurrencePrefix}`) controller.setFocused(true);
    }} onBlurCapture={event => {
      const next = event.relatedTarget;
      if (!(next instanceof Element && (next.closest(`[data-outline-session="${pending.value.input.root_id}"]`) || next.closest("[data-outline-commands]")))) controller.setFocused(false);
    }}><OutlineDrag controller={controller}>
      <Announcement text={announcement.text} level="Polite" occurrence={announcement}/>
      {pendingError !== null ? <Hold id={`outline-pending:${occurrencePrefix}`} attempt={pending.value.input.failures} risk line={{fact: "this note isn’t saved yet."}}
        verbs={pendingCopyAvailable ? [retryPending, copyPending] : [retryPending]}/> : null}
      <Dialog open={manualCopy !== null} title="copy text" onClose={() => setManualCopy(null)}>
        <p>select the text and copy it.</p><textarea readOnly value={manualCopy ?? ""} aria-label="pending outline text"/>
      </Dialog>
      {/* rows stand once the root's window is installed, not once it is read: its admission can fail */}
      {quietOpening ? null : rootState.error !== null ? <AuthoredReadFailure {...rootState} noun="linked items"/>
        : controller.windows.has(pending.value.input.root_id) && controller.structureReady ? null : <Ruling/>}
      <AuthoredReadFailure error={structureError} retry={() => retryStructure(attempt => attempt + 1)} noun="the outline index"/>
      {filterText && controller.structureReady && structureError === null && remote.complete && !remote.matches && !controller.hasFilteredRows ? <Fact line={{fact: "no linked items match this filter."}}/> : null}
      {[...controller.requests.values()].map(request => <BranchCollector key={request.parent_id} controller={controller} request={request} received={received}/>)}
      <NoteEditor editorKey={`outline:${occurrencePrefix}`} occurrenceKey={`outline:${occurrencePrefix}`} containingNoteRef={rootRef}
        projection={controller.projection} body={emptyBody()} revision={0} editable={!filter.trim()} label="edit linked items" wordsAtRisk={wordsAtRisk || pendingError !== null}
        history={{undo: history.undo, redo: history.redo, boundary: () => history.boundary()}}
        onEdit={() => {}} onEditorReady={editorReady}/>
      <OutlineEditorRows mounts={[...controller.mounts.values()]} rows={controller.chrome()} history={history}/>
    </OutlineDrag></div>
  </OpenOutlineScopes></SharedOutline></WorkHistoryContext>;
}

function BranchCollector({controller, request, received}: {controller: OutlineController; request: BranchRequest; received(root: RootObservation): void}) {
  const store = useAuthoredStore();
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt(value => value + 1), []);
  useLayoutEffect(() => {
    const {ref, branch} = request;
    const traversed = [...branch.traversedEdgeIds];
    const ranges = request.ranges ?? [{start_rank: null, cursor: request.cursor, anchor_link_id: request.anchor, limit: request.limit}];
    let occurrence: object | null = null;
    let release: (() => void) | undefined;
    const publish = (pending: boolean, error: unknown | null) => {
      occurrence = error === null ? null : occurrence ?? {};
      release = controller.publishRead(request, {pending, error, occurrence, retry});
    };
    const invalidated = () => {controller.invalidate(request); publish(true, null);};
    const failed = (error: unknown) => publish(false, error);
    invalidated();
    const stop = store.subscribe({kind: "outline_windows", ref, ranges, excluded_link_ids: traversed, entering_link_id: traversed.at(-1) ?? null},
      data => {
        try {
          if (data.outline_windows?.length !== ranges.length) throw new Error("outline windows result length mismatch");
          const windows = ranges.map((_, index) => projectOutlineWindow(data, ref, branch, index));
          const accepted = controller.acceptWindows(request, windows);
          if (accepted === null) return;
          publish(false, null);
          if (accepted.kind === "root") received(accepted.observation);
        } catch (error) {failed(error);}
      }, failed, invalidated, () => !controller.isDirectRequest(request));
    return () => {stop(); release?.();};
  }, [store, controller, request, retry, received, attempt]);
  return null;
}

function EmbeddedBranch({controller, rootRef, prefix}: {controller: OutlineController; rootRef: string; prefix: string}) {
  const branch = useContext(ResourceBranch);
  const owner = useContext(OutlineEmbeddingOccurrence);
  const branchKey = JSON.stringify([[...branch.ancestors], [...branch.traversedEdgeIds]]);
  useLayoutEffect(() => controller.attachEmbedded(prefix, rootRef, branch, owner),
    // Branch proof values own registration; freshly allocated maps do not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [controller, prefix, rootRef, branchKey, owner]);
  return null;
}

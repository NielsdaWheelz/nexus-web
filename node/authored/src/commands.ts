/** Commands freeze observed causal coverage and Yjs deltas once. A note create
 * carries its frozen initializer as body_update; preparation never remints it.
 * Retrying remerges identical bytes, never rereading delete coverage or
 * allocating another touch. An owned identity is not recreated; revival is an
 * explicit restore. */
import { generateKeyBetween, generateNKeysBetween } from "fractional-indexing";
import type { Change, Corpus, HighlightColor, PassageCapture, SourceCapture, LinkState, PageCredit, ResourcePatch, ResourceState, SelectionCapture, Stamp, Vector } from "./types.ts";
import { HighlightCaptureRefusal, emptyCorpus, WorkJoinError, WorkUnavailableError } from "./types.ts";
import { createNote, createTitle } from "./documents.ts";
import { captureRevision } from "./excerpt.ts";
import { canonicalSelection } from "./geometry.ts";
import { mergeChanges, readChangePrefix, counter, isVisible, projectResource } from "./merge.ts";
import { canonicalSerialization } from "./canonical.ts";
import { validatePageWorkTime } from "./validate.ts";
import { sortedEndpoints } from "./identity.ts";
import type { NoteBody } from "./body.ts";
import { lowerWork, type WorkIntent } from "./work.ts";
export type { WorkIntent } from "./work.ts";
export interface CommandContext { replica_id:string; command_seq:string; lamport:string }
export type Intent =
  | WorkIntent
  | { kind:"create_note"; ref:string; body_update:string }
  | { kind:"create_page"; ref:string; title:string; local_date:string|null }
  | { kind:"edit_body"; ref:string; body_update:string }
  | { kind:"edit_title"; ref:string; title_update:string }
  | { kind:"delete_resource"; ref:string; observed_touch:Vector }
  | { kind:"delete_joined_note"; ref:string; destination_ref:string; observed_touch:Vector }
  | { kind:"restore_resource"; ref:string }
  | { kind:"add_link"; link_id:string; endpoint_a:string; endpoint_b:string; position_a:string; position_b:string }
  | { kind:"restore_link"; link_id:string }
  | { kind:"unlink"; link_id:string; observed_add:Vector }
  | { kind:"restore_position"; link_id:string; endpoint_ref:string; expected:Stamp; position:string }
  | { kind:"move_link"; link_id:string; endpoint_ref:string; position:string }
  | { kind:"create_highlight"; ref:string; source_ref:string; selection:SelectionCapture; color:HighlightColor; body_update:string }
  | { kind:"update_highlight"; ref:string; selection:SelectionCapture|null; color:HighlightColor|null }
  /** A null revision requires a live mark without fixing its extent. */
  | { kind:"require_highlight_capture"; ref:string; revision:string|null }
  | { kind:"capture_passage"; anchor_id:string; source_ref:string; normalized_exact:string; prefix:string; suffix:string; capture:PassageCapture }
  | { kind:"capture_source"; source_ref:string; capture:SourceCapture }
  | { kind:"batch"; intents:Intent[] };
/** Freeze a note initializer before any asynchronous command preparation. */
export function createNoteIntent(ref:string, body:NoteBody): Extract<Intent,{kind:"create_note"}> {
  return {kind:"create_note",ref,body_update:createNote(body)};
}
export function createHighlightIntent(ref:string,source_ref:string,selection:SelectionCapture,color:HighlightColor,body:NoteBody): Extract<Intent,{kind:"create_highlight"}> {
  return {kind:"create_highlight",ref,source_ref,selection:structuredClone(selection),color,body_update:createNote(body)};
}
function newSelection(selection:SelectionCapture):SelectionCapture {
  if(selection.locator.type==="x_capture_offsets" && (selection.publication?.kind!=="x_capture" || selection.publication.capture_id!==selection.locator.capture_id)) throw new TypeError("New x selections require a matching capture publication");
  return canonicalSelection(selection);
}
function patchOf(r:ResourceState):ResourcePatch {
  switch(r.kind) {
    case "note": return {ref:r.ref,kind:"note",touch_vv:{},delete_vv:{},body_update:null,wake_invalidation_vv:{}};
    case "page": return {ref:r.ref,kind:"page",touch_vv:{},delete_vv:{},local_date:r.local_date,title_update:null,last_work_at_ms:null};
    case "highlight": return {ref:r.ref,kind:"highlight",source_ref:r.source_ref,selection:r.selection,color:r.color,touch_vv:{},delete_vv:{},body_update:null};
  }
}
export function prepareChange(context:CommandContext,intent:Intent,states:Corpus):Change {
  if(counter(context.command_seq)<1n||counter(context.lamport)<1n) throw new TypeError("Commands need positive causal counters");
  const change:Change={...emptyCorpus(),command_seq:context.command_seq,lamport:context.lamport,resources:[]};
  const stamp={lamport:context.lamport,replica_id:context.replica_id};
  const dot:Vector={[context.replica_id]:context.command_seq};
  const read = readChangePrefix(states, change);
  const knownResource=(ref:string):ResourceState|null=>read().resources.find(resource=>resource.ref===ref)??null;
  const resource=(ref:string):ResourceState=>{const r=knownResource(ref);if(!r)throw new TypeError(`Unknown resource ${ref}`);return r;};
  const link=(id:string):LinkState=>{const l=read().links.find(l=>l.link_id===id);if(!l)throw new TypeError(`Unknown link ${id}`);return l;};
  const register=<T>(value:T)=>({value,stamp});
  const add=(action:Intent):void=>{
    switch(action.kind) {
      case "capture_passage": change.passages.push({anchor_id:action.anchor_id,source_ref:action.source_ref,normalized_exact:action.normalized_exact,prefix:action.prefix,suffix:action.suffix,capture:register(action.capture)});return;
      case "capture_source": change.source_stubs.push({source_ref:action.source_ref,capture:register(action.capture)});return;
      case "batch": for(const child of action.intents)add(child);return;
      case "create_note": {
        const known=knownResource(action.ref);
        if(known){if(known.kind!=="note")throw new TypeError("Resource kind is immutable");return;}
        change.resources.push({kind:"note",ref:action.ref,touch_vv:dot,delete_vv:{},body_update:action.body_update,wake_invalidation_vv:{}});return;
      }
      case "create_page": {
        const known=knownResource(action.ref);
        if(known){if(known.kind!=="page"||known.local_date!==action.local_date)throw new TypeError("Resource kind and daily binding are immutable");return;}
        change.resources.push({kind:"page",ref:action.ref,touch_vv:dot,delete_vv:{},local_date:action.local_date,title_update:createTitle(action.title),last_work_at_ms:null});return;
      }
      case "edit_body": {
        const old=resource(action.ref);
        if(old.kind==="page")throw new TypeError("Body edit addresses a note or highlight");
        change.resources.push(old.kind==="note"
          ? {kind:"note",ref:old.ref,touch_vv:dot,delete_vv:{},body_update:action.body_update,wake_invalidation_vv:{}}
          : {kind:"highlight",ref:old.ref,source_ref:old.source_ref,selection:old.selection,color:old.color,touch_vv:dot,delete_vv:{},body_update:action.body_update});return;
      }
      case "edit_title": {
        const old=resource(action.ref);if(old.kind!=="page")throw new TypeError("Title edit addresses a page");
        change.resources.push({kind:"page",ref:old.ref,local_date:old.local_date,title_update:action.title_update,touch_vv:dot,delete_vv:{},last_work_at_ms:null});return;
      }
      case "delete_resource":
      case "delete_joined_note": {
        const old=resource(action.ref);
        if(action.kind==="delete_joined_note") {
          if(old.kind!=="note" || resource(action.destination_ref).kind!=="note" || old.ref===action.destination_ref)
            throw new TypeError("Join addresses two distinct notes");
          if(read().work_selections.some(row=>row.ref===old.ref ||
            (row.ref===action.destination_ref && row.designation.value.kind==="card"))) throw new WorkJoinError();
        }
        const removed = {...patchOf(old),delete_vv:action.observed_touch};
        if (removed.kind === "note") removed.wake_invalidation_vv = dot;
        change.resources.push(removed);return;
      }
      case "restore_resource":change.resources.push({...patchOf(resource(action.ref)),touch_vv:dot});return;
      case "set_work_designation":
      case "set_todo":
      case "set_habit_completion":
      case "set_card_answer":
      case "review_card":
      case "restore_card_answer":
      case "restore_card_review":
      case "restore_work_designation":
      case "restore_todo_lifecycle":
      case "restore_todo_due_date":
      case "restore_habit_completion": {
        const old=knownResource(action.ref);
        if(old!==null&&old.kind!=="note")throw new TypeError("Work addresses an owned note");
        if(old===null||!isVisible(old.touch_vv,old.delete_vv)) {
          // Conditional history cannot restore the existence of its note.
          if("expected" in action)return;
          throw new WorkUnavailableError();
        }
        const invalidates = lowerWork(read(), action, stamp, change);
        if (invalidates !== null) {
          const noTouch = action.kind === "review_card" || action.kind === "restore_card_review" ||
            action.kind === "set_card_answer" || action.kind === "restore_card_answer";
          change.resources.push({kind:"note",ref:old.ref,touch_vv:noTouch ? {} : dot,delete_vv:{},body_update:null,wake_invalidation_vv:invalidates ? dot : {}});
        }
        return;
      }
      case "add_link": {
        const [a,b]=sortedEndpoints(action.endpoint_a,action.endpoint_b);
        if(a!==action.endpoint_a||b!==action.endpoint_b)throw new TypeError("Link endpoints and positions must be sorted");
        const known=read().links.find(link=>link.link_id===action.link_id);
        if(known && isVisible(known.add_vv,known.remove_vv))return;
        change.links.push({link_id:action.link_id,endpoint_a:a,endpoint_b:b,add_vv:dot,remove_vv:{},position_a:register(action.position_a),position_b:register(action.position_b)});return;
      }
      case "restore_link":change.links.push({...link(action.link_id),add_vv:dot,remove_vv:{},position_a:null,position_b:null});return;
      case "unlink":change.links.push({...link(action.link_id),add_vv:{},remove_vv:action.observed_add,position_a:null,position_b:null});return;
      case "restore_position": {
        const old=link(action.link_id);
        const position=action.endpoint_ref===old.endpoint_a?old.position_a:action.endpoint_ref===old.endpoint_b?old.position_b:null;
        if(position!==null && position.stamp.lamport===action.expected.lamport && position.stamp.replica_id===action.expected.replica_id) change.links.push({...old,add_vv:{},remove_vv:{},position_a:action.endpoint_ref===old.endpoint_a?register(action.position):null,position_b:action.endpoint_ref===old.endpoint_b?register(action.position):null});
        return;
      }
      case "move_link": {
        const old=link(action.link_id);if(action.endpoint_ref!==old.endpoint_a&&action.endpoint_ref!==old.endpoint_b)throw new TypeError("Move addresses one exact endpoint");
        change.links.push({...old,add_vv:{},remove_vv:{},position_a:action.endpoint_ref===old.endpoint_a?register(action.position):null,position_b:action.endpoint_ref===old.endpoint_b?register(action.position):null});return;
      }
      case "create_highlight": {
        const known=knownResource(action.ref);
        if(known){if(known.kind!=="highlight"||known.source_ref!==action.source_ref)throw new TypeError("Highlight kind and source are immutable");return;}
        change.resources.push({kind:"highlight",ref:action.ref,source_ref:action.source_ref,touch_vv:dot,delete_vv:{},selection:register(newSelection(action.selection)),color:register(action.color),body_update:action.body_update});return;
      }
      case "update_highlight": {
        const old=resource(action.ref);if(old.kind!=="highlight")throw new TypeError("Highlight edit addresses a highlight");
        change.resources.push({kind:"highlight",ref:old.ref,source_ref:old.source_ref,body_update:null,touch_vv:dot,delete_vv:{},selection:action.selection===null?old.selection:register(newSelection(action.selection)),color:action.color===null?old.color:register(action.color)});return;
      }
      case "require_highlight_capture": {
        const highlight=knownResource(action.ref);
        if(highlight?.kind!=="highlight" || !isVisible(highlight.touch_vv,highlight.delete_vv)) throw new HighlightCaptureRefusal("Deleted");
        if(action.revision!==null && captureRevision(highlight.source_ref,{kind:"selection",value:highlight.selection.value})!==action.revision) throw new HighlightCaptureRefusal("Changed");
        return;
      }
    }
  };
  add(intent);return change;
}

function isPageWorkMarker(patch: ResourcePatch): boolean {
  return patch.kind === "page" && patch.last_work_at_ms !== null && patch.local_date === null &&
    patch.title_update === null && Object.keys(patch.touch_vv).length === 0 && Object.keys(patch.delete_vv).length === 0;
}

/** Credit one effective gesture after lowering. Receipt coverage still reads the
 * first substantive same-page patch. The caller seals and budgets the result. */
export function foldPageCredit(change: Change, states: Corpus, credit: PageCredit): Change {
  if (credit === null) return change;
  const beforeResources = new Map(states.resources.map(resource => [resource.ref, resource]));
  const refs = new Set(change.resources.filter(patch => {
    if (isPageWorkMarker(patch)) return false;
    if (patch.kind !== "note" || patch.body_update !== null || Object.keys(patch.delete_vv).length > 0) return true;
    const before = beforeResources.get(patch.ref);
    return before === undefined || !isVisible(before.touch_vv,before.delete_vv);
  }).map(patch => patch.ref));
  const links = new Set(change.links.map(link => link.link_id));
  if (!refs.size && !links.size) return change;
  const beforeLinks = new Map(states.links.map(link => [link.link_id, link]));
  const after = mergeChanges(states, [change]);
  const page = after.resources.find(resource => resource.ref === credit.ref);
  if (page?.kind === "page" && page.local_date !== null) return change;
  const contentChanged = after.projections.some(projection => {
    if (!refs.has(projection.ref)) return false;
    const before = beforeResources.get(projection.ref);
    if (projection.visible !== (before !== undefined && isVisible(before.touch_vv, before.delete_vv))) return true;
    if (!projection.visible || before === undefined) return false;
    const prior = projectResource(before);
    return projection.title !== prior.title ||
      canonicalSerialization(projection.body_pm_json) !== canonicalSerialization(prior.body_pm_json);
  });
  const placementChanged = after.links.some(link => {
    if (!links.has(link.link_id)) return false;
    const before = beforeLinks.get(link.link_id);
    const visible = isVisible(link.add_vv, link.remove_vv);
    return visible !== (before !== undefined && isVisible(before.add_vv, before.remove_vv)) ||
      (visible && (before?.position_a?.value !== link.position_a?.value || before?.position_b?.value !== link.position_b?.value));
  });
  if (!contentChanged && !placementChanged) return change;
  if (page?.kind !== "page") throw new TypeError("Page work requires an existing page or a creation");
  validatePageWorkTime(credit.at_ms, page.local_date);
  const resources = [...change.resources];
  const index = resources.findIndex(patch => patch.ref === page.ref && patch.kind === "page" && !isPageWorkMarker(patch));
  const substantive = resources[index];
  if (substantive?.kind === "page") resources[index] = {...substantive, last_work_at_ms: credit.at_ms};
  else resources.push({kind:"page", ref:page.ref, touch_vv:{}, delete_vv:{}, local_date:null, title_update:null, last_work_at_ms:credit.at_ms});
  return {...change, resources};
}

export interface OrderedLink {link_id:string;position:string}
/** Re-key only an observed equal-position run and the insertion, atomically. */
export function insertionPositions(siblings:readonly OrderedLink[],index:number,new_link_id:string):OrderedLink[] {
  if(!Number.isInteger(index)||index<0||index>siblings.length)throw new TypeError("Invalid insertion index");
  const left=siblings[index-1],right=siblings[index];
  if(!left||!right||left.position!==right.position)return[{link_id:new_link_id,position:generateKeyBetween(left?.position??null,right?.position??null)}];
  let start=index-1,end=index+1;
  while(start>0&&siblings[start-1]!.position===left.position)start--;
  while(end<siblings.length&&siblings[end]!.position===left.position)end++;
  const run=siblings.slice(start,end).map(item=>item.link_id);run.splice(index-start,0,new_link_id);
  const keys=generateNKeysBetween(siblings[start-1]?.position??null,siblings[end]?.position??null,run.length);
  return run.map((link_id,i)=>({link_id,position:keys[i]!}));
}

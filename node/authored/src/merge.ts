/** Causal observed-delete graph plus Yjs text. Applying identical changes is
 * idempotent. Merging never invents a touch, repairs text, or removes neighbors. */
import type { CardReview, Change, Corpus, FeedChange, HabitCheck, HighlightState, LinkState, MergeResult, PassageState, Register, ReplicaState, ResourcePatch, ResourceProjection, ResourceState, SourceStub, Vector, WorkView } from "./types.ts";
import { canonicalSerialization } from "./canonical.ts";
import { captureRevision, excerptView, excerptTextParts } from "./excerpt.ts";
import { validateChange, validatePageWorkTime } from "./validate.ts";
import { encodedAuthoredBytes, MAX_COMMAND_BYTES, CommandTooLargeError } from "./types.ts";
import { bodyHasContent } from "./body.ts";
import { mergeNote, mergeTitle } from "./documents.ts";
import { isResourceRef, sortedEndpoints, validateBindings, validateLocalDate } from "./identity.ts";
import { firstCapture, projectWork } from "./work.ts";

/** The feed republishes this replica's submitted causal change. Its durable
 * command prefix already contains the change, regardless of acknowledgement. */
export function isLocalFeedEcho(entry: FeedChange, replica: ReplicaState): boolean {
  if (entry.replica_id !== replica.replica_id) return false;
  const sequence = counter(entry.change.command_seq);
  if (sequence === 0n || sequence > counter(replica.command_seq))
    throw new Error("authored feed source sequence is outside the durable local prefix");
  return true;
}

export function counter(value:string):bigint {
  if(typeof value !== "string" || !/^(0|[1-9][0-9]*)$/u.test(value)) throw new TypeError("Counter must be a canonical nonnegative decimal");
  const n=BigInt(value);
  if(n>9223372036854775807n) throw new TypeError("Counter exceeds signed 64-bit range");
  return n;
}
export function mergeVector(a:Vector,b:Vector):Vector {
  const out:Record<string,string>={...a};
  for(const [replica,n] of Object.entries(b)) if(counter(n)>counter(out[replica]??"0")) out[replica]=n;
  return out;
}
/** Extend only lanes whose prestate touches are covered or already removed.
 * A missing certificate proves nothing; unrelated prestate lanes are not acquired. */
export function advanceCoverage(covered: Vector, before: { touch: Vector; removed: Vector } | null, added: Vector): Vector {
  const next: Record<string, string> = { ...covered };
  if (before === null) return next;
  for (const [replica, sequence] of Object.entries(added)) {
    const prior = counter(covered[replica] ?? "0");
    const removed = counter(before.removed[replica] ?? "0");
    if (counter(before.touch[replica] ?? "0") <= (prior > removed ? prior : removed) &&
        counter(sequence) > prior) next[replica] = sequence;
  }
  return next;
}
export function isVisible(touch:Vector,deleted:Vector):boolean { return Object.entries(touch).some(([replica,n])=>counter(n)>counter(deleted[replica]??"0")); }
export function mergeRegister<T>(a:Register<T>|null,b:Register<T>|null):Register<T>|null {
  if(a===null) return b;
  if(b===null) return a;
  const first=counter(a.stamp.lamport),second=counter(b.stamp.lamport);
  if(first===second && a.stamp.replica_id===b.stamp.replica_id && canonicalSerialization(a.value)!==canonicalSerialization(b.value)) throw new TypeError("One register stamp identifies conflicting values");
  return first>second || (first===second && a.stamp.replica_id>b.stamp.replica_id)?a:b;
}
function requiredRegister<T>(a:Register<T>|null,b:Register<T>):Register<T> { return mergeRegister(a,b)!; }
export function projectResource(state:ResourceState, work: WorkView | null = null):ResourceProjection {
  const common={excerpt:null,capture_revision:null,authored_by_viewer:true,ref:state.ref,kind:state.kind,visible:isVisible(state.touch_vv,state.delete_vv),body_pm_json:null,body_text:null,title:null,local_date:null,last_work_at_ms:null,source_ref:null,source_publication:null,selection:null,color:null,embedded_refs:[],work:null};
  switch(state.kind) {
    case "note":
    case "highlight": {
      const {body}=mergeNote(state.body_state,null);
      const embedded_refs:string[]=[];
      const content=body.body_pm_json.content;
      if(Array.isArray(content)) for(const node of content) if(node.type==="resource_embed" && typeof node.attrs?.resource_ref==="string") embedded_refs.push(node.attrs.resource_ref);
      const projected=state.kind==="highlight"&&!bodyHasContent(body)?{body_pm_json:null,body_text:null}:body;
      const bodyProjection={...common,...projected,embedded_refs:[...new Set(embedded_refs)]};
      if(state.kind==="note") return {...bodyProjection,work};
      const {excerpt,...selection}=state.selection.value;
      return {...bodyProjection,source_ref:state.source_ref,source_publication:state.selection.value.publication,selection,color:state.color.value,excerpt:excerptView(excerpt,"compact",{kind:"capture"}),capture_revision:captureRevision(state.source_ref,{kind:"selection",value:state.selection.value})};
    }
    case "page": {
      if (state.local_date !== null) validateLocalDate(state.local_date);
      validatePageWorkTime(state.last_work_at_ms, state.local_date);
      const title = mergeTitle(state.title_state, null).title;
      const listed = common.visible && state.local_date === null;
      return {...common, title, local_date:state.local_date, last_work_at_ms:listed ? state.last_work_at_ms : null};
    }
  }
}
export function projectPassage(state: PassageState): ResourceProjection {
  const excerpt = excerptView(state.capture.value.excerpt, "compact", {kind:"capture"});
  const text = excerpt.kind === "content" ? excerptTextParts(excerpt.body).exact : "table excerpt";
  return {ref:`passage_anchor:${state.anchor_id}`,kind:"source",authored_by_viewer:true,visible:true,body_pm_json:null,body_text:null,title:text,local_date:null,last_work_at_ms:null,source_ref:state.source_ref,source_publication:state.capture.value.publication,selection:null,color:null,embedded_refs:[],excerpt,capture_revision:captureRevision(state.source_ref,{kind:"passage",value:state.capture.value}),work:null};
}
function resourceMerge(old:ResourceState|null,patch:ResourcePatch):ResourceState {
  if(!isResourceRef(patch.ref)) throw new TypeError("Invalid resource reference");
  const scheme=patch.kind==="note"?"note_block":patch.kind;
  if(!patch.ref.startsWith(`${scheme}:`)) throw new TypeError("Resource reference disagrees with kind");
  if(old && old.kind!==patch.kind) throw new TypeError("Resource kind is immutable");
  const causal={ref:patch.ref,touch_vv:mergeVector(old?.touch_vv??{},patch.touch_vv),delete_vv:mergeVector(old?.delete_vv??{},patch.delete_vv)};
  switch(patch.kind) {
    case "note": return {...causal,kind:"note",body_state:mergeNote(old?.kind==="note"?old.body_state:null,patch.body_update).body_state,
      wake_invalidation_vv:mergeVector(old?.kind==="note" ? old.wake_invalidation_vv : {},patch.wake_invalidation_vv)};
    case "page": {
      const prior = old?.kind === "page" ? old : null;
      if (prior && prior.local_date !== patch.local_date) throw new TypeError("Daily binding is immutable");
      if (!prior && (patch.title_update === null || !isVisible(patch.touch_vv, patch.delete_vv))) {
        throw new TypeError("A page patch requires an existing page or a creation with a live touch and title initializer");
      }
      const previousTime = prior === null ? null : prior.last_work_at_ms;
      const last_work_at_ms = patch.last_work_at_ms === null ? previousTime :
        previousTime === null ? patch.last_work_at_ms : Math.max(previousTime, patch.last_work_at_ms);
      const title_state = patch.title_update === null && prior ? prior.title_state : mergeTitle(prior?.title_state ?? null, patch.title_update).title_state;
      return {...causal, kind:"page", local_date:patch.local_date, title_state, last_work_at_ms};
    }
    case "highlight": {
      if(!isResourceRef(patch.source_ref)) throw new TypeError("Invalid highlight source");
      const prior:HighlightState|null=old?.kind==="highlight"?old:null;
      if(prior && prior.source_ref!==patch.source_ref) throw new TypeError("Highlight source is immutable");
      return {...causal,kind:"highlight",body_state:mergeNote(prior?.body_state??null,patch.body_update).body_state,source_ref:patch.source_ref,selection:requiredRegister(prior?.selection??null,patch.selection),color:requiredRegister(prior?.color??null,patch.color)};
    }
  }
}
function mergeStates(states: Corpus, changes: readonly Change[], origin: "fresh" | "accepted_feed", complete?: Change): Corpus {
  const resources=new Map(states.resources.map(r=>[r.ref,r]));
  const links=new Map(states.links.map(l=>[l.link_id,l]));
  const passages=new Map(states.passages.map(p=>[p.anchor_id,p]));
  const stubs=new Map(states.source_stubs.map(s=>[s.source_ref,s]));
  const selections = new Map(states.work_selections.map(row => [row.ref, row]));
  const todos = new Map(states.todos.map(row => [row.ref, row]));
  const habits = new Map(states.habits.map(row => [row.ref, row]));
  const checkKey = (row: HabitCheck) => `${row.ref}/${row.local_date}`;
  const checks = new Map(states.habit_checks.map(row => [checkKey(row), row]));
  const cards = new Map(states.cards.map(row => [row.ref, row]));
  const reviewKey = (row: CardReview) => `${row.ref}/${row.id}`;
  const reviews = new Map(states.card_reviews.map(row => [reviewKey(row), row]));
  for(const change of changes) {
    validateChange(change, origin);
    if(encodedAuthoredBytes(complete ?? change)>MAX_COMMAND_BYTES) throw new CommandTooLargeError();
    for(const patch of change.resources) resources.set(patch.ref,resourceMerge(resources.get(patch.ref)??null,patch));
    for (const row of change.work_selections) {
      if (resources.get(row.ref)?.kind !== "note") throw new TypeError("Work selection requires a note");
      const previous = selections.get(row.ref);
      if (previous === undefined) { selections.set(row.ref, row); continue; }
      const {imported_created_at, imported_updated_at} = row;
      if (previous.imported_created_at !== null && imported_created_at !== null &&
          (previous.imported_created_at !== imported_created_at || previous.imported_updated_at !== imported_updated_at))
        throw new TypeError("Conflicting work import times");
      selections.set(row.ref, {ref:row.ref, captured:firstCapture(previous.captured,row.captured),
        designation:requiredRegister(previous.designation,row.designation),
        imported_created_at:imported_created_at ?? previous.imported_created_at,
        imported_updated_at:imported_updated_at ?? previous.imported_updated_at});
    }
    for (const row of change.todos) {
      if (!selections.has(row.ref)) throw new TypeError("Todo requires a work selection");
      const previous = todos.get(row.ref);
      todos.set(row.ref, {ref:row.ref, lifecycle:mergeRegister(previous?.lifecycle ?? null,row.lifecycle),
        due_date:mergeRegister(previous?.due_date ?? null,row.due_date)});
    }
    for (const row of change.habits) {
      if (!selections.has(row.ref)) throw new TypeError("Habit requires a work selection");
      habits.set(row.ref,row);
    }
    for (const row of change.habit_checks) {
      if (!habits.has(row.ref)) throw new TypeError("Habit check requires a habit");
      const key = checkKey(row);
      checks.set(key, {...row, checked:requiredRegister(checks.get(key)?.checked ?? null,row.checked)});
    }
    for (const row of change.cards) {
      if (!selections.has(row.ref)) throw new TypeError("Card requires a work selection");
      cards.set(row.ref, {...row, answer: requiredRegister(cards.get(row.ref)?.answer ?? null, row.answer)});
    }
    for (const row of change.card_reviews) {
      if (!cards.has(row.ref)) throw new TypeError("Review requires a card");
      const key = reviewKey(row);
      const prior = reviews.get(key);
      if (prior && (row.local_date !== prior.local_date || row.at_ms !== prior.at_ms))
        throw new TypeError("Review date and time are immutable");
      reviews.set(key, {...row, grade: requiredRegister(prior?.grade ?? null, row.grade)});
    }
    const work = {todo: todos, habit: habits, card: cards};
    for (const row of change.work_selections) {
      const selected = selections.get(row.ref)!.designation.value.kind;
      if (!work[selected].has(row.ref)) throw new TypeError("Selected work type has no row");
    }
    for(const patch of change.links) {
      const [a,b]=sortedEndpoints(patch.endpoint_a,patch.endpoint_b);
      if(a!==patch.endpoint_a||b!==patch.endpoint_b) throw new TypeError("Link endpoints must be sorted");
      const old=links.get(patch.link_id);
      if(old && (old.endpoint_a!==a||old.endpoint_b!==b)) throw new TypeError("Link endpoints are immutable");
      const merged:LinkState={...patch,add_vv:mergeVector(old?.add_vv??{},patch.add_vv),remove_vv:mergeVector(old?.remove_vv??{},patch.remove_vv),position_a:mergeRegister(old?.position_a??null,patch.position_a),position_b:mergeRegister(old?.position_b??null,patch.position_b)};
      links.set(patch.link_id,merged);
    }
    for(const patch of change.passages) {
      const old=passages.get(patch.anchor_id);
      if(old && ["source_ref","normalized_exact","prefix","suffix"].some(k=>old[k as keyof PassageState]!==patch[k as keyof PassageState])) throw new TypeError("Passage semantic binding is immutable");
      passages.set(patch.anchor_id,{...patch,capture:requiredRegister(old?.capture??null,patch.capture)});
    }
    for(const patch of change.source_stubs) {
      const old=stubs.get(patch.source_ref);
      stubs.set(patch.source_ref,{...patch,capture:requiredRegister(old?.capture??null,patch.capture)});
    }
  }
  const dates=new Map<string,string>();
  for(const r of resources.values()) if(r.kind==="page"&&r.local_date!==null) {
    if(dates.has(r.local_date)&&dates.get(r.local_date)!==r.ref) throw new TypeError("Conflicting daily binding");
    dates.set(r.local_date,r.ref);
  }
  const pairs=new Map<string,string>();
  for(const l of links.values()) {
    const key=JSON.stringify([l.endpoint_a,l.endpoint_b]);
    if(pairs.has(key)&&pairs.get(key)!==l.link_id) throw new TypeError("Conflicting link binding");
    pairs.set(key,l.link_id);
  }
  const passageKeys=new Map<string,string>();
  for(const p of passages.values()) {
    const key=JSON.stringify([p.source_ref,p.normalized_exact,p.prefix,p.suffix]);
    if(passageKeys.has(key)&&passageKeys.get(key)!==p.anchor_id) throw new TypeError("Conflicting passage binding");
    passageKeys.set(key,p.anchor_id);
  }
  return {resources:[...resources.values()], links:[...links.values()], passages:[...passages.values()], source_stubs:[...stubs.values()],
    work_selections:[...selections.values()], todos:[...todos.values()], habits:[...habits.values()], habit_checks:[...checks.values()], cards:[...cards.values()], card_reviews:[...reviews.values()]};
}

export function mergeChanges(states: Corpus, changes: readonly Change[]): MergeResult {
  return project(mergeStates(states, changes, "fresh"));
}

/** The account feed already admitted each passage under its writer's normalization. */
export async function mergeAcceptedFeed(accountId: string, states: Corpus, changes: readonly Change[]): Promise<MergeResult> {
  await validateBindings(accountId, states, changes);
  return project(mergeStates(states, changes, "accepted_feed"));
}

function project(merged: Corpus): MergeResult {
  const selections = new Map(merged.work_selections.map(row => [row.ref, row]));
  const todos = new Map(merged.todos.map(row => [row.ref, row]));
  const checks = new Map<string, HabitCheck[]>();
  for (const row of merged.habit_checks) {
    const dates = checks.get(row.ref);
    if (dates === undefined) checks.set(row.ref, [row]); else dates.push(row);
  }
  const cards = new Map(merged.cards.map(row => [row.ref, row]));
  const reviews = new Map<string, CardReview[]>();
  for (const row of merged.card_reviews) {
    const entries = reviews.get(row.ref);
    if (entries === undefined) reviews.set(row.ref, [row]); else entries.push(row);
  }
  const resources = merged.resources.map(row => {
    const selection = selections.get(row.ref);
    return projectResource(row, selection === undefined ? null : projectWork(selection, todos.get(row.ref), checks.get(row.ref) ?? [], cards.get(row.ref), reviews.get(row.ref) ?? []));
  });
  return {...merged, projections: [...resources, ...merged.passages.map(projectPassage)]};
}

/** A single synchronous lowering appends patches to its own change. Every lookup
 * sees the validated prefix, including whole-command size and cross-row bindings. */
export function readChangePrefix(base: Corpus, change: Change): () => Corpus {
  let current = base;
  let resources = 0, links = 0, passages = 0, stubs = 0;
  let selections = 0, todos = 0, habits = 0, checks = 0, cards = 0, reviews = 0;
  const checked = new WeakSet<ResourceState | PassageState>();
  return () => {
    const suffix: Change = {...change, resources: change.resources.slice(resources), links: change.links.slice(links),
      passages: change.passages.slice(passages), source_stubs: change.source_stubs.slice(stubs),
      work_selections:change.work_selections.slice(selections), todos:change.todos.slice(todos),
      habits:change.habits.slice(habits), habit_checks:change.habit_checks.slice(checks),
      cards:change.cards.slice(cards), card_reviews:change.card_reviews.slice(reviews)};
    current = mergeStates(current, [suffix], "fresh", change);
    for (const row of current.resources) if (!checked.has(row)) {
      projectResource(row);
      checked.add(row);
    }
    for (const row of current.passages) if (!checked.has(row)) {
      projectPassage(row);
      checked.add(row);
    }
    resources = change.resources.length;
    links = change.links.length;
    passages = change.passages.length;
    stubs = change.source_stubs.length;
    selections = change.work_selections.length;
    todos = change.todos.length;
    habits = change.habits.length;
    checks = change.habit_checks.length;
    cards = change.cards.length;
    reviews = change.card_reviews.length;
    return current;
  };
}

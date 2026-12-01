import type { AuthoredStore, DeviceRow } from "@nexus/authored/types";
import { readSharedValue } from "@/lib/api/serverState";
import { apiFetch, captureApiAccount, isApiError } from "@/lib/api/client";
import { publishChange } from "@/lib/api/changes";
import { updateDeviceWork } from "@/lib/authored/deviceWork";
import { locatorAt, structureOf, type CursorSnapshot, type ReaderDocument, type Locator } from "@/lib/documentReader/model";
import { sameLocator } from "@/lib/documentReader/progress";
import type { ReaderProgressPort, ProgressView } from "@/lib/documentReader/ports";
import { editionMember, editionReader } from "@/lib/offline/readerEdition";
import type { EditionLease, PinRef } from "@/lib/offline/pins";
import { remoteReady } from "@/lib/native/admission";

interface Cursor {
  ref: PinRef;
  identity: string;
  generation: number | null;
  view: ProgressView;
  sequence: string;
  pdfDigest?: string|null;
  transferredTo?: string;
  from?: {key:string;sequence:string};
  legacyUnproven?:boolean;
  /** The exact compare-and-set that may have committed, even if the device has since moved. */
  sending: {sequence: string; locator: Locator; revision: number; adopt: boolean} | null;
}
const changed = "nexus:reader-cursor";
const baseOf = (view: ProgressView) => view.kind === "Canonical" ? view.snapshot : view.kind === "Conflict" ? view.canonical : view.baseline;
const status = (view: ProgressView) => view.kind === "Canonical" ? "clean" : view.kind === "Pending" ? "pending" : "blocked";
const cursorPath = (ref: PinRef) => ref.startsWith("media:")
  ? `/api/media/${encodeURIComponent(ref.slice(6))}/reader-state` as const
  : `/api/x/captures/${encodeURIComponent(ref.slice(10))}/reader-state` as const;
async function observedCursor(ref:PinRef, identity:string, signal?:AbortSignal, afterUncertainSend=false) {
  const path = `${cursorPath(ref)}?expected_identity=${encodeURIComponent(identity)}` as const;
  const load = async (requestSignal:AbortSignal) => (await apiFetch<{data:CursorSnapshot}>(path,{signal:requestSignal})).data;
  const account = captureApiAccount();
  const observer = signal ?? new AbortController().signal;
  if (!account || afterUncertainSend) return load(observer);
  return readSharedValue({accountId:account.accountId,key:path,signal:observer,timeoutMs:5000,load});
}
const notify = (ref:PinRef) => {
  window.dispatchEvent(new CustomEvent("nexus:reader-position-stored",{detail:ref}));
  window.dispatchEvent(new CustomEvent("nexus:reader-position-synced",{detail:ref}));
};
const wake = () => window.dispatchEvent(new Event(changed));

/** A locator in a new coordinate system needs one exact correspondence. */
export function remapDevicePosition(previous:Locator, doc:ReaderDocument, identicalPdf:boolean):Locator|null {
  if (previous.kind === "pdf") return doc.kind === "pdf" && identicalPdf ? previous : null;
  if (doc.kind !== "text" || !previous.text.quote) return null;
  const {quote,quote_prefix:prefix,quote_suffix:suffix} = previous.text;
  const needle = (prefix ?? "") + quote + (suffix ?? "");
  let match: {unit:string;offset:number}|null = null;
  for (const unit of doc.units) {
    if (previous.kind === "x" && unit.xPost?.owner?.capture_id !== previous.capture_id) continue;
    const at = unit.text.indexOf(needle);
    if (at < 0) continue;
    if (match || unit.text.indexOf(needle,at+1) >= 0) return null;
    const offset = Array.from(unit.text.slice(0,at+(prefix?.length ?? 0))).length;
    match = {unit:unit.id,offset};
  }
  if (!match) return null;
  const relocated = locatorAt(doc,structureOf(doc,null),{kind:"text",...match},{terminal:false,zoom:null});
  return relocated.kind === previous.kind ? relocated : null;
}

interface PinObservation { intent:string;edition:string;identity:string;snapshot:CursorSnapshot; }

/** Acquisition records an observed account cursor separately from every device move.
 * A reused content manifest may predate another device's most recent reading. */
export async function observePinCursors(store:AuthoredStore, pins:ReturnType<typeof import("@/lib/offline/PinProvider").usePins>,signal:AbortSignal) {
  if (!pins.rows || !pins.lease) return;
  for (const pin of pins.rows) {
    if (signal.aborted || !remoteReady() || navigator.onLine === false) return;
    if (!pin.edition || !pin.manifest_id || pin.error === "unverified_access") continue;
    const key = "observation/"+pin.ref;
    const [old] = await store.deviceRows("cursor",{key});
    const prior:PinObservation|null = old ? JSON.parse(old.body) : null;
    if (prior?.intent === pin.intent_id && prior.edition === pin.edition) continue;
    let lease:EditionLease;
    try {lease=await pins.lease(pin);}
    catch {continue;} // A removed or withdrawn pin does not suppress independent observations.
    try {
      const identity = lease.manifest.publication_identity;
      if (!identity || !editionMember(lease,"cursor")) continue;
      const snapshot = await observedCursor(pin.ref,identity,signal);
      if (signal.aborted) return;
      const value:PinObservation = {intent:pin.intent_id,edition:pin.edition,identity,snapshot};
      await store.deviceChange("cursor",key,old?.revision ?? null,{
        revision:crypto.randomUUID(),status:"clean",body:JSON.stringify(value)});
    } catch(error) {
      if (!isApiError(error) || ![404,409].includes(error.status)) throw error;
    } finally { lease.release(); }
  }
}

/** Seed only from an actual account observation. Every later read comes from the account store. */
export function deviceProgress(store: AuthoredStore, ref: PinRef, identity: string, generation: number | null,
  baseline: CursorSnapshot | (() => Promise<CursorSnapshot>), lease?:EditionLease, publication?:ReaderDocument): ReaderProgressPort {
  const key = JSON.stringify([ref, identity]);
  let refreshing = false;
  let observedAt = 0;
  function refresh(signal?:AbortSignal) {
    if (refreshing || !remoteReady() || navigator.onLine === false || Date.now()-observedAt < 1000 || signal?.aborted) return;
    refreshing = true;
    void (async () => {
      const snapshot = await observedCursor(ref,identity,signal);
      if (signal?.aborted) return;
      let updated = false;
      await updateDeviceWork<Cursor>(store,"cursor",key,current => {
        updated = false;
        if (!current || current.transferredTo || current.sending || snapshot.revision <= baseOf(current.view).revision) return null;
        if (current.view.kind !== "Canonical" && current.view.kind !== "Pending") return null;
        const device = current.view.kind === "Pending" ? current.view.device : null;
        const view:ProgressView = !device || snapshot.state === "Positioned" && sameLocator(device,snapshot.locator)
          ? {kind:"Canonical",snapshot} : {kind:"Conflict",canonical:snapshot,device,adoptUnresolved:false};
        updated=true; return {value:{...current,view},status:status(view)};
      });
      if (updated) notify(ref);
    })().catch(error => {
      if (!signal?.aborted && !isApiError(error)) console.error("could not refresh reading position",error);
    }).finally(() => {refreshing=false; observedAt=Date.now();});
  }
  async function finishTransfer(cursor:Cursor) {
    if (!cursor.from) return;
    const origin = cursor.from;
    await updateDeviceWork<Cursor>(store,"cursor",origin.key,old => old && !old.transferredTo && old.sequence === origin.sequence
      ? {value:{...old,transferredTo:key},status:"clean"} : null);
  }
  async function load(signal?:AbortSignal) {
    const family = lease || publication
      ? await store.deviceRows("cursor",{prefix:JSON.stringify([ref]).slice(0,-1)+","})
      : await store.deviceRows("cursor",{key});
    const row = family.find(entry=>entry.key === key);
    const current:Cursor|null = row ? JSON.parse(row.body) : null;
    if (current) await finishTransfer(current);
    const candidates = family.filter(entry=>entry.key !== key && entry.status !== "clean").map(entry=>({
      row:entry,cursor:JSON.parse(entry.body) as Cursor
    })).filter(({row,cursor})=>row.key !== current?.from?.key || cursor.sequence !== current.from.sequence);
    const predecessor = candidates.length === 1 ? candidates[0] : null;
    // An active edit keeps its own coordinate system. A clean row may still predate
    // a parked legacy import or movement in an older open pane.
    if (current && (!predecessor || current.transferredTo || current.view.kind !== "Canonical")) {
      refresh(signal);return current.view;
    }
    let snapshot = current?.view.kind === "Canonical" ? current.view.snapshot : typeof baseline === "function" ? await baseline() : baseline;
    const [observation] = await store.deviceRows("cursor",{key:"observation/"+ref});
    if (observation) {
      const observed = JSON.parse(observation.body) as PinObservation;
      if (observed.identity === identity && observed.snapshot.revision > snapshot.revision) snapshot=observed.snapshot;
    }
    let view:ProgressView = {kind:"Canonical",snapshot};
    const pdfDigest = lease && editionMember(lease,"pdf")?.digest;
    if ((lease || publication) && predecessor && predecessor.cursor.view.kind !== "Canonical") {
      const before = predecessor.cursor.view;
      const doc = publication ?? await editionReader(lease!).load(signal ?? new AbortController().signal);
      const device = remapDevicePosition(before.device,doc,!!pdfDigest && pdfDigest === predecessor.cursor.pdfDigest);
      if (predecessor.cursor.identity === identity && snapshot.state === "Positioned" && sameLocator(snapshot.locator,before.device)) {
        view = {kind:"Canonical",snapshot};
      } else if (!device) {
        const excerpt = before.device.kind === "pdf" ? `page ${before.device.page}` : before.device.text.quote ?? "the previous passage is unavailable";
        view = {kind:"DeviceUnresolved",baseline:snapshot,device:before.device,excerpt,adoptUnresolved:false};
      } else if (baseOf(before).revision !== snapshot.revision || before.kind === "Conflict") {
        view = {kind:"Conflict",canonical:snapshot,device,adoptUnresolved:false};
      } else {
        view = {kind:"Pending",baseline:snapshot,device,adoptUnresolved:false};
      }
    }
    const value = await updateDeviceWork<Cursor>(store, "cursor", key, old => {
      if (old && (!current || old.sequence !== current.sequence || old.view.kind !== "Canonical" ||
        current.view.kind !== "Canonical" || old.view.snapshot.revision !== current.view.snapshot.revision)) return null;
      return {status:status(view),value:{ref,identity,generation,pdfDigest,view,sequence:crypto.randomUUID(),sending:null,
        from:predecessor ? {key:predecessor.row.key,sequence:predecessor.cursor.sequence} : undefined}};
    });
    await finishTransfer(value!);
    if (value!.view.kind === "Pending") wake();
    refresh(signal);
    return value!.view;
  }
  return {
    load,
    async save(locator, base) {
      await load();
      let stale: CursorSnapshot | null = null;
      const result = await updateDeviceWork<Cursor>(store, "cursor", key, current => {
        if (!current) throw new Error("reader cursor disappeared");
        if (current.view.kind === "DeviceUnresolved" && !base.adoptUnresolved) return null;
        const baseline = baseOf(current.view);
        const adopt = base.adoptUnresolved || current.view.kind === "Pending" && current.view.adoptUnresolved;
        if (baseline.revision !== base.revision || baseline.state === "Unresolved" && !adopt) {
          stale = baseline; return null;
        }
        const held = current.view;
        const view: ProgressView = held.kind === "Canonical" || held.kind === "Pending" || (held.kind === "Conflict" || held.kind === "DeviceUnresolved") && adopt
          ? {kind:"Pending", baseline, device:locator, adoptUnresolved:adopt} : {...held, device:locator};
        return {value:{...current, view, transferredTo:undefined, sequence:crypto.randomUUID()},status:status(view)};
      });
      if (stale) return {kind:"Stale",canonical:stale};
      wake(); return {kind:"Device",view:result!.view};
    },
    async resolve(choice, conflict) {
      const result = await updateDeviceWork<Cursor>(store, "cursor", key, current => {
        if (!current) throw new Error("reader cursor disappeared");
        if (current.view.kind !== "Conflict" || current.view.canonical.revision !== conflict.canonical.revision) return null;
        const previous = current.view;
        if (choice === "Device" && previous.canonical.state === "Unresolved") return null;
        const view: ProgressView = choice === "Device"
          ? {kind:"Pending",baseline:previous.canonical,device:previous.device,adoptUnresolved:false}
          : {kind:"Canonical",snapshot:previous.canonical};
        return {value:{...current,view,sequence:crypto.randomUUID(),sending:null},status:status(view)};
      });
      wake(); return result!.view;
    },
  };
}

/** Unpinned media use their ordinary hosted owner unless this account has device work
 * to reconcile. A standalone capture has no separate hosted cursor transport. */
export function retainedProgress(store:AuthoredStore,ref:PinRef,ordinary:ReaderProgressPort|null):ReaderProgressPort {
  let publication:Promise<ReaderDocument>|null=null;
  let choice:Promise<ReaderProgressPort>|null=null;
  function choose(signal?:AbortSignal) {
    return choice ??= (async () => {
      const rows = await store.deviceRows("cursor",{prefix:JSON.stringify([ref]).slice(0,-1)+","});
      if (ordinary && rows.every(row => row.status === "clean")) return ordinary;
      const doc = await publication;
      if (!doc) throw new Error("reading position needs the displayed publication");
      const generation = /^g(\d+)(?:$|:)/.exec(doc.identity);
      return deviceProgress(store,ref,doc.identity,generation ? Number(generation[1]) : null,
        () => observedCursor(ref,doc.identity,signal),undefined,doc);
    })().catch(error => {choice=null;throw error;});
  }
  return {
    bindDocument(doc) {publication=doc; choice=null;},
    async load(signal) {return (await choose(signal)).load(signal);},
    async save(locator,base) {return (await choose()).save(locator,base);},
    async resolve(side,conflict) {return (await choose()).resolve(side,conflict);},
  };
}

export async function heldReadingPositions(store:AuthoredStore) {
  const rows = await store.deviceRows("cursor",{status:"blocked"});
  return rows.flatMap(row=>{
    const cursor:Cursor=JSON.parse(row.body),view=cursor.view;
    if (view.kind === "Canonical") return [];
    const position = view.device;
    let place = "previous passage";
    if (position.kind === "pdf") place = `page ${position.page}`;
    else if (position.text.quote) place = `“${Array.from(position.text.quote.trim().replace(/\s+/g," ")).slice(0,60).join("")}”`;
    else if (position.locations.total_progression !== null) place = `${Math.round(100*position.locations.total_progression)}% through`;
    const media=cursor.ref.startsWith("media:");
    const id=cursor.ref.slice(media ? 6 : 10);
    return [{key:row.key,ref:cursor.ref,id,place,href:media ? `/media/${id}` : `/x/captures/${id}`,unavailable:view.kind === "SourceUnavailable"}];
  });
}

/** Drains positions even after closing their panes or removing their downloads. */
export async function drainCursors(store: AuthoredStore, signal: AbortSignal) {
  while (!signal.aborted && remoteReady()) {
    const rows = await store.deviceRows("cursor",{status:"pending"});
    if (!rows.length) return;
    for (const row of rows) {
      if (signal.aborted || !remoteReady()) return;
      await reconcile(store, row, signal);
    }
  }
}

async function reconcile(store: AuthoredStore, row: DeviceRow, signal: AbortSignal) {
  const current: Cursor = JSON.parse(row.body);
  if (current.legacyUnproven) throw new Error("an unproven legacy cursor cannot be sent");
  if (current.view.kind !== "Pending") throw new Error("pending cursor has no position");
  const request = current.sending ?? {sequence:current.sequence,locator:current.view.device,
    revision:current.view.baseline.revision,adopt:current.view.adoptUnresolved};
  if (!current.sending && !await store.deviceChange("cursor",row.key,row.revision,{
    revision:crypto.randomUUID(),status:"pending",body:JSON.stringify({...current,sending:request})})) return;
  let result: CursorSnapshot;
  let refusal: "Conflict" | "ContentChanged" | "SourceUnavailable" | null = null;
  try {
    let observed:CursorSnapshot|null = null;
    if (current.sending) observed = await observedCursor(current.ref,current.identity,signal,true);
    if (observed?.state === "Positioned" && sameLocator(observed.locator,request.locator)) result = observed;
    else if (observed && observed.revision !== request.revision) {refusal="Conflict";result=observed;}
    else {
      const {data} = await apiFetch<{data:CursorSnapshot}>(cursorPath(current.ref), {method:"PUT",signal,
        body:JSON.stringify(current.ref.startsWith("media:") ? {locator:request.locator,base_revision:request.revision,
          expected_reader_generation:current.generation,expected_identity:current.identity,adopt_unresolved:request.adopt}
          : {locator:request.locator,base_revision:request.revision,expected_identity:current.identity,adopt_unresolved:request.adopt})});
      result = data;
    }
  } catch (error) {
    if (!isApiError(error)) throw error;
    if (error.code === "E_READER_STATE_CONFLICT" && error.details?.current) {
      refusal = "Conflict"; result = error.details.current as CursorSnapshot;
    } else if (error.code === "E_READER_CONTENT_CHANGED" || error.status === 404) {
      refusal = error.status === 404 ? "SourceUnavailable" : "ContentChanged"; result=current.view.baseline;
    } else throw error;
  }
  if (signal.aborted) return;
  await updateDeviceWork<Cursor>(store,"cursor",row.key, latest => {
    if (!latest || latest.sending?.sequence !== request.sequence || latest.view.kind !== "Pending") return null;
    const device = latest.view.device;
    const view: ProgressView = refusal === "Conflict" ? {kind:refusal,canonical:result,device,adoptUnresolved:false}
      : refusal !== null ? {kind:refusal,baseline:result,device,adoptUnresolved:false}
      : latest.sequence === request.sequence ? {kind:"Canonical",snapshot:result}
      : {kind:"Pending",baseline:result,device,adoptUnresolved:false};
    return {value:{...latest,view,sending:null},status:status(view)};
  });
  if (!refusal) publishChange("Consumption");
  notify(current.ref);
}

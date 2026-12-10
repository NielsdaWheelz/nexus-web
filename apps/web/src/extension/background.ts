// The shell around the drop (drop.ts; the contract is docs/book-drop.md). It
// stores records in indexeddb, runs their effects against nexus and tells each
// open popup what to show. It holds no truth of its own: memory keeps only what
// rule 8 lists, so a restart loses work in flight, never a click.
import type { Schema } from "@/lib/api/wire";
import { expectExactRecord, expectNullableString, expectString } from "@/lib/validation";
import { CONTENT_PORT, CONTENT_TYPE, CaptureFailureError, VIEW_PORT, failure, readDocument, sha256Hex, xTarget,
  type CaptureFailure } from "@/extension/capture";
import { again, badge, effect, handover, held, refused, settle, slip, undo, type Card, type DropRecord, type Effect, type Gate,
  type Outcome, type Payload, type Read, type Slip, type ViewCommand, type ViewMessage, type Write } from "@/extension/drop";
import { nexus, putBytes, type ExtensionSession, type Nexus } from "@/extension/nexusClient";
import type { ContentReply, ContentRequest } from "@/extension/content";

declare const __NEXUS_ORIGIN__: string;
const MENU_ID = "nexus-capture-link";
const PEEK_ID = "nexus-show-drop";
const DISCONNECT_ID = "nexus-disconnect";
const CREDENTIAL_KEY = "nexusCaptureCredential";
const ACCOUNT_KEY = "nexusDropAccount";
const REQUEST_TIMEOUT_MS = 30_000;
const PRESENTATION_MS = 5_000;
const PICTURE_MAX_BYTES = 2 * 1024 * 1024;
// justify-retry-schedule: an answer that says nothing is resent on this
// schedule, then every minute. Seven refusals without a verdict, or seven
// unanswered fetches of a file while online, end their record: a cause no
// question can see.
const RETRY_S = [1, 2, 4, 8, 15, 30, 60] as const;
// justify-polling: processing has no extension push. Only a popup's kept
// primary polls, at a bounded backoff; the next popup reads afresh.
const RECEIPT_POLL_MS = [1_000, 2_000, 4_000, 8_000, 15_000, 30_000] as const;
const UPLOAD_GONE = ["E_UPLOAD_GENERATION_STALE", "E_UPLOAD_CAPABILITY_EXPIRED", "E_UPLOAD_SESSION_NOT_FOUND"];
const STORE_REFUSAL = failure("E_CAPTURE_STORE", "firefox couldn’t store this.").failure;
const STORELESS = refused("storeless", 0, "", cardOf(""), failure("E_CAPTURE_STORE", "firefox couldn’t read the drop.").failure);
const PAGE_GONE = failure("E_CAPTURE_PAGE_GONE", "the page closed before nexus finished reading it.").failure;
const NO_ROOM = failure("E_CAPTURE_STORE", "firefox couldn’t store this. it may be out of space.").failure;
const full = (error: unknown) => error instanceof DOMException && error.name === "QuotaExceededError";   // the store's quota, its one refusal a click is refused for

type Session = ExtensionSession & { client: Nexus };
interface Reading { id: string; at: number; url: string; card: Card }   // a tab read, under its record's id
interface View {
  window_id: number | null;                                  // set with its primary: until then the port is sent nothing
  primary: string | null;
  shown: Set<string>;                                        // every id this port was sent
  refusals: Set<string>;                                     // of those, each it was sent as a refusal
  picture: { url: string; cover: Slip["cover"] } | null;
  learnt: { media_id: string; read: Read | null } | null;    // the kept primary's item
}
interface Claim { control: AbortController; rerun: boolean }   // rerun: the record moved, or a wake found it claimed
// Rule 8: memory holds only derived things.
let token: string | null = null;
let session: { token: string; identity: Promise<Session> } | null = null;
let outdated = false;                                        // a 426 seen
let unreachable = false;                                     // the last request to nexus got no response
let misses = 0;                                              // session reads without an answer, running
let pushes = 0;
const presentations = new Map<number, { tag: string; primary: string | null }>();
let presenting = Promise.resolve();                          // each native open owns its popup URL until dispatch
let clicks = Promise.resolve();                               // serialize the url check through birth, including its store commit
const reads = new Map<number, Reading>();                     // by tab id: one read a tab
const waiters = new Map<number, (port: browser.runtime.Port) => void>();   // content ports awaited, by tab id
const views = new Map<browser.runtime.Port, View>();
const claims = new Map<string, Claim>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const counts = new Map<string, { unanswered: number; unjudged: number; expiries: number }>();
const confirms = new Map<string, Schema<"ConfirmCaptureRequest">>();   // by send id: the confirm whose bytes are up
const ready = browser.storage.local.get(CREDENTIAL_KEY).then(stored => {
  const credential: unknown = stored[CREDENTIAL_KEY];
  if (typeof credential === "object" && credential !== null && "token" in credential && typeof credential.token === "string") token = credential.token;
});

// --- the store -----------------------------------------------------------------

const database = new Promise<IDBDatabase>((resolve, reject) => {
  const open = indexedDB.open("nexus-drop", 1);
  open.onupgradeneeded = () => {   // a new shape bumps the version and empties the store: no migration
    if (open.result.objectStoreNames.contains("records")) open.result.deleteObjectStore("records");
    open.result.createObjectStore("records", { keyPath: "id" });
  };
  open.onsuccess = () => resolve(open.result);
  open.onerror = () => reject(open.error);
});
/** One transaction. `body` issues each request from the callback of the one
    before, so a get and the put it decides share it: no commit falls between. */
async function transact<T>(mode: IDBTransactionMode, body: (records: IDBObjectStore, done: (value: T) => void) => void): Promise<T> {
  const db = await database;
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction("records", mode);
    let finish = () => reject(new Error("the drop's store answered nothing"));
    body(tx.objectStore("records"), value => { finish = () => resolve(value); });
    tx.oncomplete = () => finish();
    tx.onabort = () => reject(tx.error);
  });
}
// justify-type-assertion: the store holds only records this build wrote; a new shape empties it.
const all = () => transact<DropRecord[]>("readonly", (records, done) => {
  const request = records.getAll(); request.onsuccess = () => done(request.result as DropRecord[]);
});
const get = (id: string) => transact<DropRecord | undefined>("readonly", (records, done) => {
  const request = records.get(id); request.onsuccess = () => done(request.result as DropRecord | undefined);
});
const put = (record: DropRecord) => transact<void>("readwrite", (records, done) => { records.add(record).onsuccess = () => done(); });
/** Every transition: get, apply, put, in one transaction. An apply that returns its record unchanged writes nothing. */
const commit = (id: string, apply: (record: DropRecord) => DropRecord) => transact<void>("readwrite", (records, done) => {
  const request = records.get(id);
  request.onsuccess = () => {
    const found = request.result as DropRecord | undefined;
    const next = found === undefined ? found : apply(found);
    if (next !== found) records.put(next);
    done();
  };
});
/** Delete a settled record no open port shows and no pending presentation
    names: a kept or undone one at once, a refusal only once a port that showed
    it as a refusal has closed (`closed`). */
const sweep = (id: string, closed: boolean) => transact<void>("readwrite", (records, done) => {
  const request = records.get(id);
  request.onsuccess = () => {
    const at = (request.result as DropRecord | undefined)?.stage.at;
    const pinned = [...presentations.values()].some(pending => pending.primary === id) || [...views.values()].some(view => view.shown.has(id));
    if (!pinned && (at === "Kept" || at === "Undone" || closed && at === "Refused")) records.delete(id);
    done();
  };
});

browser.menus.create({ id: MENU_ID, title: "add link to nexus", contexts: ["link"], targetUrlPatterns: ["http://*/*", "https://*/*"] });
browser.menus.create({ id: PEEK_ID, title: "show the drop", contexts: ["browser_action"] });
browser.menus.create({ id: DISCONNECT_ID, title: "disconnect from nexus", contexts: ["browser_action"] });
browser.menus.onClicked.addListener((info, tab) => { void menuClick(info, tab); });
browser.runtime.onConnect.addListener(port => {
  if (port.name === CONTENT_PORT) {
    const tabId = port.sender?.tab?.id;
    const waiter = tabId === undefined ? undefined : waiters.get(tabId);
    if (port.sender?.id !== browser.runtime.id || port.sender.frameId !== 0 || tabId === undefined || waiter === undefined) { port.disconnect(); return; }
    waiters.delete(tabId); waiter(port);
    return;
  }
  if (port.name !== VIEW_PORT || port.sender?.id !== browser.runtime.id || port.sender.tab !== undefined) { port.disconnect(); return; }
  const view: View = { window_id: null, primary: null, shown: new Set(), refusals: new Set(), picture: null, learnt: null };
  views.set(port, view);
  port.onDisconnect.addListener(() => {
    views.delete(port); view.picture = null; view.learnt = null;
    // when a popup closes, every settled record it showed is deleted; a refusal only if it was shown as one
    void Promise.all([...view.shown].map(id => sweep(id, view.refusals.has(id)))).then(push);
  });
  // justify-type-assertion: the port reaches our same-build popup only.
  const presentation = port.sender.url?.split("#")[1];
  port.onMessage.addListener(raw => { void act(view, raw as ViewCommand, presentation); });
});
browser.runtime.onMessage.addListener((raw: unknown, sender) => addX(raw, sender));
addEventListener("online", () => { void wake(); });
addEventListener("offline", () => { void push(); });
void ready.then(wake);

// --- the pump --------------------------------------------------------------------

/** One run a record: the claim is taken before the first await and held through
    the commit, so a record never has two runs. A pump that finds the record
    claimed has the holder run once more when it lets go. */
async function pump(id: string): Promise<void> {
  const holder = claims.get(id);
  if (holder !== undefined) { holder.rerun = true; return; }
  const claim: Claim = { control: new AbortController(), rerun: false };
  claims.set(id, claim);
  clearTimeout(timers.get(id)); timers.delete(id);
  try {
    const credential = token;
    if (credential === null || outdated) { await sweep(id, false); return; }   // a stopped gate holds sends, not deletions
    // rule 7: the session before the record, so a handover its read brings is committed before the record is read
    // justify-ignore-error: account counts its own failure once a read; this record waits on the schedule.
    const current = await account(credential).catch(() => null);
    const record = await get(id), next = record === undefined ? null : effect(record);
    if (record === undefined || next === null) { await sweep(id, false); return; }
    if (current === null) { later(id); return; }
    let outcome: Outcome | null = null;
    try { outcome = await run(record, next, current, claim.control.signal); }
    catch (error) {
      if (!claim.control.signal.aborted) outcome = classify(id, next, error);   // null: nothing known
      // a 401 from nexus forgets the credential it carried; a storage put carries none
      if (error instanceof CaptureFailureError && error.status === 401 && error.failure.code !== "E_UPLOAD_TRANSPORT") await signOut(credential);
    }
    if (outcome !== null) {
      // rule 7: an answer settles only under the credential that asked it. a fetched file the store cannot take (its quota) is refused, not fetched again every wake
      const apply = (found: Outcome) => (now: DropRecord) => effect(now)?.kind === next.kind && token === credential ? settle(now, found) : now;
      await commit(id, apply(outcome)).catch((error: unknown) => {
        if (outcome.kind !== "Fetched" || !full(error)) throw error;
        return commit(id, apply({ kind: "Refused", failure: NO_ROOM }));
      });
      if (outcome.kind === "Refused" && next.kind === "Deliver" && next.write.kind === "Capture") confirms.delete(next.write.request.id);
      counts.delete(id);
      void push();
    } else if (!claim.control.signal.aborted) { later(id); return; }
    claim.rerun = true;
  } catch (error) {
    // a failed store step is no verdict; its stored stage waits on the same retry schedule.
    console.error("drop store step failed:", error);
    const count = counts.get(id) ?? { unanswered: 0, unjudged: 0, expiries: 0 };
    count.unanswered += 1; counts.set(id, count);
    later(id);
  } finally {
    claims.delete(id);
    if (claim.rerun) void pump(id);
  }
}

/** Nothing known: run again on the schedule, at its last step while offline,
    unless the gate stops the pump. Sign-in, an update or `online` wakes it. */
function later(id: string): void {
  void push();
  if (token === null || outdated) return;
  const count = counts.get(id);
  const tries = navigator.onLine === false ? RETRY_S.length : Math.min(Math.max(1, count?.unanswered ?? 0, count?.unjudged ?? 0, misses), RETRY_S.length);
  timers.set(id, setTimeout(() => { void pump(id); }, RETRY_S[tries - 1] * 1000));
}

/** Sign-in, online, a popup opening, startup: every record runs now. */
async function wake(): Promise<void> {
  void push();
  for (const record of await all()) void pump(record.id);
}

function gate(): Gate {
  if (token === null) return "signed_out";
  if (outdated) return "outdated";
  return navigator.onLine === false || unreachable ? "offline" : "open";
}

/** The credential's session, read once a credential. A read that finds another
    account hands every record over (rule 7) before it resolves, and a pump reads
    its record only after it, so nothing frozen under one account is sent under
    another. Its failures are the session's, counted here once a read: its 401
    and 426 speak for the gate; any other answer is nothing known. */
function account(credential: string): Promise<Session> {
  if (session?.token === credential) return session.identity;
  const client = nexus(credential);
  const identity = client.session(AbortSignal.timeout(REQUEST_TIMEOUT_MS)).then(async read => {
    const stored: unknown = (await browser.storage.local.get(ACCOUNT_KEY))[ACCOUNT_KEY];
    if (stored !== read.user_id) {
      if (stored !== undefined) {
        for (const record of await all()) await commit(record.id, handover);
        confirms.clear();
        void push();
      }
      await browser.storage.local.set({ [ACCOUNT_KEY]: read.user_id });
    }
    return { ...read, client };
  });
  session = { token: credential, identity };
  void identity.then(() => { misses = 0; unreachable = false; }, async (error: unknown) => {
    if (session?.identity === identity) session = null;
    if (error instanceof CaptureFailureError && error.status === 401) { await signOut(credential); return; }
    if (error instanceof CaptureFailureError && error.status === 426) { outdated = true; return; }
    misses += 1;
    if (error instanceof CaptureFailureError) unreachable = error.failure.code === "E_NETWORK";
    else console.error("extension defect:", error);
  });
  return identity;
}

/** Forget the credential, if it is still the one a request carried. */
async function signOut(credential: string): Promise<void> {
  if (token !== credential) return;
  token = null; session = null;
  await browser.storage.local.remove(CREDENTIAL_KEY);
}

/** One effect against the wire, under the session read before its record. What
    it throws, `classify` reads. */
async function run(record: DropRecord, next: Effect, current: Session, signal: AbortSignal): Promise<Outcome> {
  const { client, limits } = current;
  const timed = () => AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]);
  switch (next.kind) {
    case "Lookup": {
      const lookup = await client.saveTarget(next.url, timed());
      unreachable = false;
      return { kind: "Looked", lookup, send_id: crypto.randomUUID() };
    }
    case "Fetch": {
      // the wait for headers is bounded; the body only by the claim and readDocument's limits, so a large file on a slow link arrives
      const headers = new AbortController(), timer = setTimeout(() => headers.abort(), REQUEST_TIMEOUT_MS);
      let response: Response;
      try { response = await fetch(next.url, { credentials: "include", redirect: "follow", signal: AbortSignal.any([signal, headers.signal]) }); }
      catch { throw failure("E_CAPTURE_FETCH", "couldn’t download this link."); }
      finally { clearTimeout(timer); }
      const read = await readDocument(response, { pdf: limits.max_pdf_bytes, epub: limits.max_epub_bytes });
      signal.throwIfAborted();   // a read an undo cut short is no verdict on the file
      if (read.kind === "failed") return { kind: "Refused", failure: read.failure };
      const buffer = await read.blob.arrayBuffer();
      return { kind: "Fetched", payload: { kind: read.documentKind, blob: read.blob,
        filename: read.filename, size: read.sizeBytes, sha256: await sha256Hex(buffer) } };
    }
    case "Deliver":
      try {
        const landed = await deliver(next.write, client, timed);
        unreachable = false;
        return landed;
      } catch (error) {
        if (!(error instanceof CaptureFailureError) || (error.status !== 404 && error.status !== 409) || error.failure.code === "E_UPLOAD_TRANSPORT") throw error;
        if (next.write.kind === "Capture" && UPLOAD_GONE.includes(error.failure.code)) { confirms.delete(next.write.request.id); throw error; }
        return await judge(record.url, next.write, client, timed, error);
      }
    case "Remove":
      try {
        const preview = await client.removalPreview(next.media_id, timed());
        await client.removeItem(next.media_id, { expected_acquisition_revision: preview.acquisition_revision }, timed());
      } catch (error) { if (!(error instanceof CaptureFailureError && error.status === 404)) throw error; }
      unreachable = false;
      return { kind: "Removed" };
  }
}

/** A write, sent byte for byte as it was frozen. A create accepted twice is not
    a replay: it supersedes the upload before it. So the confirm whose bytes are
    up is remembered and resent as it was, until told the upload is gone. The put
    takes no claim: an undo lets it finish, then removes what it made. */
async function deliver(write: Write, client: Nexus, timed: () => AbortSignal): Promise<Outcome> {
  switch (write.kind) {
    case "Source": {
      const source = await client.source(write.request, timed());
      return { kind: "Landed", media_id: source.media_id, attempt_id: source.source_attempt_id, mine: source.created };
    }
    case "Retain":
      await client.place(write.library_id, write.media_id, write.request, timed());
      return { kind: "Landed", media_id: write.media_id, attempt_id: null, mine: false };
    case "Capture": {
      let confirm = confirms.get(write.request.id);
      if (confirm === undefined) {
        const answer = await client.create(write.request, timed());
        if (answer.kind === "Rejected") return { kind: "Refused", failure: failure(answer.code, "nexus refused what arrived.", 422).failure };
        if (answer.kind === "Published") return { kind: "Landed", media_id: answer.media_id, attempt_id: answer.source_attempt_id, mine: answer.created };
        await putBytes(answer, write.blob);
        confirm = { generation: answer.generation, expected_removal_revision: write.removal_revision };
        confirms.set(write.request.id, confirm);
      }
      const published = await client.confirm(write.request.id, confirm, timed());
      confirms.delete(write.request.id);
      return { kind: "Landed", media_id: published.media_id, attempt_id: published.source_attempt_id, mine: published.created };
    }
  }
}

/** A 404 or a 409 is not a verdict. Two fresh questions, each sent after the
    refusal: did the world move under the write, and did the write land? Moved
    and not landed is a Conflict; any other answer rethrows the refusal, which
    is resent on the schedule. An answer the record holds is no evidence. */
async function judge(url: string, write: Write, client: Nexus, timed: () => AbortSignal, refusal: CaptureFailureError): Promise<Outcome> {
  try {
    const now = await client.saveTarget(url, timed());
    const bound = write.kind === "Source" ? write.request.expected_target : write.kind === "Capture" ? write.request.source_binding.target : null;
    const revision = write.kind === "Capture" ? write.removal_revision : write.request.expected_removal_revision;
    const target_moved = write.kind !== "Retain" && (now.target?.media_id !== bound?.media_id
      || now.target?.expected_source_attempt_id !== bound?.expected_source_attempt_id);
    if (!target_moved && now.expected_removal_revision === revision && (write.kind !== "Retain"
      || now.item?.placements.all_membership.order_revision === write.request.expected_order_revision)) throw refusal;
    if (write.kind === "Source" && await client.sourceAttempt(write.request.id, timed()).then(() => true, (error: unknown) => {
      if (error instanceof CaptureFailureError && error.status === 404 && error.failure.code === "E_IMPORT_NOT_FOUND") return false;
      throw error;
    })) throw refusal;
    if (write.kind === "Capture") {
      const published = await client.discard(write.request.id, timed()).then(() => false, (error: unknown) => {
        if (error instanceof CaptureFailureError && error.status === 409 && error.failure.code === "E_UPLOAD_ALREADY_PUBLISHED") return true;
        throw error;
      });
      if (published) throw refusal;
      confirms.delete(write.request.id);   // the session is gone
    }
    return { kind: "Conflict", target_moved };
  } catch (error) {
    // a question's own 401 or 426 still speaks for the gate; anything else is nothing known
    if (error instanceof CaptureFailureError && (error.status === 401 || error.status === 426)) throw error;
    throw refusal;
  }
}

/** The answers table, by status first. Null: nothing known, resend later. */
function classify(id: string, next: Effect, error: unknown): Outcome | null {
  // justify-defect: an answer this build cannot decode refuses its record without knowing what landed.
  if (!(error instanceof CaptureFailureError)) return { kind: "Refused", failure: defect(error) };
  const count = counts.get(id) ?? { unanswered: 0, unjudged: 0, expiries: 0 };
  counts.set(id, count);
  const { code, status } = error.failure;
  if (code === "E_NETWORK") unreachable = true;
  else if (status !== null && code !== "E_UPLOAD_TRANSPORT") unreachable = false;
  const refusal: Outcome = { kind: "Refused", failure: error.failure };
  if (code === "E_UPLOAD_EXPIRED")   // back to create once
    return ++count.expiries < 2 ? null : { kind: "Refused", failure: { ...error.failure, message: "this file took too long to upload." } };
  // storage refused the put, whatever its status (back to create; its 5xx, 401 and 426 are not nexus's), or nexus refused a write and the questions found no verdict
  if (code === "E_UPLOAD_TRANSPORT" && status !== null || next.kind === "Deliver" && (status === 404 || status === 409))
    return ++count.unjudged < RETRY_S.length ? null : refusal;
  if (status === null || status === 408 || status === 429 || status >= 500) {
    // a file's seven tries count only while the browser reports itself online
    if (next.kind !== "Fetch" || navigator.onLine !== false) count.unanswered += 1;
    return next.kind === "Fetch" && count.unanswered >= RETRY_S.length ? refusal : null;
  }
  if (status === 401) return null;   // the pump forgets the credential it carried; the gate stops it
  if (status === 426) { outdated = true; return null; }
  if (status === 409 && code === "E_RESOURCE_CONFLICT") { count.unanswered += 1; return null; }   // busy, in Lookup or Remove
  return refusal;
}

function defect(error: unknown): CaptureFailure {
  console.error("extension defect:", error);
  return failure("E_CAPTURE_DEFECT", "the extension stopped unexpectedly.").failure;
}

// --- clicks ----------------------------------------------------------------------

/** What a click knows before any read: the url's host, and what it was handed. */
function cardOf(url: string, title: string | null = null, byline: string | null = null): Card {
  return { title, byline, published: null, site: URL.canParse(url) ? new URL(url).hostname : "", image: null };
}

/** A click: one record, or a read of the tab that ends in one, under the id the
    popup is told. A url still moving, in the store or a read checked after it,
    shows that record and makes no second. A link (no tab) is never read: an x
    status sends its url alone, the rest are fetched. */
function click(url: string, known: Card, tabId: number | null): Promise<string> {
  const next = clicks.then(async () => {
    const id = crypto.randomUUID(), at = Date.now();
    if (!URL.canParse(url) || !/^https?:$/u.test(new URL(url).protocol))
      return birth(refused(id, at, url, known, failure("E_CAPTURE_SOURCE", "nexus can’t add this page.").failure));
    const moving = await all().then(stored => [...reads.values()].find(read => read.url === url) ?? stored.find(record => record.url === url && effect(record) !== null));
    if (moving !== undefined) return moving.id;
    if (xTarget(url)?.kind === "status") return birth(held(id, at, url, { kind: "XStatus" }, known));
    if (tabId === null) return birth(held(id, at, url, { kind: "File" }, known));
    const read: Reading = { id, at, url, card: known };
    reads.set(tabId, read);
    void take(tabId, read);
    return id;
  });
  // justify-ignore-error: each caller owns its click's failure; the following click still runs.
  clicks = next.then(() => undefined, () => undefined);
  return next;
}

async function birth(record: DropRecord): Promise<string> {
  await put(record);
  void push(); void pump(record.id);   // the badge and other windows' popups learn of it even while the gate holds its sends
  return record.id;
}

/** A read of the tab, held in memory until it ends in a record: the page, a
    refusal, or, when firefox lets no script read the tab, the url alone. */
async function take(tabId: number, read: Reading): Promise<void> {
  const arrived: { port: browser.runtime.Port | null } = { port: null };
  let stop = (_reason: unknown): void => {};
  const ended = new Promise<never>((_resolve, reject) => { stop = reject; });
  const removed = (id: number) => { if (id === tabId) stop(new CaptureFailureError(PAGE_GONE)); };
  const timer = setTimeout(() => stop(failure("E_CAPTURE_TIMEOUT", "reading this page did not finish in time.")), REQUEST_TIMEOUT_MS);
  let waiter = (_port: browser.runtime.Port): void => {};
  const reply = new Promise<Exclude<ContentReply, { kind: "card" }>>((resolve, reject) => {
    waiter = port => {
      arrived.port = port;
      port.onDisconnect.addListener(() => reject(new CaptureFailureError(PAGE_GONE)));
      port.onMessage.addListener(message => {
        // justify-type-assertion: this port is bound to our same-build injected script.
        const reply = message as ContentReply;
        if (reply.kind === "card") { read.card = reply.card; void push(); }
        else resolve(reply);
      });
      port.postMessage({ kind: "take", source_url: read.url } satisfies ContentRequest);
    };
    waiters.set(tabId, waiter);
  });
  browser.tabs.onRemoved.addListener(removed);
  let record: DropRecord;
  try {
    const script = browser.scripting.executeScript({ target: { tabId }, files: ["content.js"] }).then(([result]) => {
      if (result === undefined || result.error !== undefined) {
        console.error(`capture page script failed: ${String(result?.error ?? "no result")}`);
        throw failure("E_CAPTURE_CONTENT", "nexus couldn’t read this page.");
      }
    }, () => { throw failure("E_CAPTURE_INJECTION", "firefox didn’t let nexus read this page."); });
    // Both successes are required; tab removal and timeout end even an injection still waiting on the page's thread.
    const [, result] = await Promise.race([Promise.all([script, reply]), ended]);
    if (result.kind === "article") {
      const bytes = new TextEncoder().encode(JSON.stringify(result.packet));
      const payload: Payload = { kind: "web_article", blob: new Blob([bytes], { type: CONTENT_TYPE.web_article }), filename: "article.json",
        size: bytes.byteLength, sha256: await sha256Hex(bytes) };
      // the read's title and byline replace the page's metadata
      record = held(read.id, read.at, read.url, { kind: "Page", payload },
        { ...read.card, title: result.packet.title || read.card.title, byline: result.packet.byline ?? read.card.byline });
    } else record = refused(read.id, read.at, read.url, read.card,
      result.kind === "failed" ? result.failure : failure("E_CAPTURE_UNREADABLE", result.message, 422).failure);
  } catch (error) {
    const injection = error instanceof CaptureFailureError && error.failure.code === "E_CAPTURE_INJECTION";
    // firefox refusing a tab it will not script (its pdf viewer) is not a tab that closed or moved on before the read began
    // justify-ignore-error: a tab firefox no longer has is a page that closed.
    const there = injection && await browser.tabs.get(tabId).then(tab => tab.url === read.url, () => false);
    record = there ? held(read.id, read.at, read.url, { kind: "File" }, read.card)
      : refused(read.id, read.at, read.url, read.card, injection ? PAGE_GONE : error instanceof CaptureFailureError ? error.failure : defect(error));
  } finally {
    clearTimeout(timer); browser.tabs.onRemoved.removeListener(removed);
    if (waiters.get(tabId) === waiter) waiters.delete(tabId);
    arrived.port?.disconnect();
  }
  // rule 1: `added` only once stored. a page the store cannot take (its quota) is refused, not lost.
  try { await put(record).catch((error: unknown) => { if (!full(error)) throw error; return put(refused(read.id, read.at, read.url, read.card, NO_ROOM)); }); }
  finally { if (reads.get(tabId) === read) reads.delete(tabId); void push(); }
  void pump(record.id);
}

async function menuClick(info: browser.menus.OnClickData, tab: browser.tabs.Tab | undefined): Promise<void> {
  await ready;
  const windowId = tab?.windowId ?? (await browser.windows.getLastFocused()).id;
  if (windowId === undefined) return;
  if (info.menuItemId === DISCONNECT_ID) { await disconnect(windowId); return; }
  if (info.menuItemId === PEEK_ID) { await present(windowId, null); return; }
  if (info.menuItemId !== MENU_ID || typeof info.linkUrl !== "string") return;
  // justify-ignore-error: a failed birth opens the drop without the click; see the contract's trade-offs.
  await present(windowId, await click(info.linkUrl, cardOf(info.linkUrl, info.linkText?.trim() || null), null).catch(() => null));
}

async function addX(raw: unknown, sender: browser.runtime.MessageSender): Promise<{ accepted: boolean; message: string | null }> {
  await ready;
  try {
    if (sender.id !== browser.runtime.id || sender.frameId !== 0 || typeof sender.documentId !== "string"
      || sender.tab?.id === undefined || sender.tab.windowId === undefined || sender.url === undefined)
      throw failure("E_CAPTURE_SOURCE", "nexus couldn’t identify this source.");
    const v = expectExactRecord(raw, ["kind", "activation_id", "source_url", "target_url", "preview"], "x command");
    const sourceUrl = expectString(v.source_url, "source url");
    const source = new URL(sourceUrl);
    const targetUrl = expectString(v.target_url, "target url");
    if (v.kind !== "add_x" || sourceUrl !== sender.url || source.protocol !== "https:" || !["x.com", "twitter.com", "mobile.twitter.com"].includes(source.hostname) || xTarget(targetUrl) === null)
      throw failure("E_CAPTURE_SOURCE", "nexus couldn’t identify this source.");
    const preview = expectExactRecord(v.preview, ["title", "byline"], "preview");
    const title = expectNullableString(preview.title, "title"); const byline = expectNullableString(preview.byline, "byline");
    if ((title?.length ?? 0) > 1024 || (byline?.length ?? 0) > 1024) throw failure("E_CAPTURE_SOURCE", "nexus couldn’t identify this source.");
    // an x status sends its link with the share's preview; an x article is read in its tab, the only one that can read it
    let storeMessage = STORE_REFUSAL.message;
    // justify-ignore-error: the popup still opens on the drop; x's page receives the store failure.
    const id = await click(targetUrl, cardOf(targetUrl, title, byline), sender.tab.id).catch((error: unknown) => {
      if (full(error)) storeMessage = NO_ROOM.message;
      return null;
    });
    await present(sender.tab.windowId, id);
    return id === null ? { accepted: false, message: storeMessage } : { accepted: true, message: null };
  } catch (error) {
    return { accepted: false, message: error instanceof CaptureFailureError ? error.failure.message : "nexus couldn’t identify this source." };
  }
}

// --- popups ----------------------------------------------------------------------

async function act(view: View, command: ViewCommand, presentation: string | undefined): Promise<void> {
  await ready;
  switch (command.kind) {
    case "hello": {
      const pending = presentations.get(command.window_id);
      let primary: string | null;
      if (presentation !== undefined) {
        primary = null;
        if (pending?.tag === presentation) {
          presentations.delete(command.window_id);
          primary = pending.primary;
        }
      } else {   // a toolbar click on the window's active tab
        const [tab] = await browser.tabs.query({ active: true, windowId: command.window_id });
        // justify-ignore-error: a failed birth opens the drop without the click; see the contract's trade-offs.
        primary = tab?.id === undefined ? null : await click(tab.url ?? "", cardOf(tab.url ?? ""), tab.id).catch(() => null);
      }
      view.window_id = command.window_id;   // only now is the port sent anything: its first frame carries its primary
      show(view, primary);
      void wake();
      return;
    }
    case "undo":
      await commit(command.id, record => {
        const next = undo(record);
        if (next !== record) claims.get(command.id)?.control.abort();
        return next;
      });
      void push();
      void pump(command.id);
      return;
    case "again": await commit(command.id, again); void push(); void pump(command.id); return;
    case "sign_in": if (view.window_id !== null) await signIn(view.window_id, view.primary); return;
  }
}

function show(view: View, primary: string | null): void {
  view.primary = primary; view.learnt = null;
  if (primary !== null) view.shown.add(primary);
  void push();
}

/** A programmatic popup carries its own tag even if its record's pin expires. */
function present(windowId: number, primary: string | null): Promise<void> {
  presenting = presenting.then(async () => {
    const open = [...views.values()].find(view => view.window_id === windowId);
    if (open !== undefined) { show(open, primary); return; }
    const pending = { tag: crypto.randomUUID(), primary };
    presentations.set(windowId, pending);
    const unpin = () => {
      if (presentations.get(windowId) === pending) presentations.delete(windowId);
      if (primary !== null) void sweep(primary, false);
    };
    setTimeout(unpin, PRESENTATION_MS);
    try {
      if (!(await browser.windows.get(windowId)).focused) { unpin(); return; }
      await browser.browserAction.setPopup({ windowId, popup: `popup.html#${pending.tag}` });
      try { await browser.browserAction.openPopup({ windowId }); }
      finally { await browser.browserAction.setPopup({ windowId, popup: null }); }
    } catch { unpin(); } // justify-ignore-error: presentation is optional; the record is stored and the badge speaks for it.
  });
  return presenting;
}

/** Tell every answered popup what it shows, and the badge what waits. */
async function push(): Promise<void> {
  const turn = ++pushes;
  let records: DropRecord[] | null = null;
  // justify-ignore-error: an unavailable store shows its read failure without changing its records.
  try { records = await all(); } catch { records = null; }
  if (turn !== pushes) return;   // a later push carries newer state
  const now = gate();
  for (const [port, view] of views) {
    if (view.window_id === null) continue;
    const message: ViewMessage = records === null ? { primary: STORELESS.id, slips: [slip(STORELESS, now, null)] } : told(view, records, now);
    try { port.postMessage(message); }
    catch { views.delete(port); } // justify-ignore-error: a native port may close before onDisconnect
  }
  if (records !== null) void browser.browserAction.setBadgeText({ text: badge(records, new Set([...views.values()].flatMap(view => [...view.refusals])), now) });
}

/** What a port is sent: its primary; then every refusal; then every record still
    moving or once shown here, newest first. A read in progress sends its own
    slip under the id its record will take. */
function told(view: View, records: DropRecord[], now: Gate): ViewMessage {
  const stored = new Set(records.map(record => record.id));
  const entries = [
    ...records.filter(record => record.stage.at === "Refused" || effect(record) !== null || view.shown.has(record.id)).map(record => ({
      at: record.at, refusal: record.stage.at === "Refused", record,
      slip: slip(record, now, record.stage.at === "Kept" && view.learnt?.media_id === record.stage.media_id ? view.learnt.read : null) })),
    ...[...reads.values()].filter(read => !stored.has(read.id)).map(read => ({ at: read.at, refusal: false, record: null,
      slip: { id: read.id, url: read.url, card: read.card, cover: null, discs: ["breathing", "off", "off"], word: "reading",
        tail: "keep this tab open", verbs: [], open_url: null } satisfies Slip })),
  ].sort((a, b) => b.at - a.at);
  const primary = entries.find(entry => entry.slip.id === view.primary);
  const ordered = [...(primary === undefined ? [] : [primary]),
    ...entries.filter(entry => entry !== primary && entry.refusal), ...entries.filter(entry => entry !== primary && !entry.refusal)];
  for (const entry of ordered) { view.shown.add(entry.slip.id); if (entry.refusal) view.refusals.add(entry.slip.id); }
  if (primary === undefined) return { primary: null, slips: ordered.map(entry => entry.slip) };
  const image = primary.slip.card.image, stage = primary.record?.stage;
  if (image !== null && view.picture?.url !== image) void picture(view, image);
  if (stage?.at === "Kept" && view.learnt?.media_id !== stage.media_id) void poll(view, stage.media_id, stage.attempt_id);
  const cover = view.picture !== null && view.picture.url === image ? view.picture.cover : null;
  return { primary: primary.slip.id, slips: ordered.map(entry => entry === primary ? { ...entry.slip, cover } : entry.slip) };
}

/** The page's declared picture, once a port, without cookies or referrer, read
    no further than its bound. It is never stored and never reaches nexus. */
async function picture(view: View, url: string): Promise<void> {
  const taken: { url: string; cover: Slip["cover"] } = { url, cover: null };
  view.picture = taken;
  try {
    const response = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    const type = response.headers.get("content-type")?.split(";")[0].trim() ?? "";
    if (!response.ok || !type.startsWith("image/") || response.body === null) return;
    const reader = response.body.getReader(), chunks: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > PICTURE_MAX_BYTES) { await reader.cancel(); return; }
      chunks.push(chunk.value);
    }
    taken.cover = { bytes: await new Blob(chunks).arrayBuffer(), type };
    void push();
  } catch { /* justify-ignore-error: a picture is decoration; without one the slip wears cloth. */ }
}

/** While a port's primary is kept, read its item: what makes it readable, and
    the summary that replaces the card. */
async function poll(view: View, media_id: string, attempt_id: string | null): Promise<void> {
  const learnt: { media_id: string; read: Read | null } = { media_id, read: null };
  view.learnt = learnt;
  for (const delay of [0, ...RECEIPT_POLL_MS]) {
    await new Promise(resolve => setTimeout(resolve, delay));
    const credential = token;
    if (view.learnt !== learnt || credential === null) return;
    try {
      const { client } = await account(credential);
      const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      const attempt = attempt_id === null ? null : await client.sourceAttempt(attempt_id, signal);
      const item = await client.item(attempt?.media_id ?? media_id, signal);
      learnt.read = { readable: item.has_readable_copy, summary: item.summary };
      void push();
      if (item.has_readable_copy || attempt === null || attempt.settled) return;
    } catch { return; } // justify-ignore-error: a receipt read is optional; the next popup reads afresh.
  }
}

async function signIn(windowId: number, primary: string | null): Promise<void> {
  try {
    const state = crypto.randomUUID();
    const returned = await browser.identity.launchWebAuthFlow({ interactive: true,
      url: `${__NEXUS_ORIGIN__}/extension/connect/start?redirect_uri=${encodeURIComponent(browser.identity.getRedirectURL())}&state=${state}` });
    const reply = new URLSearchParams(new URL(returned).hash.slice(1));
    const issued = reply.get("token");
    if (reply.get("state") !== state || issued === null) return;
    await browser.storage.local.set({ [CREDENTIAL_KEY]: { token: issued } });
    token = issued;
    await account(issued);   // rule 7 now, though every pump reads the session before its record
  } catch { /* justify-ignore-error: a sign-in that did not finish leaves its slips saying sign in to send. */ }
  finally { await wake(); await present(windowId, primary); }
}

/** The drop opens at the press. The credential is forgotten only once nexus
    confirms its revocation; the open drop's slips then say sign in to send. */
async function disconnect(windowId: number): Promise<void> {
  const credential = token;
  void present(windowId, null);
  if (credential === null) return;
  // justify-ignore-error: the credential stays until nexus confirms its revocation; disconnecting again retries.
  try { await nexus(credential).revoke(AbortSignal.timeout(REQUEST_TIMEOUT_MS)); } catch { return; }
  await signOut(credential);
  void push();
}

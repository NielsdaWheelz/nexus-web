/// <reference lib="webworker" />

import {installImageDownloads} from "../authored/browserImageExportRoute";
import { readBrowserAdmission } from "../authored/binding";
import { CHUNK_SIZE, collectMedia, idbValue, mediaDatabaseName, mediaTransaction, openMediaDatabase, pinKey, type BrowserLease, type SavedPin } from "./browserDatabase";
import { PANE_PATHS, WORKSPACE_ENTRY_PATHS } from "../panes/paths";
import { PIN_ROUTE, type PinManifest } from "./pins";

// justify-type-assertion: this entry is evaluated only inside the workspace service worker.
const worker = globalThis as unknown as ServiceWorkerGlobalScope;

const paths = new Set([...WORKSPACE_ENTRY_PATHS, ...Object.values(PANE_PATHS).map(path => `/${path}`)]);
const isWorkspace = (url: string) => {
  const { origin, pathname } = new URL(url);
  if (origin !== worker.location.origin) return false;
  if (paths.has(pathname)) return true;
  return Object.values(PANE_PATHS).some(path => path.includes(":") && new RegExp(`^/${path.replace(/:[^/]+/g, "[^/]+")}$`).test(pathname));
};

installImageDownloads(worker,isWorkspace);

worker.addEventListener("message", event => {
  const data = event.data;
  if (data?.op !== "pin_lease" && data?.op !== "pin_release") return;
  const port = event.ports[0];
  const source = event.source;
  if (!port || !source || !("type" in source) || source.type !== "window" || !isWorkspace(source.url)) return;
  event.waitUntil((async () => {
    try {
      const admission = await readBrowserAdmission();
      if (admission.kind !== "bound" || admission.lifetime !== data.lifetime) throw new Error("retired download account");
      const account = admission.binding.account.account_id;
      const clients = new Set((await worker.clients.matchAll({ type: "window" })).map(client => client.id));
      const database = await openMediaDatabase(account);
      let collect = false;
      try {
        const result = await mediaTransaction(database, ["pins", "editions", "leases"], "readwrite", async transaction => {
          const leases = transaction.objectStore("leases");
          for (const lease of await idbValue<BrowserLease[]>(leases.getAll())) {
            if (clients.has(lease.clientId)) continue;
            leases.delete(lease.id);
            collect = true;
          }
          if (data.op === "pin_release") {
            const lease = await idbValue<BrowserLease | undefined>(leases.get(data.id));
            if (lease?.clientId === source.id) { leases.delete(data.id); collect = true; }
            return null;
          }
          const pin = await idbValue<SavedPin | undefined>(transaction.objectStore("pins").get(pinKey(data)));
          if (!pin?.localId || pin.lifetime !== admission.lifetime || !pin.edition || pin.error === "unverified_access") throw new Error("edition is unavailable");
          const edition = await idbValue<PinManifest | undefined>(transaction.objectStore("editions").get(pin.localId));
          if (!edition || edition.account_id !== account) throw new Error("edition could not be opened");
          leases.add({ id: data.id, clientId: source.id, lifetime: admission.lifetime,
            manifestId: pin.localId } satisfies BrowserLease, data.id);
          return edition;
        });
        port.postMessage({ ok: true, value: result });
      } finally { database.close(); }
      if (collect) await worker.navigator.locks.request(mediaDatabaseName(account), async () => {
        const current = await readBrowserAdmission();
        if (current.kind !== "bound" || current.lifetime !== admission.lifetime || current.binding.account.account_id !== account) return;
        const db = await openMediaDatabase(account);
        try { await collectMedia(db); } finally { db.close(); }
      }).catch(() => undefined);
    } catch { port.postMessage({ ok: false }); }
  })());
});

function interval(header: string | null, size: number): { start: number; end: number } | null {
  if (header === null) return { start: 0, end: size };
  const values = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (size <= 0 || !values || (values[1] === "" && values[2] === "")) return null;
  const first = values[1] === "" ? null : Number(values[1]);
  const last = values[2] === "" ? null : Number(values[2]);
  if (first !== null && !Number.isSafeInteger(first) || last !== null && !Number.isSafeInteger(last)) return null;
  const start = first ?? Math.max(0, size - (last ?? 0));
  const end = first === null || last === null ? size : Math.min(size, last + 1);
  return start < end ? { start, end } : null;
}

const DATA_TYPES = /^(application\/(json|pdf|octet-stream)|image\/(avif|gif|jpeg|png|webp|bmp|x-icon|svg\+xml)|font\/(woff2?|ttf|otf)|audio\/[a-z0-9.+-]+|video\/mp4)$/;

worker.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (url.origin !== worker.location.origin || !url.pathname.startsWith(PIN_ROUTE)) return;
  event.respondWith(serveMember(event, url).catch(() => new Response(null, { status: 404 })));
});

async function serveMember(event: FetchEvent, url: URL): Promise<Response> {
  const { request, clientId } = event;
  const parts = url.pathname.slice(PIN_ROUTE.length).split("/");
  if (parts.length !== 4 || parts[2] !== "members" || !clientId || request.mode === "navigate" ||
      (request.method !== "GET" && request.method !== "HEAD")) return new Response(null, { status: 404 });
  const id = decodeURIComponent(parts[0]);
  const edition = decodeURIComponent(parts[1]);
  const key = decodeURIComponent(parts[3]);
  const admission = await readBrowserAdmission();
  if (admission.kind !== "bound") return new Response(null, { status: 404 });
  const accountId = admission.binding.account.account_id;
  const database = await openMediaDatabase(accountId);
  let streaming = false;
  try {
    const member = await mediaTransaction(database, ["leases", "editions", "objects"], "readonly", async transaction => {
      const lease = await idbValue<BrowserLease | undefined>(transaction.objectStore("leases").get(id));
      if (!lease || lease.clientId !== clientId || lease.lifetime !== admission.lifetime) return null;
      const manifest = await idbValue<PinManifest | undefined>(transaction.objectStore("editions").get(lease.manifestId));
      if (!manifest || manifest.account_id !== accountId || manifest.edition !== edition) return null;
      const member = manifest.components.find(value => value.key === key && value.coverage === "present");
      if (!member || member.digest === null || member.byte_count === null || member.mime === null) return null;
      const size = await idbValue<number | undefined>(transaction.objectStore("objects").get(member.digest));
      if (size !== member.byte_count || !DATA_TYPES.test(member.mime.split(";")[0])) return null;
      return { digest: member.digest, mime: member.mime, size };
    });
    if (!member) return new Response(null, { status: 404 });
    const range = request.headers.get("range");
    const bounds = interval(range, member.size);
    const headers = new Headers({
      "Content-Type": member.mime,
      "Accept-Ranges": "bytes",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    });
    if (!bounds) {
      headers.set("Content-Range", `bytes */${member.size}`);
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Length", String(bounds.end - bounds.start));
    if (range !== null) headers.set("Content-Range", `bytes ${bounds.start}-${bounds.end - 1}/${member.size}`);
    const status = range === null ? 200 : 206;
    if (request.method === "HEAD" || bounds.start === bounds.end) return new Response(null, { status, headers });
    let offset = bounds.start;
    const end = bounds.end;
    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          const current = await readBrowserAdmission();
          if (current.kind !== "bound" || current.lifetime !== admission.lifetime || current.binding.account.account_id !== accountId)
            throw new Error("edition retired");
          const index = Math.floor(offset / CHUNK_SIZE);
          const chunk = await mediaTransaction(database, ["leases", "chunks"], "readonly", async transaction => {
            const lease = await idbValue<BrowserLease | undefined>(transaction.objectStore("leases").get(id));
            if (!lease) throw new Error("edition retired");
            return idbValue<Uint8Array | undefined>(transaction.objectStore("chunks").get([member.digest, index]));
          });
          if (!chunk) throw new Error("edition bytes are missing");
          const start = offset - index * CHUNK_SIZE;
          const data = chunk.subarray(start, Math.min(chunk.length, end - index * CHUNK_SIZE));
          if (data.length === 0) throw new Error("edition bytes are incomplete");
          controller.enqueue(data);
          offset += data.length;
          if (offset === end) { controller.close(); database.close(); }
        } catch (error) { controller.error(error); database.close(); }
      },
      cancel() { database.close(); },
    });
    streaming = true;
    return new Response(body, { status, headers });
  } finally {
    if (!streaming) database.close();
  }
}

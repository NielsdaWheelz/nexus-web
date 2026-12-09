/// <reference lib="webworker" />
import {readBrowserAdmission} from "./binding";

export function installImageDownloads(worker: ServiceWorkerGlobalScope, isWorkspace:(url:string)=>boolean) {
  interface Download {
    account:string; lifetime:string; owner:string; stream:ReadableStream<Uint8Array>; port:MessagePort; timer:number;
  }
  const waiting = new Map<string,Download>();
  const stop = (token:string) => {
    const transfer = waiting.get(token);
    if (!transfer) return;
    waiting.delete(token);
    worker.clearTimeout(transfer.timer);
    transfer.port.postMessage("unavailable");
    transfer.port.close();
    void transfer.stream.cancel().catch(() => {});
  };
  worker.addEventListener("message", event => {
    const data = event.data;
    if (data?.op !== "image_export") return;
    const port = event.ports[0], owner = event.source;
    if (!port || !owner || !("type" in owner) || owner.type !== "window" || !isWorkspace(owner.url)) return;
    event.waitUntil((async () => {
      const current = await readBrowserAdmission();
      if (current.kind !== "bound" || current.binding.account.account_id !== data.account || !(data.stream instanceof ReadableStream)) {
        port.postMessage("unavailable"); port.close(); return;
      }
      // At most one unused stream per live originating window. Even a window
      // that disappears between registration and the download request releases it.
      for (const [token,transfer] of waiting) if (transfer.owner === owner.id) stop(token);
      waiting.set(data.token,{
        account:data.account,lifetime:current.lifetime,owner:owner.id,stream:data.stream,port,
        timer:worker.setTimeout(() => stop(data.token),30_000),
      });
      port.onmessage = () => stop(data.token);
      port.postMessage("ready");
    })().catch(() => {port.postMessage("unavailable");port.close();}));
  });
  worker.addEventListener("fetch", event => {
    const url = new URL(event.request.url), prefix = "/_nexus/image-exports/";
    if (url.origin !== worker.location.origin || !url.pathname.startsWith(prefix)) return;
    event.respondWith((async () => {
      const token = url.pathname.slice(prefix.length), transfer = waiting.get(token);
      if (!transfer || event.request.method !== "GET") return new Response(null,{status:404});
      // A download navigation may omit clientId. The single-use token still
      // belongs to the originating live window and its exact account lifetime.
      if (event.clientId && transfer.owner !== event.clientId) return new Response(null,{status:404});
      const owner = await worker.clients.get(transfer.owner);
      const current = await readBrowserAdmission().catch(() => null);
      if (!owner || !isWorkspace(owner.url) || current?.kind !== "bound" || current.lifetime !== transfer.lifetime || current.binding.account.account_id !== transfer.account || waiting.get(token)!==transfer) {
        stop(token);return new Response(null,{status:404});
      }
      waiting.delete(token); worker.clearTimeout(transfer.timer);
      transfer.port.postMessage("started"); transfer.port.close();
      return new Response(transfer.stream,{headers:{"Content-Type":"application/x-tar","Content-Disposition":`attachment; filename="nexus-images-${transfer.account}.tar"`,"Cache-Control":"private, no-store"}});
    })());
  });
}

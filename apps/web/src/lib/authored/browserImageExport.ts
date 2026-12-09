import {imageArchive,type RecoveryImage} from "./imageArchive";

/** The download manager consumes a bounded TAR stream. A frozen, immutable
 * account row enters memory only when the consumer pulls its next member. */
export async function browserImageExport(account:string, next:(after:string)=>Promise<RecoveryImage|null>) {
  const controller = navigator.serviceWorker.controller;
  if (!controller) throw new Error("reopen the installed workspace to export recovery images");
  const iterator = imageArchive(account,next);
  let sent = () => {}, failed = (_error: unknown) => {};
  const completion = new Promise<void>((resolve,reject) => {sent=resolve;failed=reject;});
  const stream = new ReadableStream<Uint8Array<ArrayBuffer>>({
    async pull(out) {
      try {
        const part = await iterator.next();
        if (part.done) {out.close();sent();} else out.enqueue(part.value);
      } catch (error) {out.error(error);failed(error);}
    },
    async cancel() {await iterator.return(undefined); failed(new DOMException("image export cancelled","AbortError"));}
  });
  const token = crypto.randomUUID(), channel = new MessageChannel();
  const stop = () => {
    channel.port1.postMessage("cancel");
    failed(new Error("image recovery download did not start"));
  };
  const timer = setTimeout(stop,30_000);
  channel.port1.onmessage = ({data}) => {
    if (data === "started") {clearTimeout(timer); return;}
    if (data !== "ready") {stop();return;}
    const link = document.createElement("a");
    link.href = "/_nexus/image-exports/"+token;
    // The browser download manager can bypass service workers for an explicit
    // download attribute. Navigate normally; the stream supplies Content-Disposition.
    link.click();
  };
  window.addEventListener("pagehide",stop,{once:true});
  try {
    controller.postMessage({op:"image_export",account,token,stream},[channel.port2,stream]);
    await completion;
  } finally {
    clearTimeout(timer);
    window.removeEventListener("pagehide",stop);
    channel.port1.close();
    await iterator.return(undefined);
  }
}

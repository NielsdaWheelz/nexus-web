import type { CapturedImage, Change, ResourceProjection } from "@nexus/authored/types";
import type { ImageAttrs } from "@nexus/authored/body";

type Refusal = "too_large" | "unsupported" | "malformed";
export class NoteImageRefusal extends Error {
  constructor(readonly kind: Refusal) { super(kind); }
}
const staged = new Map<string, Map<string, {capture: CapturedImage; preview: Blob}>>();
export function stagedNoteImage(account: string, attrs: ImageAttrs) {
  const image = staged.get(account)?.get(attrs.id);
  if (image && (image.capture.width !== attrs.width || image.capture.height !== attrs.height || image.capture.sha256 !== attrs.sha256)) throw new Error("image differs from the note reference");
  return image?.preview;
}
const lifetimes = new Map<string,number>();
export function forgetNoteImages(account: string) { staged.delete(account); lifetimes.set(account,(lifetimes.get(account) ?? 0)+1); }

export async function decodeNoteImage(account: string, file: File, signal: AbortSignal) {
  signal.throwIfAborted();
  const lifetime = lifetimes.get(account);
  const worker = new Worker(new URL("./noteImageDecode.worker.ts", import.meta.url), {type:"module"});
  try {
    const parsed = await new Promise<Omit<CapturedImage,"id">>((resolve, reject) => {
      const abort = () => reject(signal.reason);
      signal.addEventListener("abort", abort, {once:true});
      const stop = () => signal.removeEventListener("abort", abort);
      worker.onerror = () => {stop(); reject(new NoteImageRefusal("malformed"));};
      worker.onmessage = event => {
        stop();
        if (event.data.failure) reject(new NoteImageRefusal(event.data.failure));
        else resolve(event.data);
      };
      worker.postMessage(file);
    });
    signal.throwIfAborted();
    if (lifetimes.get(account) !== lifetime) throw new DOMException("image capture account retired","AbortError");
    const id = crypto.randomUUID();
    let images = staged.get(account);
    if (!images) staged.set(account, images = new Map());
    const preview = file.type === parsed.mime ? file : file.slice(0,file.size,parsed.mime);
    images.set(id, {capture:{id,...parsed}, preview});
    const attrs: ImageAttrs = {id,width:parsed.width,height:parsed.height,sha256:parsed.sha256,alt:null};
    return {attrs, preview, cancel: () => releaseImageCaptures(account,[{id}])};
  } finally {worker.terminate();}
}

/** The first numbered change carrying the new atom owns its original. This also
 * covers first-note birth, whose permanent note id is allocated by the outline. */
export function capturedImagesForCommit(account: string, change: Change, projections: ResourceProjection[]): CapturedImage[] {
  const captures = staged.get(account);
  if (!captures?.size) return [];
  const touched = new Set(change.resources.filter(row => row.kind !== "page" && row.body_update !== null).map(row => row.ref));
  const images = new Set<CapturedImage>();
  for (const row of projections) {
    if (!touched.has(row.ref)) continue;
    for (const node of row.body_pm_json?.content ?? []) {
      const image = node.type === "image" ? captures.get(String(node.attrs?.id))?.capture : undefined;
      if (image && node.type === "image" && image.sha256 === node.attrs.sha256 && image.width === node.attrs.width && image.height === node.attrs.height) images.add(image);
    }
  }
  return [...images];
}
export function releaseImageCaptures(account: string, images?: readonly {id:string}[]) {
  const captures = staged.get(account);
  if (!captures || !images) return;
  for (const image of images) captures.delete(image.id);
  if (!captures.size) staged.delete(account);
}

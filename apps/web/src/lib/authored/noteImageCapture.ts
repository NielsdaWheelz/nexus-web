import { MAX_IMAGE_BYTES, type CapturedImage, type Change, type ResourceProjection } from "@nexus/authored/types";
import type { ImageAttrs } from "@nexus/authored/body";
import type {DecodedImage, DecodeReply, DecodeRequest, Failure} from "./noteImageDecode.worker";
import type {pickNativeNoteImage} from "./native";

export class NoteImageRefusal extends Error {
  constructor(readonly kind: Failure) { super(kind); }
}
const staged = new Map<string, Map<string, {capture: CapturedImage; preview: Blob}>>();
export function stagedNoteImage(account: string, attrs: ImageAttrs) {
  const image = staged.get(account)?.get(attrs.id);
  if (image && (image.capture.width !== attrs.width || image.capture.height !== attrs.height || image.capture.sha256 !== attrs.sha256)) throw new Error("image differs from the note reference");
  return image?.preview;
}
const lifetimes = new Map<string, AbortController>();
export function forgetNoteImages(account: string) {
  staged.delete(account);
  lifetimes.get(account)?.abort(new DOMException("image capture account retired","AbortError"));
  lifetimes.delete(account);
}

export async function decodeNoteImage(account: string, original: File | typeof pickNativeNoteImage, gesture: AbortSignal, fitWidth?:number) {
  gesture.throwIfAborted();
  let lifetime = lifetimes.get(account);
  if (!lifetime) {
    lifetime = new AbortController();
    lifetimes.set(account, lifetime);
  }
  const read = new AbortController();
  const signal = AbortSignal.any([gesture, lifetime.signal, read.signal]);
  const worker = new Worker(new URL("./noteImageDecode.worker.ts", import.meta.url), {type:"module"});
  let result: DecodedImage | null = null;
  try {
    result = await new Promise<DecodedImage | null>((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), {once:true});
      worker.onerror = () => reject(new NoteImageRefusal("malformed"));
      worker.onmessage = (event: MessageEvent<DecodeReply>) => {
        if ("failure" in event.data) reject(new NoteImageRefusal(event.data.failure));
        else if (signal.aborted) event.data.fitted?.close();
        else resolve(event.data);
      };
      const decode = (bytes:ArrayBuffer, declaredMime:string) => {
        signal.throwIfAborted();
        worker.postMessage({bytes,declaredMime,nativePicker:typeof original === "function",fitWidth} satisfies DecodeRequest,[bytes]);
      };
      if (typeof original === "function") {
        void original(account,signal).then(pick => {
          if (pick.kind === "cancelled") {resolve(null); return;}
          if (pick.kind === "refused") throw new NoteImageRefusal(pick.reason);
          decode(pick.bytes,pick.mime);
        }).catch(reject);
        return;
      }
      // Bound clipboard and browser file inputs during their one read.
      let length = 0;
      const bounded = original.stream().pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, output) {
          length += chunk.byteLength;
          if (length > MAX_IMAGE_BYTES) {
            read.abort(new NoteImageRefusal("too_large"));
            return;
          }
          output.enqueue(chunk);
        },
      }), {signal});
      void new Response(bounded).arrayBuffer().then(bytes => decode(bytes, original.type),
        () => {throw new NoteImageRefusal("malformed");}).catch(reject);
    });
    signal.throwIfAborted();
    if (!result) return null;
    const {preview,fitted,...parsed} = result;
    const id = crypto.randomUUID();
    let images = staged.get(account);
    if (!images) staged.set(account, images = new Map());
    images.set(id, {capture:{id,...parsed}, preview});
    const attrs: ImageAttrs = {id,width:parsed.width,height:parsed.height,sha256:parsed.sha256,alt:null};
    const prepared = {attrs, preview, fitted, cancel() {
      prepared.fitted?.close();
      prepared.fitted = null;
      releaseImageCaptures(account,[{id}]);
    }};
    result = null;
    return prepared;
  } catch (error) {
    gesture.throwIfAborted();
    lifetime.signal.throwIfAborted();
    throw error;
  } finally {result?.fitted?.close(); read.abort(); worker.terminate();}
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

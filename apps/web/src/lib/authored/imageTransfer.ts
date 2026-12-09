import {imageDigest} from "./imageDigest";
import {MAX_IMAGE_BYTES, type CapturedImage} from "@nexus/authored/types";
import {ApiError, readResponse} from "@/lib/api/client";
import {WIRE_REVISION} from "@/lib/api/wire.gen";
import type {Persistence} from "./persistence";

export type ImageAttempt = {id:null;state:"idle"} | {id:string;state:"confirmed"|"refused"|"retry"};
export type ImageDebt = {owed:boolean;refused:boolean};
export type Serialize = <T>(operation: () => Promise<T>) => Promise<T>;

export function imageReadUnavailable(status:number): boolean {
  return [0,401,403,404,426,429].includes(status) || status >= 500;
}
const headers = (account:string) => ({"X-Nexus-Wire":String(WIRE_REVISION),"X-Nexus-Account":account});
const url = (id:string) => "/api/authored/images/" + encodeURIComponent(id);
export async function uploadOwedImage(persistence:Persistence, account:string, after:string, signal:AbortSignal, local:Serialize): Promise<ImageAttempt> {
  const image = await local(() => persistence.nextOwedImage(after));
  if (!image) return {id:null,state:"idle"};
  let response:Response;
  try {
    response = await fetch(url(image.id), {method:"PUT", body:image.bytes, credentials:"same-origin", cache:"no-store", signal:AbortSignal.any([signal,AbortSignal.timeout(240_000)]), headers:{...headers(account),"Content-Type":image.mime}});
  } catch {return {id:image.id,state:"retry"};}
  if (response.status !== 204 && ![409,413,415,422].includes(response.status)) return {id:image.id,state:"retry"};
  const state = response.status === 204 ? "confirmed" : "refused";
  let reason: string | null = null;
  if (state === "refused") {
    try {await readResponse(response);}
    catch (error) {reason = error instanceof ApiError && error.code !== "E_UNKNOWN" ? error.code : "HTTP_"+response.status;}
  }
  if (response.status === 409 && reason !== "E_AUTHORED_IMAGE_CONFLICT") return {id:image.id,state:"retry"};
  await local(async () => {
    signal.throwIfAborted();
    await persistence.db.run("UPDATE authored_images SET transfer=?,reason=? WHERE id=? AND transfer='owed'",[state,reason,image.id]);
  });
  return {id:image.id,state};
}

export async function fetchVerifiedImage(account:string,id:string,width:number,height:number,sha256:string,signal:AbortSignal):Promise<CapturedImage|null> {
  signal.throwIfAborted();
  let response: Response;
  try {response = await fetch(url(id), {credentials:"same-origin",cache:"no-store",headers:headers(account),signal:AbortSignal.any([signal,AbortSignal.timeout(30000)])});}
  catch {signal.throwIfAborted(); return null;}
  if (imageReadUnavailable(response.status)) {signal.throwIfAborted(); return null;}
  if (!response.ok) throw new Error("couldn’t retrieve the image");
  const remoteWidth = response.headers.get("X-Nexus-Image-Width"), remoteHeight = response.headers.get("X-Nexus-Image-Height");
  if (remoteWidth !== String(width) || remoteHeight !== String(height)) {
    await response.body?.cancel();
    throw new Error("image dimensions differ from the note reference");
  }
  const etag = response.headers.get("ETag");
  if (etag !== '"'+sha256+'"') {await response.body?.cancel(); throw new Error("image digest differs from the note reference");}
  const mime = response.headers.get("Content-Type")?.split(";")[0];
  const size = Number(response.headers.get("Content-Length"));
  if ((mime !== "image/png" && mime !== "image/jpeg" && mime !== "image/webp") || !Number.isSafeInteger(size) || size <= 0 || size > MAX_IMAGE_BYTES) throw new Error("invalid image response");
  const reader = response.body?.getReader();
  if (!reader) throw new Error("image response omitted its bytes");
  const original = new Uint8Array(size);
  let offset = 0;
  try {
    for (;;) {
      const part = await reader.read().catch(() => null);
      if (!part) {signal.throwIfAborted(); return null;}
      if (part.done) break;
      if (offset + part.value.length > size) {await reader.cancel(); throw new Error("image bytes exceed the declared length");}
      original.set(part.value,offset); offset += part.value.length;
    }
  } finally {reader.releaseLock();}
  const bytes = original.buffer;
  if (offset !== size || await imageDigest(bytes) !== sha256) throw new Error("image bytes differ from the origin receipt");
  signal.throwIfAborted();
  return {id,mime,width,height,sha256,bytes};
}

export async function readOrFetchImage(persistence:Persistence, account:string, id:string,width:number,height:number,sha256:string, signal:AbortSignal, local:Serialize):Promise<CapturedImage|null> {
  const image = await local(() => persistence.image(id));
  if (image) return image;
  const confirmed = await fetchVerifiedImage(account,id,width,height,sha256,signal);
  if (confirmed) await local(async () => {signal.throwIfAborted(); await persistence.saveImage(confirmed,"confirmed");});
  return confirmed;
}

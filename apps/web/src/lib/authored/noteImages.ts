import type {ImageAttrs} from "@nexus/authored/body";
import {getWritingRuntime} from "@/lib/notes/runtime";
import {decodeNoteImage, stagedNoteImage} from "./noteImageCapture";
export {NoteImageRefusal} from "./noteImageCapture";

export const prepareNoteImage = decodeNoteImage;
export async function readNoteImage(account: string, attrs: ImageAttrs, signal: AbortSignal): Promise<Blob | null> {
  signal.throwIfAborted();
  const pending = stagedNoteImage(account, attrs);
  if (pending) return pending;
  const store = await getWritingRuntime(account).store;
  signal.throwIfAborted();
  return store.readImage(attrs.id, attrs.width, attrs.height, attrs.sha256, signal);
}
export async function exportImagesForRecovery(account: string) {
  const writing = getWritingRuntime(account);
  await (await writing.store).exportImagesForRecovery();
}

export async function isImageRecoveryFrozen(account: string) {
  return (await getWritingRuntime(account).store).imageRecoveryFrozen();
}
export async function resumeAfterImageRecovery(account: string) {
  await (await getWritingRuntime(account).store).resumeImageRecovery();
}

export async function hasRefusedNoteImages(account: string) {
  return (await (await getWritingRuntime(account).store).imageDebt()).refused;
}
export async function retryRefusedNoteImages(account: string) {
  return (await getWritingRuntime(account).store).retryRefusedImages();
}

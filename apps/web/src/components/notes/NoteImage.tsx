"use client";
import {useEffect, useLayoutEffect, useRef, useState} from "react";
import type {ImageAttrs} from "@nexus/authored/body";
import {captureApiAccount, isCurrentApiAccount} from "@/lib/api/client";
import {useAuthoredAccountId} from "@/lib/authored/account";
import {fetchVerifiedImage} from "@/lib/authored/imageTransfer";
import Button from "@/components/ui/Button";
import Dialog from "@/components/ui/Dialog";
import styles from "./NoteEditor.module.css";

/** ProseMirror computes scroll and caret geometry during dispatch, before React
 * attaches the occurrence. Reserve the original's fitted box synchronously. */
export function noteImageMount(attrs: ImageAttrs): HTMLSpanElement {
  const mount = document.createElement("span");
  mount.contentEditable = "false";
  mount.className = styles.imageMount;
  mount.dataset.nexusImageId = attrs.id;
  mount.style.width = `${attrs.width}px`;
  mount.style.aspectRatio = `${attrs.width} / ${attrs.height}`;
  return mount;
}

/** Consume the worker's fitted pixels once. The canvas can move with its occurrence. */
export function noteImageCanvas(bitmap: ImageBitmap): HTMLCanvasElement | undefined {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    canvas.setAttribute("role", "img");
    return canvas;
  } catch {
    // The exact original remains available if this surface cannot display the bitmap.
    return;
  } finally {
    bitmap.close();
  }
}

interface EditImage {
  selected: boolean;
  describe(alt: string | null): void;
  returnFocus(): HTMLElement | null;
  restoreSelectionOnFocus(): void;
}

type ImageRead = {account:string; id:string; sha256:string} & (
  {kind:"available"; url:string} | {kind:"unavailable"}
);
type ImageProps = {attrs: ImageAttrs; preview?: Blob; fitted?: HTMLCanvasElement; edit?: EditImage};
type ReadImage = (account: string, attrs: ImageAttrs, signal: AbortSignal) => Promise<Blob | null>;

const readDeviceImage: ReadImage = async (account, attrs, signal) =>
  (await import("@/lib/authored/noteImages")).readNoteImage(account, attrs, signal);

const readRemoteImage: ReadImage = async (account, attrs, signal) => {
  const binding = captureApiAccount();
  if (binding?.accountId !== account) return null;
  const image = await fetchVerifiedImage(account, attrs.id, attrs.width, attrs.height, attrs.sha256, signal);
  return image && isCurrentApiAccount(binding) ? new Blob([image.bytes], {type: image.mime}) : null;
};

export default function NoteImage(props: ImageProps) {
  const account = useAuthoredAccountId();
  return <ImageOccurrence {...props} account={account} readImage={readDeviceImage}/>;
}

export function RemoteNoteImage({attrs, account}: {attrs: ImageAttrs; account: string}) {
  return <ImageOccurrence attrs={attrs} account={account} readImage={readRemoteImage}/>;
}

/** The asset belongs to the account. A mounted, visible occurrence owns its
 * object URL and retry timer. Changing an occurrence's description is a note edit. */
function ImageOccurrence({attrs, preview, fitted, edit, account, readImage}: ImageProps & {account: string; readImage: ReadImage}) {
  const {id, sha256, width, height, alt} = attrs;
  const frame = useRef<HTMLSpanElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [asset, setAsset] = useState<ImageRead | null>(null);
  const result = asset?.account === account && asset.id === id && asset.sha256 === sha256 ? asset : null;
  const status = result?.kind ?? "pending";
  const source = result?.kind === "available" ? result.url : null;
  const [dialog, setDialog] = useState<"view" | "description" | null>(null);
  const [actual, setActual] = useState(false);
  const [description, setDescription] = useState("");
  const [visible, setVisible] = useState(!!preview);
  useEffect(() => {
    const element = frame.current;
    if (!element || fitted) return;
    const observer = new IntersectionObserver(entries => setVisible(entries.some(entry => entry.isIntersecting)));
    observer.observe(element);
    return () => observer.disconnect();
  }, [fitted]);
  const active = fitted ? dialog === "view" : visible || dialog !== null;
  useLayoutEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const unavailable = {account, id, sha256, kind:"unavailable"} as const;
    let timer = 0, delay = 500, running = false, url: string | null = null;
    const read = async () => {
      window.clearTimeout(timer);
      if (running || controller.signal.aborted || url) return;
      running = true;
      try {
        const bytes = preview ?? await readImage(account, {id, sha256, width, height, alt: null}, controller.signal);
        if (controller.signal.aborted) return;
        if (bytes) {
          url = URL.createObjectURL(bytes);
          setAsset({account, id, sha256, kind:"available", url});
          return;
        }
        setAsset(unavailable);
      } catch (error) {
        if (controller.signal.aborted) return;
        setAsset(unavailable);
        // A damaged or refused asset must not take the surrounding words down.
        // The transfer owner distinguishes a temporary miss from a contract defect.
        window.reportError(error);
        return;
      } finally { running = false; }
      timer = window.setTimeout(read, delay);
      delay = Math.min(30_000, delay * 2);
    };
    void read();
    window.addEventListener("online", read);
    return () => {
      controller.abort();
      window.removeEventListener("online", read);
      window.clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
      setAsset(null);
    };
  }, [account, id, sha256, width, height, active, preview, readImage]);

  const show = () => {setActual(false); setDialog("view");};
  const close = () => {edit?.restoreSelectionOnFocus(); setDialog(null);};
  const missing = status === "unavailable" ? "image unavailable on this device" : null;
  const placeholder = <span className={styles.imageMissing} role="img" aria-busy={status === "pending" || undefined}
    aria-label={[alt, missing].filter(Boolean).join(", ") || "image"}>{missing}</span>;
  let picture = placeholder;
  if (fitted) {
    picture = <span className={styles.imageFitted} ref={slot => {
      if (!slot) return;
      fitted.setAttribute("aria-label", alt || "image");
      if (fitted.parentElement !== slot) slot.append(fitted);
    }}/>;
  } else if (source) {
    // eslint-disable-next-line @next/next/no-img-element -- justify-eslint-override: only this document can resolve the private original blob url.
    picture = <img decoding="async" src={source} alt={alt || "image"} width={width} height={height} draggable={false}/>;
  }
  return <>
    <span ref={frame} className={styles.imageFrame}>
      {edit ? picture : <button ref={opener} type="button" className={styles.imageOpen} aria-label={`open full size: ${alt || "image"}${missing ? ", "+missing : ""}`}
        onClick={event => {event.preventDefault(); event.stopPropagation(); show();}}>{picture}</button>}
      {edit?.selected && <span className={styles.imageActions} role="group" aria-label="image actions">
        <Button onMouseDown={event => event.preventDefault()} onClick={show}>open full size</Button>
        <Button onMouseDown={event => event.preventDefault()} onClick={() => {setDescription(alt ?? ""); setDialog("description");}}>edit description</Button>
      </span>}
    </span>
    {dialog === "view" && <Dialog open title={alt || "image"} className={styles.imageDialog} returnFocusTo={edit?.returnFocus ?? (() => opener.current)} onClose={close}>
      {source ? <>
        <Button aria-pressed={actual} onClick={() => setActual(value => !value)}>{actual ? "fit to window" : "actual size"}</Button>
        <div className={styles.imageViewport}>
          {/* eslint-disable-next-line @next/next/no-img-element -- justify-eslint-override: actual size displays the untouched private original. */}
          <img data-actual={actual} src={source} alt={alt || "image"} width={width} height={height}/>
        </div>
      </> : placeholder}
    </Dialog>}
    {dialog === "description" && edit && <Dialog open title="edit description" returnFocusTo={edit.returnFocus} onClose={close}>
      <form onSubmit={event => {event.preventDefault(); close(); edit.describe(description.trim() || null);}}>
        <label>image description <input value={description} onChange={event => setDescription(event.target.value)} /></label>
        <Button type="submit">save</Button>
      </form>
    </Dialog>}
  </>;
}

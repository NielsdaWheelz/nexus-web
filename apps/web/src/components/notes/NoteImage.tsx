"use client";
import {useEffect, useLayoutEffect, useRef, useState} from "react";
import type {ImageAttrs} from "@nexus/authored/body";
import {readNoteImage} from "@/lib/authored/noteImages";
import {useAuthoredAccountId} from "@/lib/authored/provider";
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

interface EditImage {
  selected: boolean;
  describe(alt: string | null): void;
  returnFocus(): HTMLElement | null;
  restoreSelectionOnFocus(): void;
}

/** The asset belongs to the account. A mounted, visible occurrence owns its
 * object URL and retry timer. Changing an occurrence's description is a note edit. */
export default function NoteImage({attrs, preview, edit}: {attrs: ImageAttrs; preview?: Blob; edit?: EditImage}) {
  const account = useAuthoredAccountId();
  const {id, sha256, width, height, alt} = attrs;
  const frame = useRef<HTMLSpanElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [asset, setAsset] = useState<{account: string; id: string; sha256: string; url: string} | null>(null);
  const source = asset?.account === account && asset.id === id && asset.sha256 === sha256 ? asset.url : null;
  const [dialog, setDialog] = useState<"view" | "description" | null>(null);
  const [actual, setActual] = useState(false);
  const [description, setDescription] = useState("");
  const [visible, setVisible] = useState(!!preview);
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new IntersectionObserver(entries => setVisible(entries.some(entry => entry.isIntersecting)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const active = visible || dialog !== null;
  useLayoutEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    let timer = 0, delay = 500, running = false, url: string | null = null;
    const read = async () => {
      window.clearTimeout(timer);
      if (running || controller.signal.aborted || url) return;
      running = true;
      try {
        const bytes = preview ?? await readNoteImage(account, {id, sha256, width, height, alt: null}, controller.signal);
        if (controller.signal.aborted) return;
        if (bytes) {
          url = URL.createObjectURL(bytes);
          setAsset({account, id, sha256, url});
          return;
        }
      } catch (error) {
        if (controller.signal.aborted) return;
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
  }, [account, id, sha256, width, height, active, preview]);

  const show = () => {setActual(false); setDialog("view");};
  const close = () => {edit?.restoreSelectionOnFocus(); setDialog(null);};
  const picture = source
    // eslint-disable-next-line @next/next/no-img-element -- justify-eslint-override: only this document can resolve the private original blob url.
    ? <img src={source} alt={alt || "image"} width={width} height={height} draggable={false}/>
    : <span className={styles.imageMissing} role="img" aria-label={[alt, "image unavailable on this device"].filter(Boolean).join(", ")}>image unavailable on this device</span>;
  return <>
    <span ref={frame} className={styles.imageFrame}>
      {edit ? picture : <button ref={opener} type="button" className={styles.imageOpen} aria-label={`open full size: ${alt || "image"}${source ? "" : ", image unavailable on this device"}`}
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
      </> : <p>image unavailable on this device</p>}
    </Dialog>}
    {dialog === "description" && edit && <Dialog open title="edit description" returnFocusTo={edit.returnFocus} onClose={close}>
      <form onSubmit={event => {event.preventDefault(); close(); edit.describe(description.trim() || null);}}>
        <label>image description <input value={description} onChange={event => setDescription(event.target.value)} /></label>
        <Button type="submit">save</Button>
      </form>
    </Dialog>}
  </>;
}

"use client";

/** Canonical rich reading has no editing host or history owner. */
import {useLayoutEffect, useRef, useState} from "react";
import {createPortal} from "react-dom";
import NoteImage, {noteImageMount, RemoteNoteImage} from "./NoteImage";
import {DOMSerializer} from "prosemirror-model";
import {docFromBody, noteBodySchema, sameBody, type ImageAttrs, type NoteBody} from "@nexus/authored/body";
import {embedDisplayLabel} from "@/lib/resourceGraph/resourceRef";
import styles from "./NoteEditor.module.css";

export default function NoteBodyPreview({body, remoteImageAccount}: {body: NoteBody; remoteImageAccount?: string}) {
  const element = useRef<HTMLDivElement>(null);
  const displayed = useRef<NoteBody | null>(null);
  const [images, setImages] = useState<{attrs: ImageAttrs; mount: HTMLElement}[]>([]);
  useLayoutEffect(() => {
    if (!element.current || displayed.current && sameBody(displayed.current, body)) return;
    const serializer = DOMSerializer.fromSchema(noteBodySchema);
    const mounted: typeof images = [];
    const content = new DOMSerializer({...serializer.nodes, image: node => {
      // justify-type-assertion: docFromBody validated the canonical image arm.
      const attrs = node.attrs as ImageAttrs, mount = noteImageMount(attrs);
      mounted.push({attrs, mount});
      return mount;
    }, resource_embed: node => ["span", {
      "data-resource-ref": node.attrs.resource_ref, "data-field": node.attrs.field, "data-label": node.attrs.label,
      contenteditable: "false", class: "note-resource-embed",
    }, embedDisplayLabel(node.attrs.resource_ref, node.attrs.field, node.attrs.label)]}, serializer.marks).serializeFragment(docFromBody(body).content);
    element.current.replaceChildren(content);
    displayed.current = body;
    setImages(mounted);
  }, [body]);
  return <><div ref={element} className={styles.view} data-note-body-preview/>
    {images.map(({attrs, mount}, i) => createPortal(remoteImageAccount === undefined
      ? <NoteImage attrs={attrs}/>
      : <RemoteNoteImage attrs={attrs} account={remoteImageAccount}/>, mount, `${attrs.id}:${attrs.sha256}:${i}`))}
  </>;
}

"use client";
import {parseBody} from "@nexus/authored/body";
import NoteBodyPreview from "@/components/notes/NoteBodyPreview";
import ResourceReference, {type OpenReadLink} from "@/components/resources/ResourceReference";
import {outlineOccurrenceHref} from "@/lib/resources/outlineProjection";
import type {NoteView} from "./noteView";

export type DisplayedNoteView = Exclude<NoteView, {kind: "changed"}>;
export default function NoteReadPage({page, waiting, reading, navigate, open}: {
  open?: OpenReadLink; page: DisplayedNoteView; waiting: string | null; reading: boolean; navigate(cursor: string): void;
}) {
  if (page.kind === "missing") return <p>this note is no longer available.</p>;
  const {window, body} = page;
  return <>
    {body ? <div data-note-occurrence={page.ref}><NoteBodyPreview body={parseBody(body.body_pm_json)}/></div>
      : <p>this note is too large to display.</p>}
    <button type="button" disabled>{waiting ?? "preparing editing on this device."}</button>
    {window.rows.map(({link_id, item}) => <div key={link_id} data-note-occurrence={link_id}>
      <ResourceReference open={open} item={item.activation.kind === "route"
        ? {...item, activation: {...item.activation, href: outlineOccurrenceHref(item.activation.href, link_id)}} : item}/>
    </div>)}
    {window.previous_cursor !== null && <button type="button" disabled={reading} onClick={() => navigate(window.previous_cursor!)}>previous linked items</button>}
    {window.next_cursor !== null && <button type="button" disabled={reading} onClick={() => navigate(window.next_cursor!)}>next linked items</button>}
  </>;
}

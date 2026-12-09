"use client";
import {parseBody} from "@nexus/authored/body";
import NoteBodyPreview from "@/components/notes/NoteBodyPreview";
import ResourceReference, {type OpenReadLink} from "@/components/resources/ResourceReference";
import type {DisplayedNoteView} from "./noteView";
export default function NoteReadPage({page, waiting, reading, navigate, open, remoteImageAccount}: {
  open?: OpenReadLink; page: DisplayedNoteView; waiting: string | null; reading: boolean; navigate(cursor: string): void;
  remoteImageAccount?: string;
}) {
  if (page.kind === "missing") return <p>this note is no longer available.</p>;
  const {window, body} = page;
  return <>
    {body ? <div data-note-occurrence={page.ref}><NoteBodyPreview body={parseBody(body.body_pm_json)} remoteImageAccount={remoteImageAccount}/></div>
      : <p>this note is too large to display.</p>}
    <button type="button" disabled>{waiting ?? "preparing editing on this device."}</button>
    {window.rows.map(({link_id, item}) => <div key={link_id} data-note-occurrence={link_id}>
      <ResourceReference open={open} item={item}/>
    </div>)}
    {window.previous_cursor !== null && <button type="button" disabled={reading} onClick={() => navigate(window.previous_cursor!)}>previous linked items</button>}
    {window.next_cursor !== null && <button type="button" disabled={reading} onClick={() => navigate(window.next_cursor!)}>next linked items</button>}
  </>;
}

"use client";
import type {OpenReadLink} from "@/components/resources/ResourceReference";
import type {Library, ViewerInvitation} from "./api";
import {libraryDisplayName} from "@/lib/collections/presenters/library";

/** The invitation prefix and selectable rows from the same reads the ordinary
 * library directory adopts. Its action owner can attach invitation commands. */
export default function LibraryReadPage({libraries, invitations, open, answer}: {
  libraries: {items: readonly Library[]}; invitations: {items: readonly ViewerInvitation[]};
  open?: OpenReadLink; answer?(id: string, accept: boolean): void;
}) {
  return <>
    {invitations.items.length > 0 && <section aria-label="invitations">
      <h2>invitations · {invitations.items.length}</h2>
      {invitations.items.map(i => <div key={i.id}>
        {i.library_name} · {i.role} · from {i.inviter_display_name ?? i.inviter_email ?? "Unknown person"}
        {answer && <><button type="button" aria-label={`accept invitation to ${i.library_name}`} onClick={() => answer(i.id,true)}>accept</button>
          <button type="button" aria-label={`decline invitation to ${i.library_name}`} onClick={() => answer(i.id,false)}>decline</button></>}
      </div>)}
    </section>}
    <ul aria-label="Libraries">{libraries.items.map(library => {
      const href = `/libraries/${library.id}`, name = libraryDisplayName(library);
      return <li key={library.id} data-collection-row-id={library.id}><a href={href}
        onClick={event => open?.(href,event,name)} onKeyDown={event => open?.(href,event,name)}>{name}</a></li>;
    })}</ul>
  </>;
}

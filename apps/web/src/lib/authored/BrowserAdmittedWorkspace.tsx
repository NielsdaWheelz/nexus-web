"use client";

import "@/app/workspaceFonts.css";
import AuthenticatedShell from "@/app/(authenticated)/AuthenticatedShell";
import { AuthenticatedWorkspaceErrorBoundary } from "@/app/(authenticated)/AuthenticatedWorkspaceErrorBoundary";
import { CatalogProvider } from "@/lib/catalog/provider";
import { LibraryViewEntryContext } from "@/lib/libraries/entry";
import type { startLibraryView } from "@/lib/libraries/entryRead";
import type { RenderEnvironment } from "@/lib/renderEnvironment/types";
import { WorkProvider } from "@/lib/unsavedWork";
import type { BrowserBinding } from "./binding";
import { NoteViewEntryContext, type startNoteView } from "./noteView";

export default function BrowserAdmittedWorkspace({ binding, lifetime, note, libraries, renderEnvironment, locationFailure, bootHref, cardsPacingPending }: {
  binding: BrowserBinding;
  lifetime: string | null;
  note: ReturnType<typeof startNoteView> | null;
  libraries: ReturnType<typeof startLibraryView> | null;
  renderEnvironment: RenderEnvironment;
  locationFailure: "TooLong" | "CalendarUnavailable" | null;
  bootHref: string | null;
  cardsPacingPending: boolean;
}) {
  const { account_id, calendar_time_zone, cards_new_per_day } = binding.account;
  return <WorkProvider key={lifetime ?? account_id}>
    <AuthenticatedWorkspaceErrorBoundary accountId={account_id}>
      <CatalogProvider accountId={account_id} browserLifetime={lifetime ?? undefined}>
        <NoteViewEntryContext value={note}><LibraryViewEntryContext value={libraries}>
          <AuthenticatedShell account={{ accountId: account_id, calendarTimeZone: calendar_time_zone,
            cardsNewPerDay: cards_new_per_day ?? 10, cardsPacingPending }}
            browserLifetime={lifetime ?? undefined} renderEnvironment={renderEnvironment}
            initialState={binding.workspace} locationLinkFailure={locationFailure} bootHref={bootHref} />
        </LibraryViewEntryContext></NoteViewEntryContext>
      </CatalogProvider>
    </AuthenticatedWorkspaceErrorBoundary>
  </WorkProvider>;
}

export { enterWorkspace } from "@/lib/workspace/model";
export { parseNexusOpenUrl } from "@/lib/nexus/urlIntent";

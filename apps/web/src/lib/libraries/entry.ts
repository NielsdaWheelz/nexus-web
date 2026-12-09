"use client";
import {createContext, useContext} from "react";
import {changeStamp} from "@/lib/api/changes";
import {useOptionalAuthenticatedAccount} from "@/lib/account/authenticatedAccount";
import {usePaneIsActive, usePaneRuntime} from "@/lib/panes/paneRuntime";
import {librariesIndex, viewerInvitationsIndex} from "./api";

/** Explicit entry can overlap these two ordinary GETs with the workspace binding
 * request. Only the first active visit may adopt them. Each result is spent once:
 * later visits, invalidations and user retries always use their normal loader. */
export function startLibraryView(accountId: string, signal: AbortSignal) {
  const stale = changeStamp("Libraries");
  const libraries = librariesIndex(new URLSearchParams(), signal, accountId);
  const invitations = viewerInvitationsIndex(signal, accountId);
  void libraries.catch(() => {}); void invitations.catch(() => {});
  let visit: string | null = null;
  const spent = new Set<"libraries" | "invitations">();
  function take(id: string, kind: "libraries" | "invitations") {
    if (signal.aborted || changeStamp("Libraries") !== stale || visit !== null && visit !== id || spent.has(kind)) return false;
    visit = id; spent.add(kind); return true;
  }
  return {accountId, take, libraries, invitations};
}
export const LibraryViewEntryContext = createContext<ReturnType<typeof startLibraryView> | null>(null);
export function useLibraryEntry() {
  const entry = useContext(LibraryViewEntryContext);
  const active = usePaneIsActive(), pane = usePaneRuntime(), account = useOptionalAuthenticatedAccount();
  if (!active || !pane || entry === null || account?.accountId !== entry.accountId) return null;
  return {entry, visit: pane.visitId};
}

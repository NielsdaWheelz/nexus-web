"use client";
import {createContext, useContext} from "react";
import {useOptionalAuthenticatedAccount} from "@/lib/account/authenticatedAccount";
import {usePaneIsActive, usePaneRuntime} from "@/lib/panes/paneRuntime";
import type { startLibraryView } from "./entryRead";

export const LibraryViewEntryContext = createContext<ReturnType<typeof startLibraryView> | null>(null);
export function useLibraryEntry() {
  const entry = useContext(LibraryViewEntryContext);
  const active = usePaneIsActive(), pane = usePaneRuntime(), account = useOptionalAuthenticatedAccount();
  if (!active || !pane || entry === null || account?.accountId !== entry.accountId) return null;
  return {entry, visit: pane.visitId};
}

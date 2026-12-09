"use client";
import { createContext } from "react";
import { apiFetch } from "@/lib/api/client";
import type { ApiJson } from "@/lib/api/wire";

export type NoteView = ApiJson<"/authored/note-view/{block_id}", "get">["data"];

/** The pane and explicit account entry issue the same bounded read. Only one visit can
 * adopt an entry response, including Strict Mode reattachment of that visit. */
export function readNoteView(accountId: string, blockId: string, via: string | null, continuation: string | null, signal: AbortSignal): Promise<NoteView> {
  const query = new URLSearchParams();
  if (via !== null) query.set("via", via);
  if (continuation !== null) query.set("continuation", continuation);
  return apiFetch<ApiJson<"/authored/note-view/{block_id}", "get">>(
    `/api/authored/note-view/${encodeURIComponent(blockId)}?${query}`,
    { headers: { "X-Nexus-Account": accountId }, signal, cache: "no-store" },
  ).then(({data}) => data);
}
export function startNoteView(accountId: string, blockId: string, via: string | null, signal: AbortSignal) {
  const result = readNoteView(accountId, blockId, via, null, signal);
  // The entry can be abandoned before the pane mounts; the pane still observes any rejection.
  void result.catch(() => {});
  let owner: string | null = null;
  return { accountId, blockId, via, result, claim(visit: string) {
    if (signal.aborted || owner !== null && owner !== visit) return null;
    owner = visit;
    return result;
  } };
}
export const NoteViewEntryContext = createContext<ReturnType<typeof startNoteView> | null>(null);

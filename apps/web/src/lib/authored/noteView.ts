"use client";
import { createContext } from "react";
import { apiFetch } from "@/lib/api/client";
import type { ApiJson } from "@/lib/api/wire";

export type NoteView = ApiJson<"/authored/note-view/{block_id}", "get">["data"];

/** The pane and explicit account entry issue the same bounded read. Only one visit can
 * adopt an entry response, including Strict Mode reattachment of that visit. */
export type DisplayedNoteView = Exclude<NoteView, { kind: "changed" }>;

export async function readNoteView(accountId: string, blockId: string, via: string | null, continuation: string | null, signal: AbortSignal): Promise<DisplayedNoteView> {
  const query = new URLSearchParams();
  if (via !== null) query.set("via", via);
  if (continuation !== null) query.set("continuation", continuation);
  const path = `/api/authored/note-view/${encodeURIComponent(blockId)}` as const;
  while (true) {
    signal.throwIfAborted();
    const { data } = await apiFetch<ApiJson<"/authored/note-view/{block_id}", "get">>(`${path}?${query}`, {
      headers: { "X-Nexus-Account": accountId }, signal,
    });
    if (data.kind !== "changed") return data;
    query.set("continuation", data.restart);
  }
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

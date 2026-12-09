"use client";
import { createContext } from "react";
import {noteViewPath} from "./selectedEntryRead";
import type {StartedGet} from "@/lib/api/startedGet";
import { entryGet } from "@/lib/api/client";
import type { ApiJson } from "@/lib/api/wire";

export type NoteView = ApiJson<"/authored/note-view/{block_id}", "get">["data"];

/** The pane and explicit account entry issue the same bounded read. Only one visit can
 * adopt an entry response, including Strict Mode reattachment of that visit. */
export type DisplayedNoteView = Exclude<NoteView, { kind: "changed" }>;

export async function readNoteView(accountId: string, blockId: string, via: string | null, continuation: string | null, signal: AbortSignal, started?: StartedGet): Promise<DisplayedNoteView> {
  const query = new URLSearchParams();
  if (via !== null) query.set("via", via);
  if (continuation !== null) query.set("continuation", continuation);
  while (true) {
    signal.throwIfAborted();
    const { data } = await entryGet<ApiJson<"/authored/note-view/{block_id}", "get">>(noteViewPath(blockId, query), accountId, signal, started);
    started = undefined;
    if (data.kind !== "changed") return data;
    query.set("continuation", data.restart);
  }
}
export function startNoteView(accountId: string, blockId: string, via: string | null, signal: AbortSignal, started?: StartedGet) {
  const result = readNoteView(accountId, blockId, via, null, signal, started);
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

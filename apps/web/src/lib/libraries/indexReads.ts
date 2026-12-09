import {LIBRARIES_INDEX,VIEWER_INVITATIONS} from "./indexPaths";
import type {StartedGet} from "@/lib/api/startedGet";
import {entryGet} from "@/lib/api/client";
import type {ApiJson} from "@/lib/api/wire";

/** The authored entry and ordinary directory share two plain account-scoped
 * reads. Neither operation needs consumption revisions or a workspace. */
export async function libraryData<T>(path: `/api/${string}`, signal?: AbortSignal, expectedAccount?: string, started?: StartedGet) {
  return (await entryGet<{ data: T }>(path, expectedAccount ?? null, signal, started)).data;
}

export async function librariesIndex(query: URLSearchParams, signal?: AbortSignal, expectedAccount?: string, started?: StartedGet) {
  return libraryData<ApiJson<"/libraries", "get">["data"]>(`${LIBRARIES_INDEX}${query}`, signal, expectedAccount, started);
}

export const viewerInvitationsIndex = (signal: AbortSignal, expectedAccount?: string, started?: StartedGet) =>
  libraryData<ApiJson<"/libraries/invites", "get">["data"]>(VIEWER_INVITATIONS, signal, expectedAccount, started);

import {apiFetch} from "@/lib/api/client";
import type {ApiJson} from "@/lib/api/wire";

/** The authored entry and ordinary directory share two plain account-scoped
 * reads. Neither operation needs consumption revisions or a workspace. */
export async function libraryData<T>(path: `/api/${string}`, signal?: AbortSignal, expectedAccount?: string) {
  return (await apiFetch<{ data: T }>(path, { signal, headers: expectedAccount ? {"X-Nexus-Account": expectedAccount} : undefined })).data;
}

export async function librariesIndex(query: URLSearchParams, signal?: AbortSignal, expectedAccount?: string) {
  return libraryData<ApiJson<"/libraries", "get">["data"]>(`/api/libraries?${query}`, signal, expectedAccount);
}

export const viewerInvitationsIndex = (signal: AbortSignal, expectedAccount?: string) =>
  libraryData<ApiJson<"/libraries/invites", "get">["data"]>("/api/libraries/invites", signal, expectedAccount);

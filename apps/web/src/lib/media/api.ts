import { apiFetch } from "@/lib/api/client";
import { publishChange } from "@/lib/api/changes";
import type { ApiJson, Schema } from "@/lib/api/wire";

export async function requestTranscript(mediaId: string, signal?: AbortSignal): Promise<void> {
  await apiFetch<ApiJson<"/media/{media_id}/transcript/request", "post">>(`/api/media/${mediaId}/transcript/request`, {
    method: "POST", body: JSON.stringify({ reason: "episode_open" } satisfies Schema<"TranscriptRequestRequest">), signal,
  });
}

export async function getMediaFileLink(mediaId: string, signal: AbortSignal) {
  return (await apiFetch<ApiJson<"/media/{media_id}/file", "get">>(`/api/media/${mediaId}/file`,
    { cache: "no-store", signal })).data;
}

/** Remove a media from the viewer's whole workspace; resending after it landed is fine. */
export async function deleteMedia(mediaId: string, expectedAcquisitionRevision: string): Promise<void> {
  await apiFetch(`/api/media/${encodeURIComponent(mediaId)}`, {
    method: "DELETE",
    body: JSON.stringify({ expected_acquisition_revision: expectedAcquisitionRevision }),
  });
  // Removal unfiles the media from every library and takes it off the Lectern.
  publishChange("Entries", "Lectern");
}

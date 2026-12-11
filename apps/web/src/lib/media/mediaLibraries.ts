import { apiFetch } from "@/lib/api/client";
import { publishChange } from "@/lib/api/changes";

/** Remove a media from the viewer's whole workspace; resending after it landed is fine. */
export async function deleteMedia(mediaId: string, expectedAcquisitionRevision: string): Promise<void> {
  await apiFetch(`/api/media/${encodeURIComponent(mediaId)}`, {
    method: "DELETE",
    body: JSON.stringify({ expected_acquisition_revision: expectedAcquisitionRevision }),
  });
  // Removal unfiles the media from every library and takes it off the Lectern.
  publishChange("Entries", "Lectern");
}

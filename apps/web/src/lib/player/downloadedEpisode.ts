import { ApiError } from "@/lib/api/client";
import type { Schema } from "@/lib/api/wire";
import type { usePins } from "@/lib/offline/PinProvider";
import { editionMember, readEdition } from "@/lib/offline/readerEdition";
import type { EditionLease } from "@/lib/offline/pins";
import type { PlayerDescriptor } from "./playerRuntime";

export interface DownloadedAudio {
  lease: EditionLease;
  descriptor: PlayerDescriptor;
  stream: string;
  art: string | null;
}
export async function downloadedEpisode(pins: ReturnType<typeof usePins>, mediaId: string): Promise<DownloadedAudio | null> {
  const row = pins.rows?.find(row => row.ref === `media:${mediaId}` && row.selection === "episode" && row.manifest_id !== null);
  if (!row || !pins.lease) return null;
  const lease = await pins.lease(row);
  try {
    const audio = editionMember(lease,"audio");
    if (!audio) throw new ApiError(404,"E_LOCAL_CONTENT_UNAVAILABLE","the recording isn’t on this device");
    const {data} = await readEdition<{data:Schema<"EpisodeDownloadOut">}>(lease,"episode");
    const {rendition, playback_baseline:{observation:{state},playback_rate,pause_shortening_mode}} = data;
    const artwork = editionMember(lease,"artwork");
    const descriptor: PlayerDescriptor = {...rendition,media_id:mediaId,playback_rate,pause_shortening_mode,
      position_ms:state.consumption_override_status === "finished" ? 0 : state.position_ms ?? 0,reset_epoch:state.reset_epoch,
      consumption_override_revision:state.consumption_override_revision};
    return {lease,descriptor,stream:lease.memberUrl(audio.key),art:artwork ? lease.memberUrl(artwork.key) : null};
  } catch(error) { lease.release(); throw error; }
}

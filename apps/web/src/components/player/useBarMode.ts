import { useMediaSummaryIds } from "@/lib/media/MediaSummaryProvider";
import { barMode, barSubjectId, type BarMode } from "@/lib/player/barModel";
import { usePlayerSession, type PlayerSession } from "@/lib/player/playerRuntime";

export function useBarMode(): { session: PlayerSession; mode: BarMode } {
  const session = usePlayerSession();
  const id = barSubjectId(session);
  const summaries = useMediaSummaryIds(id === null ? [] : [id]);
  const mode = barMode(session, id !== null && summaries.pending(id) ? { kind: "Pending" }
    : { kind: "Ready", summary: id === null ? null : summaries.resolve(id) });
  return { session, mode };
}

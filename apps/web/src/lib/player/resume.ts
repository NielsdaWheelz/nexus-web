import type { Schema } from "@/lib/api/wire";
import initialize, { choose_resume, type AccountPlace } from "./generated-resume/podcast_resume";

export type { PendingPlace, ResumeFacts, ResumeIntent } from "./generated-resume/podcast_resume";
export { choose_resume as chooseResume };

let ready: Promise<unknown> | undefined;
export function warmResume() {
  return ready ??= initialize();
}

export function accountPlace(observation: Schema<"EpisodeConsumptionObservation"> | undefined): AccountPlace | undefined {
  if (observation === undefined) return undefined;
  const state = observation.state;
  return {
    position_ms: state.position_ms ?? undefined,
    reset_epoch: state.reset_epoch,
    override_revision: state.consumption_override_revision ?? undefined,
    override_status: state.consumption_override_status === "finished" ? "Finished"
      : state.consumption_override_status === "unread" ? "Unread" : "Unset",
  };
}

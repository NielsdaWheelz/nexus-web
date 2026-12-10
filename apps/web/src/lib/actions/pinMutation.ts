import { ResourceActionFailure, ResourceActionUnknown } from "./command";
import type { ActionContext } from "./ResourceActionsProvider";
import { UNKNOWN_OUTCOME_REASON } from "@/lib/api/failure";
import { LocalMutationObservationError } from "@/lib/offline/localContent";
import type { PIN_OPERATIONS, PinKey, PinVerb } from "@/lib/offline/pins";

export async function performPinMutation(
  mutate: ActionContext["pins"]["mutate"], isActive: () => boolean,
  operation: (typeof PIN_OPERATIONS)[PinVerb], key: PinKey, title: string, intentId: string | null, unavailable?: string,
) {
  const failure = { fact: `couldn’t change the download of “${title}”.` };
  if (!mutate) {
    if (unavailable !== undefined) throw new ResourceActionFailure({ fact: unavailable });
    if (isActive()) throw new ResourceActionFailure(failure);
    return;
  }
  try {
    await mutate(operation, key, title, intentId);
  } catch (error) {
    if (!isActive()) return;
    if (error instanceof LocalMutationObservationError) {
      if (error.observation.receipt !== null) return;
      throw new ResourceActionUnknown({ fact: `not sure the download change for “${title}” saved.`, reason: UNKNOWN_OUTCOME_REASON });
    }
    throw new ResourceActionFailure(failure);
  }
}

import { admittedExternalMediaId, continuationRecovery } from "@/lib/actions/mediaContinuation";
import type { ActionContext } from "@/lib/actions/ResourceActionsProvider";
import type { LecternChoice } from "@/lib/lectern/lectern";
import type { MediaSubject } from "@/lib/media/mediaSummary";
import type { VerbId } from "./catalog";
import type { Device } from "./device";
import { lecternRow } from "./lectern";

type Owner = ActionContext["mediaContinuations"];
type External = Extract<MediaSubject, { kind: "External" }>;
type Operation = NonNullable<ReturnType<Owner["forSubject"]>>;
export type ExternalThing = Readonly<{
  kind: "External";
  media: External;
  facts: Readonly<{ operation: Operation | null; creation: ReturnType<Owner["creationState"]> }>;
}>;

export function externalThing(media: External, owner: Owner): ExternalThing {
  return { kind: "External", media, facts: { operation: owner.forSubject(media.target), creation: owner.creationState(media.target) } };
}

export const externalMediaId = (thing: ExternalThing): string | null => admittedExternalMediaId(thing.facts.operation);

type Intent =
  | ({ readonly act: "Lectern" } & (
    | { readonly id: string; readonly control: LecternChoice }
    | { readonly id: null; readonly control: { readonly kind: "Set"; readonly intent: "Ensure" } }
  ))
  | { readonly act: "Libraries"; readonly id: string | null }
  | { readonly act: "Recover"; readonly intentId: string; readonly destination: Operation["destination"]["kind"];
      readonly failure: NonNullable<Operation["failure"]> };
export type ExternalChoice = Readonly<{ kind: "External"; media: External }> & Intent;

export function externalChoices(thing: ExternalThing, device: Device,
  add: (verb: VerbId, choice: ExternalChoice, reason?: string) => void, block: (verb: VerbId, reason: string) => void) {
  const { media, facts: { operation, creation } } = thing;
  const remote = device.admissionReason;
  const id = externalMediaId(thing);
  const held = creation === "Unknown" ? "not sure a library was created. check libraries."
    : creation === "Pending" ? "a library for this item is being created."
    : operation === null || id !== null ? undefined : operation.failure?.line.fact ?? "this item is still importing.";
  const choose = (verb: VerbId, intent: Intent, reason?: string) => add(verb, { kind: "External", media, ...intent }, reason);
  const addRecovery = (destination: Operation["destination"]["kind"]) => {
    const failure = operation?.failure;
    if (!failure || operation.destination.kind !== destination) return false;
    const { retry } = continuationRecovery(operation, failure);
    choose(retry ? "RetryExternal" : "Libraries", { act: "Recover", destination, intentId: operation.intentId, failure },
      remote ?? (failure.unknown && failure.busy ? "in progress." : undefined));
    return true;
  };
  if (id !== null) lecternRow(device.lectern(id, device.busy(`media:${id}`).has("LecternMembership")),
    (verb, control) => choose(verb, { act: "Lectern", id, control }), block);
  else if (!addRecovery("Lectern"))
    choose("AddToLectern", { act: "Lectern", id, control: { kind: "Set", intent: "Ensure" } }, remote ?? held);
  if (!addRecovery("Library"))
    choose("Libraries", { act: "Libraries", id }, remote ?? (creation === "Unknown" ? undefined : held));
}

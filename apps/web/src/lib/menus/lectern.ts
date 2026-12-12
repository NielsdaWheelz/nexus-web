import type { LecternChoice, LecternControl } from "@/lib/lectern/lectern";

type LecternVerb = "AddToLectern" | "RemoveFromLectern" | "RetryLectern" | "CheckLectern";

export function lecternRow(lectern: LecternControl, act: (verb: LecternVerb, control: LecternChoice) => void,
  block: (verb: LecternVerb, reason: string) => void) {
  const membership = lectern.intent === "Ensure" ? "AddToLectern" : "RemoveFromLectern";
  const verbs = { Set: membership, RetryWrite: "RetryLectern", RetryRead: "CheckLectern" } as const;
  if (lectern.choice === null) block(membership, lectern.reason);
  else act(verbs[lectern.choice.kind], lectern.choice);
}

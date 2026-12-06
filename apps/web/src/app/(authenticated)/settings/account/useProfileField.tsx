"use client";

import type { ReactNode } from "react";
import { Hold, useResendFeedback } from "@/components/feedback/Feedback";
import type { Line } from "@/components/feedback/stage";
import { UNKNOWN_OUTCOME_REASON } from "@/lib/api/failure";
import { assertNever } from "@/lib/assertNever";
import { useResourceDraft } from "@/lib/resourceGraph/useResourceDraft";

export type Outcome =
  | { readonly kind: "Saved" }
  | { readonly kind: "Conflict" }
  | { readonly kind: "Refused"; readonly line: Line }
  | { readonly kind: "Unknown" }
  | { readonly kind: "Told" };

type Command<V> = { value: string | null; version: V; phase: "Sending" | "Unknown" | "Retrying"; attempt: number };

/** submitted intent survives edits and refusals until acceptance settles it. */
export function useProfileField<V extends string | null>(input: {
  key: "Name" | "Email" | "Zone" | "CardsNewPerDay";
  saved: string | null;
  version: V;
  normalize(text: string): string | null;
  save(value: string | null, version: V): Promise<Outcome>;
}): {
  draft: string | null;
  phase: "Idle" | "Refreshing" | Command<V>["phase"];
  refusal: Line | null;
  edit(text: string): void;
  revert(): void;
  commit(value: string | null): void;
  hold: ReactNode;
} {
  const resendFeedback = useResendFeedback();
  const draft = useResourceDraft<{ text: string | null; command: Command<V> | null; refusal: Line | null; rejected: V | null }>(
    `Settings.Account.${input.key}`,
    () => ({ text: null, command: null, refusal: null, rejected: null }),
    value => ({
      changed: value.text !== null && input.normalize(value.text) !== input.saved,
      unconfirmed: value.command !== null,
      stopsBrowserWork: false,
    }),
  );
  const command = draft.value.command;
  const rejected = draft.value.rejected;
  const waiting = rejected !== null && input.version !== null && BigInt(input.version) <= BigInt(rejected);
  async function send(value: string | null, retry: boolean) {
    const previous = draft.read().command;
    if (waiting || (retry ? previous?.phase !== "Unknown" : previous !== null)) return;
    const running: Command<V> = {
      version: previous === null ? input.version : previous.version,
      value: previous === null ? value : previous.value,
      phase: previous === null ? "Sending" : "Retrying",
      attempt: previous?.attempt ?? 0,
    };
    draft.set(value => ({ ...value, command: running, refusal: null, rejected: null }));
    const result = await input.save(running.value, running.version);
    if (draft.read().command !== running) return;
    if (result.kind === "Saved") draft.set(value => ({
      text: value.text !== null && input.normalize(value.text) !== running.value ? value.text : null,
      command: null,
      refusal: null,
      rejected: null,
    }));
    else if (result.kind === "Conflict") draft.set(value => ({ ...value, command: null, rejected: running.version }));
    else if (result.kind === "Unknown" || previous !== null) draft.set(value => ({
      ...value, command: { ...running, phase: "Unknown", attempt: running.attempt + 1 },
    }));
    else if (result.kind === "Refused" || result.kind === "Told") draft.set(value => ({ ...value, command: null, refusal: result.kind === "Refused" ? result.line : null }));
    else assertNever(result);
  }
  const held = command === null || command.phase === "Sending" ? null : resendFeedback({
    line: { fact: "not sure that saved.", reason: UNKNOWN_OUTCOME_REASON },
    resend: { label: "retry", commandKey: `RetryProfile:${input.key}`, busy: command.phase === "Retrying", run: () => { void send(command.value, true); } },
  });
  return {
    draft: draft.value.text,
    phase: command?.phase ?? (waiting ? "Refreshing" : "Idle"),
    refusal: rejected !== null && (input.key === "Zone" || draft.value.text !== null && input.normalize(draft.value.text) !== input.saved)
      ? { fact: waiting ? "that setting changed. loading the saved value." : "that setting changed. review the saved value before trying again.",
        reason: waiting ? undefined : `currently saved: ${input.saved ?? "none"}` } : draft.value.refusal,
    edit: (text: string) => draft.set(value => ({ ...value, text, refusal: null, rejected: waiting ? rejected : null })),
    revert: () => draft.set(value => ({ ...value, text: null, refusal: null, rejected: waiting ? rejected : null })),
    commit: (value: string | null) => { void send(value, false); },
    hold: held === null || command === null ? null : <Hold id={`${draft.owner}:profile`} attempt={command.attempt} {...held} />,
  };
}

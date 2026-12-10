import type { ReactElement } from "react";
import type { TargetLinkActivationResult } from "@/lib/panes/targetLinkActivation";
import { workspaceTargetActivationIntent, type OpenIntent, type TargetActivationEvent } from "./targetActivation";

export interface ActionTriggerDetail {
  readonly triggerEl: HTMLElement | null;
}
export interface ActionSelectDetail extends ActionTriggerDetail {
  readonly openIntent: OpenIntent;
}

/** Command presenters own native activation and pass only frozen intent onward. */
export function prepareActionSelect(
  event: TargetActivationEvent,
  triggerEl: HTMLElement | null,
): ActionSelectDetail | null {
  const activation = workspaceTargetActivationIntent(event);
  if (activation.kind === "Unowned") return null;
  event.preventDefault();
  return activation.kind === "Consume" ? null : { triggerEl, openIntent: activation.intent };
}

/** A primary header control. Its presenter owns DOM activation. */
export type ActionDescriptor = {
  readonly id: string;
  readonly label: string;
  readonly icon: ReactElement;
} & (
  | { readonly kind: "command"; readonly hasPopup?: "dialog"; readonly onSelect: (detail: ActionSelectDetail) => void }
  | { readonly kind: "link"; readonly href: string; readonly onActivate?: (event: TargetActivationEvent) => TargetLinkActivationResult }
);

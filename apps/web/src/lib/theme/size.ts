import * as React from "react";
import { useIsMobileViewport } from "@/lib/ui/useIsMobileViewport";

export const STEPS = [-2, -1, 0, 1, 2, 3, 4] as const;
export type Step = (typeof STEPS)[number];
export const SIZE_COOKIE = "nx-size";

export function parseStep(value: string | undefined): Step {
  return STEPS.find(step => String(step) === value) ?? 0;
}

const listeners = new Set<() => void>();

export function setStep(step: Step): void {
  document.cookie = `${SIZE_COOKIE}=${step}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
  if (step === 0) delete document.documentElement.dataset.size;
  else document.documentElement.dataset.size = String(step);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useStep(): Step {
  return React.useSyncExternalStore(subscribe, () => parseStep(document.documentElement.dataset.size), () => 0);
}

export function useTypeKey(): string {
  return `${useStep()}:${useIsMobileViewport() ? "phone" : "desk"}`;
}

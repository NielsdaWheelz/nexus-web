import { isApiError } from "@/lib/api/client";
import type { Schema } from "@/lib/api/wire";
import { RetryExhaustedError } from "@/lib/api/retry";

const reported = new WeakSet<object>();
let reports = 0;
const MAX_REPORTS = 32;
const CODE = /^[A-Za-z][A-Za-z0-9_.:-]{0,127}$/;

export function reportClientDefect(
  error: unknown,
  view: { paneId: string; visitId: string; componentStack: string },
): void {
  if (typeof window === "undefined" || reports >= MAX_REPORTS) return;
  if (error !== null && typeof error === "object") {
    if (reported.has(error)) return;
    reported.add(error);
  }
  reports += 1;
  const code =
    isApiError(error) && CODE.test(error.code) ? error.code : "E_CLIENT_DEFECT";
  const origin = error instanceof RetryExhaustedError ? error.cause : error;
  const report: Omit<Schema<"ClientDefectRequest">, "release"> = {
    pane_id: view.paneId.slice(0, 128),
    visit_id: view.visitId.slice(0, 128),
    error_code: code,
    request_id:
      isApiError(origin) && origin.requestId
        ? origin.requestId.slice(0, 200)
        : null,
    component_stack: view.componentStack.slice(0, 8000),
  };
  try {
    navigator.sendBeacon(
      "/api/telemetry/client-defects",
      new Blob([JSON.stringify(report)], { type: "application/json" }),
    );
  } catch {
    // justify-ignore-error: optional telemetry delivery has no application-state
    // authority; browser beacon rejection is terminal and never reported again.
  }
}

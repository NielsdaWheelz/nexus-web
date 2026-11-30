/** A finite page of already admitted choices. Only a complete frame grants a continuation. */
import { ApiError, apiFetch } from "@/lib/api/client";
import { PartialPageError } from "@/lib/api/useServerList";
import type { Schema } from "@/lib/api/wire";
import { isRecord } from "@/lib/validation";
import type { LinkTargetResult } from "./useLinkTargets";

type Frame = LinkTargetResult | Schema<"TargetPageComplete"> | Schema<"TargetPageFailure">;

export function rankedTargets(request: Schema<"ResourceTargetSearchRequest">, signal: AbortSignal, publish: (rows: readonly LinkTargetResult[]) => void) {
  return apiFetch("/api/resource-items/targets/ranked", {method: "POST", signal, body: JSON.stringify(request)}, async (response, current) => {
    const requestId = response.headers.get("x-request-id") ?? undefined;
    const invalid = () => new ApiError(502, "E_INVALID_RESPONSE", "Invalid ranked target response", { requestId });
    const interrupted = () => new PartialPageError(502, "E_UPSTREAM_UNAVAILABLE", "Library matches were interrupted", { requestId });
    if (!response.body || !response.headers.get("content-type")?.startsWith("application/x-ndjson")) throw invalid();
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    const items: LinkTargetResult[] = [];
    let terminal: Schema<"TargetPageComplete"> | undefined;
    let buffer = "";
    try {
      for (;;) {
        let part: ReadableStreamReadResult<string>;
        try { part = await reader.read(); }
        catch (error) { if (signal.aborted) throw error; throw interrupted(); }
        signal.throwIfAborted();
        if (!current()) throw new DOMException("api account changed", "AbortError");
        if (part.done) {
          if (buffer || !terminal) throw interrupted();
          return {items, next_cursor: terminal.next_cursor};
        }
        const lines = (buffer + part.value).split("\n");
        buffer = lines.pop()!;
        for (const line of lines) {
          if (terminal) throw invalid();
          let frame: Frame;
          try { frame = JSON.parse(line); } catch { throw invalid(); }
          if (!isRecord(frame)) throw invalid();
          switch (frame.kind) {
            case "resource":
            case "passage":
              if (!isRecord(frame.item) || typeof frame.item.ref !== "string" || frame.item.missing ||
                (frame.existing_link_id !== null && typeof frame.existing_link_id !== "string") ||
                (frame.kind === "passage" && (typeof frame.candidate_ref !== "string" || !isRecord(frame.capture) || !isRecord(frame.target)))) throw invalid();
              items.push(frame);
              publish([...items]);
              break;
            case "complete":
              if (frame.next_cursor !== null && typeof frame.next_cursor !== "string") throw invalid();
              terminal = frame;
              break;
            case "failure": {
              if (typeof frame.status !== "number" || typeof frame.message !== "string" || typeof frame.code !== "string" || typeof frame.item_local !== "boolean") throw invalid();
              const Failure = frame.item_local ? PartialPageError : ApiError;
              throw new Failure(frame.status, frame.code, frame.message, {requestId});
            }
            default: throw invalid();
          }
        }
      }
    } finally {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  });
}

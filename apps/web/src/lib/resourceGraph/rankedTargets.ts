/** Each admitted choice is selectable. Only the terminal frame supplies the next cursor. */
import { capturePassageLocator } from "@nexus/authored/capture";
import { excerptTextParts, validateExcerpt } from "@nexus/authored/excerpt";
import { normalizeQuote } from "@nexus/authored/identity";
import { ApiError, apiFetch } from "@/lib/api/client";
import { PartialPageError } from "@/lib/api/useServerList";
import type { Schema } from "@/lib/api/wire";
import { isCanonicalUuid, isRecord } from "@/lib/validation";
import { RESOURCE_CAPABILITIES } from "@/lib/resources/resourceCapabilities";
import { parseResourceRef } from "./resourceRef";
import type { LinkTargetResult } from "./useLinkTargets";

type Terminal = Schema<"TargetPageComplete"> | Schema<"TargetPageFailure">;
type Frame = LinkTargetResult | Terminal;

function resourceRef(value: unknown): boolean {
  return typeof value === "string" && parseResourceRef(value) !== null;
}

function decode(line: string): Frame {
  const frame: Frame = JSON.parse(line);
  if (isRecord(frame)) {
    switch (frame.kind) {
      case "complete":
        if (frame.next_cursor === null || typeof frame.next_cursor === "string") return frame;
        break;
      case "failure":
        if (Number.isInteger(frame.status) && frame.status >= 400 && frame.status <= 599 &&
          typeof frame.code === "string" && typeof frame.message === "string" && typeof frame.item_local === "boolean" &&
          (!frame.item_local || frame.status === 400 && frame.code === "E_INVALID_REQUEST")) return frame;
        break;
      case "resource":
      case "passage": {
        const {item} = frame;
        if (!isRecord(item) || item.missing !== false || !resourceRef(item.ref) || !resourceRef(item.action_ref) ||
          typeof item.label !== "string" || !isRecord(item.preview) || !isRecord(item.preview.body) ||
          !isRecord(item.activation) || (frame.existing_link_id !== null && !isCanonicalUuid(frame.existing_link_id))) break;
        const mode = RESOURCE_CAPABILITIES[parseResourceRef(item.ref)!.scheme].link_mode;
        if (frame.kind === "resource") {
          if (mode === "direct") return frame;
          break;
        }
        if (mode !== "materialize_passage") break;
        const {capture, target} = frame;
        if (frame.candidate_ref !== item.ref || !isRecord(target) || target.kind !== "passage" || !resourceRef(target.owner_ref) ||
          !isRecord(capture) || typeof capture.quote_exact !== "string" || !capture.quote_exact.length) break;
        validateExcerpt(capture.excerpt);
        const extent = capture.excerpt.source_extent;
        if (extent !== null && extent.reading_ref !== target.owner_ref) break;
        // Rich paragraph separators can differ from the source's canonical whitespace.
        const quoted = normalizeQuote(capture.quote_exact);
        if (!quoted || normalizeQuote(excerptTextParts(capture.excerpt).exact) !== quoted) break;
        const locator = capturePassageLocator(capture.locator, target.owner_ref);
        if (JSON.stringify(locator) !== JSON.stringify(capturePassageLocator(target.locator, target.owner_ref))) break;
        if ("text_quote_selector" in locator && locator.text_quote_selector && locator.text_quote_selector.exact !== capture.quote_exact) break;
        if (extent && "fragment_id" in locator && extent.fragment_id !== locator.fragment_id) break;
        if (locator.type === "x_capture_offsets"
          ? capture.publication?.kind !== "x_capture" || capture.publication.capture_id !== locator.capture_id
          : capture.publication !== null) break;
        return frame;
      }
    }
  }
  throw new TypeError("Invalid ranked target frame");
}

export function rankedTargets(request: Schema<"ResourceTargetSearchRequest">, signal: AbortSignal, publish: (rows: readonly LinkTargetResult[]) => void) {
  return apiFetch("/api/resource-items/targets/ranked", {method: "POST", signal, body: JSON.stringify(request)}, async (response, current) => {
    const requestId = response.headers.get("x-request-id") ?? undefined;
    const invalid = () => new ApiError(502, "E_INVALID_RESPONSE", "Invalid ranked target response", {requestId});
    let terminal: Terminal | undefined;
    const interrupted = () => terminal?.kind === "failure" && !terminal.item_local
      ? new ApiError(terminal.status, terminal.code, terminal.message, {requestId})
      : new PartialPageError(0, "E_NETWORK", "Library matches were interrupted", {requestId});
    if (!response.body || !response.headers.get("content-type")?.startsWith("application/x-ndjson")) throw invalid();
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    const items: LinkTargetResult[] = [];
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
          if (terminal.kind === "failure") {
            const Failure = terminal.item_local ? PartialPageError : ApiError;
            throw new Failure(terminal.status, terminal.code, terminal.message, {requestId});
          }
          return {items, next_cursor: terminal.next_cursor};
        }
        const lines = (buffer + part.value).split("\n");
        buffer = lines.pop()!;
        for (const line of lines) {
          if (terminal) throw invalid();
          let frame: Frame;
          try { frame = decode(line); } catch { throw invalid(); }
          if (frame.kind === "complete" || frame.kind === "failure") terminal = frame;
          else {
            items.push(frame);
            publish([...items]);
          }
        }
      }
    } finally {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  });
}

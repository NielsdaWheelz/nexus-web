import { installedApp, remoteAdmission, remoteReady, subscribeAdmission } from "@/lib/native/admission";
import { handleUnauthenticatedApiError } from "@/lib/auth/UnauthenticatedApiBoundary";
import {
  admissionRefusal,
  ApiError,
  captureApiAccount,
  isCurrentApiAccount,
  observeApiFailure,
  isApiError,
  isSameSystemApiDefect,
  readResponse,
  WIRE_HEADER,
} from "@/lib/api/client";
import { WIRE_REVISION } from "@/lib/api/wire.gen";
import type { ChatEvent } from "./runTail";

const MAX_EVENT_CHARS = 256 * 1024;
const PLANNED_CUT_RESUME_MS = 250;

const EVENT_TYPES = {
  assistant_text_delta: true,
  tool_call_start: true,
  tool_result: true,
  done: true,
  ExecutionAdvisory: true,
} satisfies Record<ChatEvent["type"], true>;

/** A failure no reconnect can mend. */
class Fatal extends Error {
  constructor(readonly reason: Error) {
    super(reason.message);
  }
}

const asError = (value: unknown): Error =>
  value instanceof Error ? value : new Error(String(value));

const jittered = (ms: number) =>
  new Promise((resolve) =>
    setTimeout(resolve, ms * (0.75 + Math.random() * 0.5)),
  );

/** Follow one pending run. Deliver committed events in order and reread the turn
 * once it ends or the stream fails. The caller closes the tail on unmount. */
export function openRunTail(runId: string, on: { event(event: ChatEvent): void; end(): void }): () => void {
  const account = captureApiAccount();
  const stop = new AbortController();
  const { signal } = stop;
  const close = () => stop.abort();
  const active = () => !signal.aborted && isCurrentApiAccount(account);
  const path = `/api/stream/chat-runs/${encodeURIComponent(runId)}/events`;
  let cursor = "0";
  let failures = 0;
  let suspended = false;

  const lost = (error: Error) => {
    console.error("Chat run stream ended without its terminal event:", error);
    on.end();
  };

  // Admission waits retain this stream's cursor and owner. They spend no
  // reconnect budget and submit no application command.
  const admitted = () => new Promise<void>(resolve => {
    if (remoteReady() || signal.aborted) return resolve();
    const checkAdmission = () => {
      const admission = remoteAdmission();
      if (!suspended && admission !== "Checking" && admission !== "Ready") {
        suspended = true;
        admissionRefusal(); // An unavailable installed session asks its native owner to check.
      }
    };
    const done = () => { unsubscribe(); signal.removeEventListener("abort", done); resolve(); };
    const unsubscribe = subscribeAdmission(() => { if (remoteReady()) done(); else checkAdmission(); });
    signal.addEventListener("abort", done, { once: true });
    checkAdmission();
  });

  // A healthy cut resumes from the last delivered cursor. An empty stream spends a retry.
  const connect = async (): Promise<"done" | "cut" | ApiError> => {
    const response = await fetch(`${path}?after=${encodeURIComponent(cursor)}`, {
      headers: {
        Accept: "text/event-stream",
        [WIRE_HEADER]: String(WIRE_REVISION),
        ...(account === null ? {} : { "X-Nexus-Account": account.accountId }),
      },
      signal,
    });
    if (!response.ok) {
      const error = await readResponse<never>(response).catch(asError);
      observeApiFailure(error, account);
      const transient =
        isApiError(error) && !isSameSystemApiDefect(error) &&
        (error.status === 0 || error.status >= 500 || error.status === 429);
      throw transient ? error : new Fatal(error);
    }
    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.startsWith("text/event-stream") || !response.body) {
      throw new Fatal(new Error("Not an event stream"));
    }
    const requestId = response.headers.get("x-request-id") ?? undefined;
    let delivered = false;
    let terminal = false;
    try {
      await readEvents(response.body, (id, type, data) => {
        if (!active()) return true;
        try {
          if (!Object.hasOwn(EVENT_TYPES, type)) throw new Error(`Unknown chat event type: ${type}`);
          // justify-type-assertion: the same deploy validates each public payload before emission.
          const event = { seq: Number(id || 0), type, data } as ChatEvent;
          suspended = false;
          on.event(event);
          terminal = event.type === "done";
        } catch (error) {
          throw new Fatal(asError(error));
        }
        if (id) cursor = id;
        delivered = true;
        failures = 0;
        return terminal;
      });
    } catch (error) {
      if (error instanceof TypeError) {
        throw new ApiError(0, "E_NETWORK", "Stream lost", { requestId });
      }
      throw error;
    }
    if (terminal) return "done";
    return delivered ? "cut" : new ApiError(0, "E_NETWORK", "Stream lost", { requestId });
  };

  const run = async (): Promise<void> => {
    while (!signal.aborted) {
      let failure: ApiError;
      try {
        await admitted();
        if (!active()) return;
        const result = await connect();
        if (!active()) return;
        if (result === "done") return on.end();
        if (result === "cut") {
          await jittered(PLANNED_CUT_RESUME_MS);
          continue;
        }
        failure = result;
      } catch (error) {
        if (!active()) return;
        if (error instanceof Fatal) {
          const reason = error.reason;
          handleUnauthenticatedApiError(reason);
          if (installedApp && isApiError(reason) && (reason.status === 401 || reason.status === 426)) {
            suspended = true;
            continue;
          }
          return lost(reason);
        }
        if (!isApiError(error) && !(error instanceof TypeError)) {
          return lost(asError(error));
        }
        failure = isApiError(error) ? error : new ApiError(0, "E_NETWORK", "Stream lost");
        if (installedApp && failure.status === 0) {
          observeApiFailure(failure, account);
          suspended = true;
          continue;
        }
      }
      if (failures >= 8) {
        return lost(failure);
      }
      failures += 1;
      await jittered(Math.min(1000 * 2 ** (failures - 1), 8_000));
    }
  };
  // a final callback closes any connection still open
  void run().finally(close);
  return close;
}

/**
 * The text/event-stream framing: `id:`, `event:` and `data:` (json, at most
 * 256 K characters per event); comments and other fields are ignored.
 * `onEvent` answers true to stop reading.
 */
async function readEvents(
  body: ReadableStream<Uint8Array>,
  onEvent: (id: string, type: string, data: unknown) => boolean,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let id = "";
  let type = "";
  let data: string[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      const text = buffer + decoder.decode(value, { stream: true });
      const lines = text.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      if (buffer.length > MAX_EVENT_CHARS) throw tooLarge();
      for (const line of lines) {
        if (line === "") {
          const stopReading =
            data.length > 0 && onEvent(id, type, parse(data.join("\n"), type));
          [id, type, data, size] = ["", "", [], 0];
          if (stopReading) return;
          continue;
        }
        if (line.startsWith(":")) continue;
        const colon = line.indexOf(":");
        const field = colon === -1 ? line : line.slice(0, colon);
        const content =
          colon === -1 ? "" : line.slice(colon + 1).replace(/^ /, "");
        if (field === "id") id = content;
        else if (field === "event") type = content;
        else if (field === "data") {
          size += content.length + 1;
          if (size > MAX_EVENT_CHARS) throw tooLarge();
          data.push(content);
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

const tooLarge = () => new Fatal(new Error("Stream event too large"));

function parse(json: string, type: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    throw new Fatal(new Error(`Malformed ${type || "message"} event`));
  }
}

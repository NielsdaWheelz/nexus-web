// The installed extension's guarded bearer boundary. Decode only the summary
// projection the receipt consumes; never pass an unchecked server value onward.
// Signed storage PUTs carry no nexus credential.
import { WIRE_HEADER } from "@/lib/api/client";
import { WIRE_REVISION } from "@/lib/api/wire.gen";
import type { Schema } from "@/lib/api/wire";
import { IMPORT_WORDS } from "@/lib/imports/words";
import { isAbortError } from "@/lib/errors";
import { CONTRIBUTOR_ROLES } from "@/lib/contributors/credits";
import {
  expectArray, expectBoolean, expectCanonicalRfcUuid, expectExactRecord,
  expectOrderRevision, expectOneOf, expectRecord, expectString,
  expectNullableString, expectPositiveInteger, expectIsoInstant,
} from "@/lib/validation";
import { CaptureFailureError, failure, type ExtensionItem, type ReceiptSummary, type SaveTarget } from "@/extension/capture";

declare const __NEXUS_ORIGIN__: string;
export type ExtensionSession = Pick<Schema<"ExtensionSessionOut">, "user_id"> & {
  limits: Pick<Schema<"ExtensionSessionOut">["limits"], "max_pdf_bytes" | "max_epub_bytes">;
};
type Published = Pick<Schema<"Published">, "kind" | "media_id" | "source_attempt_id" | "created">;
type UploadRequired = Pick<Schema<"UploadRequired">, "kind" | "generation" | "upload_url" | "content_type" | "expires_at">;
type UploadAnswer = UploadRequired | Published | Pick<Schema<"Rejected">, "kind" | "code">;
const uuid = (raw: unknown) => expectCanonicalRfcUuid(raw, "id");
const str = (raw: unknown) => expectString(raw, "text");
const nullable = (raw: unknown) => expectNullableString(raw, "text");
const bool = (raw: unknown) => expectBoolean(raw, "boolean");

function contributor(raw: unknown): ReceiptSummary["contributors"][number] {
  const v = expectExactRecord(raw, ["contributor_display_name", "contributor_handle", "credited_name", "href", "ordinal", "raw_role", "role"], "credit");
  const role = str(v.role);
  function isRole(value: string): value is Schema<"ContributorCreditOut">["role"] { return CONTRIBUTOR_ROLES.has(value); }
  if (!isRole(role)) throw new TypeError("invalid contributor role");
  return { contributor_display_name: nullable(v.contributor_display_name), credited_name: str(v.credited_name), role };
}
function item(raw: unknown): ExtensionItem {
  const v = expectExactRecord(raw, ["summary", "has_readable_copy", "source_attempt", "placements", "acquisition_revision"], "item");
  const s = expectRecord(v.summary, "summary");
  const p = expectRecord(v.placements, "placements"), all = expectRecord(p.all_membership, "all membership");
  const attempt = v.source_attempt === null ? null : expectRecord(v.source_attempt, "source attempt");
  return { summary: { media_id: uuid(s.media_id), title: str(s.title), contributors: expectArray(s.contributors, contributor, "credits"),
    original_published_date: nullable(s.original_published_date) }, has_readable_copy: bool(v.has_readable_copy),
    source_attempt: attempt === null ? null : { id: uuid(attempt.id) },
    placements: { all_membership: { library_id: uuid(all.library_id), order_revision: expectOrderRevision(all.order_revision), retained: bool(all.retained) } } };
}

function target(raw: unknown): Schema<"SourceTarget"> {
  const v = expectExactRecord(raw, ["media_id", "expected_source_attempt_id"], "target");
  return { media_id: uuid(v.media_id), expected_source_attempt_id: v.expected_source_attempt_id === null ? null : uuid(v.expected_source_attempt_id) };
}
function decimal(raw: unknown): string {
  const value = str(raw);
  if (!/^[0-9]+$/u.test(value)) throw new TypeError("invalid provider id");
  return value;
}
function saveTarget(raw: unknown): SaveTarget {
  const v = expectExactRecord(raw, ["source", "target", "item", "expected_removal_revision"], "save target");
  const kind = expectOneOf(expectRecord(v.source, "source").kind, ["Browser", "XStatus"], "source kind");
  let source: SaveTarget["source"];
  if (kind === "Browser") {
    const s = expectExactRecord(v.source, ["kind", "x_article_id"], "browser source");
    source = { kind, x_article_id: s.x_article_id === null ? null : decimal(s.x_article_id) };
  } else {
    const s = expectExactRecord(v.source, ["kind", "revision_id"], "x source");
    source = { kind, revision_id: decimal(s.revision_id) };
  }
  const resolved = v.target === null ? null : target(v.target);
  const current = v.item === null ? null : item(v.item);
  if ((resolved === null) !== (current === null) || resolved !== null && resolved.media_id !== current?.summary.media_id) throw new TypeError("target and item disagree");
  return { source, target: resolved, item: current, expected_removal_revision: expectOrderRevision(v.expected_removal_revision) };
}
function published(raw: unknown): Published {
  const v = expectExactRecord(raw, ["kind", "import_ref", "session_id", "media_id", "source_attempt_id", "created", "current_placements"], "published");
  return { kind: expectOneOf(v.kind, ["Published"], "published"),
    media_id: uuid(v.media_id), source_attempt_id: uuid(v.source_attempt_id), created: bool(v.created) };
}
function upload(raw: unknown): UploadAnswer {
  const kind = expectOneOf(expectRecord(raw, "upload").kind, ["Published", "Rejected", "UploadRequired"], "upload kind");
  if (kind === "Published") return published(raw);
  if (kind === "Rejected") {
    const v = expectExactRecord(raw, ["kind", "code", "import_ref", "session_id"], "rejected");
    return { kind, code: expectOneOf(v.code, ["E_SOURCE_INTEGRITY", "E_INVALID_FILE_TYPE", "E_FILE_TOO_LARGE", "E_CAPTURE_TOO_LARGE"], "rejection") };
  }
  const v = expectExactRecord(raw, ["kind", "import_ref", "session_id", "generation", "upload_url", "content_type", "expires_at"], "upload required");
  return { kind, generation: expectPositiveInteger(v.generation, "generation"),
    upload_url: str(v.upload_url), content_type: str(v.content_type), expires_at: expectIsoInstant(v.expires_at, "upload expiry") };
}
function sourceAttempt(raw: unknown): Pick<Schema<"SourceAttemptOut">, "media_id" | "settled"> {
  const v = expectExactRecord(raw, ["source_attempt_id", "media_id", "import_ref", "settled"], "source attempt");
  return { media_id: uuid(v.media_id), settled: bool(v.settled) };
}
function fromUrl(raw: unknown): Pick<Schema<"FromUrlOut">, "source_attempt_id" | "media_id" | "created"> {
  const v = expectExactRecord(raw, ["source_attempt_id", "media_id", "import_ref", "created", "processing_status"], "source admission");
  return { source_attempt_id: uuid(v.source_attempt_id), media_id: uuid(v.media_id), created: bool(v.created) };
}
function session(raw: unknown): ExtensionSession {
  const v = expectExactRecord(raw, ["user_id", "email", "display_name", "limits"], "session");
  const l = expectExactRecord(v.limits, ["max_pdf_bytes", "max_epub_bytes", "max_article_packet_bytes"], "capture limits");
  return { user_id: uuid(v.user_id), limits: {
    max_pdf_bytes: expectPositiveInteger(l.max_pdf_bytes, "pdf limit"), max_epub_bytes: expectPositiveInteger(l.max_epub_bytes, "epub limit"),
  } };
}
function removalPreview(raw: unknown): Pick<Schema<"MediaRemovalPreviewOut">, "acquisition_revision"> {
  const v = expectExactRecord(raw, ["media_id", "title", "acquisition_revision"], "removal preview");
  return { acquisition_revision: expectOrderRevision(v.acquisition_revision) };
}

async function call(token: string, method: "GET" | "POST" | "PUT" | "DELETE", path: string,
  body: unknown, signal?: AbortSignal): Promise<unknown> {
  let response: Response, text: string;
  try {
    response = await fetch(`${__NEXUS_ORIGIN__}/api/extension${path}`, { method, credentials: "omit",
      headers: { Authorization: `Bearer ${token}`, [WIRE_HEADER]: String(WIRE_REVISION), ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body), signal });
    text = await response.text();   // a body cut off or timed out mid-read is no answer either
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw failure("E_NETWORK", navigator.onLine === false ? "you’re offline." : "nexus isn’t answering.");
  }
  if (response.status === 426) throw failure("E_WIRE_MISMATCH", "nexus updated. update this extension to keep saving.", 426);
  if (response.status === 204) return null;
  let json: unknown = null;
  try { json = JSON.parse(text); } catch { /* justify-ignore-error: a body that arrived whole but is not json decodes as nothing; its status still speaks. */ }
  if (response.ok) return expectRecord(json, "response").data;
  // A refusal's status stands even without nexus's envelope (a gateway's own
  // page): the drop classifies answers by status first.
  let code = "E_INVALID_RESPONSE";
  try {
    const error = expectRecord(expectRecord(json, "response").error, "error");
    code = str(error.code);
  } catch { /* justify-ignore-error: an undecodable refusal keeps its status under E_INVALID_RESPONSE. */ }
  // justify-defect: these codes name broken same-system invariants, not refusals.
  if (["E_INTERNAL", "E_UNKNOWN", "E_INVALID_RESPONSE", "E_CAPTURE_DEFECT", "E_CAPTURE_CONTENT"].includes(code)) {
    console.error("extension server defect:", { status: response.status, body: json });
    throw failure(code, "the extension stopped unexpectedly.", response.status);
  }
  throw failure(code, refusal(code), response.status);
}
/** Fixed reasons from these routes, never the server's own message. */
function refusal(code: string): string {
  if (code === "E_DATABASE_BUSY" || code === "E_RATE_LIMITED" || code === "E_AUTH_UNAVAILABLE") return "nexus is busy.";
  switch (code) {
    case "E_SOURCE_TARGET_AMBIGUOUS": return "more than one saved item matches this source.";
    case "E_RESOURCE_CONFLICT":
    case "E_CAPTURE_TARGET_CHANGED":
    case "E_UPLOAD_SESSION_NOT_FOUND":
    case "E_UPLOAD_GENERATION_STALE": return "nexus kept refusing this. try adding it again.";
    case "E_MEDIA_DELETING": return `${IMPORT_WORDS.deleting}.`;
    case "E_INVALID_REQUEST": return `${IMPORT_WORDS.refused}.`;
    case "E_FILE_TOO_LARGE": return `${IMPORT_WORDS.tooBig}.`;
    case "E_INVALID_FILE_TYPE": return "nexus refused what arrived.";
    case "E_SOURCE_INTEGRITY": return `${IMPORT_WORDS.integrity}.`;
    case "E_CAPTURE_TOO_LARGE": return "this page is too large to save.";
    case "E_LIBRARY_NOT_FOUND": return "this library is no longer available.";
    case "E_LIBRARY_FORBIDDEN": return "you can’t change this library.";
    case "E_UPLOAD_CAPABILITY_EXPIRED": return `${IMPORT_WORDS.timedOut}.`;
    case "E_SIGN_UPLOAD_FAILED": return `${IMPORT_WORDS.notPrepared}.`;
    case "E_STORAGE_ERROR": return `${IMPORT_WORDS.notChecked}.`;
    case "E_STORAGE_MISSING": return `${IMPORT_WORDS.stopped}.`;
  }
  return `${IMPORT_WORDS.refused}.`;
}
export function nexus(token: string) {
  return {
    session: async (signal?: AbortSignal) => session(await call(token, "GET", "/session", undefined, signal)),
    revoke: async (signal: AbortSignal) => {
      try { await call(token, "DELETE", "/session", undefined, signal); }
      catch (error) { if (!(error instanceof CaptureFailureError && error.status === 401)) throw error; }
    },
    saveTarget: async (url: string, signal: AbortSignal) => saveTarget(await call(token, "GET", `/save-target?source_url=${encodeURIComponent(url)}`, undefined, signal)),
    source: async (request: Schema<"CreateExtensionSourceRequest">, signal: AbortSignal) => fromUrl(await call(token, "POST", "/sources", request, signal)),
    sourceAttempt: async (id: string, signal: AbortSignal) => sourceAttempt(await call(token, "GET", `/sources/${id}`, undefined, signal)),
    item: async (id: string, signal: AbortSignal) => item(await call(token, "GET", `/items/${id}`, undefined, signal)),
    create: async (request: Schema<"CreateCaptureRequest">, signal: AbortSignal) => upload(await call(token, "POST", "/captures", request, signal)),
    confirm: async (id: string, request: Schema<"ConfirmCaptureRequest">, signal: AbortSignal) => published(await call(token, "POST", `/captures/${id}/confirm`, request, signal)),
    discard: async (id: string, signal: AbortSignal) => { await call(token, "DELETE", `/captures/${id}`, undefined, signal); },
    place: async (libraryId: string, mediaId: string, request: Schema<"PlaceItemRequest">, signal: AbortSignal) => {
      await call(token, "PUT", `/libraries/${libraryId}/items/${encodeURIComponent(`media:${mediaId}`)}`, request, signal);
    },
    removalPreview: async (id: string, signal: AbortSignal) => removalPreview(await call(token, "GET", `/items/${id}/removal-preview`, undefined, signal)),
    removeItem: async (id: string, request: Schema<"RemoveMediaRequest">, signal: AbortSignal) => { await call(token, "DELETE", `/items/${id}`, request, signal); },
  };
}
export type Nexus = ReturnType<typeof nexus>;

/** Upload exactly the frozen bytes, until the capability expires and no sooner:
    an undo lets a put finish, then removes what it made. Its three failures
    differ: expired; refused by storage, with the status; unanswered. */
export async function putBytes(upload: UploadRequired, blob: Blob): Promise<void> {
  const remaining = Date.parse(upload.expires_at) - Date.now();
  if (remaining <= 0) throw failure("E_UPLOAD_EXPIRED", `${IMPORT_WORDS.timedOut}.`);
  const expiry = AbortSignal.timeout(remaining);
  let response: Response;
  try { response = await fetch(upload.upload_url, { method: "PUT", credentials: "omit", headers: { "Content-Type": upload.content_type },
    body: blob, signal: expiry }); }
  catch { throw expiry.aborted ? failure("E_UPLOAD_EXPIRED", `${IMPORT_WORDS.timedOut}.`) : failure("E_UPLOAD_TRANSPORT", `${IMPORT_WORDS.stopped}.`); }
  if (!response.ok) throw failure("E_UPLOAD_TRANSPORT", `${IMPORT_WORDS.stopped}.`, response.status);
}

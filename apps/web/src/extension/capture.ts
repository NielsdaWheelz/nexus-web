// What every bundle of the extension shares, all from one build: the port
// names, the failure shape, the server projections the drop reads, x's
// identities, the article packet and the bounded read of a document.

import type { Schema } from "@/lib/api/wire";

export const VIEW_PORT = "nexus-capture-view";
export const CONTENT_PORT = "nexus-capture-content";

export interface CaptureFailure {
  code: string;
  message: string;
  status: number | null;
}
export class CaptureFailureError extends Error {
  constructor(readonly failure: CaptureFailure) {
    super(failure.message);
    this.name = "CaptureFailureError";
  }
  get status(): number | null { return this.failure.status; }
}
export function failure(code: string, message: string, status: number | null = null): CaptureFailureError {
  return new CaptureFailureError({ code, message, status });
}

/** Only this projection of the server summary is consumed by the receipt. */
export type ReceiptSummary = Pick<Schema<"MediaSummaryOut">, "media_id" | "title" | "original_published_date"> & {
  contributors: Pick<Schema<"ContributorCreditOut">, "role" | "credited_name" | "contributor_display_name">[];
};
export interface ExtensionItem {
  summary: ReceiptSummary;
  has_readable_copy: boolean;
  source_attempt: { id: string } | null;
  placements: { all_membership: Pick<Schema<"LibraryPlacementsOut">["all_membership"], "library_id" | "order_revision" | "retained"> };
}
export type SaveTarget = Omit<Schema<"SaveTargetOut">, "item"> & { item: ExtensionItem | null };
export type Preview = { title: string | null; byline: string | null };
export interface AddXCommand {
  kind: "add_x";
  activation_id: string;
  source_url: string;
  target_url: string;
  preview: Preview;
}

/** X navigation identities accepted by both the page adapter and background. */
export function xTarget(url: string): { kind: "status" | "article"; id: string } | null {
  let parsed: URL;
  try { parsed = new URL(url); } catch { return null; }
  if (parsed.protocol !== "https:" || !["x.com", "twitter.com", "mobile.twitter.com"].includes(parsed.hostname)) return null;
  const status = /^\/(?:[^/]+|i\/web)\/status\/([0-9]+)\/?$/u.exec(parsed.pathname);
  if (status) return { kind: "status", id: status[1] };
  const article = /^\/[^/]+\/article\/([0-9]+)\/?$/u.exec(parsed.pathname);
  return article ? { kind: "article", id: article[1] } : null;
}

// --- article packet -----------------------------------------------------------

export const ARTICLE_CONTENT_MAX_BYTES = 2 * 1024 * 1024;
export const ARTICLE_SOURCE_MAX_BYTES = 64 * 1024;

/** The uploaded object; the record freezes its serialized bytes and sha256 for replay. */
export interface ArticlePacket {
  url: string;
  base_url: string;
  title: string;
  content_html: string;
  /** complete source note and embed subtrees; empty when there are none */
  source_html: string;
  byline: string | null;
  excerpt: string | null;
  site_name: string | null;
  published_time: string | null;
}

export async function sha256Hex(bytes: BufferSource): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

// --- documents -----------------------------------------------------------------

type DocumentKind = "pdf" | "epub";

export const CONTENT_TYPE = {
  web_article: "application/json",
  pdf: "application/pdf",
  epub: "application/epub+zip",
} as const;

type DocumentRead =
  | {
      kind: "document";
      documentKind: DocumentKind;
      blob: Blob;
      filename: string;
      sizeBytes: number;
    }
  | { kind: "failed"; failure: CaptureFailure };

// A pdf announces itself in five bytes; an epub is a zip whose first entry the
// OCF spec fixes: an uncompressed `mimetype`, its name at offset 30, content at 38.
const HEAD_BYTES = 58;

// Blob joins a head split across chunks; latin1 preserves byte offsets in the zip header.
async function classify(chunks: Uint8Array<ArrayBuffer>[]): Promise<DocumentKind | null> {
  const head = new TextDecoder("latin1").decode(await new Blob(chunks).slice(0, HEAD_BYTES).arrayBuffer());
  if (head.startsWith("%PDF-")) return "pdf";
  return head.startsWith("PK\x03\x04") && head.slice(30) === "mimetypeapplication/epub+zip" ? "epub" : null;
}

function readFailure(code: string, message: string): DocumentRead {
  return { kind: "failed", failure: { code, message, status: null } };
}

const notADocument = (): DocumentRead => readFailure("E_INVALID_FILE_TYPE", "the link isn’t a pdf or epub.");

/** The last path segment of `url`, decoded, or null. */
function urlFilename(url: string): string | null {
  try {
    return (
      decodeURIComponent(new URL(url).pathname.split("/").pop() ?? "") || null
    );
  } catch {
    return null;
  }
}

function dispositionFilename(header: string | null): string | null {
  const extended = header && /filename\*\s*=\s*utf-8''([^;]+)/i.exec(header);
  if (extended) {
    try {
      return decodeURIComponent(extended[1].trim());
    } catch {
      return null;
    }
  }
  const quoted = header && /filename\s*=\s*"((?:[^"\\]|\\.)*)"/i.exec(header);
  if (quoted) return quoted[1].replace(/\\(.)/g, "$1");
  const bare = header && /filename\s*=\s*([^;]+)/i.exec(header);
  return bare ? bare[1].trim() : null;
}

/** Like the server: the last path segment, no control characters, at most 255,
    never empty. */
function cleanFilename(value: string | null): string | null {
  const clean = (value ?? "")
    .replace(/\\/g, "/")
    .split("/")
    .pop()!
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 255);
  return clean === "" ? null : clean;
}

/** One bounded streamed read: classifies pdf/epub from the bytes themselves,
    stops at the kind's limit, and names the file from content-disposition, then
    the final url, then the kind. Anything else is a modeled failure. */
export async function readDocument(
  response: Response,
  limits: Record<DocumentKind, number>,
): Promise<DocumentRead> {
  if (!response.ok) {
    return readFailure("E_CAPTURE_HTTP", "the site didn’t return the file.");
  }
  if (response.body === null) return notADocument();
  const reader = response.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  let kind: DocumentKind | null = null;
  for (;;) {
    let chunk: ReadableStreamReadResult<Uint8Array<ArrayBuffer>>;
    try { chunk = await reader.read(); }
    catch { return readFailure("E_CAPTURE_FETCH", "couldn’t finish downloading this link."); }
    const { done, value } = chunk;
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
    if (kind === null && size >= HEAD_BYTES) {
      kind = await classify(chunks);
      if (kind === null) {
        // justify-ignore-error: the classified refusal owns the result even if
        // transport cleanup discovers that the peer already disconnected.
        await reader.cancel().catch(() => undefined);
        return notADocument();
      }
    }
    const limit =
      kind === null ? Math.max(limits.pdf, limits.epub) : limits[kind];
    if (size > limit) {
      // justify-ignore-error: this bounded read already refused the file.
      await reader.cancel().catch(() => undefined);
      const megabytes = Math.round(limit / 2 ** 20);
      return readFailure("E_FILE_TOO_LARGE", `this ${kind ?? "file"} is over ${megabytes} megabytes.`);
    }
  }
  kind ??= await classify(chunks);
  if (kind === null) return notADocument();
  return {
    kind: "document",
    documentKind: kind,
    blob: new Blob(chunks, { type: CONTENT_TYPE[kind] }),
    filename:
      cleanFilename(
        dispositionFilename(response.headers.get("content-disposition")),
      ) ??
      cleanFilename(urlFilename(response.url)) ??
      `document.${kind}`,
    sizeBytes: size,
  };
}

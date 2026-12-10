// The script background.ts injects into the tab it reads: a classic bundle whose
// only exports are types. Each injection connects one port and takes one
// request; on the page clicked it posts the page's own card, then the article or
// why there is none, and disconnects. The background holds one read a tab. It
// never sees a nexus credential.
//
// What leaves the browser is reduced for privacy and size, not sanitized: the
// server's one sanitizer decides what is kept (Q5). Removed here: scripts,
// styles, form controls and hidden subtrees; handler, style and data-*
// attributes and srcdoc; urls in schemes that never leave the browser.

import { SRCSET_CANDIDATES } from "../lib/text/srcset";
import { extractArticle } from "@nexus-ingest/article_extraction";
import { extractXArticle } from "@nexus-ingest/x_article";
import {
  ARTICLE_CONTENT_MAX_BYTES,
  ARTICLE_SOURCE_MAX_BYTES,
  CONTENT_PORT,
  CaptureFailureError,
  failure,
  xTarget,
  type ArticlePacket,
  type CaptureFailure,
} from "@/extension/capture";
import type { Card } from "@/extension/drop";

export type ContentRequest = { kind: "take"; source_url: string };

export type ContentReply =
  | { kind: "card"; card: Card }
  | { kind: "article"; packet: ArticlePacket }
  | { kind: "unreadable"; message: string }
  | { kind: "failed"; failure: CaptureFailure };

const TWEET_TEXT_MAX_CHARS = 500;
const PRIVATE =
  "script,style,noscript,template,form,input,button,select,option,optgroup,textarea," +
  "fieldset,datalist,output,[hidden]";
const NEVER_SENT = new Set([
  "javascript:",
  "vbscript:",
  "data:",
  "file:",
  "blob:",
]);
/** The single-url attributes of html and svg markup that PRIVATE leaves. */
const URL_ATTRIBUTES = new Set([
  "href",
  "src",
  "poster",
  "cite",
  "data",
  "background",
  "longdesc",
  "xlink:href",
]);
const EVIDENCE =
  'iframe[src], blockquote.twitter-tweet, [role="doc-footnote"], [role="doc-endnote"], ' +
  '[role="doc-endnotes"], [role="doc-biblioentry"], [role="doc-bibliography"], ' +
  '[epub\\:type~="footnote"], [epub\\:type~="endnote"], .references, .reflist, ' +
  ".marginnote, fn, ref-list";

const port = browser.runtime.connect({ name: CONTENT_PORT });
const aborter = new AbortController();
port.onDisconnect.addListener(() => aborter.abort());
port.onMessage.addListener((message) => void serve(message as ContentRequest));

async function serve(request: ContentRequest): Promise<void> {
  let reply: ContentReply;
  if (location.href !== request.source_url) {
    // the tab moved on since the click: no card of a page nobody clicked
    reply = { kind: "unreadable", message: "the page changed. click add to nexus again." };
  } else {
    port.postMessage({ kind: "card", card: card() } satisfies ContentReply);
    // let the card leave before extraction holds this page's thread
    await new Promise((resolve) => setTimeout(resolve));
    if (aborter.signal.aborted) return; // the background let go of this read
    try {
      reply = extract(request);
    } catch (error) {
      const known = error instanceof CaptureFailureError ? error : failure("E_CAPTURE_CONTENT", "nexus couldn’t read this page.");
      if (known !== error) console.error("capture page script failed:", error);
      reply = { kind: "failed", failure: known.failure };
    }
  }
  try {
    port.postMessage(reply);
    port.disconnect();
  } catch {
    // justify-ignore-error: the background let go of this read while it was extracted.
  }
}

/** The page's own metadata for the slip's first glance: of each list, the first
    that is not blank. */
function card(): Card {
  const first = (...values: (string | null | undefined)[]) =>
    values.map((value) => value?.trim()).find((value) => !!value) ?? null;
  const meta = (selector: string) =>
    document.querySelector(selector)?.getAttribute("content");
  const image = first(meta('meta[property="og:image"]'), meta('meta[name="twitter:image"]'));
  const resolved = image === null ? null : absolute(image, document.baseURI);
  return {
    title: first(meta('meta[property="og:title"]'), document.title),
    byline: first(meta('meta[name="author"]'), meta('meta[property="article:author"]')),
    published: first(
      meta('meta[property="article:published_time"]'),
      meta('meta[name="date"]'),
      document.querySelector("time[datetime]")?.getAttribute("datetime"),
    ),
    site: first(meta('meta[property="og:site_name"]')) ?? location.hostname,
    image: resolved !== null && /^https?:/.test(resolved) ? resolved : null,
  };
}

// --- extract -------------------------------------------------------------------

function extract(request: ContentRequest): ContentReply {
  const onXArticle = xTarget(location.href)?.kind === "article";
  const clone = document.cloneNode(true) as Document;
  const baseUri = document.baseURI;
  const xArticle = onXArticle ? extractXArticle(clone, request.source_url) : null;
  if (onXArticle && xArticle === null)
    return { kind: "unreadable", message: "open the full article, then click add to nexus." };
  const sourceHtml = sourceEvidence(clone, baseUri, xArticle?.sourceRoot ?? clone); // first: Readability mutates the clone
  const article = xArticle ?? extractArticle(clone);
  if (!article?.content) {
    return {
      kind: "unreadable",
      message: "this page has no readable article.",
    };
  }
  const body = new DOMParser().parseFromString(
    article.content,
    "text/html",
  ).body;
  reduce(body, baseUri);
  if (collapse(body.textContent ?? "") === "")
    return { kind: "unreadable", message: "this page has no readable text." };
  if (utf8Length(body.innerHTML) > ARTICLE_CONTENT_MAX_BYTES) {
    return {
      kind: "unreadable",
      message: "this article is too large to capture.",
    };
  }
  return {
    kind: "article",
    // canonical key order: the background hashes and uploads this exact same-build packet.
    packet: {
      url: location.href,
      base_url: baseUri,
      title: bounded(article.title, 1024),
      content_html: body.innerHTML,
      source_html: sourceHtml,
      byline: nonblank(article.byline, 1024),
      excerpt: nonblank(article.excerpt, 4000),
      site_name: nonblank(article.siteName, 1024),
      published_time: nonblank(article.publishedTime, 128),
    },
  };
}

/** Privacy and size, in place, for everything below `root` (a container the
    caller does not send): drop private subtrees and attributes, make every url
    absolute, drop urls that never leave the browser. In-document "#id" links
    stay (the server reads the apparatus graph from them). */
function reduce(root: Element, baseUri: string): void {
  for (const element of root.querySelectorAll(PRIVATE)) element.remove();
  for (const element of root.querySelectorAll("*")) {
    for (const name of element.getAttributeNames()) {
      const value = element.getAttribute(name) ?? "";
      if (
        name.startsWith("on") ||
        name.startsWith("data-") ||
        name === "style" ||
        name === "srcdoc"
      ) {
        element.removeAttribute(name);
      } else if (URL_ATTRIBUTES.has(name) && !value.startsWith("#")) {
        const url = absolute(value, baseUri);
        if (url === null) element.removeAttribute(name);
        else element.setAttribute(name, url);
      } else if (name === "srcset" || name === "ping") {
        // lists: each url absolute, one that never leaves the browser dropped
        const srcset = name === "srcset";
        const items = value.matchAll(srcset ? SRCSET_CANDIDATES : /(\S+)()/g);
        const kept = Array.from(items, ([, url, rest = ""]) => {
          const resolved = absolute(url, baseUri);
          return resolved === null ? "" : resolved + rest;
        });
        element.setAttribute(
          name,
          kept.filter(Boolean).join(srcset ? ", " : " "),
        );
      }
    }
  }
}

function absolute(value: string, baseUri: string): string | null {
  try {
    const url = new URL(value, baseUri);
    return NEVER_SENT.has(url.protocol) ? null : url.href;
  } catch {
    return null;
  }
}

/** Source notes and embeds article extraction omits: complete subtrees only, and
    overflow refuses the capture rather than publish incomplete evidence. */
function sourceEvidence(clone: Document, baseUri: string, root: Document | Element): string {
  let html = "";
  for (const element of root.querySelectorAll(EVIDENCE)) {
    // hidden evidence, or evidence under a hidden ancestor, never leaves
    if (element.parentElement?.closest(EVIDENCE) || element.closest("[hidden]"))
      continue;
    let piece: string | null;
    if (element.localName === "iframe") {
      // an embed is an http(s) document; an about:blank ad slot is not
      const src = absolute(element.getAttribute("src") ?? "", baseUri) ?? "";
      const title = element.getAttribute("title");
      piece = /^https?:/.test(src)
        ? `<iframe src="${escape(src, true)}"${title ? ` title="${escape(title, true)}"` : ""}></iframe>`
        : null;
    } else if (element.matches("blockquote.twitter-tweet")) {
      piece = tweetEvidence(clone, element, baseUri);
    } else {
      // a holder, so the subtree's own root is reduced too
      const holder = clone.createElement("div");
      holder.append(element.cloneNode(true));
      reduce(holder, baseUri);
      piece = holder.innerHTML;
    }
    if (!piece) continue;
    if (utf8Length(html) + utf8Length(piece) > ARTICLE_SOURCE_MAX_BYTES) {
      throw failure(
        "E_RESOURCE_LIMIT",
        "The page's source notes and embeds exceed the capture limit.",
      );
    }
    html += piece;
  }
  return html;
}

/** A tweet as the server reads it: its text (joined like lxml itertext) and its links. */
function tweetEvidence(
  clone: Document,
  quote: Element,
  baseUri: string,
): string | null {
  const hrefs = Array.from(quote.querySelectorAll("a[href]"), (a) =>
    absolute(a.getAttribute("href") ?? "", baseUri),
  ).filter((href): href is string => href !== null && /^https?:/.test(href));
  if (hrefs.length === 0) return null;
  const texts: string[] = [];
  const walker = clone.createTreeWalker(quote, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    texts.push(node.nodeValue ?? "");
  }
  const text = escape(
    collapse(texts.join(" ")).slice(0, TWEET_TEXT_MAX_CHARS),
    false,
  );
  const links = hrefs
    .map((href) => `<a href="${escape(href, true)}"></a>`)
    .join("");
  return `<blockquote class="twitter-tweet">${text}${links}</blockquote>`;
}

function escape(value: string, attribute: boolean): string {
  const text = value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return attribute ? text.replace(/"/g, "&quot;") : text;
}

function collapse(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function utf8Length(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

/** The first `limit` code points, like the server's bounded metadata. */
function bounded(value: string | null | undefined, limit: number): string {
  return Array.from(value ?? "")
    .slice(0, limit)
    .join("");
}

function nonblank(
  value: string | null | undefined,
  limit: number,
): string | null {
  return value?.trim() ? bounded(value, limit) : null;
}

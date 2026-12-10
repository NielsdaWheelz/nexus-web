"use client";

import { useContext, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import HtmlRenderer from "@/components/HtmlRenderer";
import { useOutcome } from "@/components/feedback/Feedback";
import { useActiveRegion } from "@/components/feedback/stage";
import { Fact, Failed } from "@/components/feedback/Fact";
import { Ruling } from "@/components/feedback/Ruling";
import { EditionOverlay } from "@/lib/offline/EditionOverlay";
import { editionHtml } from "@/lib/offline/readerEdition";
import { isApiError } from "@/lib/api/client";
import type { Schema } from "@/lib/api/wire";
import { buildDomTextCursor, isCanonicalTextSkipped } from "@/lib/canonicalText/domTextCursor";
import { resolveDomTextRanges } from "@/lib/canonicalText/domTextRanges";
import type { Section } from "../annotations";
import type { Reader } from "@/lib/documentReader/runtime";
import { sourceTarget } from "@/lib/documentReader/model";
import { bindReaderLinks, readerLinkTarget, type ReaderLinkBinding } from "@/lib/documentReader/text/linkTarget";
import { activateReaderDestination } from "@/lib/documentReader/navigation";
import { workspaceTargetActivationIntent, type TargetActivationEvent } from "@/lib/ui/targetActivation";
import { usePaneRuntime } from "@/lib/panes/paneRuntime";
import { activateTargetAnchor, activateTargetLink } from "@/lib/panes/targetLinkActivation";
import excerptStyles from "@/components/resources/ReaderExcerpt.module.css";
import { readerType } from "@/lib/reader/typography";
import { readerDestinationHref } from "../hostedReader";
import styles from "./EvidencePane.module.css";

function withoutMark(text: string, mark: string): string {
  const token = /^\s*(\S+)\s*/u.exec(text);
  return token && token[1].replace(/^\[/u, "").replace(/[\].):]+$/u, "") === mark ? text.slice(token[0].length) : text;
}

export default function Note({ mark, mediaId, identity, reader, note, onRetry }: {
  readonly mark: string | null;
  readonly mediaId: string;
  readonly identity: string;
  readonly reader: Reader;
  readonly note: Section<Schema<"ReaderApparatusDetailOut">["targets"]> | undefined;
  readonly onRetry: () => void;
}) {
  const speak = useActiveRegion();
  let body: ReactNode;
  if (!note || note.status === "loading") body = <Ruling />;
  else if (note.status === "failed") body = isApiError(note.error) && note.error.code === "E_READER_CONTENT_CHANGED"
    ? <Fact line={{ fact: "the text changed." }} speak={speak} verbs={[{ label: "retry", commandKey: "RereadConnections", run: onRetry }]} />
    : <Failed error={note.error} noun="note" retry={{ run: onRetry, busy: note.retrying }} />;
  else {
    const bodies = note.data.flatMap(({ content, item, mark: ownMark, resolution }) => {
      const omit = ownMark === mark ? mark : null;
      switch (content.kind) {
        case "Unavailable": return [];
        case "Text": return [<div key={item.ref} className={styles.text}>{omit === null ? content.text : withoutMark(content.text, omit)}</div>];
        case "Html": {
          const locator = resolution.kind === "Resolved" ? resolution.anchor.locator : null;
          const unit = locator && "fragment_id" in locator ? locator.fragment_id : null;
          return [<SourceContent key={item.ref} reader={reader} mediaId={mediaId} identity={identity} unit={unit}
            html={content.html_sanitized} omit={omit} />];
        }
      }
    });
    body = bodies.length ? bodies : <span className={excerptStyles.notice}>this note’s text is missing.</span>;
  }
  return <div {...readerType} data-resource-primary className={`${excerptStyles.excerpt} ${styles.note}`}>{body}</div>;
}

function SourceContent({ reader, mediaId, identity, unit, html, omit }: {
  reader: Reader; mediaId: string; identity: string; unit: string | null; html: string; omit: string | null;
}) {
  const runtime = usePaneRuntime();
  const overlay = useContext(EditionOverlay);
  const display = useMemo(() => {
    const source = overlay ? editionHtml(html, overlay) : html;
    if (omit === null) return source;
    const fragment = document.createElement("template").content.ownerDocument.createElement("div");
    fragment.innerHTML = source;
    const cursor = buildDomTextCursor(fragment, isCanonicalTextSkipped);
    const rest = withoutMark(cursor.emitted, omit);
    if (rest === cursor.emitted) return source;
    const end = [...cursor.emitted.slice(0, cursor.emitted.length - rest.length)].length;
    const links = new Set<Element>();
    for (const span of resolveDomTextRanges(cursor, 0, end)?.reverse() ?? []) {
      const node = span.startContainer as Text;
      const parent = node.parentElement?.closest("a[href]");
      if (parent) links.add(parent);
      node.deleteData(span.startOffset, span.endOffset - span.startOffset);
    }
    for (const link of links) if (!link.textContent?.trim() && !link.querySelector("img, svg")) {
      // Withholding the authored backlink also withdraws its focus target, preserving its id.
      link.removeAttribute("href");
      link.removeAttribute("role");
    }
    return fragment.innerHTML;
  }, [html, omit, overlay]);
  const root = useRef<HTMLDivElement>(null);
  const destinations = useRef(new WeakMap<HTMLAnchorElement, ReaderLinkBinding>());
  const { say } = useOutcome();
  useLayoutEffect(() => {
    const current = reader.getState().document;
    return bindReaderLinks(root.current!, destinations.current, (anchor) => {
      const target = readerLinkTarget(anchor);
      if (!target) return null;
      const canonicalUnit = target.kind === "point" ? target.point.unit : target.unit;
      const mounted = current.status === "ready" && current.doc.kind === "text" && current.doc.identity === identity
        ? current.doc.units.find(candidate => candidate.xPost?.owner?.fragment_id === canonicalUnit || candidate.id === canonicalUnit) : null;
      const mapped = mounted ? target.kind === "point" ? { ...target, point: { ...target.point, unit: mounted.id } } : { ...target, unit: mounted.id } : null;
      const portable = mapped !== null && current.status === "ready" ? sourceTarget(current.doc, mapped) : null;
      const destination = portable === null ? null : { source_identity: identity, target: portable };
      return { destination, href: destination ? reader.navigation?.href(destination) ?? null
        : readerDestinationHref(mediaId, { source_identity: identity, target }) };
    }, reader.navigation !== null);
  }, [display, identity, mediaId, reader, unit]);
  const activate = (event: TargetActivationEvent & { target: EventTarget | null }) => {
    const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a") : null;
    if (!anchor) return;
    const binding = destinations.current.get(anchor);
    if (binding?.destination) activateReaderDestination(reader, binding.destination, event, undefined, anchor.hasAttribute("href") ? "native" : "activate");
    else if (binding?.href) activateTargetLink({ event, runtime, target: { href: binding.href } });
    else if (binding) {
      const activation = workspaceTargetActivationIntent(event, "activate");
      if (activation.kind !== "Unowned") { event.preventDefault(); if (activation.kind === "Open") say({ fact: "this link is too long to open." }); }
    } else activateTargetAnchor({ event, runtime, anchor });
  };
  return <div ref={root} data-reader-unit={unit ?? undefined} onClick={activate} onKeyDown={activate}>
    <HtmlRenderer htmlSanitized={display} />
  </div>;
}

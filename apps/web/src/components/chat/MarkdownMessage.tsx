"use client";

import {
  Children,
  createContext,
  isValidElement,
  memo,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
} from "react";
import type { Element, Root } from "hast";
import ReactMarkdown, { type ExtraProps } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";
import { remarkCitations } from "@/lib/chat/markdownCitations";
import { remarkVerbatim, verbatimRuns } from "@/lib/chat/verbatim";
import { liveText } from "@/lib/chat/turnFace";
import { markdownReadingText, rehypeMessagePassages, remarkMessagePassages, type CitationPassages, type CitedPassage, type MarkdownPassage } from "@/lib/chat/markdownPassages";
import type { Schema } from "@/lib/api/wire";
import { ClipboardWriteUnavailableError } from "@/lib/ui/copyText";
import { useHoverPreview } from "@/components/ui/HoverPreview";
import Button from "@/components/ui/Button";
import { useCopyFeedback } from "@/components/ui/useCopyFeedback";
import { usePaneIsActive, usePaneRuntime } from "@/lib/panes/paneRuntime";
import { cx } from "@/lib/ui/cx";
import { RetrievalReference } from "./LiveReference";
import ReferenceFigure from "./ReferenceFigure";
import "./hljs-theme.css";
import * as Icon from "@/lib/ui/icons";
import { useOutcome } from "@/components/feedback/Feedback";
import { Announcement } from "@/components/feedback/Announcement";
import styles from "./MarkdownMessage.module.css";
import numeral from "@/components/ui/ReaderCitation.module.css";

type Components = ComponentProps<typeof ReactMarkdown>["components"];
type MdNode = {
  type: string;
  value?: string;
  url?: string;
  children?: MdNode[];
};

type CitationView = {
  live: boolean;
  byIndex: ReadonlyMap<string, Schema<"ChatCitationOut">>;
  preview: boolean;
  passages: CitationPassages;
  revalidate: () => void;
};
const CitationContext = createContext<CitationView | null>(null);

function subscribePreviewInput(changed: () => void) {
  const query = matchMedia("(hover: hover) and (pointer: fine)");
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

function Citation({ citation, adjacent, preview, marker, passages, revalidate }: {
  citation: Schema<"ChatCitationOut">; adjacent: boolean; preview: boolean; marker: number; passages: readonly CitedPassage[];
  revalidate: () => void;
}) {
  const runtime = usePaneRuntime();
  const hover = useHoverPreview(preview, `citation ${citation.ordinal} preview`);
  const close = hover.close;
  useLayoutEffect(() => close({ restoreFocus: false }), [close, runtime?.href, runtime?.visitId, runtime?.paneEntryDelivery?.activationId]);
  const body = hover.render(<div className={styles.previewReference} data-type-role="margin">
    <ReferenceFigure value={citation} passages={passages} marker={marker} className={styles.previewFigure} data-reference-corresponding="" />
  </div>);
  return <>
    <sup className={cx(numeral.citation, styles.citation)} data-citation-id={citation.id} data-citation-marker-start={marker} data-pane-find-exclude="true"
      data-citation-adjacent={adjacent || undefined} data-preview-open={body !== null || undefined}>
      <RetrievalReference retrieval={citation} label={String(citation.ordinal)} revalidate={revalidate} trigger={{
        ...hover.trigger,
        "aria-label": `citation ${citation.ordinal}`,
        "aria-haspopup": preview ? "dialog" : undefined,
        onKeyDown: event => { if (preview && event.key === "ArrowDown") { event.preventDefault(); hover.show(event.currentTarget, true); } },
      }} />
    </sup>
    {body}
  </>;
}

function Link({
  href,
  children,
  node,
  ...rest
}: ComponentProps<"a"> & ExtraProps) {
  const citations = useContext(CitationContext);
  const ordinal = node?.properties["data-nexus-citation"];
  if (typeof ordinal === "string") {
    const adjacent = node?.properties["data-citation-adjacent"] === true;
    if (citations?.live)
      return <sup className={cx(numeral.citation, styles.citation, styles.provisional)} aria-hidden="true"
        data-pane-find-exclude="true" data-citation-adjacent={adjacent || undefined} />;
    if (!citations) return <>{children}</>;
    const citation = citations.byIndex.get(ordinal);
    const marker = node?.properties["data-citation-marker-start"];
    const passages = citations.passages.get(ordinal);
    if (!citation || typeof marker !== "number" || !passages) return <>{children}</>;
    return <Citation citation={citation} adjacent={adjacent} preview={citations.preview}
      marker={marker} passages={passages} revalidate={citations.revalidate} />;
  }
  if (!href) return <>{children}</>;
  return (
    <a href={href} {...rest}>
      {children}
    </a>
  );
}

function Code({
  className,
  children,
  node,
  "data-message-code": messageCode,
  "data-message-passage": passage,
  "data-message-source-start": sourceStart,
  "data-message-source-end": sourceEnd,
  ...rest
}: ComponentProps<"code"> & ExtraProps & {
  "data-message-code"?: boolean;
  "data-message-passage"?: boolean;
  "data-message-source-start"?: number;
  "data-message-source-end"?: number;
}) {
  const language = /language-(\w+)/.exec(className ?? "")?.[1];
  const block = messageCode ||
    node?.position !== undefined &&
    node.position.end.line > node.position.start.line;
  if (!language && !block) {
    return (
      <code className={styles.inlineCode} {...rest}>
        {children}
      </code>
    );
  }
  return (
    <CodeBlock language={language ?? "text"} passage={passage ? { start: sourceStart!, end: sourceEnd! } : null}>
      <code className={className} {...rest}>
        {children}
      </code>
    </CodeBlock>
  );
}

function codeText(node: ReactNode): string {
  return Children.toArray(node).map(child => isValidElement<{ children?: ReactNode }>(child)
    ? codeText(child.props.children) : typeof child === "string" || typeof child === "number" ? String(child) : "").join("");
}

function CodeBlock({
  language,
  children,
  passage,
}: {
  language: string;
  children: ReactNode;
  passage: MarkdownPassage | null;
}) {
  const text = codeText(children);
  const copy = useCopyFeedback(text);
  const { say } = useOutcome();
  const [defect, setDefect] = useState<{ error: unknown } | null>(null);
  const content = useRef<HTMLDivElement>(null);
  if (defect) throw defect.error;
  const select = () => {
    if (!content.current) return;
    const range = document.createRange(); range.selectNodeContents(content.current);
    const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(range);
    content.current.focus({ preventScroll: true });
  };
  const onCopy = () => copy.copy(text).catch((error: unknown) => {
    if (error instanceof ClipboardWriteUnavailableError)
      say({ fact: "couldn’t copy the code.", reason: "copying isn’t available here." }, [{ label: "select code", commandKey: "select code", run: select }]);
    else setDefect({ error });
  });
  return (
    <div className={styles.codeBlock} data-message-passage={passage ? "true" : undefined}
      data-message-source-start={passage?.start} data-message-source-end={passage?.end}>
      <div className={styles.codeHeader} data-pane-find-exclude="true">
        <span className={styles.codeLanguage}>{language}</span>
        <Button iconOnly icon={copy.copied ? <Icon.Check /> : <Icon.Copy />} aria-label="copy code"
          className={styles.copy} onClick={() => void onCopy()} />
        {copy.occurrence ? <Announcement text="copied" level="Polite" occurrence={copy.occurrence} /> : null}
      </div>
      <div
        ref={content}
        tabIndex={-1}
        className={styles.codeContent}
        data-pane-find-code-scroll="true"
        data-lang={language}
      >
        <pre className={styles.codePre}>{children}</pre>
      </div>
    </div>
  );
}

const components: Components = {
  h1: ({ node: _node, ...props }) => <h3 {...props} />,
  h2: ({ node: _node, ...props }) => <h4 {...props} />,
  h3: ({ node: _node, ...props }) => <h5 {...props} />,
  h4: ({ node: _node, ...props }) => <h6 {...props} />,
  h5: ({ node: _node, ...props }) => <h6 {...props} />,
  h6: ({ node: _node, ...props }) => <h6 {...props} />,
  code: Code,
  // The code block draws its own frame and its own <pre>.
  pre: ({ children }) => <>{children}</>,
  table: ({ node: _node, ...props }) => (
    <div className={styles.tableScroll}>
      <table {...props} />
    </div>
  ),
  a: Link,
};

function rehypeCitationAdjacency({ byIndex, live, passages }: CitationView) {
  return (tree: Root) => {
    const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    const marker = (child: Element): boolean => {
      const ordinal = child.properties["data-nexus-citation"];
      return typeof ordinal === "string" && (live || byIndex.has(ordinal) && passages.has(ordinal));
    };
    const transparent = (node: Element) => node.tagName === "em" || node.tagName === "strong" || node.tagName === "del"
      || node.tagName === "span" && Object.hasOwn(node.properties, "data-verbatim");
    type Piece = { node: Element["children"][number]; mark?: Element };

    // Expose markers in inline reading order. Only their transparent formatting
    // ancestors split; the marker itself and opaque links and code stay intact.
    const expose = (children: Element["children"]): Piece[] => {
      const pieces: Piece[] = [];
      for (const node of children) {
        if (node.type === "element") {
          if (marker(node)) { pieces.push({ node, mark: node }); continue; }
          if (transparent(node)) {
            const inner = expose(node.children);
            if (inner.some(piece => piece.mark)) {
              let run: Element | null = null;
              for (const piece of inner) {
                if (piece.mark) {
                  pieces.push({ node: { ...node, children: [piece.node] }, mark: piece.mark });
                  run = null;
                } else {
                  if (run === null) {
                    run = { ...node, children: [] };
                    pieces.push({ node: run });
                  }
                  run.children.push(piece.node);
                }
              }
              continue;
            }
          } else {
            visit(node);
          }
        }
        pieces.push({ node });
      }
      return pieces;
    };

    // Move only the final grapheme and surrounding space into the unbreakable
    // cluster. Leave the original printable characters and formatting intact.
    const keepEnd = (children: Element["children"], into: Element["children"]): boolean => {
      for (let index = children.length - 1; index >= 0; index--) {
        const child = children[index];
        if (child.type === "text") {
          const last = child.value.trimEnd().length;
          const start = last === 0 ? 0 : graphemes.segment(child.value).containing(last - 1)!.index;
          into.unshift({ ...child, value: child.value.slice(start) });
          child.value = child.value.slice(0, start);
          if (last > 0) return true;
        } else if (child.type === "element" && transparent(child)) {
          const suffix: Element["children"] = [];
          const done = keepEnd(child.children, suffix);
          if (suffix.length) into.unshift({ ...child, children: suffix });
          if (done) return true;
        } else {
          return true;
        }
      }
      return false;
    };

    const visit = (node: Element) => {
      if (node.tagName === "a" || node.tagName === "code") return;
      const pieces = expose(node.children);
      if (!pieces.some(piece => piece.mark)) return;
      const children: Element["children"] = [];
      let group: Element | null = null;
      for (const piece of pieces) {
        if (!piece.mark) {
          children.push(piece.node);
          group = null;
        } else if (group) {
          piece.mark.properties["data-citation-adjacent"] = true;
          group.children.push(piece.node);
        } else {
          group = { type: "element", tagName: "span", properties: { className: [styles.citationGroup] }, children: [piece.node] };
          keepEnd(children, group.children);
          children.push(group);
        }
      }
      node.children = children;
    };
    for (const child of tree.children) if (child.type === "element") visit(child);
  };
}

/** Answer markdown, including citations outside the reader's text cursor. */
export const MarkdownMessage = memo(function MarkdownMessage({
  content,
  citations,
  live,
  citationPreview,
  citationPassages,
  passage,
  revalidate,
}: {
  content: string;
  citations: Schema<"ChatCitationOut">[];
  live: boolean;
  citationPreview: boolean;
  citationPassages: CitationPassages;
  passage: MarkdownPassage | null;
  revalidate: () => void;
}) {
  const active = usePaneIsActive();
  const fine = useSyncExternalStore(subscribePreviewInput, () => matchMedia("(hover: hover) and (pointer: fine)").matches, () => false);
  const byIndex = useMemo(() => new Map(citations.map(citation => [String(citation.ordinal), citation])), [citations]);
  const verbatim = useMemo(() => {
    const quotes = new Map<string, string>();
    if (!live && content) {
      for (const { ordinal, target } of citations) {
        if (target.kind === "resource" && target.reference.quote?.exact)
          quotes.set(String(ordinal), target.reference.quote.exact);
      }
    }
    const matches = new Map<string, ReturnType<typeof verbatimRuns>>();
    return () => remarkVerbatim(quotes, (text, passages) => {
      const key = JSON.stringify([text, passages]);
      const found = matches.get(key);
      if (found) return found;
      const ranges = verbatimRuns(text, passages);
      matches.set(key, ranges);
      return ranges;
    });
  }, [citations, content, live]);
  const cited = useMemo(() => ({
    live, byIndex, passages: citationPassages, preview: !live && citationPreview && active && fine, revalidate,
  }), [live, byIndex, citationPreview, citationPassages, active, fine, revalidate]);
  return (
    <div className={styles.prose}>
      <CitationContext value={cited}>
        <ReactMarkdown
          remarkPlugins={[remarkGfm, remarkCitations, [remarkMessagePassages, passage], verbatim]}
          rehypePlugins={[rehypeHighlight, rehypeMessagePassages, [rehypeCitationAdjacency, cited]]}
          components={components}
        >
          {live ? liveText(content) : content}
        </ReactMarkdown>
      </CitationContext>
    </div>
  );
});

/** A saved answer excerpt: the same parser, with no interactive or fetched content. */
export const MarkdownPreview = memo(function MarkdownPreview({ content }: { content: string }) {
  return (
    <span className={styles.preview}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkPreview]}
        components={{ p: ({ children }) => <>{children}</> }}
      >
        {content}
      </ReactMarkdown>
    </span>
  );
});

/** A prompt excerpt keeps user text literal. It never passes through markdown. */
export function TextPreview({ content }: { content: string }) {
  return <span className={styles.preview}>{previewText(content)}</span>;
}

function remarkPreview() {
  return (tree: MdNode) => {
    const preview = previewText(markdownReadingText(tree));
    tree.children = [{ type: "paragraph", children: [{ type: "text", value: preview }] }];
  };
}

function previewText(text: string): string {
  const value = text.replace(/\s+/g, " ").trim();
  const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(value);
  const excerpt: string[] = [];
  for (const segment of segments) {
    if (excerpt.length === 240) { excerpt[239] = "…"; break; }
    excerpt.push(segment.segment);
  }
  return excerpt.join("");
}

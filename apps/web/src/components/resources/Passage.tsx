"use client";

import { useContext, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { excerptClipped, selectedExcerpt, type ExcerptNode, type ExcerptView } from "@nexus/authored/excerpt";
import type { HighlightColor } from "@nexus/authored/types";
import Button from "@/components/ui/Button";
import { useIndexRowWindow } from "@/lib/collections/indexRowWindow";
import { usePaneRuntime } from "@/lib/panes/paneRuntime";
import { activateTargetLink } from "@/lib/panes/targetLinkActivation";
import type { ResourceItem } from "@/lib/resources/items";
import { PreparedResourcesContext } from "@/lib/resources/preparedResources";
import { useOverlay } from "@/lib/ui/overlay";
import { selectionIntersects } from "@/lib/ui/targetActivation";
import type { WorkspacePaneEntry, WorkspaceTarget } from "@/lib/workspace/targetActivation";
import { useAuthoredQuery } from "@/lib/notes/hooks";
import { Fact } from "@/components/feedback/Fact";
import { useFullExcerpt } from "./ExcerptDisclosure";
import ReaderExcerpt from "./ReaderExcerpt";
import styles from "./Passage.module.css";

export type Whole = { readonly kind: "read"; readonly item: ResourceItem } | { readonly kind: "held"; readonly excerpt: ExcerptView };
export type Density = { readonly kind: "clamped"; readonly lines: 2 | 3 | 4; readonly whole: Whole } | { readonly kind: "whole" };
export type PassageDoor = { readonly target: WorkspaceTarget; readonly entry?: Extract<WorkspacePaneEntry, { kind: "InspectSource" }> };

export function lemma(text: string, locale: string | undefined, head: number, tail: number): { head: string; tail: string | null } {
  const label = text.trim().replace(/\s+/gu, " ");
  let segmenter: Intl.Segmenter;
  try {
    segmenter = new Intl.Segmenter(locale, { granularity: "word" });
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
  }
  const words = [...segmenter.segment(label)].filter(part => part.isWordLike);
  if (words.length === 0) return { head: Array.from(label).slice(0, 24).join(""), tail: null };
  if (words.length <= head + tail) return { head: label, tail: null };
  const end = words[head - 1];
  return { head: end ? label.slice(0, end.index + end.segment.length) : "", tail: tail > 0 ? label.slice(words[words.length - tail]!.index) : null };
}

function containsTable(nodes: readonly ExcerptNode[]): boolean {
  return nodes.some(node => node.kind === "table" || "children" in node && containsTable(node.children));
}

function isTable(excerpt: ExcerptView): boolean {
  return excerpt.kind === "table_summary" || containsTable(excerpt.body.content);
}

const dropping = new WeakSet<Event>();

function Words({ excerpt, color, door, full, covered, onFollow }: {
  excerpt: ExcerptView; color: HighlightColor | null; door: PassageDoor | null; full: boolean; covered?: boolean; onFollow?: () => void;
}) {
  const runtime = usePaneRuntime();
  const startedOnSelection = useRef(false);
  return <blockquote className={styles.text} dir={excerpt.kind === "content" ? excerpt.body.dir ?? "auto" : "auto"}
    aria-hidden={covered || undefined} data-passage-text="" data-door={door !== null ? "" : undefined}
    onPointerDown={door === null ? undefined : event => {
      startedOnSelection.current = dropping.has(event.nativeEvent) || selectionIntersects(event.currentTarget);
    }}
    onMouseDown={door === null ? undefined : event => {
      if (event.button === 1 || event.button === 0 && event.shiftKey && !startedOnSelection.current) event.preventDefault();
    }}
    onClick={door === null ? undefined : event => {
      if (event.button !== 0 || event.detail > 1 || startedOnSelection.current || selectionIntersects(event.currentTarget)) return;
      const result = activateTargetLink({ event, runtime, ...door });
      if (result === "handled-default" || result === "handled-new-pane") onFollow?.();
    }}>
    <ReaderExcerpt excerpt={excerpt} color={color} full={full} />
  </blockquote>;
}

/** `alreadyHeld` treats the preview as the whole capture. Omit `door` to use the item's address. */
export function ItemPassage({ item, lines, alreadyHeld = false, door }: {
  item: ResourceItem; lines: Extract<Density, { kind: "clamped" }>["lines"]; alreadyHeld?: boolean; door?: PassageDoor | null;
}) {
  const resources = useContext(PreparedResourcesContext);
  const body = item.preview.body;
  if (body.kind !== "passage") throw new TypeError("item passage requires a passage");
  const full = body.reading_ref === null ? resources?.get(item.ref)?.full : undefined;
  const whole: Whole = alreadyHeld || body.capture_revision === null ? { kind: "held", excerpt: body.excerpt }
    : full?.captureRevision === body.capture_revision && full.excerpt !== null ? { kind: "held", excerpt: full.excerpt }
      : { kind: "read", item };
  const { href } = item.activation;
  return <Passage excerpt={body.excerpt} color={body.color} density={{ kind: "clamped", lines, whole }}
    door={door === undefined ? href === null ? null : { target: { href } } : door} />;
}

export function Passage({ excerpt, color, density, door }: { excerpt: ExcerptView; color: HighlightColor | null; density: Density; door: PassageDoor | null }) {
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const lift = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const id = useId();
  const rowWindow = useIndexRowWindow();
  const clamp = density.kind === "clamped" ? density : null;
  const lines = clamp?.lines;
  const selected = useMemo(() => selectedExcerpt(excerpt), [excerpt]);
  const table = isTable(selected);
  const resting: ExcerptView = clamp && selected.kind === "content"
    ? table ? {kind: "table_summary"} : {...selected, omitted_before: false, omitted_after: false}
    : selected;
  const canReadOmission = clamp !== null && excerptClipped(resting)
    && (clamp.whole.kind === "read" || !excerptClipped(clamp.whole.excerpt));
  const expandable = !table || clamp?.whole.kind === "read" || clamp?.whole.excerpt.kind === "content";
  const close = (restore: boolean) => {
    if (restore) trigger.current?.focus({ preventScroll: true });
    setOpen(false);
  };

  useOverlay(open, {
    kind: "transient", workspaceNavigation: "allow", dismissOnNavigation: true,
    inside: () => [lift.current, trigger.current],
    onDismiss: (reason, press) => {
      if (press) dropping.add(press);
      close(reason === "escape");
    },
  });
  useLayoutEffect(() => open ? rowWindow?.pin() : undefined, [open, rowWindow]);

  useLayoutEffect(() => {
    const element = root.current;
    const text = element?.querySelector<HTMLElement>(`:scope > .${styles.text} > *`);
    if (!element || !text || lines === undefined) return;
    let size = text.getBoundingClientRect();
    let lineHeight = getComputedStyle(text).lineHeight;
    const measure = () => {
      const old = element.dataset.fold;
      element.dataset.fold = "measure";
      const box = text.getBoundingClientRect();
      const lh = getComputedStyle(text).lineHeight;
      const more = trigger.current?.getBoundingClientRect().height ?? 0;
      const hidden = text.scrollHeight - box.height;
      // Missing selected words have no measurable height in a bounded preview.
      element.dataset.fold = expandable && (canReadOmission || hidden > Math.max(more, Number.parseFloat(lh)) + 0.5) ? "cut" : "whole";
      const next = text.getBoundingClientRect();
      if ((old && old !== element.dataset.fold) || next.width !== size.width || next.height !== size.height || lh !== lineHeight) {
        if (lift.current?.contains(document.activeElement)) trigger.current?.focus({ preventScroll: true });
        setOpen(false);
      }
      size = next;
      lineHeight = lh;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(text);
    document.fonts.addEventListener("loadingdone", measure);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", measure);
    };
  }, [lines, excerpt, expandable, canReadOmission]);

  const liftProps = { root, lift, id, color, door, close };
  return <div ref={root} className={styles.passage} data-passage="" data-menu-select="" data-lines={lines}
    data-passage-lifted={open ? "" : undefined}>
    <Words excerpt={resting} color={color} door={table ? null : door} full={!clamp} covered={open} />
    {clamp && expandable ? <Button className={styles.more} ref={trigger} aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={() => open ? close(true) : setOpen(true)}>more</Button> : null}
    {open && clamp ? clamp.whole.kind === "read" ? <ReadingLift {...liftProps} item={clamp.whole.item} excerpt={excerpt} />
      : <Lift {...liftProps} excerpt={clamp.whole.excerpt} /> : null}
  </div>;
}

interface LiftProps {
  root: RefObject<HTMLDivElement | null>;
  lift: RefObject<HTMLDivElement | null>;
  id: string;
  excerpt: ExcerptView | null;
  color: HighlightColor | null;
  door: PassageDoor | null;
  close(restore: boolean): void;
  notice?: ReactNode;
}

function ReadingLift({ item, excerpt, door, ...props }: LiftProps & { item: ResourceItem; excerpt: ExcerptView }) {
  const read = useFullExcerpt(item, true);
  const body = read.item.preview.body;
  const unavailable = read.item.activation.unavailable_reason === "source_unavailable" || read.item.missing;
  return <Lift {...props} door={unavailable || read.item.activation.href === null ? null : door}
    excerpt={read.showQuotation ? body.kind === "passage" ? body.excerpt : excerpt : null}
    notice={<>{read.notice}{unavailable && door !== null ? <Fact speak line={{ fact: "source unavailable" }} /> : null}</>} />;
}

function liftTop(passage: { top: number }, lift: { height: number }, viewport: { top: number; bottom: number }) {
  return Math.max(viewport.top, Math.min(passage.top, viewport.bottom - lift.height));
}

function Lift({ root, lift, id, excerpt, color, door, close, notice }: LiftProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const footer = useRef<HTMLDivElement>(null);
  const focusInControls = useRef(false);
  const selected = useMemo(() => excerpt && selectedExcerpt(excerpt), [excerpt]);
  const scroll = (node: HTMLDivElement) => {
    node.toggleAttribute("data-more-below", selected !== null && node.scrollHeight - node.clientHeight - node.scrollTop > 0.5);
  };
  useLayoutEffect(() => {
    const frame = lift.current!;
    const quote = root.current!.firstElementChild!.getBoundingClientRect();
    const words = scroller.current!;
    let port = root.current!.parentElement;
    while (port !== null && !/^(auto|scroll|hidden)$/u.test(getComputedStyle(port).overflowY))
      port = port.parentElement;
    const rect = port?.getBoundingClientRect();
    const height = port?.clientHeight ?? window.innerHeight;
    const top = (rect?.top ?? 0) + (port?.clientTop ?? 0);
    const outline = getComputedStyle(frame);
    const edge = Number.parseFloat(outline.borderTopWidth);
    frame.style.insetInlineStart = `-${outline.borderInlineStartWidth}`;
    const viewport = { top: Math.max(0, top) + edge, bottom: Math.min(window.innerHeight, top + height) };
    const cap = Math.min(height * 0.6, viewport.bottom - viewport.top) - footer.current!.getBoundingClientRect().height - 2 * edge;
    if (selected) {
      const type = getComputedStyle(words.querySelector("[data-resource-primary]") ?? words);
      const line = Number.parseFloat(type.lineHeight);
      words.style.fontSize = type.fontSize;
      words.style.lineHeight = type.lineHeight;
      words.style.maxBlockSize = `${Math.max(line, Math.floor(cap / line) * line)}px`;
    } else words.style.maxBlockSize = `${Math.max(0, cap)}px`;
    frame.style.insetBlockStart = `${liftTop(quote, frame.getBoundingClientRect(), viewport) - root.current!.getBoundingClientRect().top - edge}px`;
    scroll(words);
    if (focusInControls.current && document.activeElement === document.body) words.focus({ preventScroll: true });
  });
  useLayoutEffect(() => { scroller.current?.focus({ preventScroll: true }); }, []);
  return <div ref={lift} className={styles.lift} onBlur={event => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close(false);
  }}>
    <div ref={scroller} className={styles.scroller} role="group" aria-label="whole passage" id={id} tabIndex={0}
      onScroll={event => scroll(event.currentTarget)} onFocus={event => { focusInControls.current = event.target !== event.currentTarget; }}>
      {selected ? <Words excerpt={selected} color={color} door={isTable(selected) ? null : door} full onFollow={() => close(false)} /> : notice}
    </div>
    <div ref={footer} className={styles.foot} onFocus={() => { focusInControls.current = true; }}>
      {selected && notice}
      <Button className={styles.more} onClick={() => close(true)}>less</Button>
    </div>
  </div>;
}

export function PassageSource({ sourceRef, page, href }: { sourceRef: string | null; page: number | null; href: string | null }) {
  const read = useAuthoredQuery(sourceRef === null ? null : { kind: "resource", ref: sourceRef });
  const runtime = usePaneRuntime();
  const title = <span dir="auto">{read.data?.rows[0]?.resource.title?.trim() || "source"}</span>;
  const location = href === null ? "source not on this device" : page === null ? null : `page ${page}`;
  return <p className={styles.source}>
    {href === null ? title : <a href={href} data-workspace-rich-target="true"
      onClick={event => activateTargetLink({ event, runtime, target: { href } })}
      onKeyDown={event => activateTargetLink({ event, runtime, target: { href } })}>{title}</a>}
    {location === null ? null : <><span aria-hidden="true"> · </span><span dir="auto">{location}</span></>}
  </p>;
}

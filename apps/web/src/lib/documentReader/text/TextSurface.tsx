"use client";

// Every unit of a text publication mounted in one scroll. Units off screen
// skip rendering (content-visibility) at an estimated height. The surface
// reports viewports, preserves the measured passage through layout changes,
// paints decorations as custom highlights and
// turns clicks into links, notes and marks; only a time stamp seeks.
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { formatClock } from "@/lib/formatClock";
import { readerType } from "@/lib/reader/typography";
import { useTypeKey } from "@/lib/theme/size";
import HtmlRenderer from "@/components/HtmlRenderer";
import ButtonLink from "@/components/ui/ButtonLink";
import { cx } from "@/lib/ui/cx";
import { isInteractiveTarget } from "@/lib/ui/eventTarget";
import { workspaceTargetActivationIntent, type TargetActivationEvent } from "@/lib/ui/targetActivation";
import type { DocumentReaderViewProps } from "../DocumentReader";
import { ArticleContentNotice } from "../chrome/ArticleContentNotice";
import { groupUnits, sourceTarget, type Placement, type Structure, type TextDocument, type TextUnit } from "../model";
import type { NavOutcome } from "../position";
import type { ReaderRuntime, SurfaceHandle } from "../runtime";
import { useReaderSelection } from "../selection";
import { inReaderTurnZone, measureScrollport, nextFrame, shiftScrollport, useScrollport } from "../scrollport";
import { createTextFind, type TextFind } from "./find";
import { createTextGeometry, type TextGeometry } from "./geometry";
import { createPainter, type Painter } from "./paint";
import { bindReaderLinks, readerLinkTarget, type ReaderLinkBinding } from "./linkTarget";
import { activateReaderDestination, ReaderLink } from "../navigation";
import styles from "../documentReader.module.css";

const BREAK_TEXT = /^[\s*⁂∗✱✲✳✻✽❧☙·•◦~#§†‡—–-]*$/u;
const BOOK_WRAPPERS = new Set(["DIV", "SECTION", "ARTICLE", "MAIN", "HEADER", "FOOTER", "ASIDE", "NAV"]);

export default function TextSurface({
  runtime,
  doc,
  structure,
  view,
  scrollIndicator,
  feedback,
}: {
  readonly runtime: ReaderRuntime;
  readonly doc: TextDocument;
  readonly structure: Structure;
  readonly view: DocumentReaderViewProps;
  readonly scrollIndicator: RefObject<HTMLDivElement | null>;
  readonly feedback: RefObject<HTMLDivElement | null>;
}) {
  const { identity, format, units, length, ranges } = doc;
  const unitTree = useMemo(() => groupUnits(units), [units]);
  const speakerShown = useMemo(() => {
    const shown = new Set<string>();
    let previous: string | null = null;
    for (const unit of units) {
      if (unit.speaker && unit.speaker !== previous) shown.add(unit.id);
      previous = unit.speaker;
    }
    return shown;
  }, [units]);
  const postContext = useId();
  const inputs = useRef({ doc, structure });
  inputs.current = { doc, structure };
  const finder = useRef<TextFind | null>(null);
  const scrollport = useRef<HTMLDivElement>(null);
  const lead = useRef<HTMLDivElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const turnTick = useRef<HTMLSpanElement>(null);
  const geometry = useRef<TextGeometry | null>(null);
  const painter = useRef<Painter | null>(null);
  // A resize is observed after layout. Keep the last measured point and
  // pixel offset so the navigator can preserve the passage from before it.
  const placement = useRef<Placement | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const hovered = useRef<string | null>(null);
  const linkDestinations = useRef(new WeakMap<HTMLAnchorElement, ReaderLinkBinding>());
  const [embeds, setEmbeds] = useState<
    readonly (readonly [string, HTMLElement])[]
  >([]);
  const { decorations, activePassage, isMobile } = view;
  const typeKey = useTypeKey();
  const embedded = view.renderEmbed !== undefined || doc.embeds.some((embed) => embed.provider === "x") || unitTree.byEmbed.size > 0;

  // Stamp the rendered paragraphs before the surface measures the ready publication.
  useLayoutEffect(() => {
    if (format !== "epub") return;
    const root = column.current!;
    for (const p of root.querySelectorAll(":scope > [data-reader-unit] > [data-reader-text] p:not([data-document-embed-ui] *)")) {
      const text = p.textContent ?? "";
      p.toggleAttribute("data-break", text.length <= 32 && !p.querySelector("img, svg") && BREAK_TEXT.test(text));
    }
    const chapterStarts = new Set(doc.sections.flatMap(({ at }) => at?.offset === 0 ? [at.unit] : []));
    let before: Element | null = null;
    for (const unit of root.querySelectorAll<HTMLElement>(":scope > [data-reader-unit]")) {
      unit.toggleAttribute("data-flush-start", !before?.matches("p:not([data-break])") || chapterStarts.has(unit.dataset.readerUnit!));
      let last = unit.querySelector(":scope > [data-reader-text] > [data-rendered-html]")?.lastElementChild ?? null;
      while (last?.lastElementChild && BOOK_WRAPPERS.has(last.tagName)) last = last.lastElementChild;
      before = last;
    }
  }, [identity, format, units, doc.sections]);

  const measure = useCallback((cause: "Observation" | "Geometry") => {
    const capture = geometry.current?.capture();
    if (!capture) return;
    placement.current = { ...capture.placement, identity: doc.identity };
    runtime.viewport(capture.viewport, capture.placement, cause, null);
    if (finder.current) runtime.updateFind(finder.current.update(inputs.current.doc, inputs.current.structure));
  }, [doc.identity, runtime]);
  const { geometryChanged, retireReflow } = useScrollport(scrollport, runtime, measure, { placement, change: () => measure("Geometry") }, scrollIndicator, feedback);
  const { input: selectionInput, captureSelection } = useReaderSelection(scrollport, {
    identity,
    textSelector: "[data-reader-text]",
    capture(selection) {
      return geometry.current?.selection(selection) ?? null;
    },
    onSelection: view.onSelection,
  });

  const textMarksAt = useCallback((x: number, y: number, target: EventTarget | null) => {
    if (!(target instanceof Element) || !column.current?.contains(target) || target.closest("a, [data-reader-apparatus-item-id]") || isInteractiveTarget(target, column.current)) return [];
    const unit = target.closest<HTMLElement>("[data-reader-unit]")?.dataset.readerUnit;
    return viewRef.current.decorations?.identity === identity
      ? painter.current?.hit(x, y).filter(({ anchor }) => anchor.kind === "text" && anchor.unit === unit) ?? []
      : [];
  }, [identity]);

  useLayoutEffect(() => {
    // Keep the captured query when fresh metadata rebuilds this publication's geometry.
    const find: TextFind = createTextFind(inputs.current.doc, inputs.current.structure, runtime, hit =>
      finder.current === find && painter.current?.near.has(hit.unit) ? geometry.current!.ranges(hit.unit, hit.start, hit.end) : [],
    );
    finder.current = find;
    return () => { finder.current = null; };
  }, [identity, runtime]);

  useLayoutEffect(() => {
    const port = scrollport.current!;
    const text = createTextGeometry(port, column.current!, { units, length, ranges });
    const paint = createPainter(port, text, identity);
    geometry.current = text;
    painter.current = paint;
    paint.paint(viewRef.current.decorations, viewRef.current.activePassage, viewRef.current.inspection);
    const find = finder.current!;
    paint.onNear(find.repaint);
    const handle: SurfaceHandle = {
      identity,
      retireReflow,
      find: find.update(inputs.current.doc, inputs.current.structure),
      textMarksAt,
      turn(direction) {
        const bounds = measureScrollport(port);
        const tick = turnTick.current;
        const body = column.current;
        if (!bounds || !tick || !body) return;
        const linePitch = Number.parseFloat(getComputedStyle(body).lineHeight);
        const lines = text.pageLines(bounds, linePitch);
        const forward = direction === "forward";
        const carried = forward ? lines?.last : lines?.first;
        const nominal = carried
          ? forward ? carried.top - bounds.top : carried.bottom - bounds.bottom
          : Math.max(0, bounds.height - linePitch) * (forward ? 1 : -1);
        // When the port rounds to pixels, keep the carried line fully inside.
        const distance = Math.trunc(nominal);
        if (!distance) return;
        const tickTop = carried && (carried.top + carried.bottom) / 2 - body.getBoundingClientRect().top;
        void runtime.shift(distance).then(outcome => {
          if (outcome.kind !== "Arrived" || tickTop === undefined || !tick.isConnected) return;
          for (const animation of tick.getAnimations()) animation.cancel();
          tick.style.top = `${tickTop}px`;
          tick.animate({ opacity: [1, 1] }, 600);
        });
      },
      measurePassage(passage) {
        return passage.identity === identity && passage.anchor.kind === "text"
          ? text.measurePassage(passage.anchor)
          : null;
      },
      measureBounds() {
        return measureScrollport(port);
      },
      captureSelection,
      focusSource() {
        port.focus({ preventScroll: true });
      },
      capture() {
        const capture = text.capture();
        return capture && { ...capture.placement, identity };
      },
      portTop: () => port.scrollTop,
      async position(to, signal): Promise<NavOutcome> {
        if ("identity" in to && to.identity !== identity) {
          return { kind: "Unavailable", reason: "SourceChanged" };
        }
        if (signal.aborted) return { kind: "Cancelled" };
        if ("kind" in to && to.kind === "shift") {
          const outcome = shiftScrollport(port, to.by);
          placement.current = handle.capture();
          return outcome;
        }
        const before = port.scrollTop;
        const arrived = (): NavOutcome => {
          placement.current = handle.capture();
          return {
            kind: Math.abs(port.scrollTop - before) < 1 ? "Unchanged" : "Arrived",
          };
        };
        const anchor = "kind" in to && to.kind === "anchor";
        if (anchor && text.arrived(to)) return arrived();
        // A passage preserved through a resize is usually in an already-painted unit.
        // Flipping its content visibility forces a second style pass over the chapter.
        const body = "offsetPx" in to && to.point.kind === "text"
          ? column.current?.querySelector(`[data-reader-unit="${CSS.escape(to.point.unit)}"] > [data-reader-text]`)
          : null;
        let release = body?.checkVisibility({ contentVisibilityAuto: true }) ? null : text.realize(to);
        try {
          // A resize below the passage needs no correction. Waiting a frame
          // here would mistake continuing native inertia for a failed move.
          if (!anchor && text.arrived(to)) return arrived();
          for (let attempt = 0; attempt < 12; attempt += 1) {
            if (signal.aborted) return { kind: "Cancelled" };
            if (!text.scrollTo(to))
              return { kind: "Unavailable", reason: "TargetUnavailable" };
            await nextFrame(signal);
            if (signal.aborted) return { kind: "Cancelled" };
            if (!text.arrived(to)) continue;
            if (anchor) {
              // Give the browser a paint at the realized size, then check the
              // destination under its normal content visibility.
              await nextFrame(signal);
              if (signal.aborted) return { kind: "Cancelled" };
              release?.();
              await nextFrame(signal);
              if (signal.aborted) return { kind: "Cancelled" };
              if (!text.arrived(to)) {
                release = text.realize(to);
                continue;
              }
            }
            return arrived();
          }
          return { kind: "Unavailable", reason: "PositioningFailed" };
        } finally {
          release?.();
        }
      },
    };
    const detach = runtime.attach(handle);
    // Width, typography, images, realised units and host chrome all change
    // geometry. The same navigator fence owns every resulting adjustment;
    // an active jump retains its target and later genuine input cancels it.
    const observer = new ResizeObserver(() => geometryChanged("Layout"));
    observer.observe(port);
    observer.observe(column.current!);
    if (lead.current) observer.observe(lead.current);
    measure("Geometry");
    return () => {
      detach();
      observer.disconnect();
      paint.dispose();
      placement.current = null;
      geometry.current = null;
      painter.current = null;
      find.repaint();
    };
  }, [identity, format, units, length, ranges, measure, runtime, embeds, geometryChanged, retireReflow, captureSelection, textMarksAt]);

  useLayoutEffect(() => geometryChanged("Layout"), [geometryChanged, typeKey]);

  useLayoutEffect(() => {
    if (finder.current) runtime.updateFind(finder.current.update(doc, structure));
  }, [doc, structure, runtime]);

  useLayoutEffect(() => painter.current?.paint(decorations, activePassage, view.inspection), [decorations, activePassage, view.inspection]);

  // Per-unit dom work once a unit nears the viewport (public: token-authorised images).
  useEffect(() => {
    const hydrate = runtime.source.hydrate?.bind(runtime.source);
    if (!hydrate) return;
    const controller = new AbortController();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.unobserve(entry.target);
          hydrate(entry.target as HTMLElement, controller.signal);
        }
      },
      { root: scrollport.current, rootMargin: "100% 0px" },
    );
    for (const unit of column.current!.querySelectorAll("[data-reader-unit]"))
      observer.observe(unit);
    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, [identity, units, runtime]);

  // Embed cards render into slots inside their placeholders, outside the canonical text.
  useLayoutEffect(() => {
    if (!embedded) return;
    const slots = [
      ...column.current!.querySelectorAll<HTMLElement>(
        "[data-nexus-document-embed-id]",
      ),
    ].map((placeholder) => {
      const id = placeholder.dataset.nexusDocumentEmbedId!;
      const isX = placeholder.dataset.nexusDocumentEmbedKind?.startsWith("x_") ||
        unitTree.byEmbed.has(id);
      if (isX) placeholder.setAttribute("data-reader-x-slot", "");
      const slot = document.createElement("div");
      slot.setAttribute("data-document-embed-ui", "");
      slot.lang = "";
      placeholder.append(slot);
      return [id, slot] as const;
    });
    setEmbeds(slots);
    return () => {
      for (const [, slot] of slots) { slot.parentElement?.removeAttribute("data-reader-x-slot"); slot.remove(); }
      setEmbeds([]);
    };
  }, [identity, unitTree, embedded]);

  const apparatusDestination = view.apparatusDestination;
  useLayoutEffect(() => bindReaderLinks(column.current!, linkDestinations.current, (link) => {
      const note = link.matches("[data-reader-apparatus-item-id]") ? link : link.querySelector<HTMLElement>("[data-reader-apparatus-item-id]");
      const target = readerLinkTarget(link);
      const portable = target ? sourceTarget(doc, target) : null;
      const destination = note && apparatusDestination ? apparatusDestination(note.dataset.readerApparatusItemId!)
        : portable ? { source_identity: identity, target: portable } : null;
      return destination ? { destination, href: runtime.navigation?.href(destination) ?? null } : null;
    }, runtime.navigation !== null), [apparatusDestination, identity, runtime, units, doc]);

  function openLink(event: TargetActivationEvent & { readonly target: EventTarget | null }) {
    const element = event.target instanceof Element ? event.target : null;
    if (!element) return false;
    const link = element.closest<HTMLAnchorElement>("a");
    const enter = link && linkDestinations.current.has(link) && !link.hasAttribute("href") ? "activate" : "native";
    const note = link ? (link.matches("[data-reader-apparatus-item-id]") ? link : link.querySelector<HTMLElement>("[data-reader-apparatus-item-id]")) : element.closest<HTMLElement>("[data-reader-apparatus-item-id]");
    if (note && viewRef.current.onApparatus) {
      const activation = workspaceTargetActivationIntent(event, enter);
      if (activation.kind === "Unowned") return true;
      event.preventDefault();
      if (activation.kind === "Open") viewRef.current.onApparatus(note.dataset.readerApparatusItemId!, note.getBoundingClientRect(), "activate", activation.intent);
      return true;
    }
    const destination = link && linkDestinations.current.get(link)?.destination;
    if (destination) activateReaderDestination(runtime, destination, event, undefined, enter);
    return link !== null;
  }

  function click(event: MouseEvent<HTMLDivElement>) {
    if (
      event.defaultPrevented || event.button !== 0 ||
      document.getSelection()?.isCollapsed === false
    ) return;
    if (openLink(event)) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const { onMarks } = viewRef.current;
    if (!onMarks || isInteractiveTarget(event.target, event.currentTarget)) return;
    const marks = textMarksAt(event.clientX, event.clientY, event.target);
    if (viewRef.current.isMobile && event.detail > 0 && marks.length &&
      marks.every(mark => mark.ink.kind === "pencil") && inReaderTurnZone(scrollport.current, event.clientY)) return;
    if (marks.length) event.preventDefault();
    onMarks({
      kind: "activate", identity, marks,
      input: event.detail === 0 ? "keyboard" : selectionInput.current,
    });
  }

  /** Hover hit-tests marks under a mouse; only a change is reported. */
  function hover(event: MouseEvent<HTMLDivElement>) {
    const marks = painter.current?.hit(event.clientX, event.clientY) ?? [];
    event.currentTarget.style.cursor = marks.length ? "pointer" : "";
    const id = marks.find(({ ink }) => ink.kind === "fill")?.id ?? null;
    if (id === hovered.current) return;
    hovered.current = id;
    viewRef.current.onMarks?.({ kind: "hover", id });
    const note = (event.target as Element).closest<HTMLElement>(
      "[data-reader-apparatus-item-id]",
    );
    if (note)
      viewRef.current.onApparatus?.(
        note.dataset.readerApparatusItemId!,
        note.getBoundingClientRect(),
        "hover",
        null,
      );
  }

  function renderCitations(occurrences: TextDocument["citationOccurrences"], label: string) {
    const render = view.renderCitation;
    return render && occurrences.length > 0 ? <div className={styles.citations} data-reader-metadata="" role="group" aria-label={`citations for ${label}`}>
      {occurrences.map(({ citation }) => <span key={citation.edge_id}>{render(citation)}</span>)}
    </div> : null;
  }

  function renderEmbed(id: string) {
    const embed = doc.embeds.find((embed) => embed.occurrence_key === id);
    const firstAtPoint = embed && doc.embeds.find(candidate => candidate.locator.unit_id === embed.locator.unit_id && candidate.locator.canonical_end_offset === embed.locator.canonical_end_offset);
    const citations = embed && firstAtPoint === embed ? doc.citationOccurrences.filter(({ at }) =>
      at !== null && at.unit === embed.locator.unit_id && at.offset === embed.locator.canonical_end_offset) : [];
    const href = embed?.canonical_url.value ?? embed?.source_url.value;
    const card = view.renderEmbed?.(id) ?? (embed?.provider === "x" ? <p data-reader-metadata="">
      {embed.kind === "link_preview" ? embed.display.label : embed.display.description}
      {href ? <> · <a href={href} target="_blank" rel="noreferrer">open on x</a></> : null}
    </p> : null);
    return <>{card}{renderCitations(citations, doc.title)}</>;
  }

  function renderUnit(unit: TextUnit) {
    const playback = view.playback?.identity === identity && view.playback.unit === unit.id ? view.playback : null;
    const citations = doc.citationOccurrences.filter(({ at }) => at !== null && at.unit === unit.id && !doc.embeds.some(embed =>
      embed.locator.unit_id === at.unit && embed.locator.canonical_end_offset === at.offset));
    const hasCitations = doc.citationOccurrences.some(({ at }) => at?.unit === unit.id);
    const references = unit.xPost?.references.filter(reference => reference.relation !== "quoted" || !view.renderCitation || !hasCitations) ?? [];
    return (
          <section
            key={unit.id}
            data-reader-unit={unit.id}
            data-playback-current={playback !== null ? "true" : undefined}
            data-playback-warm={playback?.warm || undefined}
            className={cx(styles.unit, format === "transcript" && styles.transcriptUnit)}
            // justify-type-assertion: React CSSProperties omits custom properties.
            style={{ "--unit-lines": Math.max(1, Math.ceil(unit.length / 65)) } as CSSProperties}
          >
            {unit.xPost ? <div className={styles.postMeta} data-reader-metadata="">
              {unit.xPost.relation !== "primary" ? <p>{({ quoted: "quoted post", replied_to: "replying to", retweeted: "reposted post", embedded: "embedded post" } as const)[unit.xPost.relation]}</p> : null}
              <div id={`${postContext}:${unit.id}`}>
                {unit.xPost.attribution_text ? <p>{unit.xPost.attribution_text}</p> : null}
                {unit.xPost.author || unit.xPost.created_at ? <p>
                  {unit.xPost.author ? <>{unit.xPost.author.name} · @{unit.xPost.author.username}</> : null}
                  {unit.xPost.created_at ? `${unit.xPost.author ? " · " : ""}${new Date(unit.xPost.created_at).toLocaleDateString()}` : null}
                </p> : null}
                {!unit.xPost.attribution_text && !unit.xPost.author && !unit.xPost.created_at ? <p>{unit.xPost.source_url}</p> : null}
              </div>
              {unit.xPost.capture_kind === "article_excerpt" ? <p>captured excerpt{unit.xPost.parent_title ? ` · ${unit.xPost.parent_title}` : ""}{unit.xPost.parent_source_url ? <> · <a href={unit.xPost.parent_source_url} target="_blank" rel="noreferrer">source article</a></> : null}</p> : null}
              {unit.xPost.is_edited ? <p>edited on x</p> : null}
              {unit.xPost.availability === "unavailable" ? <p>post unavailable on x</p> : null}
              {unit.xPost.checked_in_capture === false ? <p>saved copy · not checked in this refresh</p> : null}
              <div className={styles.postActions} role="group" aria-labelledby={`${postContext}:${unit.id}`}>
                <ButtonLink href={unit.xPost.source_url} target="_blank" rel="noreferrer">open on x</ButtonLink>
                {view.renderPostActions?.(unit)}
              </div>
            </div> : null}
            {unit.speaker && speakerShown.has(unit.id) ? <p className={styles.speaker}>{unit.speaker}</p> : null}
            {unit.time ? (
              <p className={styles.time}>
                {view.onSeekTime ? (
                  <ReaderLink reader={runtime} target={{ kind: "time", ms: unit.time.startMs }}
                    aria-current={playback !== null ? "time" : undefined}
                    aria-label={playback !== null ? "playback position" : undefined}
                    onDefault={() => {
                      // Choosing a segment's time reads from there and seeks the player.
                      runtime.readFrom({ kind: "text", unit: unit.id, offset: 0 });
                      view.onSeekTime?.(unit.time!.startMs);
                    }}
                  >
                    {formatClock(unit.time.startMs / 1000)}
                  </ReaderLink>
                ) : (
                  <span aria-current={playback !== null ? "time" : undefined}
                    aria-label={playback !== null ? "playback position" : undefined}>{formatClock(unit.time.startMs / 1000)}</span>
                )}
              </p>
            ) : null}
            <div data-reader-text="" lang={unit.xPost?.parent_unit_id == null ? view.lang : undefined}>
              <HtmlRenderer htmlSanitized={unit.html} headingLevelOffset={1} />
            </div>
            {doc.embeds.filter((embed) => embed.locator.unit_id === unit.id && !embeds.some(([id]) => id === embed.occurrence_key)).map((embed) =>
              <div key={embed.occurrence_key} data-reader-metadata="" data-document-embed-ui="" lang="" className={styles.postMeta}>
                {renderEmbed(embed.occurrence_key)}
              </div>)}
            {renderCitations(citations, unit.xPost?.source_url ?? doc.title)}
            {references.length > 0 ? <div className={styles.postMeta} data-reader-metadata="">
              {references.map((reference) => <p key={`${reference.relation}:${reference.referenced_revision_id}`}>
                {reference.target_unit_id ? <ReaderLink reader={runtime} target={{ kind: "point", point: { kind: "text", unit: reference.target_unit_id, offset: 0 } }}>
                  {({ quoted: "quoted post", replied_to: "replying to", retweeted: "reposted post" } as const)[reference.relation]}
                </ReaderLink> : <a href={reference.source_url} target="_blank" rel="noreferrer">
                  {({ quoted: "quoted post", replied_to: "replying to", retweeted: "reposted post" } as const)[reference.relation]}
                </a>}
                {reference.availability === "unavailable" ? " · post unavailable on x" : reference.availability === "not_captured" ? " · not captured" : null}
              </p>)}
            </div> : null}
            {unitTree.childrenOf(unit.id).filter((child) => child.xPost?.embed_occurrence_key === null).map(renderUnit)}
          </section>
    );
  }

  return (
    <div
      ref={scrollport}
      className={styles.scrollport}
      role="region"
      aria-label="Document reading area"
      tabIndex={0}
      data-pane-content="true"
    >
      {view.before ? <div ref={lead}>{view.before}</div> : null}
      <div
        ref={column}
        {...readerType}
        className={styles.column}
        onClick={click}
        onKeyDown={openLink}
        onMouseMove={view.onMarks && !isMobile ? hover : undefined}
      >
        {doc.xCapture ? <header className={styles.capture} data-reader-metadata="">
          {view.showCaptureTitle !== false ? <h1>{doc.title}</h1> : null}
          <p>{doc.xCapture.primary_post_count} {doc.xCapture.primary_post_count === 1 ? "post" : "posts"}{doc.xCapture.saved_at !== null ? ` · saved ${new Date(doc.xCapture.saved_at).toLocaleDateString()}` : null}</p>
          {doc.xCapture.limits.length ? <p>capture limit reached</p> : null}
          {doc.xCapture.unresolved_parent_count > 0 ? <p>some reply connections could not be checked</p> : null}
          {doc.xCapture.unchecked_post_count > 0 ? <p>{doc.xCapture.unchecked_post_count} saved {doc.xCapture.unchecked_post_count === 1 ? "post was" : "posts were"} not checked in this refresh</p> : null}
        </header> : null}
        {doc.xArticleContent ? <div className={styles.capture} data-reader-metadata="">
          <ArticleContentNotice content={doc.xArticleContent} />
        </div> : null}
        {unitTree.childrenOf(null).map(renderUnit)}
        {doc.embeds.filter((embed) => embed.provider === "x" && embed.locator.unit_id === null && !embeds.some(([id]) => id === embed.occurrence_key))
          .map((embed) => <div key={embed.occurrence_key} className={styles.postMeta}>{renderEmbed(embed.occurrence_key)}</div>)}
        {renderCitations(doc.citationOccurrences.filter(occurrence => occurrence.at === null), doc.title)}
        {view.end ? <section className={styles.end}>{view.end}</section> : null}
        <span key={identity} ref={turnTick} className={styles.turnTick} data-reader-turn-tick="" aria-hidden="true" />
        {embeds.map(([id, slot]) => {
          const parent = slot.closest<HTMLElement>("[data-reader-unit]")?.dataset.readerUnit;
          const children = unitTree.byEmbed.get(id)?.filter((unit) => unit.xPost?.parent_unit_id === parent) ?? [];
          return createPortal(<>{children.map(renderUnit)}{renderEmbed(id)}</>, slot, id);
        })}
      </div>
    </div>
  );
}

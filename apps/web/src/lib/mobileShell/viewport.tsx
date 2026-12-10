"use client";

// the shell owns placement and shown/current rectangular envelopes. stationary
// frames supply endpoint extent; animated surfaces supply computed visibility.
// one ordered pass places controls, the outline accessory and nexus, writes pane
// and reader geometry, then notifies consumers. tap visibility changes occlusion,
// never endpoint extent.
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
  type RefCallback,
} from "react";
import { readNativeKeyboardVisibility } from "@/lib/native/client";
import { getBrowserViewportKind } from "@/lib/renderEnvironment/provider";
import { isTextEntryTarget } from "@/lib/ui/eventTarget";
import { useIsMobileViewport } from "@/lib/ui/useIsMobileViewport";
import { useKeyboardInset, useNativeKeyboardVisibility } from "@/lib/ui/useKeyboardInset";

export type MobileTopSurfaceId = "Header" | "Controls";
export type MobileBottomSurfaceId = "Nexus" | "Player";
type GeometryChange = "Occlusion" | "Layout";

export interface MobileViewport {
  registerTopSurface(id: MobileTopSurfaceId, frame: HTMLElement, chromeSurface: HTMLElement | null): () => void;
  registerBottomSurface(id: MobileBottomSurfaceId, frame: HTMLElement, chromeSurface: HTMLElement | null): () => void;
  /** The shell owns the row's bottom margin until release. */
  registerOutlineAccessory(input: OutlineAccessory): () => void;
  registerContentSurface(element: HTMLElement): () => void;
  /** Publish --nexus-seat on this row until release, even while the registered disc is hidden. */
  registerSeat: RefCallback<HTMLElement>;
  registerReaderScrollport(element: HTMLElement, geometryChanged: (reason: GeometryChange) => void): () => void;
  refreshGeometry(): void;
  /** The newest report wins; releasing it restores the one before. */
  reportMobileOverlayKeyboardInset(px: number): () => void;
  /** The element's own `--stage-bottom-clearance`: what covers its floor, projected into it. */
  registerStageAnchor(element: HTMLElement): () => void;
  /** Called after every pass, with current visible obstruction published. */
  subscribeContentBottomClearance(listener: () => void): () => void;
}

/** A CSS length expression (a `globals.css` token) in CSS pixels; 0 when it does not resolve. */
export function readMobileCssLength(cssLength: string): number {
  const probe = document.createElement("div");
  probe.style.cssText = `position:fixed;visibility:hidden;width:calc(${cssLength})`;
  document.body.append(probe);
  const px = Number.parseFloat(getComputedStyle(probe).width);
  probe.remove();
  return Number.isFinite(px) ? Math.max(0, px) : 0;
}

type Surface = { frame: HTMLElement; chromeSurface: HTMLElement | null };
type OutlineAccessory = { grid: HTMLElement; row: HTMLElement; mobile: boolean };
const READER_PROPERTIES = [
  "--reader-content-inset-top",
  "--reader-content-inset-bottom",
  "--reader-occlusion-top",
  "--reader-occlusion-bottom",
  "--reader-floor-bottom",
  "--reader-seat",
] as const;
type ReaderGeometry = Record<"width" | "height" | typeof READER_PROPERTIES[number], number>;

function writePx(style: CSSStyleDeclaration, property: string, px: number) {
  const value = `${px}px`;
  if (style.getPropertyValue(property) !== value) style.setProperty(property, value);
}

/** Stationary frames with nonzero area participate in geometry. */
function frameBox(frame: HTMLElement | undefined): DOMRect | null {
  const box = frame?.getBoundingClientRect();
  return box && box.width > 0 && box.height > 0 ? box : null;
}

/** hidden targets still obstruct during fade-out, until css visibility changes. */
function surfaceVisible(surface: Surface): boolean {
  const style = getComputedStyle(surface.chromeSurface ?? surface.frame);
  return style.display !== "none" && style.visibility === "visible";
}

/** conservative full-width envelopes, projected into the actual local canvas. */
function envelope(boxes: DOMRect[], port: DOMRect, edge: "Top" | "Bottom"): number {
  let extent = 0;
  for (const box of boxes) {
    if (box.right <= port.left || box.left >= port.right || box.bottom <= port.top || box.top >= port.bottom) continue;
    extent = Math.max(extent, edge === "Top" ? box.bottom - port.top : port.bottom - box.top);
  }
  return Math.ceil(Math.min(port.height, extent));
}

function createMobileViewport() {
  const surfaces = new Map<MobileTopSurfaceId | MobileBottomSurfaceId, Surface>();
  let outlineAccessory: OutlineAccessory | null = null;
  const contents = new Set<HTMLElement>();
  const seats = new Set<HTMLElement>();
  const stageAnchors = new Set<HTMLElement>();
  const readers = new Map<HTMLElement, {
    geometryChanged: (reason: GeometryChange) => void;
    geometry: ReaderGeometry | null;
  }>();
  const keyboard: { px: number }[] = [];
  let stageKeyboardPx = 0;
  const listeners = new Set<() => void>();
  let frame = 0;
  let observer: ResizeObserver | null = null; // created on first use: never on the server
  // padding written into a content surface must not read back as a resize.
  const observe = (element: HTMLElement) =>
    (observer ??= new ResizeObserver(schedule)).observe(element, { box: "border-box" });

  function measure() {
    const viewport = new DOMRect(0, 0, window.innerWidth, window.innerHeight);
    const safe = Math.ceil(readMobileCssLength("var(--viewport-safe-bottom)"));
    const keyboardPx = keyboard.at(-1)?.px ?? 0;
    const root = document.documentElement.style;
    const headerBox = frameBox(surfaces.get("Header")?.frame);
    writePx(root, "--mobile-header-height", headerBox?.height ?? 0);
    const controls = surfaces.get("Controls");
    if (controls) {
      const origin = controls.frame.offsetParent?.getBoundingClientRect().top ?? 0;
      writePx(controls.frame.style, "--mobile-controls-top", Math.max(0, (headerBox?.bottom ?? origin) - origin));
    }
    const playerBox = frameBox(surfaces.get("Player")?.frame);
    const nexusBase = Math.max(safe, envelope(playerBox ? [playerBox] : [], viewport, "Bottom"));
    let nexusOffset = nexusBase;
    if (outlineAccessory) {
      const { grid, row, mobile } = outlineAccessory;
      const usableEdge = viewport.bottom - Math.max(nexusBase, stageKeyboardPx);
      // The grid's floor already accounts for pane padding and the in-flow player.
      writePx(row.style, "margin-bottom", Math.max(0, grid.getBoundingClientRect().bottom - usableEdge));
      const rowBox = mobile ? frameBox(row) : null;
      if (rowBox) nexusOffset = Math.max(nexusBase, envelope([rowBox], viewport, "Bottom"));
    }
    writePx(root, "--mobile-nexus-bottom-offset", nexusOffset);
    writePx(root, "--mobile-overlay-keyboard-inset", keyboardPx);
    writePx(root, "--stage-keyboard-inset", stageKeyboardPx);

    // placement writes above precede these reads, including nexus and controls.
    const shownTop: DOMRect[] = [];
    const visibleTop: DOMRect[] = [];
    const shownBottom: DOMRect[] = [];
    const visibleBottom: DOMRect[] = [];
    let disc: DOMRect | null = null;
    for (const [id, surface] of surfaces) {
      const box = frameBox(surface.frame);
      if (!box) continue;
      if (id === "Nexus") disc = box;
      const top = id === "Header" || id === "Controls";
      (top ? shownTop : shownBottom).push(box);
      if (surfaceVisible(surface)) (top ? visibleTop : visibleBottom).push(box);
    }
    const platformBand = new DOMRect(0, viewport.height - Math.max(safe, keyboardPx), viewport.width, Math.max(safe, keyboardPx));
    shownBottom.push(platformBand);
    visibleBottom.push(platformBand);
    const floor = visibleBottom.filter(box => box !== disc && box.height > 0);
    const gap = disc ? Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nexus-gap")) : 0;
    const seatOf = (box: DOMRect) => disc ? Math.max(0, Math.ceil(box.right - disc.left + gap)) : 0;
    writePx(root, "--mobile-content-bottom-clearance", envelope(visibleBottom, viewport, "Bottom"));
    for (const element of contents) {
      const box = element.getBoundingClientRect();
      writePx(element.style, "--mobile-pane-content-offset", envelope(shownTop, box, "Top"));
      writePx(element.style, "--mobile-content-bottom-clearance", envelope(visibleBottom, box, "Bottom"));
      writePx(element.style, "--mobile-floor", envelope(floor, box, "Bottom"));
    }
    for (const element of seats) {
      writePx(element.style, "--nexus-seat", seatOf(element.getBoundingClientRect()));
    }
    // the shown envelope, so retreating chrome never moves a slip. the keyboard stays out of
    // platformBand: there it would change content clearance.
    const stageBottom = [...shownBottom, new DOMRect(0, viewport.height - stageKeyboardPx, viewport.width, stageKeyboardPx)];
    for (const element of stageAnchors) {
      writePx(element.style, "--stage-bottom-clearance", envelope(stageBottom, element.getBoundingClientRect(), "Bottom"));
    }

    const changed: { notify: (reason: GeometryChange) => void; reason: GeometryChange }[] = [];
    for (const [element, reader] of readers) {
      const port = frameBox(element);
      const body = element.closest('[data-reader-composition="true"] [data-body-mode="document"]');
      const before = reader.geometry;
      if (!body || !port) {
        for (const property of READER_PROPERTIES) element.style.removeProperty(property);
        reader.geometry = null;
        if (before) changed.push({ notify: reader.geometryChanged, reason: "Layout" });
        continue;
      }
      // the port fills to the pane's floor. its own trailing space can shift
      // the flexed height across a pixel boundary while the pane stays put.
      const box = new DOMRect(port.x, port.y, port.width, body.getBoundingClientRect().bottom - port.top);
      const next: ReaderGeometry = {
        width: box.width,
        height: box.height,
        "--reader-content-inset-top": envelope(shownTop, box, "Top"),
        "--reader-content-inset-bottom": envelope(shownBottom, box, "Bottom"),
        "--reader-occlusion-top": envelope(visibleTop, box, "Top"),
        "--reader-occlusion-bottom": envelope(visibleBottom, box, "Bottom"),
        "--reader-floor-bottom": envelope(floor, box, "Bottom"),
        "--reader-seat": seatOf(box),
      };
      for (const property of READER_PROPERTIES) writePx(element.style, property, next[property]);
      reader.geometry = next;
      const layout = !before || before.width !== next.width || before.height !== next.height
        || before["--reader-content-inset-top"] !== next["--reader-content-inset-top"]
        || before["--reader-content-inset-bottom"] !== next["--reader-content-inset-bottom"];
      if (layout || READER_PROPERTIES.some(property => before[property] !== next[property])) {
        changed.push({ notify: reader.geometryChanged, reason: layout ? "Layout" : "Occlusion" });
      }
    }
    for (const { notify, reason } of changed) notify(reason);
    for (const listener of listeners) listener();
  }

  function schedule() {
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      measure();
    });
  }

  function refreshGeometry() {
    cancelAnimationFrame(frame);
    frame = 0;
    measure();
  }

  function registerSurface(id: MobileTopSurfaceId | MobileBottomSurfaceId, element: HTMLElement, chromeSurface: HTMLElement | null) {
    const surface = { frame: element, chromeSurface };
    surfaces.set(id, surface);
    observe(element);
    const transition = (event: TransitionEvent) => {
      if (event.target === chromeSurface) schedule();
    };
    chromeSurface?.addEventListener("transitionend", transition);
    chromeSurface?.addEventListener("transitioncancel", transition);
    refreshGeometry();
    return () => {
      observer?.unobserve(element);
      chromeSurface?.removeEventListener("transitionend", transition);
      chromeSurface?.removeEventListener("transitioncancel", transition);
      if (surfaces.get(id) !== surface) return;
      surfaces.delete(id);
      if (id === "Controls") element.style.removeProperty("--mobile-controls-top");
      refreshGeometry();
    };
  }

  function detachOutlineAccessory() {
    if (!outlineAccessory) return;
    const { grid, row } = outlineAccessory;
    outlineAccessory = null;
    observer?.unobserve(grid);
    observer?.unobserve(row);
    row.style.removeProperty("margin-bottom");
  }

  return {
    registerTopSurface: registerSurface,
    registerBottomSurface: registerSurface,
    registerOutlineAccessory({ grid, row, mobile }: OutlineAccessory) {
      detachOutlineAccessory();
      const accessory = { grid, row, mobile };
      outlineAccessory = accessory;
      observe(grid);
      observe(row);
      refreshGeometry();
      return () => {
        if (outlineAccessory !== accessory) return;
        detachOutlineAccessory();
        refreshGeometry();
      };
    },
    refreshGeometry,
    registerContentSurface(element: HTMLElement) {
      contents.add(element);
      observe(element);
      refreshGeometry();
      return () => {
        contents.delete(element);
        observer?.unobserve(element);
        element.style.removeProperty("--mobile-pane-content-offset");
        element.style.removeProperty("--mobile-content-bottom-clearance");
        element.style.removeProperty("--mobile-floor");
        refreshGeometry();
      };
    },
    registerSeat(element: HTMLElement | null) {
      if (!element) return;
      seats.add(element);
      observe(element);
      refreshGeometry();
      return () => {
        seats.delete(element);
        observer?.unobserve(element);
        element.style.removeProperty("--nexus-seat");
        refreshGeometry();
      };
    },
    registerReaderScrollport(element: HTMLElement, geometryChanged: (reason: GeometryChange) => void) {
      readers.set(element, { geometryChanged, geometry: null });
      observe(element);
      refreshGeometry();
      return () => {
        readers.delete(element);
        observer?.unobserve(element);
        for (const property of READER_PROPERTIES) element.style.removeProperty(property);
        refreshGeometry();
      };
    },
    reportMobileOverlayKeyboardInset(px: number) {
      const report = { px: Math.ceil(px) };
      keyboard.push(report);
      refreshGeometry();
      return () => {
        const index = keyboard.indexOf(report);
        if (index === -1) return;
        keyboard.splice(index, 1);
        refreshGeometry();
      };
    },
    registerStageAnchor(element: HTMLElement) {
      stageAnchors.add(element);
      observe(element);
      refreshGeometry();
      return () => {
        stageAnchors.delete(element);
        observer?.unobserve(element);
      };
    },
    reportStageKeyboardInset(px: number) {
      stageKeyboardPx = Math.ceil(px);
      refreshGeometry();
    },
    subscribeContentBottomClearance(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    listen() {
      const visual = window.visualViewport;
      // env() can change without resizing the window, including with no player.
      const insets = document.createElement("div");
      insets.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;width:var(--viewport-safe-top);height:var(--viewport-safe-bottom)";
      document.body.append(insets);
      observe(insets);
      window.addEventListener("resize", schedule);
      visual?.addEventListener("resize", schedule);
      visual?.addEventListener("scroll", schedule);
      return () => {
        observer?.unobserve(insets);
        insets.remove();
        cancelAnimationFrame(frame);
        frame = 0;
        window.removeEventListener("resize", schedule);
        visual?.removeEventListener("resize", schedule);
        visual?.removeEventListener("scroll", schedule);
      };
    },
  };
}

const MobileViewportContext = createContext<MobileViewport | null>(null);
const TypingSuppressedContext = createContext<boolean | null>(null);

export function MobileViewportProvider({ children }: { children: ReactNode }) {
  const [viewport] = useState(createMobileViewport);
  const { keyboardBottomInsetPx } = useKeyboardInset();
  const suppressed = useTypingSuppression();
  useEffect(() => viewport.listen(), [viewport]);
  useLayoutEffect(() => viewport.reportStageKeyboardInset(keyboardBottomInsetPx), [viewport, keyboardBottomInsetPx]);
  return <MobileViewportContext value={viewport}>
    <TypingSuppressedContext value={suppressed}>{children}</TypingSuppressedContext>
  </MobileViewportContext>;
}

export function useMobileViewport(): MobileViewport {
  const viewport = useContext(MobileViewportContext);
  if (!viewport) throw new Error("useMobileViewport requires MobileViewportProvider");
  return viewport;
}

export function useTypingSuppressed(): boolean {
  const suppressed = useContext(TypingSuppressedContext);
  if (suppressed === null) throw new Error("useTypingSuppressed requires MobileViewportProvider");
  return suppressed;
}

/** While active, the newest report owns --mobile-overlay-keyboard-inset. */
export function useKeyboardReport(active: boolean): void {
  const { keyboardBottomInsetPx } = useKeyboardInset();
  const viewport = useMobileViewport();
  useLayoutEffect(() => {
    if (active) return viewport.reportMobileOverlayKeyboardInset(keyboardBottomInsetPx);
  }, [active, keyboardBottomInsetPx, viewport]);
}

/** The root keyboard and the press that leaves it both hold the bottom geometry. */
function useTypingSuppression(): boolean {
  const mobile = useIsMobileViewport();
  const nativeKeyboard = useNativeKeyboardVisibility();
  const [focused, setFocused] = useState(false);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const textEntryFocused = () => {
      const target = document.activeElement;
      return isTextEntryTarget(target) && target?.closest("[data-modal-backdrop='true']") === null;
    };
    const read = () => setFocused(textEntryFocused());
    const later = () => queueMicrotask(read);
    let pointer: number | null = null;
    let release = 0;
    const down = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0 || getBrowserViewportKind() !== "mobile" || readNativeKeyboardVisibility() === false || !textEntryFocused()) return;
      cancelAnimationFrame(release);
      pointer = event.pointerId;
      setHeld(true);
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      pointer = null;
      release = requestAnimationFrame(() => setHeld(false));
    };
    const lifetime = new AbortController();
    const { signal } = lifetime;
    const capture = { signal, capture: true };
    read();
    document.addEventListener("focusin", read, { signal });
    document.addEventListener("focusout", later, { signal });
    document.addEventListener("pointerdown", down, capture);
    document.addEventListener("pointerup", up, capture);
    document.addEventListener("pointercancel", up, capture);
    window.addEventListener("blur", () => {
      cancelAnimationFrame(release);
      pointer = null;
      setHeld(false);
    }, { signal });
    return () => {
      lifetime.abort();
      cancelAnimationFrame(release);
    };
  }, []);
  return mobile && (held || (focused && nativeKeyboard !== false));
}

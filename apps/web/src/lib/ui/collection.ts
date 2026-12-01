"use client";

// Collection geometry stays within its owned body. When fixed controls cannot
// leave one row, the body scrolls instead of nesting two scrolling regions.
// Resizing keeps the owned focused item visible without moving focus.
import {writeScrollPosition} from "@/lib/collections/scrollMotion";
import { useLayoutEffect, useState, type RefObject } from "react";

export function revealCollectionItem(viewport: HTMLElement, item: HTMLElement, band?: {top: number; bottom: number}): void {
  const body = viewport.closest<HTMLElement>('[data-collection-constrained="true"]');
  const scrollport = body ?? viewport;
  if (!scrollport.contains(item)) return;
  const box = scrollport.getBoundingClientRect();
  const row = item.getBoundingClientRect();
  const top = band?.top ?? box.top + scrollport.clientTop;
  const bottom = band?.bottom ?? top + scrollport.clientHeight;
  if (row.top < top) writeScrollPosition(scrollport, Math.floor(scrollport.scrollTop + row.top - top));
  else if (row.bottom > bottom) writeScrollPosition(scrollport, Math.ceil(scrollport.scrollTop + Math.min(row.bottom - bottom, row.top - top)));
}

/** True when the whole body owns scrolling; otherwise the inner collection owns it. */
export function useCollectionLayout(ref: RefObject<HTMLElement | null>, active: boolean): boolean {
  const [constrained, setConstrained] = useState(false);
  useLayoutEffect(() => {
    const body = ref.current;
    if (!active || !body) return;
    body.dataset.collectionBody = "";
    let viewport: HTMLElement | null = null;
    const measure = () => {
      const next = body.querySelector<HTMLElement>("[data-collection-viewport]");
      if (next !== viewport) {
        if (viewport) {
          resize.unobserve(viewport);
          viewport.style.removeProperty("--collection-available-height");
        }
        viewport = next;
        if (viewport) resize.observe(viewport);
      }
      if (!viewport) {
        delete body.dataset.collectionConstrained;
        setConstrained(false);
        return;
      }
      const bodyScroll = { top: body.scrollTop, left: body.scrollLeft };
      const listScroll = { top: viewport.scrollTop, left: viewport.scrollLeft };
      viewport.style.removeProperty("--collection-available-height");
      delete body.dataset.collectionConstrained;
      const css = getComputedStyle(viewport);
      const row = Number.parseFloat(css.getPropertyValue("--collection-row-height"));
      const padding = Number.parseFloat(css.paddingTop) + Number.parseFloat(css.paddingBottom);
      const fixed = body.scrollHeight - viewport.offsetHeight;
      const available = Math.max(0, body.clientHeight - fixed);
      viewport.style.setProperty("--collection-available-height", `${available}px`);
      const wholeBody = available < row + padding;
      body.dataset.collectionConstrained = String(wholeBody);
      setConstrained(wholeBody);
      writeScrollPosition(body, bodyScroll.top);
      body.scrollLeft = bodyScroll.left;
      writeScrollPosition(viewport, listScroll.top);
      viewport.scrollLeft = listScroll.left;
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && viewport.contains(focused)) revealCollectionItem(viewport, focused);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(body);
    const content = new MutationObserver(measure);
    content.observe(body, { childList: true, characterData: true, subtree: true });
    measure();
    return () => {
      resize.disconnect();
      content.disconnect();
      viewport?.style.removeProperty("--collection-available-height");
      delete body.dataset.collectionBody;
      delete body.dataset.collectionConstrained;
    };
  }, [ref, active]);
  return active && constrained;
}

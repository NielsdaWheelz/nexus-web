import type { ReaderDestination } from "../location";

/** A publication-bound link to another unit, or a same-unit authored anchor. */
export function readerLinkTarget(link: HTMLAnchorElement): Extract<ReaderDestination["target"], { kind: "point" | "anchor" }> | null {
  const { nexusFragmentId: unit, nexusAnchorId: id } = link.dataset;
  if (unit) {
    return id
      ? { kind: "anchor", unit, id }
      : { kind: "point", point: { kind: "text", unit, offset: 0 } };
  }
  const href = link.getAttribute("href") ?? "";
  const owner = link.closest<HTMLElement>("[data-reader-unit]")?.dataset.readerUnit;
  if (href.length <= 1 || !href.startsWith("#") || !owner) return null;
  try { return { kind: "anchor", unit: owner, id: decodeURIComponent(href.slice(1)) }; }
  catch { return null; }
}

export interface ReaderLinkBinding {
  readonly destination: ReaderDestination | null;
  readonly href: string | null;
}

/** Own the native link attributes for the lifetime of a rendered reader binding. */
export function bindReaderLinks(
  root: HTMLElement,
  bindings: WeakMap<HTMLAnchorElement, ReaderLinkBinding>,
  resolve: (link: HTMLAnchorElement) => ReaderLinkBinding | null,
  canActivate: boolean,
): () => void {
  const attrs = ["href", "data-workspace-rich-target", "role", "tabindex"];
  const original = new Map<HTMLAnchorElement, (string | null)[]>();
  for (const link of root.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    const binding = resolve(link);
    if (!binding) continue;
    original.set(link, attrs.map(attr => link.getAttribute(attr)));
    bindings.set(link, binding);
    link.setAttribute("data-workspace-rich-target", "true");
    if (binding.href) link.setAttribute("href", binding.href);
    else if (canActivate) {
      link.removeAttribute("href");
      link.setAttribute("role", "link");
      link.setAttribute("tabindex", "0");
    }
  }
  return () => {
    for (const [link, values] of original) {
      values.forEach((value, i) => value === null ? link.removeAttribute(attrs[i]) : link.setAttribute(attrs[i], value));
      bindings.delete(link);
    }
  };
}

/** A pane's chrome draws its foot hairline once the pane's body has scrolled. Whichever element
 * scrolls the body reports here; the shell's `data-scrolled` is the whole contract, read by css. */

/** The port that wrote each shell's attribute last: a released port clears only its own word. */
const writers = new WeakMap<HTMLElement, HTMLElement>();

export function publishPaneScroll(port: HTMLElement): () => void {
  const shell = port.closest<HTMLElement>("[data-pane-shell]");
  if (shell === null) throw new Error("a pane scroll port requires its pane shell");
  const write = () => {
    writers.set(shell, port);
    shell.toggleAttribute("data-scrolled", port.scrollTop > 0);
  };
  write();
  port.addEventListener("scroll", write, { passive: true });
  return () => {
    port.removeEventListener("scroll", write);
    if (writers.get(shell) === port) { writers.delete(shell); shell.removeAttribute("data-scrolled"); }
  };
}

/** A state page owns its port directly through a React callback ref. */
export function paneScrollRef(port: HTMLElement | null) {
  if (port !== null) return publishPaneScroll(port);
}

const paneDock = (port: HTMLElement): HTMLElement | null => port.querySelector(":scope > [data-pane-dock]");

/** The pane's visible reading band in viewport coordinates, accounting for chrome and dock. */
export function paneVisibleBand(port: HTMLElement): { top: number; bottom: number } {
  const bounds = port.getBoundingClientRect();
  const top = bounds.top + parseFloat(getComputedStyle(port).paddingTop);
  const dockTop = paneDock(port)?.getBoundingClientRect().top ?? bounds.bottom;
  return { top, bottom: Math.max(top, Math.min(bounds.bottom, dockTop)) };
}

/** Both the available space and the obstruction can resize independently. */
export function observePaneVisibleBand(port: HTMLElement, onResize: () => void): () => void {
  const observer = new ResizeObserver(onResize);
  observer.observe(port);
  const dock = paneDock(port);
  if (dock) observer.observe(dock);
  return () => observer.disconnect();
}

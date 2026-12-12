import type { WorkspaceStore } from "./store";

/** Only a new durable workspace restarts the debounce. Leaving flushes the current one. */
export function watchWorkspaceSaves(store: WorkspaceStore, initiallyDirty: boolean, save: (pressed: boolean) => void, depart?: () => void) {
  let state = store.value().state;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = (pressed = false) => { clearTimeout(timer); save(pressed); };
  const leaving = () => flush();
  const pagehide = ({ persisted }: PageTransitionEvent) => { if (!persisted) depart?.(); leaving(); };
  const schedule = () => { clearTimeout(timer); timer = setTimeout(leaving, 200); };
  const unsubscribe = store.subscribe(() => {
    const next = store.value().state;
    if (next === state) return;
    state = next;
    schedule();
  });
  if (initiallyDirty) schedule();
  const hidden = () => { if (document.visibilityState === "hidden") leaving(); };
  window.addEventListener("pagehide", pagehide);
  document.addEventListener("visibilitychange", hidden);
  return { flush, close() {
    clearTimeout(timer);
    unsubscribe();
    window.removeEventListener("pagehide", pagehide);
    document.removeEventListener("visibilitychange", hidden);
  } };
}

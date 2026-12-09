import { observeShellWaiting } from "@/lib/native/admission";

const listeners = new Set<() => void>();
let ready = false;
let started = false;
const repairEvent = "nexus:offline-shell-repair";

export const shellReady = () => ready;
export function subscribeShellReady(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function publish(value: boolean) {
  if (value === ready) return;
  ready = value;
  for (const listener of listeners) listener();
}

export function repairOfflineShell(): void {
  startOfflineShell();
  window.dispatchEvent(new Event(repairEvent));
}

/** Start once the browser has presented useful content. Only a complete cache owned
 * by the activated controller of this exact document can serve its next offline launch. */
export function startOfflineShell(): void {
  if (started || !("serviceWorker" in navigator) || "nexusAuthored" in window) return;
  const revision = document.querySelector<HTMLMetaElement>('meta[name="nexus-offline-package"]')?.content;
  if (!revision) return;
  started = true;
  const container = navigator.serviceWorker;
  let activeCheck = 0;
  function check() {
    const ticket = ++activeCheck;
    const worker = container.controller;
    if (!worker || worker.state !== "activated") {
      publish(false);
      worker?.addEventListener("statechange", check, { once: true });
      return;
    }
    const reply = new MessageChannel();
    const finish = (complete: boolean) => {
      clearTimeout(timeout);
      reply.port1.close();
      if (ticket === activeCheck && container.controller === worker) publish(complete);
    };
    const timeout = setTimeout(() => finish(false), 30_000);
    reply.port1.onmessage = event => finish(event.data?.revision === revision && event.data.ready === true);
    try { worker.postMessage({ op: "ready", revision }, [reply.port2]); }
    catch { finish(false); }
  }
  let observed: ServiceWorkerRegistration | null = null;
  function register() {
    void container.register("/workspace-sw.js", { scope: "/", updateViaCache: "none" }).then(registration => {
      if (observed === registration) return;
      observed = registration;
      const changed = () => observeShellWaiting(registration.waiting?.state === "installed");
      const installing = () => {
        registration.installing?.addEventListener("statechange", changed);
        changed();
      };
      registration.addEventListener("updatefound", installing);
      installing();
    }).catch(() => { /* Offline and interrupted installs retry on reconnect. */ });
  }
  container.addEventListener("controllerchange", () => { publish(false); check(); });
  window.addEventListener("pageshow", check);
  window.addEventListener(repairEvent, check);
  window.addEventListener("online", register);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
  check();
  register();
}

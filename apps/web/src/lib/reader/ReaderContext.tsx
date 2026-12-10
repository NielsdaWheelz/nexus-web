"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useOutcome } from "@/components/feedback/Feedback";
import { isApiError, isSameSystemApiDefect } from "@/lib/api/client";
import { useAuthoredAccountId, useOptionalAuthoredStore } from "@/lib/authored/provider";
import { remoteReady, subscribeAdmission } from "@/lib/native/admission";
import { usePins } from "@/lib/offline/PinProvider";
import { drainCursors, observePinCursors } from "./deviceProgress";

export function ReaderProvider({children}: {children: ReactNode}) {
  const local = useOptionalAuthoredStore();
  const accountId = useAuthoredAccountId();
  const pins = usePins();
  const currentPins = useRef(pins);
  currentPins.current = pins;
  useEffect(() => {
    if (!local || !pins.rows?.length) return;
    const store = local;
    const controller = new AbortController();
    let running = false;
    async function observe() {
      if (running || controller.signal.aborted || !remoteReady()) return;
      running=true;
      try {await observePinCursors(store,currentPins.current,controller.signal);}
      catch(error) {if (!controller.signal.aborted && !isApiError(error)) console.warn("could not observe downloaded positions",error);}
      finally {running=false;}
    }
    void observe();
    const unsubscribe = subscribeAdmission(() => void observe());
    return () => {controller.abort(); unsubscribe();};
  },[local,pins.rows]);
  const {fail} = useOutcome();
  useEffect(() => {
    if (!local) return;
    const store = local;
    const abort = new AbortController();
    // Keep the cursor protocol shared with tabs that are still on the previous bundle.
    const updates = new BroadcastChannel("nexus-reader-profile-" + accountId);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let sending = false, requested = false;
    function schedule(ms = 250) {
      if (abort.signal.aborted || !remoteReady()) return;
      requested = true;
      if (!sending) {
        clearTimeout(timer);
        timer = setTimeout(() => void sync(), ms);
      }
    }
    async function sync() {
      if (abort.signal.aborted || !remoteReady() || sending) return;
      sending = true;
      requested = false;
      let retry = false;
      try {
        await navigator.locks.request("nexus-profile-sync-" + accountId, {signal: abort.signal},
          () => drainCursors(store, abort.signal));
      } catch (error) {
        if (!abort.signal.aborted) {
          if (!isApiError(error) || isSameSystemApiDefect(error)) fail(error, "couldn’t sync reader positions.");
          retry = true;
        }
      } finally {
        sending = false;
        if (requested || retry) schedule(retry ? 5000 : 0);
      }
    }
    const resume = () => schedule(0);
    const cursorWake = () => schedule();
    const broadcastPosition = (event: Event) => updates.postMessage({position: (event as CustomEvent<string>).detail});
    updates.onmessage = ({data}) => {
      if (typeof data?.position === "string") window.dispatchEvent(new CustomEvent("nexus:reader-position-synced", {detail: data.position}));
    };
    window.addEventListener("nexus:reader-position-stored", broadcastPosition);
    window.addEventListener("nexus:reader-cursor", cursorWake);
    window.addEventListener("focus", resume);
    const release = subscribeAdmission(resume);
    resume();
    return () => {
      abort.abort();
      clearTimeout(timer);
      updates.close();
      window.removeEventListener("nexus:reader-position-stored", broadcastPosition);
      window.removeEventListener("nexus:reader-cursor", cursorWake);
      window.removeEventListener("focus", resume);
      release();
    };
  }, [accountId, fail, local]);
  return children;
}

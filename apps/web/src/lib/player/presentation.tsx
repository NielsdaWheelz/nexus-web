"use client";

/**
 * The tab's bar choice and the phone's sheet, independent of playback.
 * Only explicit choices write the tab's optional session preference. Rail-open
 * focus waits for the visible region's commit; later commands retire that request.
 */
import {
  createContext,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";
import { getInteractionOwner } from "@/lib/ui/overlay";
import { useIsMobileViewport } from "@/lib/ui/useIsMobileViewport";

type SheetTarget = "Player" | "Queue";

interface PlayerPresentation {
  visible: boolean;
  sheet: SheetTarget | null;
  show(options: { focus: boolean }): void;
  /** An animated exit returns its snapshot-update completion so a drag can hold its final offset. */
  hide(): Promise<void> | undefined;
  openSheet(target: SheetTarget): void;
  closeSheet(): void;
  regionId: string;
  railRef: RefObject<HTMLButtonElement | null>;
  regionRef: RefObject<HTMLElement | null>;
}

const PlayerPresentationContext = createContext<PlayerPresentation | null>(null);

export function PlayerPresentationProvider({ accountId, children }: { accountId: string; children: ReactNode }) {
  const [visible, setVisible] = useState(false);
  const isMobile = useIsMobileViewport();
  const [target, setTarget] = useState<SheetTarget | null>(null);
  const sheet = isMobile ? target : null;
  const openSheet = useCallback((next: SheetTarget) => { if (isMobile) setTarget(next); }, [isMobile]);
  const closeSheet = useCallback(() => setTarget(null), []);
  useLayoutEffect(closeSheet, [accountId, isMobile, closeSheet]);
  const regionId = useId();
  const railRef = useRef<HTMLButtonElement>(null);
  const regionRef = useRef<HTMLElement>(null);
  const pendingChoice = useRef<(() => void) | null>(null);
  const focusRequested = useRef(false);
  const storageKey = `nexus:player:${accountId}`;

  useLayoutEffect(() => {
    let shown = true;
    try { shown = window.sessionStorage.getItem(storageKey) !== "hidden"; }
    catch { /* Visibility remains usable when optional browser storage is denied. */ }
    setVisible(shown);
    return () => { pendingChoice.current = null; focusRequested.current = false; };
  }, [storageKey]);

  const chooseVisibility = useCallback((shown: boolean) => {
    const commit = () => {
      if (pendingChoice.current !== commit) return;
      pendingChoice.current = null;
      setVisible(shown);
    };
    pendingChoice.current = commit;
    try { window.sessionStorage.setItem(storageKey, shown ? "shown" : "hidden"); }
    catch { /* This tab keeps its in-memory choice when storage is denied. */ }
    const canAnimate = isMobile && sheet === null && shown !== visible && typeof document.startViewTransition === "function"
      && !matchMedia("(prefers-reduced-motion: reduce)").matches
      && (!shown || CSS.supports("selector(:active-view-transition-type(player-return))"));
    if (canAnimate) {
      const update = () => flushSync(commit);
      const transition = shown
        ? document.startViewTransition({ update, types: ["player-return"] })
        : document.startViewTransition(update);
      void Promise.allSettled([transition.ready, transition.finished, transition.updateCallbackDone]);
      return transition.updateCallbackDone;
    }
    commit();
  }, [isMobile, sheet, storageKey, visible]);

  const show = useCallback(({ focus }: { focus: boolean }) => {
    focusRequested.current = focus;
    chooseVisibility(true);
  }, [chooseVisibility]);

  const hide = useCallback(() => {
    focusRequested.current = false;
    const region = regionRef.current;
    if (region !== null) {
      const active = document.activeElement;
      const layer = getInteractionOwner();
      const opener = layer?.opener;
      const openerElement = opener instanceof HTMLElement ? opener : opener?.element ?? null;
      const portalFocused = openerElement !== null && region.contains(openerElement)
        && layer?.options.current.inside?.().some(element => element?.contains(active));
      if (region.contains(active) || portalFocused) railRef.current?.focus({ preventScroll: true });
    }
    return chooseVisibility(false);
  }, [chooseVisibility]);

  useLayoutEffect(() => {
    if (!visible || !focusRequested.current) return;
    focusRequested.current = false;
    regionRef.current?.focus({ preventScroll: true });
  }, [visible]);

  const value = useMemo(() => ({ visible, sheet, show, hide, openSheet, closeSheet, regionId, railRef, regionRef }),
    [visible, sheet, show, hide, openSheet, closeSheet, regionId]);
  return <PlayerPresentationContext value={value}>{children}</PlayerPresentationContext>;
}

export function usePlayerPresentation(): PlayerPresentation {
  const value = useContext(PlayerPresentationContext);
  if (value === null) throw new Error("usePlayerPresentation requires PlayerPresentationProvider");
  return value;
}

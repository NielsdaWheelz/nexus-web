"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useAuthoredAvailability, useAuthoredSaveEvidence } from "@/lib/authored/provider";
import { shellReady, subscribeShellReady } from "@/lib/authored/shell";
import { installedApp } from "@/lib/native/admission";
import { useRemoteAdmission } from "@/lib/native/admissionHooks";
import { useChangeStamp } from "@/lib/api/changes";
import { browserPinOwner, type BrowserPinOwner } from "./browserPins";
import { localContentAvailable, localCall, localMutation, useLocalContent } from "./localContent";
import { pinRoute, type EditionLease, type PinKey, type PinManifest, type PinRef, type PinRow } from "./pins";

const BrowserPins = createContext<BrowserPinOwner | null | undefined>(null);
const EMPTY = { rows: null, retired: new Set<string>(), available: false, storageError: false };
const empty = () => EMPTY;
const noSubscription = () => () => {};

export function PinProvider({ accountId, browserLifetime, children }: {
  readonly accountId: string;
  readonly browserLifetime?: string;
  readonly children: ReactNode;
}) {
  const stamp = useChangeStamp("Metadata", "Entries", "Notes", "Chats", "NoteBodies");
  const replica = useAuthoredAvailability().kind;
  const protectedStore = useAuthoredSaveEvidence().protected;
  const packageReady = useSyncExternalStore(subscribeShellReady, shellReady, () => false);
  const openBrowser = browserLifetime !== undefined && replica === "ready";
  const [mounted, setOwner] = useState<BrowserPinOwner | null>(null);
  useEffect(() => {
    if (!openBrowser) { setOwner(null); return; }
    const next = browserPinOwner(accountId, browserLifetime);
    const stop = next.start();
    setOwner(next);
    return stop;
  }, [accountId, browserLifetime, openBrowser]);
  const owner = openBrowser && mounted?.accountId === accountId && mounted.lifetime === browserLifetime ? mounted : null;
  useEffect(() => { owner?.setAvailable(packageReady && protectedStore); }, [owner, packageReady, protectedStore]);
  useEffect(() => {
    if (owner) owner.refresh();
    else if (localContentAvailable) void localCall("check_pins").catch(() => undefined);
  }, [owner, stamp]);
  useEffect(() => {
    if (!localContentAvailable) return;
    const check = () => {
      if (document.visibilityState === "visible") void localCall("check_pins").catch(() => undefined);
    };
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);
    const hour = setInterval(check, 60 * 60_000);
    return () => {
      clearInterval(hour);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, []);
  const checkingLocal = browserLifetime !== undefined && (replica === "opening" || openBrowser && !owner);
  return <BrowserPins value={checkingLocal ? undefined : owner}>{children}</BrowserPins>;
}

async function nativeLease(row: PinRow): Promise<EditionLease> {
  const id = crypto.randomUUID();
  if (!row.edition) throw new Error("edition is unavailable");
  const path = pinRoute(id, row.edition);
  const release = () => { void localCall("release", { lease_id: id }).catch(() => undefined); };
  await localCall("lease", { ref: row.ref, selection: row.selection, edition: row.edition, lease_id: id });
  try {
    const response = await fetch(`${path}/manifest`, { cache: "no-store" });
    if (!response.ok) throw new Error("edition is unavailable");
    const { data: manifest }: { data: PinManifest } = await response.json();
    if (manifest.ref !== row.ref || manifest.selection !== row.selection || manifest.edition !== row.edition)
      throw new Error("edition does not match the request");
    return { id, manifest, memberUrl: key => `${path}/members/${encodeURIComponent(key)}`, release };
  } catch (error) {
    release();
    throw error;
  }
}

function mutateNative(op: "pin" | "unpin" | "retry_pin", key: PinKey, title: string, intent: string | null) {
  return localMutation(op, op === "pin" ? { ...key, title } : { ...key, intent_id: intent });
}

export function usePins() {
  const browser = useContext(BrowserPins);
  const snapshot = useSyncExternalStore(browser?.subscribe ?? noSubscription, browser?.get ?? empty, empty);
  const native = useLocalContent();
  const nativeIndex = native.index;
  return useMemo(() => ({
    rows: localContentAvailable ? nativeIndex?.pins ?? null : snapshot.rows,
    available: localContentAvailable || snapshot.available,
    error: localContentAvailable ? native.error !== null : snapshot.storageError,
    retired: localContentAvailable ? native.retiredLeases ?? EMPTY.retired : snapshot.retired,
    loading: localContentAvailable ? nativeIndex === null && native.error === null : !installedApp && (browser === undefined || !!browser && snapshot.rows === null && !snapshot.storageError),
    lease: localContentAvailable ? nativeLease : browser?.lease,
    mutate: localContentAvailable ? mutateNative : browser?.mutate,
  }), [browser, nativeIndex, native.error, native.retiredLeases, snapshot]);

}

type SourceChoice =
  | { readonly kind: "loading" | "remote" | "unavailable" }
  | { readonly kind: "saved"; readonly lease: EditionLease };

export function usePinnedEdition(ref: PinRef, visit: string, publication: string | null): SourceChoice {
  const pins = usePins();
  const admission = useRemoteAdmission();
  const request = useMemo(() => ({ ref, visit, publication }), [ref, visit, publication]);
  const current = useRef(pins);
  current.current = pins;
  const ready = !pins.loading;
  const [opened, setOpened] = useState<{ request: typeof request; choice: SourceChoice } | null>(null);
  useEffect(() => {
    if (!ready) return;
    const { rows, lease } = current.current;
    const row = rows?.find(candidate => candidate.ref === request.ref && candidate.manifest_id !== null);
    if (!row || !lease || row.error === "unverified_access") {
      setOpened({ request, choice: { kind: row || current.current.error ? "unavailable" : "remote" } });
      return;
    }
    let live = true;
    let held: EditionLease | null = null;
    void lease(row).then(value => {
      if (!live) { value.release(); return; }
      if (request.publication !== null && value.manifest.publication_identity !== request.publication) {
        value.release();
        setOpened({ request, choice: { kind: "unavailable" } });
        return;
      }
      held = value;
      setOpened({ request, choice: { kind: "saved", lease: value } });
    }, () => {
      if (live) setOpened({ request, choice: { kind: "unavailable" } });
    });
    return () => { live = false; held?.release(); };
  }, [ready, request]);
  const choice = opened?.request === request ? opened.choice : null;
  if (choice?.kind === "unavailable" || choice?.kind === "saved" && pins.retired.has(choice.lease.id)) {
    if (admission !== "Ready") return { kind: "unavailable" };
    // Once admitted, the ordinary reader owns this visit through later session checks.
    const remote = { kind: "remote" } as const;
    setOpened({ request, choice: remote });
    return remote;
  }
  return choice ?? { kind: "loading" };
}

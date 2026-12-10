"use client";
import * as Icon from "@/lib/ui/icons";

import { useCatalogState } from "@/lib/catalog/provider";
import { heldReadingPositions } from "@/lib/reader/deviceProgress";
import { UNKNOWN_OUTCOME_REASON } from "@/lib/api/failure";
import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ButtonHTMLAttributes, type ReactElement, type ReactNode } from "react";
import { Hold, useOutcome } from "@/components/feedback/Feedback";
import { useTransportVerbs } from "@/components/feedback/stage";
import type { CommandVerb } from "@/components/feedback/stage";
import { useThingMenu } from "@/components/menus/useThingMenu";
import { isApiError } from "@/lib/api/client";
import { conditionLine, MARK, useCondition, type Mark } from "@/lib/account/condition";
import { installedApp, publishAdmission, subscribeAdmission, updateRemedy } from "@/lib/native/admission";
import { readDeviceStartup, sessionSignOut } from "@/lib/native/client";
import { useAuthenticatedAccount } from "@/lib/account/authenticatedAccount";
import { useOptionalAuthoredStore, useAuthoredSignIn, useAuthoredStatus, useAuthoredSyncDetail, useAuthoredSaveEvidence, useCommitFailed } from "@/lib/authored/provider";
import { prepareAuthoredSignOut } from "@/lib/authored/signOut";
import { STATUS_COPY } from "@/lib/authored/status";
import { importAttentionDescription } from "@/lib/imports/copy";
import { useImports } from "@/lib/imports/ImportsProvider";
import type { HereRow } from "@/lib/menus/subject";
import { placeMenu } from "@/lib/menus/verbs";
import { useGuardedSignOut } from "@/lib/unsavedWork";
import type { DestinationId } from "@/lib/navigation/destinations";
import { unbindNativePlayer } from "@/lib/player/nativeEngine";
import { localContentAvailable } from "@/lib/offline/localContent";
import { useIsMobileViewport } from "@/lib/ui/useIsMobileViewport";
import { useWorkGuard } from "@/lib/unsavedWork";
import type { WorkspaceTarget, WorkspaceTargetDisposition } from "@/lib/workspace/targetActivation";
import { NAV_IMPORTS, NAV_SETTINGS, NAV_STATS } from "./navModel";
import accountStyles from "./AccountMenu.module.css";

const SignOutContext = createContext<{ request: () => void; busy: boolean } | null>(null);

export function useSignOut(): { request(): void; busy: boolean } {
  const signOut = useContext(SignOutContext);
  // justify-defect: the authenticated shell mounts the one sign-out owner above every caller.
  if (signOut === null) throw new Error("useSignOut must be used within a SignOutProvider");
  return signOut;
}

/** The person declined discarding device-only writing; nothing was retired. */
class SignOutDeclined extends Error {}
const NOT_SIGNED_OUT = { fact: "couldn’t sign out.", reason: "you’re still signed in." };
const UNKNOWN = { fact: "not sure that saved.", reason: UNKNOWN_OUTCOME_REASON };

/** One guarded exit. Authored writing drains or is deliberately discarded and its
 * account retired before the session ends; declining leaves everything intact. A sign-out
 * that did not end the session says so; one whose end is unknown holds until a retry settles. */
export function SignOutProvider({ children, browserLifetime }: { children: ReactNode; browserLifetime?: string }) {
  const { accountId } = useAuthenticatedAccount();
  const guardedSignOut = useGuardedSignOut();
  const { say } = useOutcome();
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const [unknown, setUnknown] = useState<{ attempt: number } | null>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  const refreshDevice = () => window.dispatchEvent(new Event("nexus:device-settings-refreshed"));
  const retry: CommandVerb = { label: "retry", commandKey: "RetrySignOut", busy, run: () => void request() };
  async function request() {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    let nativeStarted = false;
    try {
      await guardedSignOut(async confirm => {
        if (!live.current) throw new Error("sign-out account is no longer active");
        await unbindNativePlayer();
        if (!live.current) throw new Error("sign-out account is no longer active");
        if (!await prepareAuthoredSignOut(accountId, confirm, browserLifetime)) throw new SignOutDeclined();
        if (installedApp) {
          nativeStarted = true;
          // prepareAuthoredSignOut has drained or obtained the discard this carries.
          await sessionSignOut(true);
          if (live.current) publishAdmission("SignInRequired");
          return;
        }
        // BrowserWorkspace owns purge and session clearing beyond this unmount.
      }, () => {
        if (installedApp && live.current) refreshDevice();
      });
      if (live.current) setUnknown(null);
    } catch (error) {
      if (error instanceof SignOutDeclined) return;
      reportError(error);
      // Ended: the session is over, and the device's startup owns any unfinished cleanup.
      let ended: boolean | "Unknown" = false;
      if (nativeStarted) {
        if (isApiError(error) && error.code === "E_LOCAL_CLEANUP") ended = true;
        else try {
          const startup = await readDeviceStartup();
          ended = startup?.binding?.account.account_id !== accountId;
        } catch (inspection) {
          if (isApiError(inspection) && inspection.code === "E_LOCAL_CLEANUP") ended = true;
          else { reportError(inspection); ended = "Unknown"; }
        }
      }
      if (!live.current) return;
      if (ended === "Unknown") { setUnknown(current => ({ attempt: current === null ? 0 : current.attempt + 1 })); return; }
      setUnknown(null);
      if (ended) { publishAdmission("SignInRequired"); refreshDevice(); }
      else say(NOT_SIGNED_OUT, [retry]);
    } finally {
      working.current = false;
      if (live.current) setBusy(false);
    }
  }
  return (
    <SignOutContext value={{ request: () => void request(), busy }}>
      {children}
      {unknown === null ? null : <Hold id="sign-out" attempt={unknown.attempt} line={UNKNOWN} verbs={[retry]} />}
    </SignOutContext>
  );
}

type AccountDestination = Extract<HereRow, { kind: "Destination" }>;

/** Account navigation and one live status line, shared by the rail and phone Nexus. */
export default function AccountMenu(props: {
  activeId: DestinationId | null;
  renderTrigger: (trigger: ButtonHTMLAttributes<HTMLButtonElement>, accountMark: ReactElement) => ReactNode;
  onNavigate: (target: WorkspaceTarget, disposition: WorkspaceTargetDisposition) => void;
}) {
  const updateVerb = useTransportVerbs()("Update")?.[0] ?? null;
  const { signIn, busy: signingIn } = useAuthoredSignIn();
  const signOut = useSignOut();
  const guard = useWorkGuard();
  const { summary } = useImports();
  const local = useOptionalAuthoredStore();
  const [positions,setPositions] = useState<Awaited<ReturnType<typeof heldReadingPositions>>>([]);
  const heldPositions=positions.length>0;
  const {data:catalog}=useCatalogState();
  useEffect(() => {
    if (!local) return;
    let current=true;
    const refresh = () => void heldReadingPositions(local).then(rows=>{
      if (current) setPositions(rows);
    },()=>{});
    refresh();
    window.addEventListener("focus",refresh);
    window.addEventListener("nexus:reader-position-synced",refresh);
    return () => {current=false;window.removeEventListener("focus",refresh);window.removeEventListener("nexus:reader-position-synced",refresh);};
  },[local]);
  const status = useAuthoredStatus();
  const detail = useAuthoredSyncDetail();
  const condition = useCondition();
  const commitFailed = useCommitFailed();
  const mobile = useIsMobileViewport();
  // `Update`'s line and verb read the remedy; a change of remedy re-renders them.
  useSyncExternalStore(subscribeAdmission, updateRemedy, updateRemedy);
  const descriptionId = useId();
  const count = summary.status === "ready" ? summary.data.needs_attention_count : null;
  const attention = count !== null && count > 0 ? importAttentionDescription(count) : null;
  const mark = mobile ? null : condition !== null && MARK[condition] === "Solid" || attention !== null || heldPositions ? "Solid" : condition !== null ? "Hollow" : null;
  // The dot keeps its last shape through its fade out, so a healing mark never reads as another.
  const [shape, setShape] = useState<Mark>("Solid");
  if (mark !== null && mark !== shape) setShape(mark);
  const evidence = useAuthoredSaveEvidence();
  const receipt = !evidence.pending ? null : evidence.protected ? "saved on this device · waiting to sync"
    : status === "offline" ? "waiting for nexus to confirm your changes. keep this tab open and reconnect."
    : "waiting for nexus to confirm your changes";
  const statusCopy = condition === null ? { fact: STATUS_COPY[status] } : conditionLine(condition, commitFailed);
  const line = [receipt, condition === null && receipt !== null ? null : statusCopy.fact, statusCopy.reason,
    status === "syncing" && condition === null ? detail : null].filter(Boolean).join(" ");
  const published = useRef<{ text: string; changed: (() => void) | null }>({ text: line, changed: null });
  useLayoutEffect(() => {
    published.current.text = line;
    published.current.changed?.();
  }, [line]);

  const { more } = useThingMenu(() => {
    const rows: HereRow[] = [];
    const destination = (verb: AccountDestination["verb"],
      { href, label, id }: { readonly href: string; readonly label?: string; readonly id?: DestinationId },
    ): AccountDestination => ({
      kind: "Destination", verb, current: props.activeId === id ? "page" : undefined,
      beside: { href },
      target: { kind: "Activate", activate: disposition => props.onNavigate({ href, labelHint: label }, disposition) },
    });
    if (condition === "Stopped" || condition === "SyncLocal") rows.push({ kind: "Available", verb: "RestartNexus", run() {
      if (guard.confirmDocumentExit()) window.location.reload();
    } });
    if (condition === "Update" && updateVerb && "run" in updateVerb)
      rows.push({ kind: "Available", verb: "ContinueUpdate", run: () => updateVerb.run("default") });
    if (condition === "SignIn") rows.push(signingIn || signOut.busy ? { kind: "Blocked", verb: "SignIn", reason: "in progress." }
      : { kind: "Available", verb: "SignIn", run: signIn });
    for (const position of positions) {
      const verb = "ReviewPosition";
      const key = position.key;
      if (position.unavailable) rows.push({ kind: "Blocked", verb, key, word: "previous position retained", reason: "work unavailable." });
      else {
        const word = [catalog?.media.get(position.id)?.summary.title, position.place].filter(Boolean).join(" · ");
        rows.push({ ...destination(verb, { href: position.href }), key, word });
      }
    }
    rows.push(destination("ReadingRecord", NAV_STATS), destination("Imports", NAV_IMPORTS));
    if (localContentAvailable) rows.push(destination("Downloads", { href: "/downloads" }));
    rows.push(destination("Settings", NAV_SETTINGS), signOut.busy ? { kind: "Blocked", verb: "SignOut", reason: "in progress." }
      : { kind: "Available", verb: "SignOut", run: signOut.request });
    return placeMenu({ title: "account" }, rows, { read: () => [published.current.text, attention].filter(Boolean).join(" "), subscribe(changed) {
      published.current.changed = changed;
      return () => { published.current.changed = null; };
    } });
  });
  return <>
    {props.renderTrigger({ ...more, "aria-label": "account", "aria-describedby": descriptionId },
      <span className={accountStyles.mark} aria-hidden="true">
        <Icon.Account size={20} />
        <span className={accountStyles.attention} data-shape={shape} data-mark={mark ?? undefined} />
      </span>)}
    <span id={descriptionId} className="sr-only">{attention === null ? line : `${line} ${attention}`}</span>
  </>;
}

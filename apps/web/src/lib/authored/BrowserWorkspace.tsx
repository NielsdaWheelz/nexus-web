"use client";

import type { OpenReadLink } from "@/components/resources/ResourceReference";
import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { apiFetch, bindApiAccount, isApiError } from "@/lib/api/client";
import { staleBuild, TRANSPORT_LINES, transportOf } from "@/lib/api/failure";
import type { ApiJson } from "@/lib/api/wire";
import { consumeBrowserEntry } from "@/lib/auth/browserEntry";
import { parseReturnTarget, switchBrowserAccountPath } from "@/lib/auth/urls";
import { bindBrowserAdmission, subscribeAdmission, subscribeRepair, updateRemedy } from "@/lib/native/admission";
import type { RenderEnvironment } from "@/lib/renderEnvironment/types";
import { normalizeWorkspaceHref, resolveTodayHref, MAX_WORKSPACE_HREF_LENGTH } from "@/lib/workspace/workspaceHref";
import { PANE_PATHS } from "@/lib/panes/paths";
import { isCanonicalUuid } from "@/lib/validation";
import { startLibraryView } from "@/lib/libraries/entryRead";
import { startNoteView } from "./noteView";
import { SelectedReadPlacementContext, createSelectedReadPlacement } from "@/lib/workspace/selectedReadPlacement";
import BrowserEarlyRead, { type EarlyRead } from "./BrowserEarlyRead";
import { browserAccountTransition, browserReplicaAbsent, browserSettingsRefreshLock, readBrowserAdmission, saveBrowserSettings, writeBrowserBinding, type BrowserBinding } from "./binding";
import { watchBrowserRetirement, type BrowserRetirementNotice } from "./binding";
import type { BrowserRetirementPending } from "./signOut";
import styles from "./browserWorkspace.module.css";

const loadShell = () => import("./BrowserAdmittedWorkspace");
const AuthenticatedShell = lazy(loadShell);
const OPEN_FAILED = "couldn’t open your workspace.";
type Identity = ApiJson<"/me", "get">["data"];
type LocationFailure = "TooLong" | "CalendarUnavailable" | null;
type SelectedEntry =
  | { note: ReturnType<typeof startNoteView>; libraries: null }
  | { note: null; libraries: ReturnType<typeof startLibraryView> };
type EntryState =
  | { kind: "checking" }
  | { kind: "entry"; identity: Identity; busy: boolean }
  | { kind: "signed_out" }
  | { kind: "different_account" }
  | { kind: "retiring"; pending: BrowserRetirementPending | null; error?: unknown }
  | { kind: "unavailable"; error: unknown }
  | { kind: "first_read"; early: EarlyRead; failed?: boolean }
  | { kind: "open"; early: EarlyRead | null; binding: BrowserBinding; lifetime: string | null; locationFailure: LocationFailure; cardsPacingPending: boolean; selected: SelectedEntry | null };

function storageUnavailable(error: unknown, reading = false) {
  if (!("indexedDB" in globalThis)) return true;
  return error instanceof DOMException && (reading ? error.name === "SecurityError" : [
    "SecurityError", "InvalidStateError", "NotAllowedError", "UnknownError", "QuotaExceededError",
  ].includes(error.name));
}

export default function BrowserWorkspace({ renderEnvironment }: { renderEnvironment: RenderEnvironment }) {
  const [state, setState] = useState<EntryState>({ kind: "checking" });
  const [attempt, retry] = useState(0);
  const entry = useRef<((identity: Identity) => void) | null>(null);
  const completedSignIn = useRef<ReturnType<typeof consumeBrowserEntry> | undefined>(undefined);

  useEffect(() => {
    if (completedSignIn.current === undefined) completedSignIn.current = consumeBrowserEntry();
    const controller = new AbortController();
    const signal = controller.signal;
    const releaseAdmission = bindBrowserAdmission();
    let releaseAccount = () => {};
    let opened: { accountId: string; lifetime: string | null } | null = null;
    let lastRetired: BrowserRetirementNotice | null = null;
    let retiring = false;
    let mounted = true;
    const fail = (error: unknown) => {
      if (signal.aborted) return;
      releaseAccount();
      setState({ kind: "unavailable", error });
    };
    const signOutView = () => {
      controller.abort();
      releaseAccount();
      setState({ kind: "signed_out" });
    };
    const finishRetirement = () => {
      if (retiring) return;
      retiring = true;
      releaseAccount();
      controller.abort();
      setState({ kind: "retiring", pending: null });
      void import("./signOut").then(({ finishBrowserRetirement }) => finishBrowserRetirement(pending => { if (mounted) setState({ kind: "retiring", pending }); })).then(() => {
        if (mounted) setState({ kind: "signed_out" });
      }, error => { if (mounted) setState({ kind: "retiring", pending: null, error }); });
    };
    const stopWatching = watchBrowserRetirement(notice => {
      lastRetired = notice;
      if (opened?.accountId !== notice.accountId || opened.lifetime !== null && opened.lifetime !== notice.lifetime) return;
      if (notice.lifetime !== null) finishRetirement();
      else signOutView();
    });

    const me = () => apiFetch<ApiJson<"/me", "get">>("/api/me", { signal });
    const root = document.getElementById("root");
    const cover = () => { if (opened !== null) root?.style.setProperty("visibility", "hidden"); };
    const reveal = () => root?.style.removeProperty("visibility");
    const validateOpened = async () => {
      const expected = opened;
      if (expected === null || signal.aborted) return;
      if (expected.lifetime === null) {
        const { data } = await me();
        if (!signal.aborted && data.user_id !== expected.accountId) signOutView();
      } else {
        const current = await readBrowserAdmission();
        if (current.kind === "retiring" && current.lifetime === expected.lifetime) {
          finishRetirement();
          return;
        }
        if (current.kind !== "bound" || current.lifetime !== expected.lifetime || current.binding.account.account_id !== expected.accountId) {
          controller.abort();
          releaseAccount();
          if (current.kind === "needs_entry") {
            setState({ kind: "checking" });
            retry(value => value + 1);
          } else setState({ kind: "signed_out" });
        }
      }
    };
    const resume = () => {
      if (document.hidden) return;
      void validateOpened().catch(error => {
        if (!signal.aborted && isApiError(error) && (error.status === 401 || error.status === 403)) signOutView();
      }).finally(reveal);
    };
    const visibility = () => { if (document.hidden) cover(); else resume(); };
    window.addEventListener("pagehide", cover);
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", visibility);
    const open = async (binding: BrowserBinding, lifetime: string | null, selected: SelectedEntry | null = null, early: EarlyRead | null = null, restored = true) => {
      const { enterWorkspace, parseNexusOpenUrl } = await loadShell();
      signal.throwIfAborted();
      const url = new URL(location.href);
      const raw = url.pathname + url.search + url.hash;
      const tooLong = raw.length > MAX_WORKSPACE_HREF_LENGTH;
      const canonical = url.pathname === "/" || tooLong ? null : normalizeWorkspaceHref(parseNexusOpenUrl(url)?.href ?? raw);
      const href = canonical === null ? null : resolveTodayHref(canonical, binding.account.calendar_time_zone);
      const locationFailure: LocationFailure = tooLong && url.searchParams.has("loc") ? "TooLong" : canonical !== null && href === null ? "CalendarUnavailable" : null;
      if (lastRetired?.accountId === binding.account.account_id && lastRetired.lifetime === lifetime) {
        if (lifetime !== null) { finishRetirement(); return; }
        signOutView();
        return;
      }
      if (opened === null && selected === null) { releaseAccount(); releaseAccount = bindApiAccount(binding.account.account_id); }
      opened = { accountId: binding.account.account_id, lifetime };
      const cardsPacingPending = restored && lifetime !== null && navigator.onLine && navigator.locks !== undefined;
      setState({ kind: "open", early, binding: { ...binding, workspace: enterWorkspace(binding.workspace, null, href) }, lifetime, locationFailure, selected, cardsPacingPending });
      if (cardsPacingPending) {
        const deadline = AbortSignal.any([signal, AbortSignal.timeout(5_000)]);
        void navigator.locks.request(browserSettingsRefreshLock, { signal: deadline }, async () => {
          const { data } = await apiFetch<ApiJson<"/me", "get">>("/api/me", { signal: deadline });
          const { cards_new_per_day } = data;
          deadline.throwIfAborted();
          await saveBrowserSettings({ account: { account_id: data.user_id, cards_new_per_day } }, lifetime);
          return cards_new_per_day;
        }).catch(() => binding.account.cards_new_per_day).then(cards_new_per_day => {
          if (signal.aborted) return;
          setState(current => current.kind === "open" && current.lifetime === lifetime
            ? { ...current, cardsPacingPending: false, binding: { ...current.binding, account: { ...current.binding.account, cards_new_per_day } } }
            : current);
        });
      }
    };

    const route = (raw: string) => {
      const href = normalizeWorkspaceHref(raw);
      const url = href === null ? null : new URL(href, location.origin);
      if (url === null || url.searchParams.has("nexus")) return null;
      const block = url.pathname.split("/")[2];
      if (block && isCanonicalUuid(block) && url.pathname === "/" + PANE_PATHS.note.replace(":blockId", block))
        return { kind: "note" as const, block, via: url.searchParams.get("via") };
      return url.pathname === "/" + PANE_PATHS.libraries && url.search === "" ? { kind: "libraries" as const } : null;
    };
    const select = (accountId: string, match: NonNullable<ReturnType<typeof route>>): SelectedEntry => match.kind === "note"
      ? { note: startNoteView(accountId, match.block, match.via, signal), libraries: null }
      : { note: null, libraries: startLibraryView(accountId, signal) };

    const present = (selected: SelectedEntry, accountId: string, lifetime: string | null, local: boolean, finish: (early: EarlyRead) => Promise<void>) => {
      signal.throwIfAborted();
      if (lastRetired?.accountId === accountId && (lifetime === null || lastRetired.lifetime === lifetime)) {
        if (lastRetired.lifetime !== null) { finishRetirement(); return; }
        signOutView();
        return;
      }
      opened = { accountId, lifetime };
      let continuing: Promise<boolean> | null = null;
      const proceed = () => {
        if (signal.aborted) return Promise.resolve(false);
        return continuing ??= finish(early).then(() => !signal.aborted, () => {
          if (!signal.aborted) {
            continuing = null;
            setState({ kind: "first_read", early, failed: true });
          }
          return false;
        });
      };
      const activate: OpenReadLink = (href, event) => {
        if (!("button" in event) || event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        void proceed().then(opened => { if (opened && !signal.aborted) location.assign(href); });
      };
      const early: EarlyRead = selected.note !== null
        ? { kind: "note", entry: selected.note, placement: createSelectedReadPlacement(selected.note), local, proceed, open: activate }
        : { kind: "libraries", entry: selected.libraries, proceed, open: activate };
      setState({ kind: "first_read", early });
    };

    const enter = async (identity: Identity, signIn: ReturnType<typeof consumeBrowserEntry>, local: boolean) => {
      releaseAccount = bindApiAccount(identity.user_id);
      const match = route(location.href);
      const selected = match === null ? null : select(identity.user_id, match);
      const headers = { "X-Nexus-Account": identity.user_id };
      const readSettings = () => Promise.all([
        apiFetch<ApiJson<"/me/reader-profile", "get">>("/api/me/reader-profile", { headers, signal }),
        apiFetch<ApiJson<"/me/workspace-session", "get">>("/api/me/workspace-session", { headers, signal }),
      ]);
      let settings: ReturnType<typeof readSettings> | null = readSettings();
      void settings.catch(() => {});
      const finish = async (early: EarlyRead | null) => {
        const activeSettings = settings ?? readSettings();
        settings = null;
        const [[profile, workspace], { enterWorkspace }] = await Promise.all([activeSettings, loadShell()]);
        signal.throwIfAborted();
        const binding: BrowserBinding = {
          account: { account_id: identity.user_id, calendar_time_zone: identity.calendar_time_zone, cards_new_per_day: identity.cards_new_per_day },
          reader_profile: profile.data,
          workspace: enterWorkspace(workspace.data.own, workspace.data.most_recent_elsewhere, null),
        };
        const lifetime = local && navigator.locks ? await navigator.locks.request(browserAccountTransition, { signal }, () => writeBrowserBinding(binding, signIn)).catch(error => {
          if (storageUnavailable(error)) return null;
          throw error;
        }) : null;
        await open(binding, lifetime, selected, early, false);
      };
      if (selected !== null && (!local || await browserReplicaAbsent(identity.user_id))) {
        present(selected, identity.user_id, null, local, finish);
      } else await finish(null);
    };

    void (async () => {
      const admission = await readBrowserAdmission().catch(error => {
        if (storageUnavailable(error, true)) return null;
        throw error;
      });
      signal.throwIfAborted();
      if (admission?.kind === "retiring") return finishRetirement();
      const signIn = completedSignIn.current ?? null;
      if (admission?.kind === "bound") {
        if (signIn !== null) {
          const { data } = await me();
          signal.throwIfAborted();
          if (data.user_id !== admission.binding.account.account_id) {
            setState({ kind: "different_account" });
            return;
          }
        }
        completedSignIn.current = null;
        const { account, workspace } = admission.binding;
        const held = workspace.panes.find(pane => pane.id === workspace.active_primary_pane_id);
        const match = route(location.pathname === "/" ? held?.current_visit.href ?? "/" : location.href);
        if (match !== null && navigator.onLine && await browserReplicaAbsent(account.account_id)) {
          signal.throwIfAborted();
          releaseAccount = bindApiAccount(account.account_id);
          const selected = select(account.account_id, match);
          return present(selected, account.account_id, admission.lifetime, true, early => open(admission.binding, admission.lifetime, selected, early));
        }
        return open(admission.binding, admission.lifetime);
      }
      completedSignIn.current = null;
      if (admission?.kind === "signed_out" && (signIn === null || signIn.fence !== admission.fence)) {
        setState({ kind: "signed_out" });
        return;
      }
      const { data } = await me();
      signal.throwIfAborted();
      if (signIn !== null) await enter(data, signIn, admission !== null);
      else {
        entry.current = identity => {
          entry.current = null;
          setState({ kind: "entry", identity, busy: true });
          void enter(identity, null, admission !== null).catch(fail);
        };
        setState({ kind: "entry", identity: data, busy: false });
      }
    })().catch(fail);
    return () => {
      mounted = false; controller.abort(); releaseAdmission(); releaseAccount(); stopWatching(); entry.current = null; reveal();
      window.removeEventListener("pagehide", cover); window.removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [attempt]);

  const failure = state.kind === "unavailable" ? state.error : null;
  useEffect(() => isApiError(failure) ? subscribeRepair(() => retry(value => value + 1)) : undefined, [failure]);
  useSyncExternalStore(subscribeAdmission, updateRemedy, updateRemedy);
  const signIn = { label: "sign in", run: () => location.assign(switchBrowserAccountPath(parseReturnTarget(location.pathname + location.search + location.hash))) };
  const retryEntry = { label: "retry", run: () => { setState({ kind: "checking" }); retry(value => value + 1); } };

  if (state.kind === "first_read" || state.kind === "open") {
    const early = state.early;
    return <SelectedReadPlacementContext value={early?.kind === "note" ? early.placement : null}>
      {early !== null ? <BrowserEarlyRead early={early} /> : null}
      {state.kind === "first_read" && state.failed ? <EntryNotice fact="couldn’t open the rest of your workspace." actions={[{ label: "retry", run: state.early.proceed }]} /> : null}
      {state.kind === "open" ? <Suspense fallback={early ? null : <EntryNotice fact="opening workspace…" />}>
        <AuthenticatedShell key={state.lifetime ?? state.binding.account.account_id}
          binding={state.binding} lifetime={state.lifetime} note={state.selected?.note ?? null} libraries={state.selected?.libraries ?? null}
          renderEnvironment={renderEnvironment} cardsPacingPending={state.cardsPacingPending} locationFailure={state.locationFailure} />
      </Suspense> : null}
    </SelectedReadPlacementContext>;
  }
  switch (state.kind) {
    case "checking": return <EntryNotice fact="opening workspace…" />;
    case "signed_out": return <EntryNotice fact="signed out on this device." actions={[signIn]} />;
    case "different_account": return <EntryNotice fact="another account is open on this device." reason="sign in to that account to keep its pending work." actions={[signIn]} />;
    case "entry": return <EntryNotice fact="open your workspace" reason={state.identity.email ?? undefined} actions={[
      { label: "open workspace", run: () => entry.current?.(state.identity), busy: state.busy },
      signIn,
    ]} />;
    case "retiring":
      if (state.error !== undefined) return <EntryNotice fact="couldn’t finish signing out."
        reason={isApiError(state.error) && state.error.status === 426 ? staleBuild() : undefined} actions={[retryEntry]} />;
      if (state.pending === "blocked_database") return <EntryNotice fact="sign out is waiting on other nexus tabs." reason="close them to finish." />;
      return <EntryNotice fact="signing out on this device." />;
    case "unavailable": {
      const transport = isApiError(state.error) ? transportOf(state.error) : null;
      const line = transport ? TRANSPORT_LINES[transport].command(OPEN_FAILED) : { fact: OPEN_FAILED };
      return <EntryNotice {...line} actions={transport === "SignIn" ? [signIn] : [retryEntry, signIn]} />;
    }

  }
}

function EntryNotice({ fact, reason, actions = [] }: {
  fact: string;
  reason?: string;
  actions?: readonly { label: string; run(): void; busy?: boolean }[];
}) {
  return <main className={styles.entry}>
    <p role="status">{fact}{reason ? <span>{reason}</span> : null}</p>
    {actions.map(({ label, run, busy }) => <button key={label} type="button" onClick={run} disabled={busy} aria-busy={busy}>{label}</button>)}
  </main>;
}

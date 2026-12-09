"use client";

import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AuthenticatedWorkspaceErrorBoundary } from "@/app/(authenticated)/AuthenticatedWorkspaceErrorBoundary";
import { WorkProvider } from "@/lib/unsavedWork";
import { RenderEnvironmentProvider } from "@/lib/renderEnvironment/provider";
import { useTransportVerbs } from "@/components/feedback/stage";
import { FeedbackProvider } from "@/components/feedback/Feedback";
import { Fact } from "@/components/feedback/Fact";
import { CatalogProvider } from "@/lib/catalog/provider";
import { Ruling } from "@/components/feedback/Ruling";
import type { CommandVerb } from "@/components/feedback/stage";
import { apiFetch, bindApiAccount, isApiError, type ApiError } from "@/lib/api/client";
import { staleBuild, TRANSPORT_LINES, transportOf } from "@/lib/api/failure";
import type { ApiJson } from "@/lib/api/wire";
import { consumeBrowserEntry } from "@/lib/auth/browserEntry";
import { parseReturnTarget, switchBrowserAccountPath } from "@/lib/auth/urls";
import { bindBrowserAdmission, subscribeAdmission, subscribeRepair, updateRemedy } from "@/lib/native/admission";
import type { RenderEnvironment } from "@/lib/renderEnvironment/types";
import { parseNexusOpenUrl } from "@/lib/nexus/urlIntent";
import { normalizeWorkspaceHref, resolveTodayHref, MAX_WORKSPACE_HREF_LENGTH } from "@/lib/workspace/workspaceHref";
import { resolvePaneRouteModel } from "@/lib/panes/paneRouteModel";
import { LibraryViewEntryContext, startLibraryView } from "@/lib/libraries/entry";
import { NoteViewEntryContext, startNoteView } from "./noteView";
import { enterWorkspace } from "@/lib/workspace/model";
import { browserAccountTransition, browserSettingsRefreshLock, readBrowserAdmission, saveBrowserSettings, writeBrowserBinding, type BrowserBinding } from "./binding";
import { admitAuthoredAccount } from "./client";
import { finishBrowserRetirement, watchBrowserRetirement, type BrowserRetirementNotice, type BrowserRetirementPending } from "./signOut";

const loadShell = () => import("@/app/(authenticated)/AuthenticatedShell");
const AuthenticatedShell = lazy(loadShell);
const OPEN_FAILED = "couldn’t open your workspace.";
type Identity = ApiJson<"/me", "get">["data"];
type LocationFailure = "TooLong" | "CalendarUnavailable" | null;
type SelectedEntry = { note: ReturnType<typeof startNoteView> | null; libraries: ReturnType<typeof startLibraryView> | null };
type EntryState =
  | { kind: "checking" }
  | { kind: "entry"; identity: Identity; busy: boolean }
  | { kind: "signed_out" }
  | { kind: "different_account" }
  | { kind: "retiring"; pending: BrowserRetirementPending | null; error?: unknown }
  | { kind: "unavailable"; error: unknown }
  | { kind: "open"; binding: BrowserBinding; lifetime: string | null; locationFailure: LocationFailure; cardsPacingPending: boolean; selected: SelectedEntry | null };

function storageUnavailable(error: unknown) {
  return !("indexedDB" in globalThis) || error instanceof DOMException && [
    "SecurityError", "InvalidStateError", "NotAllowedError", "UnknownError", "QuotaExceededError",
  ].includes(error.name);
}

export default function BrowserWorkspace({ renderEnvironment }: { renderEnvironment: RenderEnvironment }) {
  const [state, setState] = useState<EntryState>({ kind: "checking" });
  const [attempt, retry] = useState(0);
  const entry = useRef<((identity: Identity) => void) | null>(null);
  const completedSignIn = useRef<ReturnType<typeof consumeBrowserEntry> | undefined>(undefined);

  useEffect(() => {
    void loadShell().catch(() => {});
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
    const finishRetirement = () => {
      if (retiring) return;
      retiring = true;
      releaseAccount();
      controller.abort();
      setState({ kind: "retiring", pending: null });
      void finishBrowserRetirement(pending => { if (mounted) setState({ kind: "retiring", pending }); }).then(() => {
        if (mounted) setState({ kind: "signed_out" });
      }, error => { if (mounted) setState({ kind: "retiring", pending: null, error }); });
    };
    const stopWatching = watchBrowserRetirement(notice => {
      lastRetired = notice;
      if (opened?.accountId !== notice.accountId || opened.lifetime !== notice.lifetime) return;
      if (notice.lifetime !== null) finishRetirement();
      else {
        controller.abort();
        releaseAccount();
        setState({ kind: "signed_out" });
      }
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
        if (data.user_id !== expected.accountId) throw new Error("browser session changed");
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
    const resume = () => { if (!document.hidden) void validateOpened().catch(fail).finally(reveal); };
    const visibility = () => { if (document.hidden) cover(); else resume(); };
    window.addEventListener("pagehide", cover);
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", visibility);
    const address = (calendarZone: string) => {
      const url = new URL(location.href);
      const raw = url.pathname + url.search + url.hash;
      const tooLong = raw.length > MAX_WORKSPACE_HREF_LENGTH;
      const canonical = url.pathname === "/" || tooLong ? null : normalizeWorkspaceHref(parseNexusOpenUrl(url)?.href ?? raw);
      const href = canonical === null ? null : resolveTodayHref(canonical, calendarZone);
      const locationFailure: LocationFailure = tooLong && url.searchParams.has("loc") ? "TooLong" : canonical !== null && href === null ? "CalendarUnavailable" : null;
      return { href, locationFailure };
    };

    const open = (binding: BrowserBinding, lifetime: string | null, selected: SelectedEntry | null = null) => {
      signal.throwIfAborted();
      const { href, locationFailure } = address(binding.account.calendar_time_zone);
      if (lastRetired?.accountId === binding.account.account_id && lastRetired.lifetime === lifetime) {
        controller.abort();
        releaseAccount();
        setState({ kind: "signed_out" });
        return;
      }
      if (selected === null) releaseAccount = bindApiAccount(binding.account.account_id);
      opened = { accountId: binding.account.account_id, lifetime };
      const cardsPacingPending = selected === null && lifetime !== null && navigator.onLine && navigator.locks !== undefined;
      setState({ kind: "open", binding: { ...binding, workspace: enterWorkspace(binding.workspace, null, href) }, lifetime, locationFailure, selected, cardsPacingPending });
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

    const enter = async (identity: Identity, signIn: ReturnType<typeof consumeBrowserEntry>, local: boolean) => {
      releaseAccount = bindApiAccount(identity.user_id);
      const { href } = address(identity.calendar_time_zone);
      const route = href === null ? null : resolvePaneRouteModel(href);
      const selected: SelectedEntry = {
        note: route?.id === "note" && route.params.blockId ? startNoteView(identity.user_id, route.params.blockId, new URL(href!, location.origin).searchParams.get("via"), signal) : null,
        libraries: route?.id === "libraries" && new URL(href!, location.origin).search === "" ? startLibraryView(identity.user_id, signal) : null,
      };
      const headers = { "X-Nexus-Account": identity.user_id };
      const [profile, workspace] = await Promise.all([
        apiFetch<ApiJson<"/me/reader-profile", "get">>("/api/me/reader-profile", { headers, signal }),
        apiFetch<ApiJson<"/me/workspace-session", "get">>("/api/me/workspace-session", { headers, signal }),
      ]);
      const binding: BrowserBinding = {
        account: { account_id: identity.user_id, calendar_time_zone: identity.calendar_time_zone, cards_new_per_day: identity.cards_new_per_day },
        reader_profile: profile.data,
        workspace: enterWorkspace(workspace.data.own, workspace.data.most_recent_elsewhere, null),
      };
      signal.throwIfAborted();
      const lifetime = local && navigator.locks ? await navigator.locks.request(browserAccountTransition, { signal }, () => writeBrowserBinding(binding, signIn)).catch(error => {
        if (storageUnavailable(error)) return null;
        throw error;
      }) : null;
      if (lifetime !== null) admitAuthoredAccount(identity.user_id);
      open(binding, lifetime, selected);
    };

    void (async () => {
      const admission = await readBrowserAdmission().catch(error => {
        if (storageUnavailable(error)) return null;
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
  const signIn: CommandVerb = { label: "sign in", commandKey: "BrowserSignIn", run: () => location.assign(switchBrowserAccountPath(parseReturnTarget(location.pathname + location.search + location.hash))) };
  const retryVerb: CommandVerb = { label: "retry", commandKey: "RetryBrowserWorkspace", run: () => { setState({ kind: "checking" }); retry(value => value + 1); } };

  switch (state.kind) {
    case "checking": return <Ruling />;
    case "signed_out": return <Fact line={{ fact: "signed out on this device." }} verbs={[signIn]} />;
    case "different_account": return <Fact line={{ fact: "another account is open on this device.", reason: "sign in to that account to keep its pending work." }} verbs={[signIn]} speak />;
    case "entry": return <Fact line={{ fact: "open your workspace", reason: state.identity.email ?? undefined }} verbs={[
      { label: "open workspace", commandKey: "EnterBrowserWorkspace", run: () => entry.current?.(state.identity), busy: state.busy },
      signIn,
    ]} />;
    case "retiring":
      if (state.error !== undefined) return <Fact line={{ fact: "couldn’t finish signing out.",
        reason: isApiError(state.error) && state.error.status === 426 ? staleBuild() : undefined,
      }} verbs={[retryVerb]} speak />;
      if (state.pending === "blocked_database") return <Fact line={{ fact: "sign out is waiting on other nexus tabs.", reason: "close them to finish." }} speak />;
      return <Fact line={{ fact: "signing out on this device." }} />;
    case "unavailable":
      if (!isApiError(state.error)) return <Fact line={{ fact: OPEN_FAILED }} verbs={[retryVerb, signIn]} speak />;
      return <RenderEnvironmentProvider value={renderEnvironment}><FeedbackProvider shell={{ signIn }}>
        <StartupFailure error={state.error} retry={retryVerb} />
      </FeedbackProvider></RenderEnvironmentProvider>;
    case "open": {
      const { binding, lifetime, locationFailure, selected, cardsPacingPending } = state;
      return <Suspense fallback={<Ruling />}><WorkProvider key={lifetime ?? binding.account.account_id}><AuthenticatedWorkspaceErrorBoundary accountId={binding.account.account_id}>
        <CatalogProvider accountId={binding.account.account_id} browserLifetime={lifetime ?? undefined}>
          <NoteViewEntryContext value={selected?.note ?? null}><LibraryViewEntryContext value={selected?.libraries ?? null}><AuthenticatedShell account={{ accountId: binding.account.account_id, calendarTimeZone: binding.account.calendar_time_zone,
            cardsNewPerDay: binding.account.cards_new_per_day ?? 10, cardsPacingPending }}
            browserLifetime={lifetime ?? undefined} readerProfile={binding.reader_profile} renderEnvironment={renderEnvironment}
            initialState={binding.workspace} locationLinkFailure={locationFailure} /></LibraryViewEntryContext></NoteViewEntryContext>
        </CatalogProvider>
      </AuthenticatedWorkspaceErrorBoundary></WorkProvider></Suspense>;
    }
  }
}

function StartupFailure({ error, retry }: { error: ApiError; retry: CommandVerb }) {
  const verbs = useTransportVerbs();
  const transport = transportOf(error);
  return <Fact line={TRANSPORT_LINES[transport].command(OPEN_FAILED)} verbs={verbs(transport, { retry }) ?? undefined} speak />;
}

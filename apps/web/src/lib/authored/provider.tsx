"use client";
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { AuthoredStore, SaveEvidence, SyncFailure, SyncStatus } from "@nexus/authored/types";
import { useWorkGuard } from "@/lib/unsavedWork";
import { bindApiAccount, isApiError, isSameSystemApiDefect } from "@/lib/api/client";
import { staleBuild, TRANSPORT_LINES, transportOf } from "@/lib/api/failure";
import { conditionLine, useCondition, useLagging } from "@/lib/account/condition";
import { installedApp, subscribeAdmission, updateRemedy } from "@/lib/native/admission";
import { closeWritingRuntime, discardWritingRuntime, getWritingRuntime, isAuthoredStorageFailure, type LocalCommit } from "@/lib/notes/runtime";
import { openFoldMemory, type FoldMemory } from "@/lib/notes/foldMemory";
import { useConnectivity } from "@/lib/renderEnvironment/connectivity";
import { AccountContext, useAuthoredAccountId } from "./account";
import { browserReplicaAbsent } from "./binding";
import { repairOfflineShell, startOfflineShell } from "./shell";
import { AuthoredSetupError, openAuthoredStore, startBrowserReplication } from "./client";
import { Hold, useOutcome } from "@/components/feedback/Feedback";
import { useTransportVerbs } from "@/components/feedback/stage";
import { Fact } from "@/components/feedback/Fact";
import { Ruling } from "@/components/feedback/Ruling";
import type { CommandVerb, Line, Verbs } from "@/components/feedback/stage";
import { ClipboardWriteUnavailableError } from "@/lib/ui/copyText";
import { loginPath, parseReturnTarget } from "@/lib/auth/urls";
import { sessionSignIn } from "@/lib/native/client";
import { useCopyFeedback } from "@/components/ui/useCopyFeedback";
import Dialog from "@/components/ui/Dialog";
import styles from "./provider.module.css";
export {useAuthoredAccountId} from "./account";
const SignInContext = createContext<{ signIn: () => void; busy: boolean } | null>(null);
export function useAuthoredSignIn() { const value = useContext(SignInContext); if (!value) throw new Error("authored sign-in owner is missing"); return value; }
export type AuthoredAvailability =
  | { kind: "opening" }
  | { kind: "preparing" }
  | { kind: "unavailable"; reason: string }
  | { kind: "ready"; store: AuthoredStore };
const OPENING: AuthoredAvailability = { kind: "opening" };
const Availability = createContext<AuthoredAvailability>(OPENING);
const NO_EVIDENCE: SaveEvidence = { protected: false, pending: false };
const Evidence = createContext<SaveEvidence>(NO_EVIDENCE);
const FoldMemoryContext = createContext<FoldMemory | null>(null);
export function useFoldMemory(): FoldMemory | null { return useContext(FoldMemoryContext); }
const DetailContext = createContext<string | null>(null);
const StatusContext = createContext<SyncStatus>("preparing");

type PassageCommitNotice = {
  occurrence: object;
  paneId: string;
  retry(): Promise<LocalCommit> | null;
  copyText: (() => void) | null;
};
const PassageCommit = createContext<((notice: PassageCommitNotice) => () => void) | null>(null);

/** The visible reader supplies presentation for its exact account-held commit. */
export function usePassageCommitNotice(paneId: string | null,
  failure: Pick<PassageCommitNotice, "occurrence" | "retry"> | null, copyText: (() => void) | null): void {
  const offer = useContext(PassageCommit);
  const copy = useRef(copyText);
  copy.current = copyText;
  const hasWords = copyText !== null;
  useLayoutEffect(() => {
    if (paneId !== null && failure !== null) return offer?.({ ...failure, paneId, copyText: hasWords ? () => copy.current?.() : null });
  }, [offer, paneId, failure, hasWords]);
}

export function useAuthoredAvailability() { return useContext(Availability); }
export function useAuthoredSaveEvidence() { return useContext(Evidence); }
export function useAuthoredSyncDetail() { return useContext(DetailContext); }
export function useOptionalAuthoredStore(): AuthoredStore | null {
  const availability = useAuthoredAvailability();
  return availability.kind === "ready" ? availability.store : null;
}
export function useAuthoredStore(): AuthoredStore {
  const store = useOptionalAuthoredStore();
  if (!store) throw new Error("authored store is not open");
  return store;
}
export function useAuthoredStatus(): SyncStatus {
  const accountId = useAuthoredAccountId();
  const runtime = useMemo(() => getWritingRuntime(accountId), [accountId]);
  const writing = useSyncExternalStore(runtime.subscribe, runtime.snapshot, runtime.snapshot);
  const status = useContext(StatusContext);
  if (writing.error !== null || status === "local_error") return "local_error";
  if (writing.saving || status === "saving") return "saving";
  return status;
}
/** Whether a local commit has failed: its words are not saved, so nothing may call them safe. */
export function useCommitFailed(): boolean {
  const accountId = useAuthoredAccountId();
  const runtime = useMemo(() => getWritingRuntime(accountId), [accountId]);
  return useSyncExternalStore(runtime.subscribe, () => runtime.snapshot().error !== null, () => false);
}
const DIFFERENT_ACCOUNT: Line = { fact: "wrong account for this device.", reason: "sign in with the account already open here." };
const SIGN_IN_FAILED: Line = { fact: "couldn’t sign in." };
const NOT_OPENED = "couldn’t open your notes on this device.";
const PREPARING: { status: SyncStatus; detail: string | null; failure: SyncFailure } = { status: "preparing", detail: null, failure: null };
export function AuthoredProvider(props: { accountId: string; children: ReactNode; browserDocumentOnly?: boolean } & (
  | { host: "share"; openWorkspace: () => void }
  | { host?: "workspace"; openWorkspace?: never }
)) {
  const { accountId, children, host = "workspace" } = props;
  const [availability, setAvailability] = useState<AuthoredAvailability>(OPENING);
  const [evidence, setEvidence] = useState(NO_EVIDENCE);
  const [foldMemory, setFoldMemory] = useState<FoldMemory | null>(null);
  const [sync, setSync] = useState(PREPARING);
  const ready = availability.kind === "ready";
  const [failure, setFailure] = useState<unknown | null>(null);
  const opening = availability.kind === "opening";
  const [defect, setDefect] = useState<{ error: unknown } | null>(null);
  const [passageCommit, setPassageCommit] = useState<PassageCommitNotice | null>(null);
  const offerPassageCommit = useCallback((notice: PassageCommitNotice) => {
    setPassageCommit(notice);
    return () => setPassageCommit(current => current === notice ? null : current);
  }, []);
  const fail = useCallback((error: unknown) => {
    if (error instanceof AuthoredSetupError || isAuthoredStorageFailure(error) || isApiError(error) && !isSameSystemApiDefect(error)) setFailure(error); else setDefect({ error });
  }, []);
  const [attempt, retry] = useState(0);
  const guard = useWorkGuard();
  const { say } = useOutcome();
  const transportVerbs = useTransportVerbs();
  const online = useConnectivity() === "Online";
  const lagging = useLagging(sync.failure);
  useSyncExternalStore(subscribeAdmission, updateRemedy, updateRemedy);
  const [signingIn, setSigningIn] = useState(false);
  const signInRunning = useRef(false);
  const [signInResult, setSignInResult] = useState<Line | null>(null);
  useEffect(() => {
    if (!["sign_in_required", "saving", "local_error", "preparing"].includes(sync.status)) setSignInResult(null);
  }, [sync.status]);
  const signIn = () => {
    if (signInRunning.current) return;
    if (props.host === "share") { props.openWorkspace(); return; }
    if (!installedApp) { window.location.assign(ready ? loginPath(parseReturnTarget(`${window.location.pathname}${window.location.search}`)) : "/login?switch_account=1"); return; }
    signInRunning.current = true; setSigningIn(true); setSignInResult(null);
    const refused = (line: Line) => { if (ready) say(line, [signInVerb]); else setSignInResult(line); };
    void sessionSignIn().then(result => {
      if (!ready && result === "Restored") retry(value => value + 1);
      if (result === "DifferentAccount") refused(DIFFERENT_ACCOUNT);
      else if (result === "Failed") refused(SIGN_IN_FAILED);
    }, error => { reportError(error); refused(SIGN_IN_FAILED); })
      .finally(() => { signInRunning.current = false; setSigningIn(false); });
  };
  const latestSignIn = useRef(signIn);
  useLayoutEffect(() => { latestSignIn.current = signIn; });
  // One value per host, so a slip's verb outlives the renders that raised it.
  const signInVerb = useMemo<CommandVerb>(() => ({ label: host === "workspace" ? "sign in" : "open workspace", commandKey: "AuthoredSignIn", run: () => latestSignIn.current() }), [host]);
  useLayoutEffect(() => {
    if (!ready && !evidence.pending) return;
    const runtime = getWritingRuntime(accountId);
    return guard.register({
      id: `authored-writing:${accountId}`, scope: { kind: "account" }, subscribe: runtime.subscribe,
      read: () => { const writing = runtime.snapshot(); return { changed: writing.saving || writing.error !== null || evidence.pending && !evidence.protected, unconfirmed: false, stopsBrowserWork: false }; },
    });
  }, [accountId, evidence, guard, ready]);
  useLayoutEffect(() => {
    if (installedApp || host === "share") return bindApiAccount(accountId);
  }, [accountId, host]);

  const preparation = useRef<{ requested: boolean; resume?: () => void }>({ requested: false });
  useLayoutEffect(() => {
    if (installedApp || host !== "workspace") return;
    const needed = () => {
      preparation.current.requested = true;
      preparation.current.resume?.();
      startBrowserReplication(accountId);
    };
    const usable = () => { startOfflineShell(); needed(); };
    window.addEventListener("nexus:workspace-usable", usable);
    window.addEventListener("nexus:authored-needed", needed);
    return () => { window.removeEventListener("nexus:workspace-usable", usable); window.removeEventListener("nexus:authored-needed", needed); };
  }, [accountId, host]);

  useEffect(() => {
    setFoldMemory(null);
    if (props.browserDocumentOnly) {
      setAvailability({ kind: "unavailable", reason: "device storage is unavailable in this tab." });
      return;
    }
    const release = preparation.current;
    let live = true;
    let opened: AuthoredStore | null = null;
    let unsubscribe: (() => void) | undefined;
    let published = false;
    let checking = false;
    let checkAgain = false;
    let explicitlyRetired = false;
    const retired = () => { explicitlyRetired = true; };
    window.addEventListener("nexus:authored-retired", retired);
    setAvailability(OPENING); setEvidence(NO_EVIDENCE); setSync(PREPARING); setFailure(null);
    void (async () => {
      if (!installedApp && host === "workspace" && !release.requested && await browserReplicaAbsent(accountId)) {
        if (!live) return;
        setAvailability({ kind: "preparing" });
        if (!release.requested) await new Promise<void>(resolve => { release.resume = resolve; });
      }
      if (!live) return;
      release.resume = undefined;
      const openingStore = openAuthoredStore(accountId);
      if (!installedApp && (host === "share" || release.requested)) startBrowserReplication(accountId);
      const value = await openingStore;
      if (!live) { void value.close(); return; }
      opened = value;
      void openFoldMemory(value, line => { if (live && !explicitlyRetired) say(line); }).then(memory => {
        if (live && !explicitlyRetired) setFoldMemory(memory);
      }, error => { if (live && !explicitlyRetired) fail(error); });
      const check = async () => {
        if (!live || published) return;
        if (checking) { checkAgain = true; return; }
        checking = true;
        do {
          checkAgain = false;
          const replica = await value.readReplica();
          if (!live) return;
          published = replica.provisioning_complete;
          setAvailability(published ? { kind: "ready", store: value } : { kind: "preparing" });
        } while (checkAgain && !published);
        checking = false;
      };
      unsubscribe = value.sync_status((status, detail, failure, nextEvidence) => {
        if (!live) return;
        setSync({ status, detail, failure });
        setEvidence(previous => previous.protected === nextEvidence.protected && previous.pending === nextEvidence.pending ? previous : nextEvidence);
        void check().catch(fail);
      });
    })().catch(error => { if (live) fail(error); });
    return () => {
      live = false;
      release.resume?.();
      window.removeEventListener("nexus:authored-retired", retired);
      unsubscribe?.();
      if (opened) void (explicitlyRetired ? discardWritingRuntime(accountId) : closeWritingRuntime(accountId)).then(() => opened?.close()).catch(reportError);
    };
  }, [accountId, attempt, fail, host, props.browserDocumentOnly, say]);
  if (defect && host === "share") throw defect.error;
  const state: AuthoredAvailability = failure === null && defect === null ? availability : {
    kind: "unavailable",
    reason: isApiError(failure) && failure.status === 426 ? staleBuild()
      : failure instanceof AuthoredSetupError && failure.reason === "SharedWorker" ? "this browser doesn’t support the notes writer."
      : "this device couldn’t open its notes storage.",
  };
  if (host === "workspace" || state.kind === "ready") return <SignInContext value={{ signIn, busy: signingIn }}><AccountContext value={accountId}><Availability value={state}><StatusContext value={sync.status}><DetailContext value={sync.detail}><Evidence value={evidence}>
    {state.kind === "ready" ? <AccountSlips accountId={accountId} signIn={signInVerb} passageCommit={passageCommit} /> : null}
    <PassageCommit value={offerPassageCommit}>
      <FoldMemoryContext value={state.kind === "ready" ? foldMemory : null}>{children}</FoldMemoryContext>
    </PassageCommit>
  </Evidence></DetailContext></StatusContext></Availability></AccountContext></SignInContext>;
  const retryVerb: CommandVerb = { label: "retry", commandKey: "RetrySetup", run: () => retry(value => value + 1), busy: opening && failure === null };
  const leaveVerb: CommandVerb = { label: "open workspace", commandKey: "LeaveSetup", run: () => props.host === "share" && props.openWorkspace() };
  const recover: Verbs = [retryVerb, leaveVerb];
  const signInVerbs: Verbs = [signInVerb];
  const updateVerbs = transportVerbs("Update") ?? undefined;
  const transport = failure !== null && isApiError(failure) ? transportOf(failure) : null;
  const fact = (line: Line, verbs?: Verbs) => <Fact line={line} verbs={verbs} speak />;
  return <section className={styles.setup}>{
    failure instanceof AuthoredSetupError && failure.reason === "PendingUpgrade" ? fact({ fact: NOT_OPENED, reason: "sync all writing with the previous version on this device, then retry." }, [retryVerb])
    : transport !== null ? fact(TRANSPORT_LINES[transport].read("your notes"), transport === "Update" ? updateVerbs : transport === "SignIn" ? signInVerbs : recover)
    : failure !== null ? fact(failure instanceof AuthoredSetupError ? { fact: NOT_OPENED, reason: failure.reason === "SharedWorker" ? "this browser has no shared workers." : "this device couldn’t open its notes storage." } : { fact: NOT_OPENED }, recover)
    : signInResult !== null ? fact(signInResult, signInVerbs)
    : sync.status === "sign_in_required" ? fact({ fact: "sign in to see your notes." }, signInVerbs)
    : sync.status === "update_required" ? fact({ fact: staleBuild() }, updateVerbs)
    : sync.status === "local_error" ? fact({ fact: NOT_OPENED }, recover)
    // `opening` ends when the store says it is not ready; until then offline is no reason.
    : !online && !opening ? <Fact line={TRANSPORT_LINES.Offline.read("your notes")} />
    : sync.failure?.kind === "Refused" ? fact({ fact: "couldn’t load your notes." }, recover)
    : lagging ? fact(TRANSPORT_LINES.Unavailable.read("your notes"), recover)
    : <Ruling />
  }</section>;
}

/** Words at risk hold, assertively, until they commit; a stopped store does not throw, so this
 * stays mounted above every pane. A condition that asks for a person speaks once per onset at
 * the workspace, and retracts when it resolves. */
function AccountSlips({ accountId, signIn, passageCommit }: { accountId: string; signIn: CommandVerb; passageCommit: PassageCommitNotice | null }) {
  const guard = useWorkGuard();
  const { say } = useOutcome();
  const runtime = useMemo(() => getWritingRuntime(accountId), [accountId]);
  const writing = useSyncExternalStore(runtime.subscribe, runtime.snapshot, runtime.snapshot);
  const condition = useCondition();
  const updateVerb = useTransportVerbs()("Update")?.[0] ?? null;
  // `Update`'s line and verb follow the remedy; under any other condition a remedy change is no onset.
  const updateRemedyKey = useSyncExternalStore(subscribeAdmission, () => condition === "Update" ? updateRemedy() : null, () => null);
  const [incident, setIncident] = useState<{ occurrence: object | null; serial: number; attempt: number }>({ occurrence: null, serial: 0, attempt: 0 });
  if (incident.occurrence !== writing.error_occurrence) setIncident({ occurrence: writing.error_occurrence, serial: incident.serial + 1, attempt: 0 });
  const [retrying, setRetrying] = useState(false);
  const [manualCopy, setManualCopy] = useState<string | null>(null);
  const [defect, setDefect] = useState<{ error: unknown } | null>(null);
  const copied = useCopyFeedback(writing.error_occurrence);
  const commitFailed = useRef(false);
  const conditionSlip = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    commitFailed.current = writing.error !== null;
    if (commitFailed.current && condition === "Refused") conditionSlip.current?.();
  }, [writing.error, condition]);
  const restart = useMemo<CommandVerb>(() => ({ label: "restart nexus", commandKey: "RestartNexus", run: () => { if (guard.confirmDocumentExit()) window.location.reload(); } }), [guard]);
  useEffect(() => {
    if (condition !== "SyncLocal" && condition !== "Update" && condition !== "SignIn" && condition !== "Refused") return;
    const verbs = condition === "SyncLocal" ? [restart] as const : condition === "Update" ? updateVerb === null ? null : [updateVerb] as const : condition === "SignIn" ? [signIn] as const : null;
    const retract = say(conditionLine(condition, commitFailed.current), verbs ?? undefined);
    conditionSlip.current = retract;
    return () => { retract(); if (conditionSlip.current === retract) conditionSlip.current = null; };
  }, [say, restart, signIn, condition, updateRemedyKey, updateVerb]);
  if (defect) throw defect.error;
  const evidence = useAuthoredSaveEvidence();
  const online = useConnectivity() === "Online";
  const unconfirmed = evidence.pending && !evidence.protected
    ? <Hold id="authored-unconfirmed" attempt={0} risk line={{ fact: "waiting for nexus to confirm your changes",
      reason: online ? undefined : "keep this tab open and reconnect." }} /> : null;
  if (writing.error === null) return unconfirmed;
  const stopped = condition === "Stopped";
  const passage = !stopped && passageCommit?.occurrence === writing.error_occurrence ? passageCommit : null;
  const copyText: CommandVerb = { label: "copy text", commandKey: "CopyUncommittedText", copied: copied.occurrence ?? undefined, run: () => {
    void runtime.uncommittedText().then(async text => {
      try { await copied.copy(text); }
      catch (error) { if (error instanceof ClipboardWriteUnavailableError) setManualCopy(text); else setDefect({ error }); }
    }, error => setDefect({ error }));
  } };
  const first: CommandVerb = stopped ? restart : { label: "retry", commandKey: "RetryCommit", busy: retrying, run: () => {
    if (retrying || runtime.snapshot().error_occurrence !== writing.error_occurrence) return;
    const recovery = passage === null ? runtime.retry() : passage.retry();
    if (recovery === null) return;
    setRetrying(true);
    void recovery.then(() => {
      // Disk pressure can evict shell assets. Give the local write first use of freed space.
      if (!installedApp && navigator.onLine !== false) {
        repairOfflineShell();
      }
    }, () => setIncident(current => ({ ...current, attempt: current.attempt + 1 }))).finally(() => setRetrying(false));
  } };
  const copy = passage?.copyText ? { label: "copy text", commandKey: "CopyDraftText", run: passage.copyText } satisfies CommandVerb
    : runtime.hasUncommittedText() ? copyText : null;
  return <>{unconfirmed}
    <Hold id={`authored-writing:${incident.serial}:${stopped ? "stopped" : "failed"}`} attempt={incident.attempt} risk
      address={passage === null ? undefined : { kind: "Pane", paneId: passage.paneId }}
      line={stopped ? conditionLine("Stopped", true) : { fact: passage?.copyText ? "this note isn’t saved yet."
        : runtime.hasUncommittedImage() ? "couldn’t save on this device." : "your changes aren’t saved yet." }} verbs={copy === null ? [first] : [first, copy]} />
    {manualCopy !== null ? <Dialog open title="copy text" onClose={() => setManualCopy(null)}>
      <p>select the text and copy it before leaving.</p><textarea aria-label="unsaved writing" readOnly value={manualCopy} />
    </Dialog> : null}
  </>;
}

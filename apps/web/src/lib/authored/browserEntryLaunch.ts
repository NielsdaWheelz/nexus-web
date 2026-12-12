import { startGet, type StartedGet } from "@/lib/api/startedGet";
import type { ApiJson } from "@/lib/api/wire";
import { consumeBrowserEntry } from "@/lib/auth/browserEntry";
import { parseReturnTarget, switchBrowserAccountPath } from "@/lib/auth/urls";
import { browserAccountTransition, readBrowserAdmission, readBrowserEntryAdmission, watchBrowserRetirement, type BrowserAdmission, type BrowserRetirementNotice } from "./binding";
import { selectedRoute, startSelected, type StartedSelection } from "./selectedEntryRead";

type Identity = ApiJson<"/me", "get">["data"];
type SignIn = ReturnType<typeof consumeBrowserEntry>;
type Decision =
  | Extract<BrowserAdmission, {kind: "bound"}>
  | {kind: "signed_out" | "retiring" | "different_account"}
  | {kind: "identity_error"; request: StartedGet}
  | {kind: "enter"; identity: Identity; signIn: SignIn; local: boolean; selected: StartedSelection};

function readFence(read: Promise<BrowserAdmission>) {
  return read.catch(error => {
    if (!("indexedDB" in globalThis) || error instanceof DOMException && error.name === "SecurityError") return null;
    throw error;
  });
}

function promptAccount(identity: Identity, signal: AbortSignal) {
  const area = document.createElement("main");
  area.className = "nexus-browser-entry";
  const form = document.createElement("form");
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  status.textContent = "open your workspace";
  if (identity.email) {
    const email = document.createElement("span");
    email.textContent = identity.email;
    status.append(email);
  }
  const enter = document.createElement("button");
  enter.type = "submit";
  enter.textContent = "open workspace";
  const signIn = document.createElement("a");
  signIn.textContent = "sign in";
  signIn.href = switchBrowserAccountPath(parseReturnTarget(location.pathname + location.search + location.hash));
  form.append(status, enter, signIn);
  area.append(form);
  document.body.prepend(area);
  const clicked = new Promise<void>((resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), {once: true});
    form.onsubmit = event => {
      event.preventDefault();
      if (enter.disabled) return;
      enter.disabled = true;
      status.textContent = "opening workspace…";
      resolve();
    };
  });
  return {clicked, close: () => area.remove()};
}

/** A document chooses one account. Its app adopts this execution, including a
 * selection started by an explicit click before the app module was available. */
export function beginBrowserEntry(signIn: SignIn = consumeBrowserEntry()) {
  const href = location.href;
  const controller = new AbortController();
  const {signal} = controller;
  let close = () => {};
  let expected: BrowserRetirementNotice | null = null;
  let retired: BrowserRetirementNotice | null = null;
  const pending: BrowserRetirementNotice[] = [];
  function observe(notice: BrowserRetirementNotice) {
    if (expected === null) pending.push(notice);
    else if (notice.accountId === expected.accountId && (expected.lifetime === null || notice.lifetime === expected.lifetime)) {
      retired = notice;
      close();
      controller.abort();
    }
  }
  function expectAccount(accountId: string, lifetime: string | null) {
    expected = {accountId, lifetime};
    pending.splice(0).forEach(observe);
    signal.throwIfAborted();
  }
  const stop = watchBrowserRetirement(observe);
  // A bfcache snapshot can miss a retirement. Re-enter an unfinished gate
  // when restored. Once content is displayed the workspace owns its resume.
  const hide = () => {
    close();
    controller.abort();
    window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); }, {once: true});
  };
  const reroute = () => { close(); controller.abort(); location.reload(); };
  function checkRoute() {
    if (location.href !== href && !signal.aborted) reroute();
    signal.throwIfAborted();
  }
  window.addEventListener("pagehide", hide);
  window.addEventListener("popstate", reroute);
  window.addEventListener("hashchange", reroute);
  const release = () => {
    stop();
    close();
    close = () => {};
    window.removeEventListener("pagehide", hide);
    window.removeEventListener("popstate", reroute);
    window.removeEventListener("hashchange", reroute);
  };
  const decision = (async (): Promise<Decision> => {
    const fence = await readFence(readBrowserEntryAdmission(signIn ? null : href, signal));
    signal.throwIfAborted();
    if (fence?.kind === "retiring") return {kind: "retiring"};
    if (fence?.kind === "signed_out" && (!signIn || signIn.fence !== fence.fence)) return {kind: "signed_out"};
    if (fence?.kind === "bound") {
      expectAccount(fence.binding.account.account_id, fence.lifetime);
      if (!signIn) return fence;
    }
    const request = startGet("/api/me", null, signal);
    let identity: Identity;
    try {
      const response = await request.response;
      if (!response.ok) return {kind: "identity_error", request};
      identity = (await response.clone().json()).data;
    } catch { return {kind: "identity_error", request}; }
    signal.throwIfAborted();
    if (typeof identity?.user_id !== "string") throw new Error("workspace entry lacks an account identity");
    if (fence?.kind === "bound") return fence.binding.account.account_id === identity.user_id ? fence : {kind: "different_account"};
    expectAccount(identity.user_id, null);
    if (!signIn) {
      if (!document.body) await new Promise<void>(resolve => document.addEventListener("readystatechange", () => resolve(), {once: true}));
      signal.throwIfAborted();
      const prompt = promptAccount(identity, signal);
      close = prompt.close;
      await prompt.clicked;
    }
    const admit = async (): Promise<Decision> => {
      const current = await readFence(readBrowserAdmission());
      checkRoute();
      if (current?.kind === "retiring") return {kind: "retiring"};
      if (current?.kind === "signed_out" && (!signIn || signIn.fence !== current.fence)) return {kind: "signed_out"};
      if (current?.kind === "bound") {
        if (current.binding.account.account_id !== identity.user_id) return {kind: "different_account"};
        expectAccount(identity.user_id, current.lifetime);
        return current;
      }
      return {kind: "enter", identity, signIn, local: current !== null, selected: startSelected(identity.user_id, selectedRoute(href), signal)};
    };
    return navigator.locks ? navigator.locks.request(browserAccountTransition, {signal}, admit) : admit();
  })();
  void decision.catch(() => {});
  return {controller, decision, signIn, release, checkRoute, retired: () => retired};
}

declare global {
  interface Window {nexusBrowserEntry?: ReturnType<typeof beginBrowserEntry>}
}

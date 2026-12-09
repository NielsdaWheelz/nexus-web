import { browserAccountTransition, readBrowserAdmission } from "@/lib/authored/binding";
import { parseReturnTarget, type ReturnTarget } from "./urls";

const key = "nexus.workspace-entry";
const parameter = "workspace_entry";
type Entry = { target: string; fence: string | null; expires: number };

export async function prepareBrowserSignIn(target: ReturnTarget, oauth: boolean) {
  const prepare = async () => {
    const state = await readBrowserAdmission().catch(() => null);
    if (state?.kind === "retiring") throw new Error("finish signing out before signing in");
    const url = new URL(target, location.origin);
    if (oauth) url.searchParams.set(parameter, crypto.randomUUID());
    const destination = parseReturnTarget(url.pathname + url.search + url.hash);
    const entry: Entry = { target: destination, fence: state?.kind === "signed_out" ? state.fence : null, expires: Date.now() + 300_000 };
    return { destination, expected: state?.kind === "bound" ? state.binding.account.account_id : null, remember: () => {
      try { sessionStorage.setItem(key, JSON.stringify(entry)); }
      catch { /* A document without session storage asks for an explicit account entry. */ }
    } };
  };
  return navigator.locks ? navigator.locks.request(browserAccountTransition, prepare) : prepare();
}

export function consumeBrowserEntry(): Entry | null {
  const url = new URL(location.href);
  const target = url.pathname + url.search + url.hash;
  if (url.searchParams.has(parameter)) {
    url.searchParams.delete(parameter);
    history.replaceState(history.state, "", url);
  }
  try {
    const raw = sessionStorage.getItem(key);
    if (raw === null) return null;
    sessionStorage.removeItem(key);
    // justify-type-assertion: prepareBrowserSignIn writes this one-use document intent.
    const entry = JSON.parse(raw) as Entry;
    return entry.target === target && entry.expires >= Date.now() ? entry : null;
  } catch { return null; }
}

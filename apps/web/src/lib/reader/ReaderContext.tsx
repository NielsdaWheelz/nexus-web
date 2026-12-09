"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Hold, useOutcome } from "@/components/feedback/Feedback";
import { apiFetch, isApiError, isSameSystemApiDefect } from "@/lib/api/client";
import type { ApiJson, Schema } from "@/lib/api/wire";
import { updateDeviceWork } from "@/lib/authored/deviceWork";
import { useAuthoredAccountId, useOptionalAuthoredStore } from "@/lib/authored/provider";
import { remoteReady, subscribeAdmission } from "@/lib/native/admission";
import { usePins } from "@/lib/offline/PinProvider";
import { drainCursors, observePinCursors } from "./deviceProgress";
import { ReaderProfileProvider } from "./ReaderProfileContext";

const FIELDS = ["theme", "font_family", "font_size_px", "line_height", "column_width_ch", "hyphenation"] as const;
type Field = (typeof FIELDS)[number];
export type ReaderProfile = Pick<Schema<"ReaderProfileOut">, Field>;
type Value = ReaderProfile[Field];
type Preference = {value: Value; base: Value; conflict: Value | null; edit: string};
interface SavedProfile {
  account: ReaderProfile;
  edits: Partial<Record<Field, Preference>>;
}

function profileFields<T extends Partial<Record<Field, unknown>>>(source: T): Pick<T, Field> {
  const keys = Object.keys(source).filter((key): key is Field => FIELDS.some(field => field === key));
  // justify-type-assertion: picking existing keys preserves each field's type and optionality.
  return Object.fromEntries(keys.map(key => [key, source[key]])) as Pick<T, Field>;
}

export interface ReaderProfileCapability {
  readonly profile: ReaderProfile;
  readonly editable: boolean;
  readonly unavailableReason: string | null;
  setTheme(value: ReaderProfile["theme"]): void;
  setFontFamily(value: ReaderProfile["font_family"]): void;
  setHyphenation(value: ReaderProfile["hyphenation"]): void;
  setFontSize(value: number): void;
  setLineHeight(value: number): void;
  setColumnWidth(value: number): void;
}
const ReaderContext = createContext<ReaderProfileCapability | null>(null);
function status(state: SavedProfile) {
  const edits = Object.values(state.edits);
  return !edits.length ? "clean" : edits.some(edit => edit.conflict === null) ? "pending" : "blocked";
}
export function ReaderProvider({initialProfile, children}: {initialProfile: ReaderProfile; children: ReactNode}) {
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
  const [state, setState] = useState<SavedProfile>(() => ({account: profileFields(initialProfile), edits: {}}));
  const [optimistic, setOptimistic] = useState<Partial<ReaderProfile>>({});
  const [opened, setOpened] = useState(false);
  const initial = useRef(initialProfile);
  const optimisticEdits = useRef<Partial<Record<Field,string>>>({});
  const life = useRef<AbortController | null>(null);
  const queue = useRef(Promise.resolve());
  const wake = useRef<() => void>(() => {});
  const channel = useRef<BroadcastChannel | null>(null);
  const commit = useCallback(async (change: (state: SavedProfile) => SavedProfile | null) => {
    if (!local) return null;
    const signal = life.current?.signal;
    const saved = await updateDeviceWork<SavedProfile>(local, "profile", "preferences", previous => {
      const current = previous === null
        ? {account: profileFields(initial.current), edits: {}}
        : {account: profileFields(previous.account), edits: profileFields(previous.edits)};
      const value = change(current);
      const retiredFields = previous !== null && (
        Object.keys(current.account).length !== Object.keys(previous.account).length ||
        Object.keys(current.edits).length !== Object.keys(previous.edits).length
      );
      if (value === null && !retiredFields) return null;
      const next = value ?? current;
      return {value: next, status: status(next)};
    });
    if (saved && !signal?.aborted) setState(saved);
    return saved;
  }, [local]);
  useEffect(() => {
    if (!local) return;
    const store = local;
    const abort = new AbortController();
    life.current = abort;
    const updates = new BroadcastChannel("nexus-reader-profile-" + accountId);
    channel.current = updates;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let sending = false, requested = false, readAccount = true;
    function schedule(ms = 250) {
      if (abort.signal.aborted || !remoteReady()) return;
      requested = true;
      if (!sending) {clearTimeout(timer); timer = setTimeout(() => void sync(), ms);}
    }
    async function sync() {
      if (abort.signal.aborted || !remoteReady() || sending) return;
      sending = true; requested = false;
      let retry = false;
      try {
        await navigator.locks.request("nexus-profile-sync-" + accountId, {signal: abort.signal}, async () => {
          if (readAccount) {
            const {data} = await apiFetch<ApiJson<"/me/reader-profile","get">>("/api/me/reader-profile", {signal: abort.signal});
            if (abort.signal.aborted) return;
            const account = profileFields(data);
            await commit(current => JSON.stringify(current.account) === JSON.stringify(account) ? null : {...current, account});
            readAccount = false;
          }
          for (;;) {
            const [row] = await store.deviceRows("profile", {key: "preferences"});
            if (!row || abort.signal.aborted || !remoteReady()) break;
            const current: SavedProfile = JSON.parse(row.body);
            const queued = profileFields(current.edits);
            const field = (Object.keys(queued) as Field[]).find(name => queued[name]?.conflict === null);
            if (!field) break;
            const edit = queued[field]!;
            let account: ReaderProfile, conflict = false;
            try {
              const response = await apiFetch<ApiJson<"/me/reader-profile","patch">>("/api/me/reader-profile", {
                method: "PATCH", signal: abort.signal, body: JSON.stringify({expected:{[field]:edit.base}, changes:{[field]:edit.value}}),
              });
              account = profileFields(response.data);
            } catch (error) {
              if (!isApiError(error) || error.code !== "E_READER_PROFILE_CONFLICT" || !error.details?.current) throw error;
              account = profileFields(error.details.current as ReaderProfile);
              conflict = true;
            }
            if (abort.signal.aborted) return;
            await commit(latest => {
              const newer = latest.edits[field];
              const edits = {...latest.edits};
              if (newer?.edit === edit.edit && newer.value === account[field]) delete edits[field];
              else if (newer) edits[field] = conflict ? {...newer, conflict: account[field]} : {...newer, base: account[field]};
              return {account, edits};
            });
            updates.postMessage("updated");
          }
          await drainCursors(store, abort.signal);
        });
      } catch (error) {
        if (!abort.signal.aborted) {
          if (!isApiError(error) || isSameSystemApiDefect(error)) fail(error, "couldn’t sync reader settings.");
          retry = true;
        }
      } finally {
        sending = false;
        if (requested || retry) schedule(retry ? 5000 : 0);
      }
    }
    const resume = () => { readAccount = true; schedule(0); };
    const refresh = () => void commit(() => null).then(() => {
      if (!abort.signal.aborted) setOpened(true);
    }).catch(error => fail(error, "couldn’t read settings on this device."));
    const broadcastPosition = (event:Event) => updates.postMessage({position:(event as CustomEvent<string>).detail});
    window.addEventListener("nexus:reader-position-stored",broadcastPosition);
    updates.onmessage = ({data}) => {
      if (typeof data?.position === "string") window.dispatchEvent(new CustomEvent("nexus:reader-position-synced",{detail:data.position}));
      else refresh();
    };
    wake.current = () => schedule();
    refresh(); resume();
    const release = subscribeAdmission(resume);
    const cursorWake = () => schedule();
    window.addEventListener("nexus:reader-cursor", cursorWake);
    window.addEventListener("focus", resume);
    return () => {
      abort.abort(); clearTimeout(timer); updates.close(); channel.current = null;
      window.removeEventListener("nexus:reader-cursor",cursorWake);
      window.removeEventListener("nexus:reader-position-stored",broadcastPosition);
      release(); window.removeEventListener("focus", resume); wake.current = () => {};
    };
  }, [accountId, commit, fail, local]);
  const change = (field: Field, value: Value, choice?: "mine" | "account") => {
    const signal = life.current?.signal;
    if (!signal || signal.aborted) return;
    const serial = crypto.randomUUID();
    optimisticEdits.current[field] = serial;
    const offered = state.edits[field];
    setOptimistic(previous => ({...previous, [field]:value}));
    queue.current = queue.current.then(async () => {
      await commit(current => {
        const old = current.edits[field];
        if (choice && (!old || old.edit !== offered?.edit || old.conflict !== offered.conflict)) return null;
        const edits = {...current.edits};
        if (choice === "account") delete edits[field];
        else edits[field] = {value, base: choice === "mine" ? current.account[field] : old?.base ?? current.account[field],
          edit: serial, conflict: choice === "mine" ? null : old?.conflict ?? null};
        return {...current, edits};
      });
      if (!signal.aborted) {channel.current?.postMessage("updated"); wake.current();}
    }).catch(error => { if (!signal.aborted) fail(error, "couldn’t save reader settings on this device."); })
      .finally(() => {
        if (signal.aborted) return;
        setOptimistic(previous => {
          if (optimisticEdits.current[field] !== serial) return previous;
          const next = {...previous}; delete next[field]; return next;
        });
      });
  };
  const profile = {...state.account, ...Object.fromEntries(Object.entries(state.edits).map(([name,edit]) => [name,edit.value])), ...optimistic};
  const value = {profile, editable: opened, unavailableReason: opened ? null : "opening settings on this device.",
    setTheme: (v: ReaderProfile["theme"]) => change("theme",v), setFontFamily: (v: ReaderProfile["font_family"]) => change("font_family",v),
    setHyphenation: (v: ReaderProfile["hyphenation"]) => change("hyphenation",v),
    setFontSize: (v: number) => change("font_size_px",v), setLineHeight: (v: number) => change("line_height",v),
    setColumnWidth: (v: number) => change("column_width_ch",v)};
  return <ReaderContext.Provider value={value}><ReaderProfileProvider profile={profile}>{children}
    {(Object.entries(state.edits) as [Field,Preference][]).map(([field,edit]) => edit.conflict === null ? null :
      <Hold key={field} id={"reader-settings-"+field} attempt={0} line={{fact:`reader setting changed on another device.`,
        reason:`${field.replaceAll("_"," ")} · this device ${edit.value} · account ${edit.conflict}`}}
        verbs={[{label:"apply my change",commandKey:"ApplyReaderSetting",run:()=>change(field,edit.value,"mine")},
          {label:"use account setting",commandKey:"AdoptReaderSetting",run:()=>change(field,edit.conflict!,"account")}]} />)}
  </ReaderProfileProvider></ReaderContext.Provider>;
}
export function useReaderContext(): ReaderProfileCapability {
  const context = useContext(ReaderContext);
  if (!context) throw new Error("useReaderContext requires a ReaderProvider");
  return context;
}

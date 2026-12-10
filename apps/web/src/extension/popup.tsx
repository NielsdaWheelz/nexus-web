// The slip: the drop as the background tells it, painted. The popup never fetches and never
// stores; one port carries the view in and the reader's presses out. Firefox can preload this
// document on mousedown, so only actual focus says hello, and only once.
import "@/app/globals.css";
import "@/app/packagedFonts.css";
import { StrictMode, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { fnv1a } from "@/app/(authenticated)/stats/material";
import { Announcement } from "@/components/feedback/Announcement";
// Button's paint without Button, whose tooltip drags route drawings into the popup chunk.
import control from "@/components/ui/Control.module.css";
import { VIEW_PORT } from "@/extension/capture";
import type { Card, Slip as SlipView, ViewCommand, ViewMessage } from "@/extension/drop";
import styles from "./popup.module.css";

const dark = matchMedia("(prefers-color-scheme: dark)");
const theme = () => { document.documentElement.dataset.theme = dark.matches ? "dark" : "light"; };
theme();
dark.addEventListener("change", theme);

type Screen = { kind: "Waiting" } | { kind: "Showing"; view: ViewMessage } | { kind: "Lost"; message: string };
/** All the popup still knows: rule 1 stores a click before the slip says added. */
const LOST = "the extension stopped answering. anything that said added is saved on this device. close this and open it again.";
let screen: Screen = { kind: "Waiting" };
const listeners = new Set<() => void>();
function show(next: Screen): void { screen = next; for (const listener of listeners) listener(); }
const subscribe = (listener: () => void) => { listeners.add(listener); return () => listeners.delete(listener); };

const port = browser.runtime.connect({ name: VIEW_PORT });
port.onMessage.addListener((message: object) => {
  // justify-type-assertion: the port reaches our same-build background only.
  show({ kind: "Showing", view: message as ViewMessage });
});
port.onDisconnect.addListener(() => show({ kind: "Lost", message: LOST }));
function post(command: ViewCommand): void {
  try { port.postMessage(command); } catch { show({ kind: "Lost", message: LOST }); }
}

const ownWindow = browser.windows.getCurrent();
let greeted = false;
function hello(): void {
  if (greeted || !document.hasFocus()) return;
  greeted = true;
  ownWindow.then(({ id }) => {
    if (id === undefined) throw new Error("popup has no browser window");
    post({ kind: "hello", window_id: id });
  }).catch(() => show({ kind: "Lost", message: "nexus can’t identify this browser window." }));
}
window.addEventListener("focus", hello);
hello();

/** A Slip carries no stage: drop.ts gives the word `not added` to a Refused record alone. */
const refused = (slip: SlipView) => slip.word === "not added";
/** Every slip is named: an untitled page by its site, a page with neither by a plain noun. */
const named = (card: Card) => card.title || card.site || "this page";

/** Nexus dates a work at its own precision (`2024`, `2024-03`, `2024-03-05`): a calendar date,
    not an instant, so it is read in utc and never gains a month or day it does not have. */
function dated(value: string): string | null {
  const date = new Date(value), bare = /^\d{4}(-\d{2}){0,2}$/.test(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString(undefined, { timeZone: bare ? "UTC" : undefined,
    year: "numeric", month: bare && value.length === 4 ? undefined : "short", day: bare && value.length < 10 ? undefined : "numeric" });
}

function Popup() {
  const now = useSyncExternalStore(subscribe, () => screen);
  switch (now.kind) {
    case "Waiting": return <main className={`${styles.popup} ${styles.waiting}`} aria-busy="true" />;
    case "Lost": return <main className={styles.popup}>
      <p className={styles.lost}>{now.message}</p>
      <Announcement text={now.message} level="Polite" />
    </main>;
    case "Showing": {
      const { primary, slips } = now.view;
      const first = slips.find(slip => slip.id === primary);
      const rest = slips.filter(slip => slip !== first);
      const moving = rest.filter(slip => !refused(slip));
      return <main className={styles.popup}>
        {first === undefined ? null : <Slip key={first.id} slip={first} />}
        {rest.length === 0 ? null : <ul className={styles.drop} aria-label="also in the drop">
          {[...rest.filter(refused), ...moving.slice(0, 5)].map(slip => <Row key={slip.id} slip={slip} />)}
        </ul>}
        {moving.length > 5 ? <p className={styles.more}>and {moving.length - 5} more</p> : null}
        {slips.length === 0 ? <p className={styles.empty}>nothing in the drop</p> : null}
      </main>;
    }
  }
}

function Slip({ slip }: { slip: SlipView }) {
  const titleId = useId();
  const article = useRef<HTMLElement>(null);
  const [picture, setPicture] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  const [pressed, setPressed] = useState<{ verb: "undo" | "add again"; status: string } | null>(null);
  const cover = slip.cover, covered = cover !== null;
  useEffect(() => {
    if (cover === null) return;
    const url = URL.createObjectURL(new Blob([cover.bytes], { type: cover.type }));
    setPicture(url);
    return () => { URL.revokeObjectURL(url); setPicture(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- justify-eslint-override: a slip's picture arrives once a port, and every later push clones the same bytes.
  }, [covered]);
  // Focus rests on the slip when it opens, never on undo, and returns when the verb holding it goes.
  const verbs = slip.verbs.join();
  useLayoutEffect(() => { if (document.activeElement === document.body) article.current?.focus(); }, [verbs]);
  const card = slip.card, title = named(card);
  const date = card.published === null ? null : dated(card.published);
  const dateline = [date, card.title ? card.site : null].filter(Boolean).join(" · ");
  // A press that moves the record holds until the slip's words change, so a push read before it
  // landed cannot offer it again. open and sign in hand the reader another window.
  const status = JSON.stringify([slip.word, slip.tail, slip.verbs]);
  function act(verb: SlipView["verbs"][number]): void {
    if (verb === "sign in") post({ kind: "sign_in" });
    else if (verb === "open") { if (slip.open_url !== null) void browser.tabs.create({ url: slip.open_url }); }
    else { post(verb === "undo" ? { kind: "undo", id: slip.id } : { kind: "again", id: slip.id }); setPressed({ verb, status }); }
  }
  const cloth = 1 + fnv1a(slip.url) % 8;
  return <article ref={article} className={styles.slip} aria-labelledby={titleId} tabIndex={-1} data-refused={refused(slip) || undefined}>
    <div className={styles.cover} aria-hidden="true" style={{ backgroundColor: `var(--cloth-${cloth})` }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- justify-eslint-override: a blob: url in an extension page, which next/image cannot serve. */}
      {picture === null || broken ? null : <img className={styles.picture} src={picture} alt="" onError={() => setBroken(true)} />}
    </div>
    <div className={styles.card}>
      <h1 id={titleId} className={styles.title}>{title}</h1>
      {card.byline === null ? null : <p className={styles.byline}>{card.byline}</p>}
      {dateline === "" ? null : <p className={styles.dateline}>{dateline}</p>}
    </div>
    <span className={styles.discs} aria-hidden="true">
      {slip.discs.map((disc, index) => <span key={index} className={styles.disc} data-disc={disc} />)}
    </span>
    <div className={styles.foot}>
      <Status slip={slip} />
      <Announcement text={slip.tail === null ? slip.word : `${slip.word}, ${slip.tail}`} level="Polite" />
      {slip.verbs.length === 0 ? null : <div className={styles.verbs}>
        {slip.verbs.map(verb => {
          const waiting = pressed?.verb === verb && pressed.status === status;
          return <button key={verb} type="button" className={verb === "sign in" ? `${control.control} ${control.strong}` : control.control}
            aria-disabled={waiting || undefined} onClick={() => { if (!waiting) act(verb); }}>{verb}</button>;
        })}
      </div>}
    </div>
  </article>;
}

function Row({ slip }: { slip: SlipView }) {
  return <li className={styles.row} data-refused={refused(slip) || undefined}>
    <p className={styles.rowTitle}>{named(slip.card)}</p>
    <Status slip={slip} />
  </li>;
}

function Status({ slip }: { slip: SlipView }) {
  return <p className={styles.status}>
    <span className={styles.word}>{slip.word}</span>{slip.tail === null ? null : <> <span className={styles.tail}>{slip.tail}</span></>}
  </p>;
}

createRoot(document.getElementById("root")!).render(<StrictMode><Popup /></StrictMode>);

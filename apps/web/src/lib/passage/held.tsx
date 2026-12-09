"use client";

import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";
import { parseBody, type NoteBody } from "@nexus/authored/body";
import type { Intent } from "@nexus/authored/commands";
import type { Line } from "@/components/feedback/stage";
import type { WritingRuntime } from "@/lib/notes/runtime";

export type Held =
  | { kind: "Text"; text: string }
  | { kind: "Passage"; text: string; source: string | null;
      ask(gloss: string): Line | null;
      cite: ((runtime: WritingRuntime) => Promise<{ ref: string; intents: Intent[] }>) | null };
type TakePassage = () => Extract<Held, { kind: "Passage" }> | null;
export class HeldCitationRefusal extends Error {
  constructor(readonly line: Line) { super(line.fact); }
}
const Offers = createContext<Map<string, TakePassage> | null>(null);

export function HeldProvider({ children }: { children: ReactNode }) {
  const [offers] = useState(() => new Map<string, TakePassage>());
  return <Offers value={offers}>{children}</Offers>;
}

function useOffers() {
  const offers = useContext(Offers);
  if (offers === null) throw new Error("held text requires a workspace");
  return offers;
}

export function useOfferHeld(paneId: string, take: TakePassage | null): void {
  const offers = useOffers();
  useLayoutEffect(() => {
    if (take === null) return;
    offers.set(paneId, take);
    return () => { if (offers.get(paneId) === take) offers.delete(paneId); };
  }, [offers, paneId, take]);
}

export function useTakeHeld(): (activePaneId: string | null) => Held | null {
  const offers = useOffers();
  return paneId => {
    const selected = document.getSelection()?.toString().trim() ?? "";
    const passage = paneId === null ? null : offers.get(paneId)?.();
    return passage ?? (selected === "" ? null : { kind: "Text", text: selected });
  };
}

export function heldBody(gloss: string, held: Held, citeRef: string | null): NoteBody {
  const before = gloss === "" ? [] : [{ type: "text", text: gloss }, { type: "hard_break" }];
  if (held.kind === "Text") return parseBody({ type: "body", content: [...before, { type: "text", text: held.text }] });
  if (citeRef === null) throw new Error("a passage note needs a citation");
  return parseBody({ type: "body", content: [...before,
    { type: "resource_embed", attrs: { resource_ref: citeRef, field: null, label: held.source ?? held.text } },
  ] });
}

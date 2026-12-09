import type { HighlightColor } from "@/lib/documentReader/model";

export type Lit = "Note" | "Ask" | "Card";
export type Subject =
  | { kind: "Fresh"; marked: HighlightColor | null }
  | { kind: "Reopened"; color: HighlightColor; noted: boolean; firstNote: boolean; placement: "placed" | "unlocated" | "unavailable" }
  | { kind: "Orphaned" };
export type Act =
  | { kind: "Mark"; color: HighlightColor } | { kind: "OpenFan" }
  | { kind: "OpenField"; lit: Lit } | { kind: "CloseField" }
  | { kind: "SaveNote" } | { kind: "OpenNote" } | { kind: "SaveFirstNote" }
  | { kind: "Ask" } | { kind: "MakeCard" } | { kind: "OpenMenu" };
export type Sign =
  | { state: "Ready"; act: Act; lit: boolean }
  | { state: "Refused"; reason: string; busy: boolean };
export type Legend = readonly [highlight: Sign, note: Sign, ask: Sign, card: Sign, more: Sign];

export function legend({subject, words, field, sticky, commit, blocked, canAsk, history}: {
  subject: Subject; words: boolean; field: Lit | null; sticky: HighlightColor;
  commit: "Mark" | "Note" | "Card" | null; blocked: string | null; canAsk: boolean; history: boolean;
}): Legend {
  const reason = commit !== null ? "the last action is still running."
    : subject.kind === "Orphaned" ? "this highlight was deleted." : blocked;
  const refused = (reason: string, busy = false): Sign => ({state: "Refused", reason, busy});
  if (reason !== null) return [refused(reason, commit === "Mark"), refused(reason, commit === "Note"),
    refused(reason), refused(reason, commit === "Card"), refused(reason)];

  const ready = (act: Act, lit = false): Sign => ({state: "Ready", act, lit});
  const fieldAct = (lit: "Note" | "Card"): Act => field === lit ? {kind: "CloseField"} : {kind: "OpenField", lit};
  const note: Act = subject.kind === "Reopened" ? {kind: subject.firstNote ? "SaveFirstNote" : "OpenNote"}
    : words ? {kind: "SaveNote"} : fieldAct("Note");
  return [
    ready(subject.kind === "Fresh" && subject.marked === null ? {kind: "Mark", color: sticky} : {kind: "OpenFan"}),
    ready(note, field === "Note"),
    canAsk ? ready({kind: "Ask"}, field === "Ask") : refused("asking isn’t available here."),
    history ? ready(words ? {kind: "MakeCard"} : fieldAct("Card"), field === "Card") : refused("opening local writing."),
    ready({kind: "OpenMenu"}),
  ];
}

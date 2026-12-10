import init, * as wasm from "../dist/text/nexus_text_wasm.js";

let loading: Promise<unknown> | undefined;
export function ready(bytes?: Uint8Array<ArrayBuffer>): Promise<unknown> {
  if (bytes !== undefined) return loading ??= Promise.resolve(wasm.initSync({module: bytes}));
  return loading ??= init().catch(error => {
    loading = undefined;
    throw error;
  });
}

function scalarText(text: string): string {
  if (!text.isWellFormed()) throw new TypeError("Quote contains a lone surrogate");
  return text;
}

export function normalize(text: string) {
  const result = wasm.normalize(scalarText(text));
  try { return {text: result.text, bounds: result.bounds}; }
  finally { result.free(); }
}

export class Normalizer {
  private readonly stream = new wasm.Normalizer();
  push(text: string, last: boolean): {normalized_text: string; start_offset: number; edits: [number, number][]} {
    const result = this.stream.push(scalarText(text), last);
    try {
      const deltas = result.edits;
      const edits: [number, number][] = [];
      for (let i = 0; i < deltas.length; i += 2) edits.push([deltas[i]!, deltas[i + 1]!]);
      return {normalized_text: result.normalized_text, start_offset: result.start_offset, edits};
    } finally {
      result.free();
      if (last) this.stream.free();
    }
  }
}

export function quote_context(text: string, start: number, end: number) {
  const result = wasm.quote_context(scalarText(text), start, end);
  try { return { prefix: result.prefix, suffix: result.suffix }; }
  finally { result.free(); }
}

export function passage_id(account: string, sourceRef: string, exact: string, prefix: string, suffix: string): string {
  return wasm.passage_id(account, scalarText(sourceRef), scalarText(exact), scalarText(prefix), scalarText(suffix));
}

export interface Source {
  text: string;
  fragment: number;
  base: number;
  start_cut: boolean;
  end_cut: boolean;
}

export interface Span {
  fragment: number;
  start: number;
  end: number;
}

export type Placed = { kind: "one"; span: Span } | { kind: "many" } | { kind: "none" } | { kind: "empty" };

export function place(sources: readonly Source[], hint: Span | null, exact: string, prefix: string, suffix: string): Placed {
  for (const source of sources) scalarText(source.text);
  const result = wasm.place(
    sources.map(s => new wasm.Source(s.text, s.fragment, s.base, s.start_cut, s.end_cut)),
    hint === null ? undefined : new wasm.Span(hint.fragment, hint.start, hint.end),
    scalarText(exact), scalarText(prefix), scalarText(suffix),
  );
  const [kind, fragment, start, end] = result;
  switch (kind) {
    case 0: return {kind: "one", span: {fragment: fragment!, start: start!, end: end!}};
    case 1: return {kind: "many"};
    case 2: return {kind: "none"};
    case 3: return {kind: "empty"};
    default: throw new Error("Invalid text placement result");
  }
}

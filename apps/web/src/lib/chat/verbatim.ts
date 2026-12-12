import type { Nodes, PhrasingContent, Root, Text } from "mdast";

export const MIN_WORDS = 6;

type Range = { start: number; end: number };

function words(text: string) {
  return [...text.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’\u2010\u2011-][\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*/gu)]
    .map(match => ({
      value: match[0].normalize("NFKC").toLowerCase().replaceAll("’", "'"),
      start: match.index,
      end: match.index + match[0].length,
    }));
}

/** The disjoint union of witnessed UTF-16 ranges, in original text coordinates. */
export function verbatimRuns(text: string, passages: readonly string[]): readonly Range[] {
  const input = words(text);
  if (input.length < MIN_WORDS) return [];
  const key = (values: readonly string[], index: number) => values.slice(index, index + MIN_WORDS).join("\0");
  // Every longer match is covered by its overlapping six-word windows.
  const windows = new Set<string>();
  for (const passage of passages) {
    const values = words(passage).map(word => word.value);
    for (let index = 0; index <= values.length - MIN_WORDS; index++) windows.add(key(values, index));
  }
  const values = input.map(word => word.value);
  const ranges: Range[] = [];
  for (let index = 0; index <= input.length - MIN_WORDS; index++) {
    if (!windows.has(key(values, index))) continue;
    const start = input[index].start, end = input[index + MIN_WORDS - 1].end;
    const previous = ranges.at(-1);
    if (previous && previous.end > start) previous.end = end;
    else ranges.push({ start, end });
  }
  return ranges;
}

type Match = (text: string, passages: readonly string[]) => readonly Range[];

function paint(block: PhrasingContent[], quotes: ReadonlyMap<string, string>, match: Match) {
  const passages = new Set<string>();
  const stretches: Text[][] = [[]];
  const collect = (nodes: PhrasingContent[]) => {
    for (const node of nodes) {
      const marker = node.data?.nexusCitationMarker;
      const quote = marker && quotes.get(marker.ordinal_text);
      if (quote) passages.add(quote);
      switch (node.type) {
        case "text": stretches.at(-1)!.push(node); break;
        case "emphasis":
        case "strong":
        case "delete": collect(node.children); break;
        default: if (stretches.at(-1)!.length) stretches.push([]);
      }
    }
  };
  collect(block);
  if (passages.size === 0) return;
  const replacements = new Map<Text, Text[]>();
  const cited = [...passages];
  for (const stretch of stretches) {
    const ranges = match(stretch.map(node => node.value).join(""), cited);
    let offset = 0;
    let index = 0;
    for (const node of stretch) {
      const end = offset + node.value.length;
      const parts: Text[] = [];
      let cursor = offset;
      while (ranges[index] && ranges[index].start < end) {
        const range = ranges[index];
        if (cursor < range.start) parts.push({ ...node, value: node.value.slice(cursor - offset, range.start - offset) });
        const stop = Math.min(end, range.end);
        parts.push({
          ...node,
          value: node.value.slice(Math.max(cursor, range.start) - offset, stop - offset),
          data: { ...node.data, hName: "span", hProperties: { "data-verbatim": "" } },
        });
        cursor = stop;
        if (range.end > end) break;
        index++;
      }
      if (parts.length) {
        if (cursor < end) parts.push({ ...node, value: node.value.slice(cursor - offset) });
        replacements.set(node, parts);
      }
      offset = end;
    }
  }
  const apply = (nodes: PhrasingContent[]): PhrasingContent[] => nodes.flatMap<PhrasingContent>(node => {
    if (node.type === "text") return replacements.get(node) ?? [node];
    if (node.type === "emphasis" || node.type === "strong" || node.type === "delete") node.children = apply(node.children);
    return [node];
  });
  if (replacements.size) block.splice(0, block.length, ...apply(block));
}

/** Runs after citation and passage ownership, and before translation to HTML. */
export function remarkVerbatim(quotes: ReadonlyMap<string, string>, match: Match = verbatimRuns) {
  return (tree: Root) => {
    const visit = (node: Nodes): void => {
      if (node.type === "paragraph" || node.type === "heading" || node.type === "tableCell") paint(node.children, quotes, match);
      else if ("children" in node) node.children.forEach(visit);
    };
    visit(tree);
  };
}

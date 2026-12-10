"use client";

// Shared row evidence, spoken names, verbs and notices; the phone keeps its two-line body.
import { useRef } from "react";
import { directLinkSource, itemLinkSource } from "@/lib/resourceGraph/links";

// Row parts: resource bodies, menus, and visible search status.
import { Fact, Failed } from "@/components/feedback/Fact";
import { Ruling } from "@/components/feedback/Ruling";
import { useThingMenu } from "@/components/menus/useThingMenu";
import AuthoredReadFailure from "@/components/notes/AuthoredReadFailure";
import { ExcerptText } from "@/components/resources/ResourceBody";
import { remoteArtwork } from "@/components/ui/Artwork";
import { isStaleBuild } from "@/lib/api/client";
import type { Schema } from "@/lib/api/wire";
import type { HereRow, MenuOrigin, Thing } from "@/lib/menus/subject";
import { isOwnedAuthoredResource, useAuthoredThingReader } from "@/lib/menus/useAuthoredThing";
import type { NexusRow } from "@/lib/nexus/model";
import { rowPrimaryText } from "@/lib/nexus/rowText";
import { NEXUS_COMMANDS } from "@/lib/nexus/query";
import { resourceAction, rowFacts, rowName } from "@/lib/nexus/rows";
import { parseResourceRef } from "@/lib/resourceGraph/resourceRef";
import type { ResourceItem } from "@/lib/resources/items";
import { resourceMetadataText } from "@/lib/resources/metadata";
import { SEARCH_ACTION_LABELS } from "@/lib/search/progress";
import type { NexusController } from "./useNexusController";
import styles from "./Nexus.module.css";

type Match = Schema<"SearchMatchOut">;

/** Passage-bodied items other than highlights are titled by their work and always show their window. */
function isPassage(item: ResourceItem): boolean {
  return item.preview.body.kind === "passage" && parseResourceRef(item.ref)?.scheme !== "highlight";
}

/** A match whose window lies inside the title underlines there and adds no line (the row never repeats its title). */
export function titleMatch(row: NexusRow, title: string, query = ""): Match | null {
  const needle = query.trim().toLowerCase();
  const localAt = needle ? title.toLowerCase().indexOf(needle) : -1;
  if (!row.item && localAt >= 0) {
    const start = Array.from(title.slice(0, localAt)).length;
    return { excerpt: { text: title, truncated_before: false, truncated_after: false },
      ranges: [{ start, end: start + Array.from(title.slice(localAt, localAt + needle.length)).length }] };
  }
  const match = row.match;
  if (!row.item || isPassage(row.item) || !match?.excerpt.text) return null;
  const at = title.indexOf(match.excerpt.text);
  if (at < 0) return null;
  const offset = Array.from(title.slice(0, at)).length;
  return { excerpt: { text: title, truncated_before: false, truncated_after: false },
    ranges: match.ranges.map(range => ({ start: range.start + offset, end: range.end + offset })) };
}

/** The evidence line: an absorbed passage's window, else the row's own window outside its title. */
export function rowEvidence(row: NexusRow, title: string): Match | null {
  const occurrence = row.matchingPassage;
  if (occurrence) return occurrence.match ?? { excerpt: { text: occurrence.item.label, truncated_before: false, truncated_after: false }, ranges: [] };
  if (!row.match?.excerpt.text || titleMatch(row, title)) return null;
  return row.match;
}

/** A single clamped line begins at its first match; preceding context cannot hide it at large text sizes. */
export function windowed(match: Match): Match {
  const first = match.ranges[0];
  if (!first || first.start === 0) return match;
  const points = Array.from(match.excerpt.text);
  const start = first.start;
  return {
    excerpt: { ...match.excerpt, text: points.slice(start).join(""), truncated_before: true },
    ranges: match.ranges.map(range => ({ start: range.start - start, end: range.end - start })),
  };
}

/** Literal matches share an axis. The browser owns first-strong direction, including mixed scripts. */
export function NexusConcordance({ row }: { row: NexusRow }) {
  const source = row.match ?? { excerpt: { text: row.label, truncated_before: false, truncated_after: false }, ranges: [] };
  // One display space per line control keeps both the line and every code-point range intact.
  const match = { ...source, excerpt: { ...source.excerpt, text: source.excerpt.text.replace(/[\t\n\v\f\r\u0085\u2028\u2029]/gu, " ") } };
  const first = match.ranges[0];
  const run = windowed(match);
  if (row.matchMethod === "semantic" || !first) return <span className={styles.concordanceRun} dir="auto"><ExcerptText excerpt={run.excerpt} match={run} /></span>;
  const points = Array.from(match.excerpt.text);
  let start = Math.max(0, first.start - 40);
  // Cut a partial word at the left, preserving the whitespace immediately before the match.
  if (start > 0) while (start < first.start && !/\s/u.test(points[start - 1]!)) start++;
  const after = { excerpt: { ...match.excerpt, text: points.slice(first.start).join(""), truncated_before: false },
    ranges: match.ranges.map(range => ({ start: range.start - first.start, end: range.end - first.start })) };
  return <span className={styles.concordance} dir="auto">
    {/* Direction must come from the whole excerpt, even when its first word was cut from view. */}
    <span className="sr-only" aria-hidden="true">{source.excerpt.text}</span>
    <span className={styles.concordancePlain}><ExcerptText excerpt={run.excerpt} match={run} /></span>
    <span className={styles.concordanceAxis}>
      <span className={styles.concordanceBefore}>{points.slice(start, first.start).join("")}</span>
      <span className={styles.concordanceRun}><ExcerptText excerpt={after.excerpt} match={after} /></span>
    </span>
  </span>;
}

/** In `/` lookup, a command row's first alias, shown and spoken after its title. */
export function nexusRowAlias(row: NexusRow, lookup: boolean): string | null {
  if (!lookup) return null;
  return Object.entries(NEXUS_COMMANDS).find(([id]) => row.key === `QuickAction:${id}`)?.[1].aliases[0] ?? null;
}

/** The gutter's glyph and the text cell: the title, then one supplement. */
export function NexusRowBody({ row, query }: { row: NexusRow; query: string }) {
  const Glyph = row.icon;
  const title = rowPrimaryText(row);
  const inline = titleMatch(row, title, query);
  const evidence = rowEvidence(row, title);
  const reason = row.action.kind === "Unavailable" ? row.action.reason : null;
  // An unavailable row keeps its facts and says why last, instead of any evidence.
  const facts = [rowFacts(row), reason].filter(Boolean).join(" · ");
  const shown = evidence && reason === null ? windowed(evidence) : null;
  return <>
    <span className={styles.gutter} aria-hidden="true">
      <Glyph size="1rem" aria-hidden="true" />
    </span>
    <span className={styles.text}>
      <span className={styles.title} title={title}>
        <bdi>{inline ? <ExcerptText excerpt={inline.excerpt} match={inline} /> : title}</bdi>
      </span>
      {shown ? <span className={styles.evidence}><ExcerptText excerpt={shown.excerpt} match={shown} /></span>
        : facts ? <span className={styles.facts}>{facts}</span> : null}
    </span>
  </>;
}

/** The row's spoken name: `here`, the title, facts, evidence and reason; a lookup command is its title and alias. */
export function nexusRowName(row: NexusRow, here: boolean, alias: string | null): string {
  if (row.name !== undefined) return rowName([row.name, alias, row.action.kind === "Unavailable" ? row.action.reason : null]);
  const title = rowPrimaryText(row);
  if (alias !== null) return rowName([title, alias]);
  return rowName([here ? "here" : null, title, rowFacts(row), rowEvidence(row, title)?.excerpt.text,
    row.matchingPassage ? resourceMetadataText(row.matchingPassage.item, row.matchingPassage.match_method) : null,
    row.action.kind === "Unavailable" ? row.action.reason : null]);
}

export function hasNexusMenu(row: NexusRow): boolean {
  const hasRef = row.secondary?.kind === "TargetMenu" && row.secondary.resourceRef !== null;
  const { item, actionOwner } = row;
  const body = item?.preview.body;
  const local = row.localMatch?.resource;
  return local !== undefined && isOwnedAuthoredResource(local)
    || Boolean(row.matchingPassage) || body?.kind === "passage" && body.capture_revision !== null
    || row.action.kind === "Available" && (item !== undefined || hasRef || row.key.startsWith("Destination:"))
    || item !== undefined && (actionOwner != null || itemLinkSource(item) !== null);
}

function sameActivation(opened: ResourceItem | undefined, current: ResourceItem | undefined) {
  const a = opened?.activation, b = current?.activation;
  return a?.kind === b?.kind && a?.href === b?.href && a?.resource_ref === b?.resource_ref && a?.field === b?.field;
}

export function useNexusMenu(controller: NexusController, rows: readonly NexusRow[], {
  returnFocus, showExcerpt,
}: { returnFocus?: MenuOrigin["returnFocus"]; showExcerpt?: (item: ResourceItem, opener: HTMLElement | null) => void } = {}) {
  const readAuthored = useAuthoredThingReader();
  const live = useRef({ controller, rows });
  live.current = { controller, rows };
  return useThingMenu(opener => {
    const row = rows.find(row => row.key === opener.dataset.nexusControl);
    if (!row) return null;
    const { item, actionOwner } = row;
    const authored = readAuthored(row.localMatch?.resource ?? null);
    const body = item?.preview.body;
    const summary = actionOwner?.kind === "Media" ? actionOwner.summary
      : body?.kind === "media" ? body.media_summary : null;
    const library = actionOwner?.kind === "Library" && item?.action_ref === `library:${actionOwner.library.id}`
      ? actionOwner.library : null;
    const thing: Thing = summary ? { kind: "Media", summary, href: `/media/${summary.media_id}`, playbackSource: null, knownDescriptor: null }
      : library ? { kind: "Library", library }
      : item && actionOwner?.kind === "Message" ? { kind: "Message", ref: item.action_ref, turn: actionOwner } : authored.thing();

    const stillShown = () => {
      const { controller: current, rows } = live.current;
      if (!opener.isConnected || !current.open || current.page !== controller.page || current.query !== controller.query
        || current.navigationToken !== controller.navigationToken) return null;
      const candidate = rows.find(candidate => candidate.key === row.key);
      return candidate && candidate.href === row.href && candidate.action.kind === row.action.kind
        && sameActivation(item, candidate.item) ? { current, candidate } : null;
    };

    const here: HereRow[] = [];
    const passage = row.matchingPassage?.item;
    if (passage) {
      const verb = "OpenMatchingPassage";
      const action = row.action.kind === "Unavailable" ? row.action : resourceAction(passage);
      here.push(action.kind === "Unavailable" ? { kind: "Blocked", verb, reason: action.reason }
        : { kind: "Available", verb, run() {
            const shown = stillShown();
            if (shown && sameActivation(passage, shown.candidate.matchingPassage?.item))
              shown.current.activate(action, { disposition: { kind: "Follow" } });
          } });
    }
    const capture = passage ?? item;
    if (showExcerpt && capture?.preview.body.kind === "passage" && capture.preview.body.capture_revision !== null)
      here.push({ kind: "Available", verb: "ShowExcerpt", run: ({ opener }) => showExcerpt(capture, opener) });

    const ref = row.secondary?.kind === "TargetMenu" ? row.secondary.resourceRef : null;
    return {
      head: { title: summary?.title ?? library?.name ?? row.label,
        cover: remoteArtwork(summary?.show?.image_url ?? (body?.kind === "named" ? body.image_url : null)) },
      thing,
      open: row.action.kind === "Unavailable" ? null : { kind: "Activate", activate(disposition) {
        const shown = stillShown();
        if (!shown || shown.candidate.action.kind !== "Available" || row.action.kind !== "Available"
          || shown.candidate.action.target.kind !== row.action.target.kind) return;
        shown.current.selectRow(row.key);
        shown.current.activate(row.action, { disposition }, row);
      } },
      link: item ? itemLinkSource(item) : directLinkSource(ref, row.label),
      here,
      revalidate: authored.owned ? authored.revalidate : item ? () => controller.revalidateResource(item) : () => {},
    };
  }, { returnFocus });
}

/** The first typed line stands alone; later lines name their class band. */
export function typedSideHead(row: NexusRow, first: string | null): string {
  return row.key === first ? row.rank.tier === "Latched" ? "usual" : ""
    : { Do: "do", Place: "places", Resource: "resources", Passage: "passages" }[row.class];
}

const SOURCE_NOUNS: Record<string, string> = { Hybrid: "related matches", Reference: "linked items", Direct: "destinations" };

/** The query's own facts, after its candidates: each failed source where its results would be,
 * then what the query and recent say. A refresh failure over shown data says nothing. */
export function NexusNotices({ controller, returnFocus, id, set }: {
  controller: NexusController; returnFocus: () => HTMLElement | null; id: string; set?: "Block" | "Apparatus";
}) {
  const { kind, text, action } = controller.searchProgress;
  const { blank, snapshot, readFailure, read } = controller.recentStatus;
  const back = () => returnFocus()?.focus({ preventScroll: true });
  return <section id={id} tabIndex={-1} className={styles.notices} aria-label="nexus notices">
    {set !== "Apparatus" && controller.localSearchFailures.map(({key, ...failure}) => <AuthoredReadFailure key={key} {...failure} noun="search results" />)}
    {[...controller.searchFailures].filter(([source]) => set === undefined || (set === "Apparatus") === (source === "Lexical" || source === "Hybrid")).map(([source, failure]) => source === "Reference" && failure.error.code === "E_NOT_FOUND"
      ? <Fact key={source} line={{ fact: "nothing in nexus matches that link." }} speak />
      : <Failed key={source} error={failure.error} noun={SOURCE_NOUNS[source] ?? "search results"}
        retry={isStaleBuild(failure.error) || failure.error.code === "E_INVALID_REQUEST" ? undefined
          : { run: () => controller.retry(source), busy: controller.retrying.has(source) }} />)}
    {set !== "Apparatus" && controller.lookupGuidance !== null ? <div id={`${id}-guidance`}><Fact line={{ fact: controller.lookupGuidance }} speak /></div> : null}
    {set === undefined && kind === "Pending" && !controller.groups.some(group => group.id === "Results" && group.rows.length > 0) ? <Ruling /> : null}
    {set !== "Apparatus" && (kind === "Notice" || set === undefined && kind === "Empty") ? <Fact key={text} line={{ fact: text }} speak verbs={action === null ? undefined : [{ label: SEARCH_ACTION_LABELS[action], commandKey: `search ${action}`, busy: controller.retrying.size > 0, run: () => {
      if (action === "related") controller.retryRelated();
      else controller.retrySearch();
      back();
    } }]} /> : null}
    {set === "Apparatus" || !blank ? null
      : snapshot === null ? readFailure ? <Fact line={{ fact: "couldn’t load recent items." }} speak verbs={[{ label: "retry", commandKey: "retry recent", run: read }]} /> : <Ruling />
      : snapshot.entries.length === 0 ? <Fact line={{ fact: "items you open will appear here." }} /> : null}
  </section>;
}

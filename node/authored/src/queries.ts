/** Closed local reads on both SQLite hosts. Search filters requested families and
 * the complete replicated scope revision before result pagination; live authored
 * links overlay those facts. Shared quote matching and exact temporary FTS checks
 * return separate literal evidence without rewriting canonical resource content.
 * Adjacency uses the exact (position,link_id) tuple, including prefix/equal keys. */
import { normalize } from "./rules.ts";
import { excerptTextParts, excerptView, scopeExcerpt, type ExcerptScope, type ExcerptNode } from "./excerpt.ts";
import { AUTHORED_INDEX_RANGE, type AuthoredQuery, type CapturedIndexDemand, type Change, type LinkState, type OutlineRange, type PassageState, type QueryResult, type QueryRow, type ResourceProjection, type SelectionCapture, type ResourceState, type PassageCapture } from "./types.ts";
import { validateLocalDate } from "./identity.ts";
import { foldFilterText } from "./filter.ts";
import { clippedHighlightFields, highlightFitsReading, ScopeQuoteScanner, SCOPE_SQL, SEARCH_FAMILIES, type ScopeInterval, type ScopeReading } from "./scope.ts";
const WORK_LABEL_SQL = "trim(substr(COALESCE(body_text,'')||char(10),1,instr(COALESCE(body_text,'')||char(10),char(10))-1))";
const WORK_ITEM = `'ref',ref,'label',CASE WHEN length(CAST(json_quote(label) AS BLOB))<=512 THEN label END,'work',json(work)`;
const WORK_KEYS = "r.ref,r.captured_lamport AS lamport,r.captured_replica AS replica";
const WORK_OPEN_TODO = "r.enabled=1 AND r.role='todo' AND r.lifecycle_state NOT IN ('done','cancelled')";
const WORK_ACTIVE_HABIT = "r.enabled=1 AND r.role='habit'";
const WORK_DUE = "(SELECT t.due_date FROM todos t WHERE t.ref=r.ref)";
const WORK_AGENDA = `(r.lifecycle_state IN ('doing_now','next_up') OR
  coalesce(${WORK_DUE}<=coalesce(date(?1,'+6 days'),'9999-12-31'),0))`;
const checkedHabit = (day: string) => `EXISTS(SELECT 1 FROM habit_checks h WHERE h.ref=r.ref AND h.checked=1${day})`;
const workWeek = (date: string) => `json_set(json_extract(r.projection_json,'$.work'),'$.habit_dates',
  json((SELECT json_group_array(h.local_date ORDER BY h.local_date) FROM habit_checks h
    WHERE h.ref=r.ref AND h.checked=1 AND h.local_date BETWEEN date(${date},'-6 days') AND ${date})))`;
export interface CompiledQuery { sql: string; params: (string | number | null)[] }
const COMPLETE_REGISTER_ROWS = 200;
const HIGHLIGHT_TEXT_FIELDS = ["prefix", "quote_exact", "suffix"] as const;
/** Literal stored capture; search supplies its authorized excerpt separately. */
export function capturedHighlightText(resource: ResourceProjection): string {
  if (resource.excerpt === null) throw new Error("Highlight projection lacks excerpt");
  if (resource.excerpt.kind === "table_summary") return "table excerpt";
  const parts = excerptTextParts(resource.excerpt.body);
  return parts.prefix + parts.exact + parts.suffix;
}
// Index fields separately so a selected word fragment remains independently searchable.
const HIGHLIGHT_SEARCH_SQL = HIGHLIGHT_TEXT_FIELDS.map(field =>
  `COALESCE(json_extract(projection_json,'$.selection.${field}'),'')`,
).join(" || ' ' || ");
export function searchExpression(text: string): string {
  return text.trim().split(/\s+/u).filter(Boolean).map(token => `"${token.replaceAll('"', '""')}"*`).join(" AND ");
}
export function adjacencyCursor(position: string, link_id: string): string {
  return JSON.stringify([position, link_id]);
}
function readAdjacencyCursor(cursor: string | null): [string, string] | null {
  if (cursor === null) return null;
  const pair: unknown = JSON.parse(cursor);
  if (!Array.isArray(pair) || pair.length !== 2 || pair.some(value => typeof value !== "string")) throw new TypeError("Invalid adjacency cursor");
  return [pair[0], pair[1]];
}
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export function pageTitle(title: string, local_date: string | null): string {
  if (title) return title;
  if (local_date === null) return "untitled page";
  return `${MONTHS[Number(local_date.slice(5,7))-1]} ${Number(local_date.slice(8,10))}, ${local_date.slice(0,4)}`;
}
/** Literal names alone receive name precedence; prose remains lexical evidence. */
export function searchName(resource: ResourceProjection): string | null {
  if (resource.kind === "page") return pageTitle(resource.title ?? "", resource.local_date);
  return resource.kind === "source" && /^(page|media|podcast|feed|message|contributor|library|oracle_reading):/u.test(resource.ref)
    ? resource.title : null;
}
export function searchNameMatch(resource: ResourceProjection, text: string): "exact" | "prefix" | "substring" | null {
  const name = searchName(resource)?.trim().toLowerCase();
  const query = text.trim().toLowerCase();
  return !name || !query ? null : name === query ? "exact" : name.startsWith(query) ? "prefix" : name.includes(query) ? "substring" : null;
}
const DAILY_TITLE_SQL = `(CASE CAST(substr(local_date,6,2) AS INTEGER) ${MONTHS.map((month,index)=>`WHEN ${index+1} THEN '${month}'`).join(" ")} END || ' ' || CAST(CAST(substr(local_date,9,2) AS INTEGER) AS TEXT) || ', ' || substr(local_date,1,4))`;
const SOURCE_PROJECTION_SQL = `json_object('ref',s.source_ref,'kind','source','authored_by_viewer',json('false'),'visible',json('true'),
  'body_pm_json',NULL,'body_text',NULL,'title',json_extract(s.state_json,'$.capture.value.label'),
  'local_date',NULL,'last_work_at_ms',NULL,'source_ref',s.source_ref,'source_publication',json_extract(s.state_json,'$.capture.value.publication'),
  'selection',NULL,'excerpt',NULL,'capture_revision',NULL,'color',NULL,'embedded_refs',json('[]'),'work',NULL)`;
// A passage's frozen source reference survives deletion. Resolve current authored
// availability only in the requested projection, never in its durable capture.
const PASSAGE_PROJECTION_SQL = `CASE WHEN substr(p.source_ref,1,instr(p.source_ref,':')-1) IN ('note_block','page','highlight')
  THEN json_set(p.projection_json,'$.local_source_available',json(CASE WHEN ${live("p.source_ref")} THEN 'true' ELSE 'false' END))
  ELSE p.projection_json END`;
const readable = (passageProjection = "p.projection_json") => `WITH readable AS (
  SELECT ref,json_set(projection_json,'$.authored_by_viewer',json('true')) AS projection_json FROM resources WHERE visible=1
  UNION ALL
  SELECT s.source_ref AS ref,${SOURCE_PROJECTION_SQL} AS projection_json
  FROM source_stubs s WHERE NOT EXISTS (SELECT 1 FROM resources r WHERE r.ref=s.source_ref) AND NOT EXISTS (SELECT 1 FROM passages p WHERE p.anchor_id=substr(s.source_ref,16) AND s.source_ref='passage_anchor:'||p.anchor_id)
  UNION ALL
  SELECT 'passage_anchor:'||p.anchor_id AS ref,${passageProjection} AS projection_json FROM passages p
)`;
const RESOLVE_LIMIT = 100;
// Unbound slots are NULL. The worker prepares a fresh statement; the native store clears used bindings.
const RESOLVE_SQL = `${readable(PASSAGE_PROJECTION_SQL)} SELECT projection_json,NULL AS link_json FROM readable WHERE ref IN (${Array(RESOLVE_LIMIT).fill("?").join(",")}) ORDER BY ref`;
/** Rebuild one FTS row from canonical presented content, on either SQLite host. */
export const PAGE_TITLE_SQL = `COALESCE(NULLIF(title,''),${DAILY_TITLE_SQL},'untitled page')`;
const PAGE_WORK_AT_SQL = "json_extract(projection_json,'$.last_work_at_ms')";
export const PAGE_WORK_RANK_SQL = `-coalesce(${PAGE_WORK_AT_SQL},0)`;
/** Rebuildable literal fields. Local resources and passages take precedence over their source stubs. */
export const LITERAL_SOURCE_SQL = `SELECT CASE WHEN kind='page' THEN ${PAGE_TITLE_SQL} ELSE title END AS title,body_text AS body,
  CASE WHEN kind='highlight' THEN json_extract(projection_json,'$.selection.quote_exact') END AS quote FROM resources WHERE ref=?1
  UNION ALL SELECT json_extract(projection_json,'$.title'),NULL,NULL FROM passages WHERE 'passage_anchor:'||anchor_id=?1
  UNION ALL SELECT json_extract(state_json,'$.capture.value.label'),NULL,NULL FROM source_stubs WHERE source_ref=?1 LIMIT 1`;
export const LITERAL_MISSING_SQL = `SELECT ref FROM (SELECT ref FROM resources UNION SELECT 'passage_anchor:'||anchor_id AS ref FROM passages UNION SELECT source_ref AS ref FROM source_stubs) r
  WHERE NOT EXISTS(SELECT 1 FROM literal_fields f WHERE f.ref=r.ref) ORDER BY ref LIMIT 128`;
export const LITERAL_WRITE_SQL = `INSERT INTO literal_fields(ref,title,body,quote) VALUES(?,?,?,?) ON CONFLICT(ref) DO UPDATE SET title=excluded.title,body=excluded.body,quote=excluded.quote`;
export function foldedFields(row: Record<string, unknown>): [string,string,string] {
  return [foldFilterText(String(row.title ?? "")), foldFilterText(String(row.body ?? "")), foldFilterText(String(row.quote ?? ""))];
}
const searchIndex = (source: string, predicate: string) => `${source}, indexed AS (
  SELECT ref,projection_json,json_extract(projection_json,'$.kind') AS kind,
  json_extract(projection_json,'$.title') AS title,json_extract(projection_json,'$.local_date') AS local_date FROM readable
) INSERT INTO search_documents(ref,text) SELECT ref,CASE kind
  WHEN 'page' THEN COALESCE(NULLIF(title,''),${DAILY_TITLE_SQL},'untitled page')
  WHEN 'note' THEN COALESCE(json_extract(projection_json,'$.body_text'),'')
  WHEN 'highlight' THEN ${HIGHLIGHT_SEARCH_SQL} || ' ' || COALESCE(json_extract(projection_json,'$.body_text'),'')
  ELSE COALESCE(title,'') END FROM indexed WHERE ${predicate} ON CONFLICT(ref) DO UPDATE SET text=excluded.text WHERE search_documents.text IS NOT excluded.text`;
export const SEARCH_INDEX_SQL = searchIndex(readable(), "ref=?");
export const SEARCH_REMOVE_SQL = `${readable()} DELETE FROM search_documents WHERE ref=?1 AND NOT EXISTS(SELECT 1 FROM readable WHERE readable.ref=?1)`;

function live(ref: string): string {
  return `(EXISTS(SELECT 1 FROM resources r WHERE r.ref=${ref} AND r.visible=1) OR (NOT EXISTS(SELECT 1 FROM resources r WHERE r.ref=${ref}) AND (EXISTS(SELECT 1 FROM source_stubs s WHERE s.source_ref=${ref}) OR (substr(${ref},1,15)='passage_anchor:' AND EXISTS(SELECT 1 FROM passages capture WHERE capture.anchor_id=substr(${ref},16))))))`;
}
const INCIDENT = `
  SELECT l.link_id,l.endpoint_a,l.endpoint_b,l.position_a AS position,l.state_json AS position_json,l.endpoint_b AS other_ref
  FROM links l INDEXED BY links_a WHERE l.endpoint_a=?1 AND l.visible=1 AND l.link_id<>COALESCE((SELECT exclude_link_id FROM bound),'') AND ${live("?1")} AND ${live("l.endpoint_b")}
  UNION ALL
  SELECT l.link_id,l.endpoint_a,l.endpoint_b,l.position_b AS position,l.state_json AS position_json,l.endpoint_a AS other_ref
  FROM links l INDEXED BY links_b WHERE l.endpoint_b=?1 AND l.visible=1 AND l.link_id<>COALESCE((SELECT exclude_link_id FROM bound),'') AND ${live("?1")} AND ${live("l.endpoint_a")}`;
const boundedReadable = (passageProjection = "p.projection_json") => `
  SELECT r.ref,json_set(r.projection_json,'$.authored_by_viewer',json('true')) AS projection_json FROM wanted w CROSS JOIN resources r ON r.ref=w.ref WHERE r.visible=1
  UNION ALL
  SELECT s.source_ref AS ref,${SOURCE_PROJECTION_SQL} AS projection_json
  FROM wanted w CROSS JOIN source_stubs s ON s.source_ref=w.ref WHERE NOT EXISTS(SELECT 1 FROM resources r WHERE r.ref=w.ref) AND NOT EXISTS(SELECT 1 FROM passages p WHERE p.anchor_id=substr(w.ref,16) AND w.ref='passage_anchor:'||p.anchor_id)
  UNION ALL
  SELECT 'passage_anchor:'||p.anchor_id AS ref,${passageProjection} AS projection_json
  FROM wanted w CROSS JOIN passages p ON p.anchor_id=substr(w.ref,16) WHERE w.ref='passage_anchor:'||p.anchor_id`;
const stagingSearch = `WITH wanted(ref) AS MATERIALIZED(SELECT value FROM json_each(?)),readable AS NOT MATERIALIZED(${boundedReadable()})`;
export const SEARCH_STAGE_INDEX_SQL = searchIndex(stagingSearch, "true");
export const SEARCH_STAGE_REMOVE_SQL = `${stagingSearch} DELETE FROM search_documents WHERE ref IN (SELECT ref FROM wanted EXCEPT SELECT ref FROM readable)`;
const SEARCH_FAMILY = `CASE substr(d.ref,1,instr(d.ref,':')-1)
  WHEN 'note_block' THEN 'notes' WHEN 'page' THEN 'notes' WHEN 'highlight' THEN 'highlights'
  WHEN 'passage_anchor' THEN 'saved_passages' WHEN 'media' THEN 'documents' WHEN 'podcast' THEN 'documents' WHEN 'feed' THEN 'documents'
  WHEN 'message' THEN 'messages' WHEN 'contributor' THEN 'people'
  WHEN 'library' THEN 'libraries' WHEN 'oracle_reading' THEN 'readings' END`;
const SEARCH_SQL = `WITH wanted AS MATERIALIZED(
  SELECT d.ref FROM search_fts f CROSS JOIN search_documents d ON d.rowid=f.rowid
  WHERE search_fts MATCH ?1 AND (?2 IS NULL OR ${SEARCH_FAMILY} IN (SELECT value FROM json_each(?2)))
    AND d.ref>?3 ORDER BY d.ref LIMIT ?4
),readable AS NOT MATERIALIZED(${boundedReadable()})
  SELECT r.projection_json,NULL AS link_json,p.state_json AS passage_json FROM readable r
  LEFT JOIN passages p ON r.ref='passage_anchor:'||p.anchor_id ORDER BY r.ref`;
// SQLite lower() is ASCII-only. Inspect bounded literal-name batches in the shared
// owner, independently of FTS, then retain only the admitted best eight names.
const SEARCH_NAMES_SQL = `WITH wanted AS MATERIALIZED(
  SELECT d.ref FROM (
    SELECT ref FROM resources WHERE kind='page' AND visible=1
    UNION SELECT source_ref AS ref FROM source_stubs
      WHERE NOT EXISTS(SELECT 1 FROM resources r WHERE r.ref=source_stubs.source_ref)
  ) d WHERE (?1 IS NULL OR ${SEARCH_FAMILY} IN (SELECT value FROM json_each(?1)))
    AND d.ref>?2 ORDER BY d.ref LIMIT 100
),readable AS NOT MATERIALIZED(${boundedReadable()})
  SELECT r.projection_json,NULL AS link_json,NULL AS passage_json FROM readable r
  ORDER BY r.ref`;
// Held rows need current scoped evidence admission even when a new top eight omits
// them. Exact ref reads remain bounded and use the same name/lexical proof below.
const SEARCH_ADMISSION_SQL = `WITH wanted AS MATERIALIZED(
  SELECT d.ref FROM (SELECT value AS ref FROM json_each(?1)) d
    WHERE ?3 IS NULL OR ${SEARCH_FAMILY} IN (SELECT value FROM json_each(?3))
),readable AS NOT MATERIALIZED(${boundedReadable()})
  SELECT r.projection_json,NULL AS link_json,p.state_json AS passage_json,
    EXISTS(SELECT 1 FROM search_fts f CROSS JOIN search_documents d ON d.rowid=f.rowid
      WHERE search_fts MATCH ?2 AND d.ref=r.ref) AS lexical_match
  FROM readable r LEFT JOIN passages p ON r.ref='passage_anchor:'||p.anchor_id
  ORDER BY r.ref`;
const SEARCH_SCOPE_CTES = `requested(scope_ref) AS (SELECT value FROM json_each(?1)),
  revision(value) AS (SELECT active_revision FROM scope_state WHERE singleton=1),
  reading_targets AS (
    SELECT f.owner_ref,f.target_ref FROM requested q JOIN scope_facts f ON f.owner_ref=q.scope_ref
    WHERE f.revision=(SELECT value FROM revision) AND f.kind IN ('media_member','library_member')
  ),
  members AS MATERIALIZED(
    SELECT DISTINCT f.owner_ref,r.* FROM reading_targets f
    JOIN scope_readings r ON r.revision=(SELECT value FROM revision) AND r.reading_ref=f.target_ref
    WHERE NOT EXISTS(SELECT 1 FROM scope_revocations v WHERE v.scope_ref=r.reading_ref)
  )`;
const SEARCH_SCOPE_AVAILABLE_SQL = `WITH ${SEARCH_SCOPE_CTES}
  SELECT active_revision AS revision,active_revision IS NOT NULL AND NOT EXISTS(
    SELECT 1 FROM requested q WHERE EXISTS(SELECT 1 FROM scope_revocations v WHERE v.scope_ref=q.scope_ref)
      OR NOT EXISTS(SELECT 1 FROM scope_facts f WHERE f.revision=active_revision AND f.kind='scope' AND f.owner_ref=q.scope_ref)
  ) AND NOT EXISTS(
    SELECT 1 FROM members r WHERE r.reading_ref<>r.source_ref AND (r.body_generation IS NULL OR r.source_generation IS NULL)
  ) AS available FROM scope_state WHERE singleton=1`;
const SEARCH_SCOPED_SQL = `WITH ${SEARCH_SCOPE_CTES},
  scope_highlights(ref) AS NOT MATERIALIZED(
    SELECT h.ref FROM resources h WHERE h.kind='highlight' AND h.visible=1 AND (
      EXISTS(SELECT 1 FROM members m WHERE h.source_ref IN (m.reading_ref,m.source_ref)))
  ),linked_notes(ref) AS NOT MATERIALIZED(
    SELECT n.ref FROM resources n JOIN links l ON (l.endpoint_a=n.ref OR l.endpoint_b=n.ref)
    WHERE n.kind IN ('note','page') AND n.visible=1 AND l.visible=1 AND ${live("l.endpoint_a")} AND ${live("l.endpoint_b")}
      AND (CASE WHEN l.endpoint_a=n.ref THEN l.endpoint_b ELSE l.endpoint_a END IN (
        SELECT reading_ref FROM members
        UNION SELECT peer.owner_ref FROM scope_facts peer JOIN members m ON m.reading_ref=peer.target_ref
          WHERE peer.revision=(SELECT value FROM revision) AND peer.kind='highlight_member'
        UNION SELECT h.ref FROM scope_highlights h JOIN resources r ON r.ref=h.ref
          WHERE EXISTS(SELECT 1 FROM members m WHERE r.source_ref IN (m.reading_ref,m.source_ref))))
  ),scope_refs(ref) AS NOT MATERIALIZED(
    SELECT ref FROM scope_highlights UNION SELECT ref FROM linked_notes
    UNION SELECT 'passage_anchor:'||p.anchor_id FROM passages p WHERE p.source_ref IN (SELECT ref FROM linked_notes UNION SELECT ref FROM scope_highlights)
      OR EXISTS(SELECT 1 FROM members m WHERE p.source_ref IN (m.reading_ref,m.source_ref)
        OR EXISTS(SELECT 1 FROM scope_facts owner WHERE owner.revision=m.revision AND owner.kind='source_alias' AND owner.owner_ref=p.source_ref AND owner.target_ref=m.source_ref))
  ),wanted AS MATERIALIZED(
    SELECT d.ref FROM search_fts f CROSS JOIN search_documents d ON d.rowid=f.rowid
    WHERE search_fts MATCH ?2 AND (?3 IS NULL OR ${SEARCH_FAMILY} IN (SELECT value FROM json_each(?3)))
      AND EXISTS(SELECT 1 FROM scope_refs scoped WHERE scoped.ref=d.ref) AND d.ref>?4 ORDER BY d.ref LIMIT ?5
  ),readable AS NOT MATERIALIZED(${boundedReadable()})
  SELECT r.projection_json,NULL AS link_json,p.state_json AS passage_json FROM readable r
  LEFT JOIN passages p ON r.ref='passage_anchor:'||p.anchor_id ORDER BY r.ref`;
// The picker asks about this batch alone. Permanent pair identity includes old
// bindings, so the indexed endpoint pair supplies the visible existing link.
const SEARCH_EXISTING_LINKS_SQL = `SELECT r.value AS ref,l.state_json FROM json_each(?2) r
  JOIN links l ON l.endpoint_a=min(?1,r.value) AND l.endpoint_b=max(?1,r.value) WHERE l.visible=1`;
const SEARCH_LINKS_SQL = `WITH ${SEARCH_SCOPE_CTES},wanted(ref) AS (SELECT value FROM json_each(?2)),peers AS (
  SELECT w.ref AS owner_ref,CASE WHEN l.endpoint_a=w.ref THEN l.endpoint_b ELSE l.endpoint_a END AS ref
  FROM wanted w JOIN links l ON l.endpoint_a=w.ref OR l.endpoint_b=w.ref
  LEFT JOIN resources h ON h.ref=CASE WHEN l.endpoint_a=w.ref THEN l.endpoint_b ELSE l.endpoint_a END AND h.kind='highlight' AND h.visible=1
  WHERE l.visible=1 AND ${live("l.endpoint_a")} AND ${live("l.endpoint_b")}
    AND (EXISTS(SELECT 1 FROM members m WHERE (m.reading_ref=CASE WHEN l.endpoint_a=w.ref THEN l.endpoint_b ELSE l.endpoint_a END OR h.source_ref IN (m.reading_ref,m.source_ref)))
      OR EXISTS(SELECT 1 FROM scope_facts peer JOIN members m ON m.reading_ref=peer.target_ref
        WHERE peer.revision=(SELECT value FROM revision) AND peer.kind='highlight_member'
          AND peer.owner_ref=CASE WHEN l.endpoint_a=w.ref THEN l.endpoint_b ELSE l.endpoint_a END))
) SELECT p.owner_ref,p.ref,r.projection_json,
  EXISTS(SELECT 1 FROM scope_facts peer JOIN members m ON m.reading_ref=peer.target_ref
    WHERE peer.revision=(SELECT value FROM revision) AND peer.kind='highlight_member' AND peer.owner_ref=p.ref) AS external_member,
  json_array(p.owner_ref,p.ref) AS cursor_json FROM peers p
  LEFT JOIN resources r ON r.ref=p.ref AND r.visible=1 AND r.kind='highlight'
  WHERE (p.owner_ref,p.ref)>(COALESCE(json_extract(?3,'$[0]'),''),COALESCE(json_extract(?3,'$[1]'),''))
  ORDER BY p.owner_ref,p.ref LIMIT 100`;
const SEARCH_READINGS_SQL = `WITH ${SEARCH_SCOPE_CTES}
  SELECT m.reading_ref,m.source_ref,m.source_kind,m.body_generation,m.source_generation,
    1 AS linked_allowed,
    EXISTS(SELECT 1 FROM scope_text_complete c WHERE c.revision=m.revision AND c.reading_ref=m.reading_ref) AS complete,
    json_quote(m.reading_ref) AS cursor_json
  FROM members m WHERE m.reading_ref IN (SELECT value FROM json_each(?2)) OR (
    (m.source_ref IN (SELECT value FROM json_each(?2)) OR EXISTS(SELECT 1 FROM scope_facts owner WHERE owner.revision=m.revision AND owner.kind='source_alias' AND owner.owner_ref IN (SELECT value FROM json_each(?2)) AND owner.target_ref=m.source_ref))
    AND (m.reading_ref=m.source_ref OR NOT EXISTS(SELECT 1 FROM members root WHERE root.reading_ref=m.source_ref)))
  GROUP BY m.reading_ref HAVING m.reading_ref>COALESCE(json_extract(?3,'$'),'') ORDER BY m.reading_ref LIMIT 100`;
// All-scope discovery admits only independently authorized workspace readings.
const SEARCH_WORKSPACE_READINGS_SQL = `SELECT r.reading_ref,r.source_ref,r.source_kind,r.body_generation,r.source_generation,
    0 AS linked_allowed,
    EXISTS(SELECT 1 FROM scope_text_complete c WHERE c.revision=r.revision AND c.reading_ref=r.reading_ref) AS complete,
    json_quote(r.reading_ref) AS cursor_json
  FROM scope_readings r WHERE r.revision=(SELECT active_revision FROM scope_state WHERE singleton=1)
    AND r.source_ref IN (SELECT value FROM json_each(?1))
    AND NOT EXISTS(SELECT 1 FROM scope_revocations v WHERE v.scope_ref=r.reading_ref)
    AND EXISTS(SELECT 1 FROM scope_facts workspace WHERE workspace.revision=r.revision
      AND workspace.kind='workspace_member' AND workspace.owner_ref=r.reading_ref)
    AND (r.reading_ref=r.source_ref OR NOT EXISTS(
      SELECT 1 FROM scope_readings root WHERE root.revision=r.revision AND root.reading_ref=r.source_ref
        AND NOT EXISTS(SELECT 1 FROM scope_revocations v WHERE v.scope_ref=root.reading_ref)
        AND EXISTS(SELECT 1 FROM scope_facts workspace WHERE workspace.revision=root.revision
          AND workspace.kind='workspace_member' AND workspace.owner_ref=root.reading_ref)))
    AND r.reading_ref>COALESCE(json_extract(?2,'$'),'') ORDER BY r.reading_ref LIMIT 100`;
const SEARCH_INTERVALS_SQL = `SELECT interval_key,reading_ref,fragment_id,fragment_idx,start_offset,end_offset,purpose,start_cut,end_cut
    ,json_array(reading_ref,interval_key) AS cursor_json
  FROM scope_intervals WHERE revision=(SELECT active_revision FROM scope_state WHERE singleton=1)
    AND reading_ref IN (SELECT value FROM json_each(?1))
    AND (reading_ref,interval_key)>(COALESCE(json_extract(?2,'$[0]'),''),COALESCE(json_extract(?2,'$[1]'),''))
  ORDER BY reading_ref,interval_key LIMIT 100`;
const SEARCH_ALIASES_SQL = `SELECT owner_ref,target_ref FROM scope_facts
  WHERE revision=(SELECT active_revision FROM scope_state WHERE singleton=1) AND kind='source_alias'
    AND owner_ref IN (SELECT value FROM json_each(?1))
  UNION SELECT reading_ref,source_ref FROM scope_readings
  WHERE revision=(SELECT active_revision FROM scope_state WHERE singleton=1)
    AND reading_ref IN (SELECT value FROM json_each(?1))`;
const SEARCH_ANNOTATION_OWNERS_SQL = `SELECT projection_json FROM resources WHERE kind='highlight' AND ref IN (SELECT value FROM json_each(?1)) ORDER BY ref`;
const SEARCH_RESOURCES_SQL = `SELECT ref,visible FROM resources WHERE kind='note' AND ref IN (SELECT value FROM json_each(?1)) ORDER BY ref`;
// Pick one positive window by its small cursor metadata before projecting text.
// The candidate scan may visit the reading, but never retains every overlap blob.
const SEARCH_QUOTE_WINDOWS_SQL = `WITH windows AS NOT MATERIALIZED(
  SELECT n.interval_key,n.start_offset AS chunk_start,i.fragment_id,i.start_offset AS raw_start,
    MAX(0,n.start_offset-length(?3)-1) AS lo,
    MIN(n.start_offset+length(n.normalized_text)+length(?2)+length(?4)+1,
      (SELECT tail.start_offset+length(tail.normalized_text) FROM scope_normalized tail
        WHERE tail.revision=n.revision AND tail.reading_ref=n.reading_ref AND tail.interval_key=n.interval_key ORDER BY tail.start_offset DESC LIMIT 1)) AS hi,
    i.start_cut,i.end_cut,n.revision,n.reading_ref,
    (SELECT tail.start_offset+length(tail.normalized_text) FROM scope_normalized tail
      WHERE tail.revision=n.revision AND tail.reading_ref=n.reading_ref AND tail.interval_key=n.interval_key ORDER BY tail.start_offset DESC LIMIT 1) AS total
  FROM scope_normalized n CROSS JOIN scope_intervals i ON i.revision=n.revision AND i.reading_ref=n.reading_ref AND i.interval_key=n.interval_key
  WHERE n.revision=(SELECT active_revision FROM scope_state WHERE singleton=1) AND n.reading_ref=?1
    AND (n.interval_key,n.start_offset)>(COALESCE(json_extract(?5,'$[0]'),''),COALESCE(json_extract(?5,'$[1]'),-1))
),selected AS MATERIALIZED(
  SELECT w.* FROM windows w WHERE instr((SELECT group_concat(piece,'') FROM (
    SELECT substr(c.normalized_text,MAX(w.lo-c.start_offset,0)+1,MIN(c.start_offset+length(c.normalized_text),w.hi)-MAX(c.start_offset,w.lo)) AS piece
    FROM scope_normalized c WHERE c.revision=w.revision AND c.reading_ref=w.reading_ref AND c.interval_key=w.interval_key
      AND c.start_offset>=COALESCE((SELECT MAX(first.start_offset) FROM scope_normalized first
        WHERE first.revision=w.revision AND first.reading_ref=w.reading_ref AND first.interval_key=w.interval_key AND first.start_offset<=w.lo),0)
      AND c.start_offset<w.hi ORDER BY c.start_offset
  )),?2)>0 ORDER BY w.interval_key,w.chunk_start LIMIT 1
),proved AS MATERIALIZED(
  SELECT s.*,(SELECT MAX(json_extract(prior.value,'$[0]')) FROM scope_normalized p,json_each(p.edits_json) prior
    WHERE p.revision=s.revision AND p.reading_ref=s.reading_ref AND p.interval_key=s.interval_key
      AND p.start_offset<=s.lo AND json_extract(prior.value,'$[0]')<s.lo) AS edit_before FROM selected s
)
SELECT t.interval_key,t.chunk_start,t.fragment_id,t.raw_start,t.lo,
  (SELECT group_concat(piece,'') FROM (
    SELECT substr(c.normalized_text,MAX(t.lo-c.start_offset,0)+1,MIN(c.start_offset+length(c.normalized_text),t.hi)-MAX(c.start_offset,t.lo)) AS piece
    FROM scope_normalized c WHERE c.revision=t.revision AND c.reading_ref=t.reading_ref AND c.interval_key=t.interval_key
      AND c.start_offset>=COALESCE((SELECT MAX(first.start_offset) FROM scope_normalized first
        WHERE first.revision=t.revision AND first.reading_ref=t.reading_ref AND first.interval_key=t.interval_key AND first.start_offset<=t.lo),0)
      AND c.start_offset<t.hi ORDER BY c.start_offset
  )) AS normalized_text,
  t.lo=0 AND t.start_cut AS start_cut,t.hi=t.total AND t.end_cut AS end_cut,
  (SELECT json_group_array(json(value)) FROM (
    SELECT e.value FROM scope_normalized c,json_each(c.edits_json) e
    WHERE c.revision=t.revision AND c.reading_ref=t.reading_ref AND c.interval_key=t.interval_key
      AND c.start_offset<=t.hi
      AND (json_extract(e.value,'$[0]') BETWEEN t.lo AND t.hi OR json_extract(e.value,'$[0]')=t.edit_before)
    ORDER BY json_extract(e.value,'$[0]')
  )) AS edits_json,json_array(t.interval_key,t.chunk_start) AS cursor_json
FROM proved t`;

/** Fixed host-local lexical evaluation; the single temporary row is never corpus
 * state and is cleared by the serialized query owner before and after use. */
export const SEARCH_MATCH_SQL = {
  search_match_create: `CREATE VIRTUAL TABLE IF NOT EXISTS temp.scope_search_match USING fts5(text,tokenize='unicode61 remove_diacritics 2')`,
  search_match_clear: `DELETE FROM temp.scope_search_match`,
  search_match_insert: `INSERT INTO temp.scope_search_match(text) VALUES(?)`,
  search_match_read: `SELECT bm25(scope_search_match) AS score FROM temp.scope_search_match WHERE scope_search_match MATCH ? LIMIT 1`,
} as const;
const EXCERPT_ROW_SQL = `SELECT projection_json,state_json,'selection' AS capture_kind FROM resources WHERE ref=?1 AND kind='highlight' AND visible=1
  UNION ALL SELECT ${PASSAGE_PROJECTION_SQL},p.state_json,'passage' AS capture_kind FROM passages p WHERE 'passage_anchor:'||p.anchor_id=?1`;
const EXCERPT_READING_SQL = `SELECT reading_ref,source_ref,body_generation,source_generation FROM scope_readings WHERE revision=(SELECT active_revision FROM scope_state) AND reading_ref=? AND NOT EXISTS(SELECT 1 FROM scope_revocations WHERE scope_ref=reading_ref)`;
const EXCERPT_INCOMPLETE_TABLE_SQL = `SELECT 1 AS incomplete FROM scope_facts
  WHERE revision=(SELECT active_revision FROM scope_state) AND kind='incomplete_table' AND owner_ref=?1
    AND json_extract(state_json,'$.fragment_id')=?2 AND (
      json_extract(state_json,'$.start_offset')<?4 AND json_extract(state_json,'$.end_offset')>?3
      OR json_extract(state_json,'$.start_offset')=json_extract(state_json,'$.end_offset') AND ?3<=json_extract(state_json,'$.start_offset') AND json_extract(state_json,'$.start_offset')<=?4)
  LIMIT 1`;
/** Every read shape is finite and packaged by content identity for the native host. */
export const SEARCH_READ_SQL = [SEARCH_SQL, SEARCH_NAMES_SQL, SEARCH_ADMISSION_SQL, SEARCH_SCOPE_AVAILABLE_SQL, SEARCH_SCOPED_SQL, SEARCH_LINKS_SQL, SEARCH_EXISTING_LINKS_SQL,
  SEARCH_READINGS_SQL, SEARCH_WORKSPACE_READINGS_SQL, SEARCH_INTERVALS_SQL, SEARCH_ALIASES_SQL, SEARCH_ANNOTATION_OWNERS_SQL, SEARCH_RESOURCES_SQL, SEARCH_QUOTE_WINDOWS_SQL, SCOPE_SQL.scope_source_alias, EXCERPT_ROW_SQL, EXCERPT_READING_SQL, EXCERPT_INCOMPLETE_TABLE_SQL] as const;
/** Each endpoint arm is an ordered index range with its own bound. The outer
 * merge sees at most twice the requested rows, including sparse live endpoints. */
function orderedIncident(where:string,direction:"ASC"|"DESC",limit:string,exclude:string,requireRootLive=true):string {
  return (["a","b"] as const).map(side=>{
    const other=side==="a"?"b":"a";
    const condition=where.replaceAll("POSITION",`l.position_${side}`);
    return `SELECT * FROM(SELECT l.link_id,l.endpoint_a,l.endpoint_b,l.position_${side} AS position,l.state_json AS position_json,l.endpoint_${other} AS other_ref FROM links l INDEXED BY links_${side} WHERE l.endpoint_${side}=?1 AND l.visible=1 AND l.link_id<>COALESCE(${exclude},'') AND ${requireRootLive?live("?1"):"1"} AND ${live(`l.endpoint_${other}`)} ${condition} ORDER BY l.position_${side} ${direction},l.link_id ${direction} LIMIT ${limit})`;
  }).join(" UNION ALL ");
}
function anchor(parameter:string,requireLive=true):string {
  return `SELECT link_id,CASE WHEN endpoint_a=?1 THEN position_a ELSE position_b END AS position FROM links WHERE link_id=${parameter} ${requireLive?"AND visible=1":""} AND(endpoint_a=?1 OR endpoint_b=?1)`;
}
function positions(query: Extract<AuthoredQuery,{kind:"positions"}>):CompiledQuery {
  const params:(string|number|null)[]=[query.ref,query.exclude_link_id];
  const at=query.at;
  if(at.kind==="tail")return {sql:`WITH selected AS(${orderedIncident("","DESC","1","?2",false)}) SELECT position_json FROM selected ORDER BY position DESC,link_id DESC LIMIT 1`,params};
  if(at.kind==="tie")return {sql:`WITH selected AS(${orderedIncident("AND POSITION=?3 AND l.link_id>?4","ASC","?5","?2",false)}) SELECT position_json,link_id AS cursor_json FROM selected ORDER BY position,link_id LIMIT ?5`,params:[...params,at.position,at.cursor??"",Math.max(1,Math.min(100,Math.floor(at.limit)))]};
  if(at.kind==="bounds")return {sql:`WITH lo AS(${orderedIncident("AND POSITION<?3","DESC","1","?2",false)}),hi AS(${orderedIncident("AND POSITION>?3","ASC","1","?2",false)}),first AS(SELECT * FROM lo ORDER BY position DESC,link_id DESC LIMIT 1),last AS(SELECT * FROM hi ORDER BY position,link_id LIMIT 1) SELECT position_json FROM(SELECT * FROM first UNION ALL SELECT * FROM last) ORDER BY position,link_id`,params:[...params,at.position]};
  const direction=at.side==="before"?"DESC":"ASC",comparison=at.side==="before"?"<":">";
  return {sql:`WITH anchor AS MATERIALIZED(${anchor("?3")}),neighbors AS(${orderedIncident(`AND(POSITION,l.link_id)${comparison}((SELECT position FROM anchor),(SELECT link_id FROM anchor))`,direction,"1","?2",false)}),nearest AS(SELECT * FROM neighbors ORDER BY position ${direction},link_id ${direction} LIMIT 1),selected AS(SELECT l.state_json AS position_json,CASE WHEN l.endpoint_a=?1 THEN l.position_a ELSE l.position_b END AS position,l.link_id FROM links l WHERE l.link_id=?3 AND EXISTS(SELECT 1 FROM anchor) UNION ALL SELECT position_json,position,link_id FROM nearest) SELECT position_json FROM selected ORDER BY position,link_id`,params:[...params,at.link_id]};
}

function eligibleChildren(endpoint: string, excluded: string): string {
  return (["a", "b"] as const).map(side => {
    const other = side === "a" ? "b" : "a";
    return `EXISTS(SELECT 1 FROM links l INDEXED BY links_${side} WHERE l.endpoint_${side}=${endpoint} AND l.visible=1 AND ${live(endpoint)} AND ${live(`l.endpoint_${other}`)} AND NOT (${excluded}))`;
  }).join(" OR ");
}

export const INCIDENT_LINKS_SQL = `SELECT state_json FROM (
  SELECT state_json FROM links INDEXED BY links_a WHERE endpoint_a=?1 AND visible=1 LIMIT 2
) UNION ALL SELECT state_json FROM (
  SELECT state_json FROM links INDEXED BY links_b WHERE endpoint_b=?1 AND visible=1 LIMIT 2
) LIMIT 2`;

/** One bounded graph proof. Structural ranks exclude traversed edges. Raw
 * cursor and anchor slices keep the existing command boundaries. */
function outlineWindow(query: Omit<Extract<AuthoredQuery, {kind: "outline_windows"}>, "ranges"> & OutlineRange): CompiledQuery {
  const limit = query.limit;
  const cursor = readAdjacencyCursor(query.cursor);
  const around = cursor === null && query.anchor_link_id !== null;
  const before = "CAST(?5/2 AS INTEGER)", after = "(?5-CAST(?5/2 AS INTEGER))";
  const branch = (["a", "b"] as const).map(side => {
    const other = side === "a" ? "b" : "a";
    return `SELECT l.link_id,l.position_${side} AS position,l.endpoint_${other} AS other_ref
      FROM links l INDEXED BY links_${side} WHERE l.endpoint_${side}=?1 AND l.visible=1
        AND ${live("?1")} AND ${live(`l.endpoint_${other}`)}
        AND NOT EXISTS(SELECT 1 FROM json_each(?6) excluded WHERE excluded.value=l.link_id)`;
  }).join(" UNION ALL ");
  const page = query.start_rank !== null
    ? `page_links AS MATERIALIZED(SELECT k.link_id,l.endpoint_a,l.endpoint_b,k.position,l.state_json AS position_json,k.other_ref
      FROM (SELECT * FROM branch_keys ORDER BY position,link_id LIMIT ?5 OFFSET ?8) k JOIN links l ON l.link_id=k.link_id)`
    : around ? `anchor AS MATERIALIZED(${anchor("?2", false)}),
    earlier_candidates AS(${orderedIncident("AND(POSITION,l.link_id)<((SELECT position FROM anchor),(SELECT link_id FROM anchor))", "DESC", before, "NULL")}),
    later_candidates AS(${orderedIncident("AND(POSITION,l.link_id)>=((SELECT position FROM anchor),(SELECT link_id FROM anchor))", "ASC", after, "NULL")}),
    earlier AS(SELECT * FROM earlier_candidates ORDER BY position DESC,link_id DESC LIMIT ${before}),
    later AS(SELECT * FROM later_candidates ORDER BY position,link_id LIMIT ${after}),
    page_links AS MATERIALIZED(SELECT * FROM earlier UNION ALL SELECT * FROM later)`
    : `page_candidates AS(${orderedIncident(cursor === null ? "" : "AND(POSITION,l.link_id)>(?3,?4)", "ASC", "?5", "NULL")}),
    page_links AS MATERIALIZED(SELECT * FROM page_candidates ORDER BY position,link_id LIMIT ?5)`;
  const previous = around ? `previous_candidates AS(${orderedIncident("AND(POSITION,l.link_id)<((SELECT position FROM raw_first),(SELECT link_id FROM raw_first))", "DESC", "1", "NULL")}),` : "";
  const previousCursor = around ? "CASE WHEN EXISTS(SELECT 1 FROM previous_candidates) THEN (SELECT link_id FROM raw_first) ELSE NULL END" : "NULL";
  const child = `CASE WHEN ${live("p.other_ref")} THEN (${eligibleChildren("p.other_ref", "l.link_id=p.link_id OR EXISTS(SELECT 1 FROM json_each(?6) excluded WHERE excluded.value=l.link_id)")}) ELSE NULL END`;
  const sole = (["a", "b"] as const).map(side =>
    `NOT EXISTS(SELECT 1 FROM links l INDEXED BY links_${side} WHERE l.endpoint_${side}=p.other_ref AND l.visible=1 AND l.link_id<>p.link_id)`).join(" AND ");
  // Internal part/ref/value_json records carry a resource projection or an edge
  // (raw/before/after/tail); only raw edges have child_available. The single meta
  // record carries next_cursor/previous_cursor. SQL's position/link_id/ref order
  // lets hosts assemble the public result without graph reads or host sorting.
  return {sql: `WITH branch_keys AS NOT MATERIALIZED(${branch}),${page},
    raw_first AS(SELECT position,link_id FROM page_links ORDER BY position,link_id LIMIT 1),${previous}
    kept AS MATERIALIZED(SELECT * FROM page_links p WHERE NOT EXISTS(SELECT 1 FROM json_each(?6) excluded WHERE excluded.value=p.link_id)),
    first_kept AS(SELECT position,link_id FROM kept ORDER BY position,link_id LIMIT 1),
    last_kept AS(SELECT position,link_id FROM kept ORDER BY position DESC,link_id DESC LIMIT 1),
    before_candidates AS(${orderedIncident("AND(POSITION,l.link_id)<((SELECT position FROM first_kept),(SELECT link_id FROM first_kept))", "DESC", "1", "?7", false)}),
    after_candidates AS(${orderedIncident("AND(POSITION,l.link_id)>((SELECT position FROM last_kept),(SELECT link_id FROM last_kept))", "ASC", "1", "?7", false)}),
    tail_candidates AS(${orderedIncident("", "DESC", "1", "?7", false)}),
    before_edge AS(SELECT * FROM before_candidates ORDER BY position DESC,link_id DESC LIMIT 1),
    after_edge AS(SELECT * FROM after_candidates ORDER BY position,link_id LIMIT 1),
    tail_edge AS(SELECT * FROM tail_candidates ORDER BY position DESC,link_id DESC LIMIT 1),
    edges(part,link_id,position,position_json,other_ref,child_available,sole_membership) AS MATERIALIZED(
      SELECT 'raw',p.link_id,p.position,p.position_json,p.other_ref,${child},(${sole}) FROM page_links p
      UNION ALL SELECT 'before',link_id,position,position_json,other_ref,NULL,NULL FROM before_edge
      UNION ALL SELECT 'after',link_id,position,position_json,other_ref,NULL,NULL FROM after_edge
      UNION ALL SELECT 'tail',link_id,position,position_json,other_ref,NULL,NULL FROM tail_edge),
    wanted(ref) AS(SELECT ?1 UNION SELECT other_ref FROM page_links),
    readable AS NOT MATERIALIZED(${boundedReadable(PASSAGE_PROJECTION_SQL)})
    SELECT 'resource' AS part,r.ref,r.projection_json AS value_json,NULL AS child_available,NULL AS sole_membership,
      NULL AS next_cursor,NULL AS previous_cursor,NULL AS position,NULL AS link_id,NULL AS total,NULL AS start_rank FROM readable r
    UNION ALL SELECT part,other_ref,position_json,child_available,sole_membership,NULL,NULL,position,link_id,NULL,NULL FROM edges
    UNION ALL SELECT 'meta',NULL,NULL,NULL,NULL,
      CASE WHEN (SELECT COUNT(*) FROM page_links)=?5 THEN (SELECT json_array(position,link_id) FROM page_links ORDER BY position DESC,link_id DESC LIMIT 1) ELSE NULL END,
      ${previousCursor},NULL,NULL,(SELECT count(*) FROM branch_keys),
      CASE WHEN EXISTS(SELECT 1 FROM first_kept) THEN
        ${query.start_rank !== null ? "?8" : "(SELECT count(*) FROM branch_keys WHERE (position,link_id)<((SELECT position FROM first_kept),(SELECT link_id FROM first_kept)))"} END
    ORDER BY part,position,link_id,ref`,
    params: [query.ref, query.anchor_link_id, cursor?.[0] ?? null, cursor?.[1] ?? null, limit, JSON.stringify(query.excluded_link_ids), query.entering_link_id,
      ...(query.start_rank === null ? [] : [query.start_rank])]};
}

/** A resource read depends only on its own row in the three readable families. */
export function changedResourceRefs(changes: readonly Change[]): string[] {
  const refs = new Set<string>();
  for (const change of changes) {
    for (const resource of change.resources) refs.add(resource.ref);
    for (const source of change.source_stubs) refs.add(source.source_ref);
    for (const passage of change.passages) refs.add(`passage_anchor:${passage.anchor_id}`);
  }
  return [...refs];
}

// Aggregate and rank observations share the store revision. Point reads can
// skip mutations proved to concern other resources.
export function invalidatesQuery(query: AuthoredQuery, corpusChanged: boolean, resourceRefs: readonly string[] | null): boolean {
  return corpusChanged && (query.kind !== "resource" || resourceRefs === null || resourceRefs.includes(query.ref));
}

/** Every compiled slice is executed in one host store turn, under one revision. */
export function compileOutlineWindows(query: Extract<AuthoredQuery, {kind: "outline_windows"}>): CompiledQuery[] {
  if (query.ranges.length === 0 || query.excluded_link_ids.length > 1000 ||
    query.ranges.some(range => !Number.isInteger(range.limit) || range.limit < 1 || range.limit > 48 ||
      range.start_rank !== null && (!Number.isSafeInteger(range.start_rank) || range.start_rank < 0 ||
        range.anchor_link_id !== null || range.cursor !== null))) throw new RangeError("Outline windows exceed bound");
  if (query.entering_link_id !== null && !query.excluded_link_ids.includes(query.entering_link_id)) throw new TypeError("Outline entering edge is not traversed");
  return query.ranges.map(range => outlineWindow({...query, ...range}));
}

/** Preserve order and headers only. A held slice joins current authorized presentation. */
function compileCapturedIndex(at: CapturedIndexDemand["at"], {
  members, order, group, visible, details, item, matches, params, source = "resources",
}: {
  members: string; order: string; group: string; visible: string; details: string; item: string;
  matches: string; params: string[]; source?: "resources" | "work_index";
}): CompiledQuery {
  const first = params.length + 1;
  switch (at.kind) {
    case "retain":
      return {sql: `INSERT INTO captured_index_orders(token,rank,ref,group_name)
        SELECT ?${first},row_number() OVER (ORDER BY ${order})-1,ref,${group} ${members}`, params: [...params,at.token]};
    case "held": {
      const {start, limit, token} = at;
      if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > AUTHORED_INDEX_RANGE)
        throw new RangeError("Invalid held index range");
      return {sql: `WITH slice AS (
        SELECT o.group_name,r.ref${details ? `,${details}` : ""} FROM captured_index_orders o LEFT JOIN ${source} r
          ON r.ref=o.ref AND ${visible}${matches}
          WHERE o.token=?${first} AND o.rank>=?${first + 1} AND o.rank<?${first + 1}+?${first + 2} ORDER BY o.rank)
        SELECT json_object('kind','held','start',?${first + 1},'items',json_group_array(
          CASE WHEN ref IS NULL THEN NULL ELSE json_object(${item}) END)) AS register FROM slice`,
        params: [...params,token,start,limit]};
    }
    case "successor":
    case "landing": {
      const token = `?${first}`, from = `?${first + 1}`;
      if (at.kind === "landing" && (!Number.isSafeInteger(at.rank) || at.rank < 0)) throw new RangeError("Invalid index landing rank");
      const eye = at.kind === "landing" ? from : `CASE WHEN ${from} IS NULL THEN -1
        ELSE (SELECT rank FROM captured_index_orders WHERE token=${token} AND ref=${from}) END`;
      const live = `FROM captured_index_orders o CROSS JOIN ${source} r ON r.ref=o.ref
        WHERE o.token=${token} AND ${visible}${matches}`;
      return {sql: `WITH eye(rank) AS (SELECT ${eye})
        SELECT json_object('kind','successor','from_rank',(SELECT rank FROM eye),'occurrence',json(coalesce(
          (SELECT json_object('ref',o.ref,'rank',o.rank) ${live} AND o.rank>=(SELECT rank FROM eye) ORDER BY o.rank LIMIT 1),
          (SELECT json_object('ref',o.ref,'rank',o.rank) ${live} AND o.rank<(SELECT rank FROM eye) ORDER BY o.rank DESC LIMIT 1)))) AS register`,
        params: [...params,at.token,at.kind === "landing" ? at.rank : at.ref]};
    }
    case "release": return {sql: "DELETE FROM captured_index_orders WHERE token=?", params: [at.token]};
  }
}

export function compileQuery(query: Exclude<AuthoredQuery, {kind: "search_preview" | "search_admission" | "outline_windows"}>): CompiledQuery {
  const limit = "limit" in query ? Math.max(1, Math.min(100, Math.floor(query.limit))) : 100;
  switch (query.kind) {
    case "page_register": {
      const worked = query.order === "worked";
      const needle = foldFilterText(query.text.trim());
      const visible = "r.kind='page' AND r.visible=1 AND r.local_date IS NULL";
      const match = needle ? " AND EXISTS(SELECT 1 FROM literal_fields f WHERE f.ref=r.ref AND instr(f.title,?1)>0)" : "";
      const base = `FROM resources AS r INDEXED BY ${worked ? "resources_worked" : "resources_register"} WHERE ${visible}`;
      const filtered = base + match;
      const params = needle ? [needle] : [];
      const first = params.length + 1;
      const order = `${worked ? PAGE_WORK_RANK_SQL + "," : ""}${PAGE_TITLE_SQL} COLLATE NOCASE,r.ref`;
      const label = "CASE WHEN length(CAST(json_quote(name) AS BLOB))<=512 THEN name END";
      const details = `${PAGE_TITLE_SQL} AS name,${PAGE_WORK_AT_SQL} AS last_work_at_ms`;
      const group = worked ? "''" : "upper(substr(name,1,1))";
      const item = `'ref',ref,'group',${group},'label',${label},'last_work_at_ms',last_work_at_ms`;
      if ("token" in query.at) return compileCapturedIndex(query.at, {
        members: filtered, order, group: worked ? "''" : `upper(substr(${PAGE_TITLE_SQL},1,1))`,
        visible, details, item: `'ref',ref,'group',group_name,'label',${label},'last_work_at_ms',last_work_at_ms`,
        matches: match, params,
      });
      switch (query.at.kind) {
        case "describe": {
          const groupCounts = worked ? "" : `,groups AS (SELECT count(*) AS size FROM (SELECT ${PAGE_TITLE_SQL} AS name ${filtered})
              GROUP BY substr(name,1,1) COLLATE NOCASE ORDER BY substr(name,1,1) COLLATE NOCASE)`;
          const groups = worked ? "json('[]')" : `json(CASE WHEN total>${COMPLETE_REGISTER_ROWS} THEN
                (SELECT json_group_array(size) FROM groups) ELSE '[]' END)`;
          return {sql: `WITH extent AS (SELECT (SELECT count(*) ${filtered}) AS total,(SELECT count(*) ${base}) AS source_total),
            slice AS (SELECT r.ref,${details} ${filtered} ORDER BY ${order}
              LIMIT (SELECT CASE WHEN total<=${COMPLETE_REGISTER_ROWS} THEN total ELSE 24 END FROM extent))${groupCounts}
            SELECT json_object('kind','description','total',total,'source_total',source_total,
              'groups',${groups},'items',json((SELECT json_group_array(json_object(${item})) FROM slice))) AS register FROM extent`, params};
        }
        case "range": {
          const {start,limit} = query.at;
          if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > AUTHORED_INDEX_RANGE)
            throw new RangeError("Invalid page register range");
          return {sql: `WITH slice AS (SELECT r.ref,${details} ${filtered} ORDER BY ${order}
              LIMIT ?${first} OFFSET ?${first+1})
            SELECT json_object('kind','range','start',?${first+1},'items',json_group_array(json_object(${item}))) AS register FROM slice`,
            params: [...params,limit,start]};
        }
        case "locate": {
          if (query.at.refs.length > 100) throw new RangeError("Too many page register locations");
          const target = `${worked ? "-coalesce(targets.last_work_at_ms,0)," : ""}targets.name COLLATE NOCASE,targets.ref`;
          return {sql: `WITH targets AS (SELECT r.ref,${details} ${filtered} AND r.ref IN (SELECT value FROM json_each(?${first}))),
            ranked AS (SELECT targets.*, (SELECT count(*) ${filtered} AND (${order}) < (${target})) AS rank FROM targets)
            SELECT json_object('kind','locations','items',json_group_array(json_object(${item},'rank',rank))) AS register FROM ranked`,
            params: [...params,JSON.stringify(query.at.refs)]};
        }
      }
    }
    case "outline_filter": {
      if (!Number.isSafeInteger(query.start) || query.start < 0 || !Number.isSafeInteger(query.limit) || query.limit < 1 || query.limit > 2048)
        throw new RangeError("Invalid index range");
      const needle = foldFilterText(query.text.trim());
      if (needle.length === 0) throw new RangeError("Outline filter requires text");
      const incident = (["a","b"] as const).map(side => {
        const peer = side === "a" ? "b" : "a";
        return `SELECT l.link_id,l.endpoint_${peer} AS other_ref,l.position_${side} AS position FROM links l INDEXED BY links_${side}
          WHERE l.endpoint_${side}=?1 AND l.visible=1 AND ${live("?1")} AND ${live(`l.endpoint_${peer}`)}`;
      }).join(" UNION ALL ");
      return {sql: `WITH incident AS NOT MATERIALIZED (${incident}),slice AS (SELECT link_id,other_ref FROM incident ORDER BY position,link_id LIMIT ?2 OFFSET ?3)
        SELECT (SELECT count(*) FROM incident) AS total,json_group_array(json_array(link_id,other_ref,
          EXISTS(SELECT 1 FROM literal_fields f WHERE f.ref=slice.other_ref AND (instr(f.title,?4)>0 OR instr(f.body,?4)>0 OR instr(f.quote,?4)>0)))) AS items FROM slice`,
        params: [query.parent_ref,query.limit,query.start,needle]};
    }
    case "register_label": return {sql:`WITH entry(name) AS (SELECT CASE kind WHEN 'page' THEN ${PAGE_TITLE_SQL} ELSE ${WORK_LABEL_SQL} END
      FROM resources WHERE ref=? AND visible=1 AND ((kind='page' AND local_date IS NULL) OR kind='note')),
      bounded AS (SELECT name,length(CAST(json_quote(name) AS BLOB))>16770000 AS oversized FROM entry)
      SELECT CASE WHEN NOT oversized THEN name END AS label,oversized FROM bounded`,params:[query.ref]};
    case "daily_index": {
      validateLocalDate(query.arrival);
      for (const date of query.retained) validateLocalDate(date);
      const params = [query.arrival, JSON.stringify(query.retained)];
      const pages = `FROM resources INDEXED BY resources_daily_pages WHERE kind='page' AND visible=1 AND local_date IS NOT NULL`;
      const taskDates = `SELECT t.completed_on FROM todos t INDEXED BY todo_completion_days
        JOIN resources r ON r.ref=t.ref WHERE t.completed_on IS NOT NULL AND r.visible=1`;
      // Seek the next distinct day; a single date can cover thousands of tasks.
      const calendar = `WITH RECURSIVE added(local_date) AS (SELECT ?1 UNION SELECT value FROM json_each(?2)),
        task_dates(local_date) AS (
          SELECT (${taskDates} ORDER BY t.completed_on DESC LIMIT 1)
          UNION ALL SELECT (${taskDates} AND t.completed_on<task_dates.local_date ORDER BY t.completed_on DESC LIMIT 1)
            FROM task_dates WHERE local_date IS NOT NULL
        ), recorded(local_date) AS MATERIALIZED (
          SELECT local_date ${pages}
          UNION SELECT local_date FROM task_dates WHERE local_date IS NOT NULL
          UNION SELECT h.local_date FROM habit_checks h JOIN resources r ON r.ref=h.ref WHERE h.checked=1 AND r.visible=1
        ), dates(local_date) AS MATERIALIZED (SELECT local_date FROM recorded UNION SELECT local_date FROM added)`;
      const item = `json_object('local_date',d.local_date,
        'ref',(SELECT ref ${pages} AND local_date=d.local_date),
        'recorded',json(CASE WHEN EXISTS (SELECT 1 FROM recorded r WHERE r.local_date=d.local_date) THEN 'true' ELSE 'false' END))`;
      const location = `json_set(${item},'$.rank',(SELECT count(*) FROM dates newer WHERE newer.local_date>d.local_date))`;
      switch (query.at.kind) {
        case "describe":
          return {sql: `${calendar}, extent AS (SELECT count(*) AS total FROM dates),
            sample AS (SELECT local_date FROM dates ORDER BY local_date DESC
              LIMIT (SELECT CASE WHEN total<=200 THEN total ELSE 24 END FROM extent))
            SELECT json_object('kind','description','total',total,'groups',json('[]'),
              'items',json((SELECT json_group_array(${item}) FROM sample d)),
              'months',json((SELECT json_group_array(json_array(month,days)) FROM (
                SELECT substr(local_date,1,7) AS month,sum(1 << (CAST(substr(local_date,9,2) AS INTEGER)-1)) AS days
                FROM dates WHERE total>200 GROUP BY month ORDER BY month DESC))),
              'attachments',json((SELECT json_group_array(${location}) FROM added d WHERE total>200))) AS register FROM extent`,
            params};
        case "range": {
          const {start, limit} = query.at;
          if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > AUTHORED_INDEX_RANGE)
            throw new RangeError("Invalid journal date range");
          return {sql: `${calendar}, slice AS (SELECT local_date FROM dates ORDER BY local_date DESC LIMIT ?3 OFFSET ?4)
            SELECT json_object('kind','range','start',?4,'items',json_group_array(${item})) AS register FROM slice d`,
            params: [...params, limit, start]};
        }
        case "locate": {
          if (query.at.dates.length > 100) throw new RangeError("Too many journal date locations");
          for (const date of query.at.dates) validateLocalDate(date);
          return {sql: `${calendar} SELECT json_object('kind','locations','items',json_group_array(${location})) AS register
            FROM dates d WHERE d.local_date IN (SELECT value FROM json_each(?3))`,
            params: [...params, JSON.stringify(query.at.dates)]};
        }
      }
    }
    case "habits": {
      const visible = `r.role IN ('todo','habit') AND (r.role='habit' OR ${checkedHabit("")})`;
      const members = `FROM (SELECT ${WORK_KEYS} FROM work_index r WHERE ${visible})`;
      const order = "lamport,replica,ref";
      const details = `${WORK_LABEL_SQL} AS label,CASE WHEN ${WORK_ACTIVE_HABIT} THEN 'true' ELSE 'false' END AS enabled`;
      const item = "'ref',ref,'label',CASE WHEN length(CAST(json_quote(label) AS BLOB))<=512 THEN label END,'enabled',json(enabled)";
      const slice = (bounds: string) => `SELECT r.ref,${details}
        FROM (SELECT * ${members} ORDER BY ${order} ${bounds}) k CROSS JOIN work_index r ON r.ref=k.ref
        ORDER BY k.lamport,k.replica,k.ref`;
      if ("token" in query.at) return compileCapturedIndex(query.at, {
        members, order, group: "''", visible, details, item, matches: "", params: [], source: "work_index",
      });
      switch (query.at.kind) {
        case "describe":
          return {sql: `WITH extent AS (SELECT count(*) AS total ${members}),
            slice AS (${slice(`LIMIT (SELECT CASE WHEN total<=${COMPLETE_REGISTER_ROWS} THEN total ELSE 24 END FROM extent)`)})
            SELECT json_object('kind','description','total',total,'groups',json('[]'),
              'items',json((SELECT json_group_array(json_object(${item})) FROM slice))) AS register FROM extent`, params: []};
        case "range": {
          const {start,limit} = query.at;
          if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > AUTHORED_INDEX_RANGE)
            throw new RangeError("Invalid habit range");
          return {sql: `WITH slice AS (${slice("LIMIT ?1 OFFSET ?2")})
            SELECT json_object('kind','range','start',?2,'items',json_group_array(json_object(${item}))) AS register FROM slice`,
            params: [limit,start]};
        }
        case "locate": {
          if (query.at.refs.length > 100) throw new RangeError("Too many habit locations");
          return {sql: `WITH targets AS (SELECT ${WORK_KEYS},${details} FROM work_index r
              WHERE r.ref IN (SELECT value FROM json_each(?1)) AND ${visible}),
            ranked AS (SELECT targets.*, (SELECT count(*) ${members} WHERE (${order}) <
              (targets.lamport,targets.replica,targets.ref)) AS rank FROM targets)
            SELECT json_object('kind','locations','items',json_group_array(json_object(${item},'rank',rank))) AS register FROM ranked`,
            params: [JSON.stringify(query.at.refs)]};
        }
      }
    }
    case "cards_due": {
      validateLocalDate(query.local_date);
      if (!Number.isSafeInteger(query.new_per_day) || query.new_per_day < 0 || query.new_per_day > 100)
        throw new RangeError("Invalid new card limit");
      return {sql: `WITH card_state AS MATERIALIZED (
          SELECT ${WORK_KEYS},r.enabled,
            json_extract(r.projection_json,'$.work.card.answer') AS answer,
            json_extract(r.projection_json,'$.work.card.due_on') AS due_on,
            json_extract(r.projection_json,'$.work.card.first_on') AS first_on,
            json_extract(r.projection_json,'$.work.card.last_on') AS last_on,
            json_extract(r.projection_json,'$.work.card.last_at_ms') AS last_at_ms
          FROM work_index r WHERE r.role='card'
        ), eligible AS MATERIALIZED (
          SELECT c.* FROM card_state c
          WHERE c.enabled=1 AND (c.due_on IS NULL OR c.due_on<=?1)
            AND NOT EXISTS (
              SELECT 1 FROM card_state a JOIN links l
              ON l.endpoint_a=min(c.ref,a.ref) AND l.endpoint_b=max(c.ref,a.ref) AND l.visible=1
              WHERE a.ref=c.answer AND a.last_on>=?1 AND (
                a.last_on=?1 OR EXISTS (
                  SELECT 1 FROM card_reviews cr WHERE cr.ref=a.ref
                    AND json_extract(cr.state_json,'$.local_date')=?1
                    AND json_extract(cr.state_json,'$.grade.value') IS NOT NULL
                )
              )
            )
        ), new_cards AS (
          SELECT ref,lamport,replica FROM eligible WHERE due_on IS NULL ORDER BY lamport,replica,ref
          LIMIT max(0,?2-(SELECT count(*) FROM card_state WHERE first_on=?1))
        ), queue AS (
          SELECT ref,lamport,replica,1 AS tier,due_on AS due_order,NULL AS time_order
            FROM eligible WHERE due_on IS NOT NULL AND last_on<?1
          UNION ALL SELECT ref,lamport,replica,2,NULL,NULL FROM new_cards
          UNION ALL SELECT ref,lamport,replica,3,NULL,last_at_ms FROM eligible WHERE last_on=?1
        )
        SELECT json_object('total',count(*),'head',
          (SELECT ref FROM queue ORDER BY tier,due_order,time_order,lamport,replica,ref LIMIT 1)) AS register FROM queue`,
        params: [query.local_date, query.new_per_day]};
    }
    case "work_row": {
      if (query.local_date !== null) validateLocalDate(query.local_date);
      return {sql: `WITH detail AS (
        SELECT r.ref,${WORK_LABEL_SQL} AS label,${workWeek("?2")} AS work
        FROM work_index r WHERE r.ref=?1)
        SELECT json_object('kind','row','item',
          json((SELECT json_object(${WORK_ITEM}) FROM detail WHERE work IS NOT NULL))) AS register`,
        params: [query.ref,query.local_date]};
    }
    case "work_agenda":
    case "work_waiting":
    case "work_habits":
    case "work_record": {
      validateLocalDate(query.local_date);
      const params = [query.local_date];
      let matches: string;
      switch (query.kind) {
        case "work_agenda": matches = `${WORK_OPEN_TODO} AND ${WORK_AGENDA}`; break;
        case "work_waiting": matches = `${WORK_OPEN_TODO} AND NOT ${WORK_AGENDA}`; break;
        case "work_habits": matches = WORK_ACTIVE_HABIT; break;
        case "work_record":
          validateLocalDate(query.today);
          params.push(query.today);
          matches = `(r.role='todo' AND r.lifecycle_state='done' AND r.completed_on=?1) OR
            (r.role='habit' AND (?1<>?2 OR r.enabled=0) AND ${checkedHabit(" AND h.local_date=?1")})`;
          break;
      }
      const priority: [name: string, sql: string][] = query.kind === "work_record" ? [["is_habit", "r.role='habit'"]]
        : query.kind === "work_habits" ? [] : [
          ["doing", "r.lifecycle_state<>'doing_now'"],
          ["due", `coalesce(${WORK_DUE},'9999-12-31')`],
        ];
      const keys = [...priority.map(([name]) => name), "lamport", "replica", "ref"];
      const order = keys.join(",");
      const keyFields = priority.map(([name, sql]) => `,${sql} AS ${name}`).join("");
      const members = `SELECT ${WORK_KEYS}${keyFields} FROM work_index r WHERE (${matches})`;
      const eligible = `eligible AS NOT MATERIALIZED (${members})`;
      const rankable = `eligible AS MATERIALIZED (${members})`;
      const first = params.length + 1;
      // Visit the slice first. A reordered join scans bodies to find their keys.
      const fields = `${WORK_LABEL_SQL} AS label,${workWeek("?1")} AS work`;
      const detail = `detail AS (SELECT slice.*,${fields}
        FROM slice CROSS JOIN resources r ON r.ref=slice.ref)`;
      switch (query.at.kind) {
        case "retain":
        case "held":
        case "successor":
        case "landing":
        case "release":
          return compileCapturedIndex(query.at, {members: `FROM (${members})`, order, group: "''",
            visible: `(${matches}) AND ?1 IS NOT NULL`, details: fields, item: WORK_ITEM,
            matches: "", params, source: "work_index"});
        case "describe": {
          const summary = query.kind === "work_agenda" ? `,'waiting',json((SELECT json_object(
            'backlog',count(*) FILTER (WHERE r.lifecycle_state='backlog'),
            'blocked',count(*) FILTER (WHERE r.lifecycle_state='blocked'))
            FROM work_index r WHERE ${WORK_OPEN_TODO} AND NOT ${WORK_AGENDA}))`
            : query.kind === "work_habits" ? `,'all_kept',json(iif(total>0 AND NOT EXISTS(
              SELECT 1 FROM eligible r WHERE NOT ${checkedHabit(" AND h.local_date=?1")}), 'true','false'))` : "";
          return {sql: `WITH ${eligible},extent AS (SELECT count(*) AS total FROM eligible),
            slice AS (SELECT * FROM eligible ORDER BY ${order}
              LIMIT (SELECT CASE WHEN total<=${COMPLETE_REGISTER_ROWS} THEN total ELSE 24 END FROM extent)),${detail}
            SELECT json_object('kind','description','total',total,'groups',json('[]')${summary},
              'items',json((SELECT json_group_array(json_object(${WORK_ITEM}) ORDER BY ${order}) FROM detail))) AS register FROM extent`, params};
        }
        case "range": {
          const {start,limit} = query.at;
          if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > AUTHORED_INDEX_RANGE)
            throw new RangeError("Invalid work range");
          return {sql: `WITH ${eligible},slice AS (SELECT * FROM eligible ORDER BY ${order} LIMIT ?${first} OFFSET ?${first + 1}),${detail}
            SELECT json_object('kind','range','start',?${first + 1},'items',json_group_array(json_object(${WORK_ITEM}) ORDER BY ${order})) AS register FROM detail`,
            params: [...params,limit,start]};
        }
        case "locate": {
          if (query.at.refs.length > 100) throw new RangeError("Too many work locations");
          const targetKey = keys.map(key => `target.${key}`).join(",");
          return {sql: `WITH ${rankable},slice AS (SELECT target.*, (SELECT count(*) FROM eligible WHERE
            (${order}) < (${targetKey})) AS rank FROM eligible target WHERE ref IN (SELECT value FROM json_each(?${first}))),${detail}
            SELECT json_object('kind','locations','items',json_group_array(json_object(${WORK_ITEM},'rank',rank))) AS register FROM detail`,
            params: [...params,JSON.stringify(query.at.refs)]};
        }
        case "place": {
          if (query.at.rows.length > AUTHORED_INDEX_RANGE) throw new RangeError("Too many retained work rows");
          const placement = keys.map(key => `coalesce(target.${key},overlays.${key})`).join(",");
          return {sql: `WITH ${rankable},overlays AS (SELECT json_extract(value,'$.ref') AS ref,
              CAST(json_extract(value,'$.captured.lamport') AS INTEGER) AS lamport,
              json_extract(value,'$.captured.replica_id') AS replica,
              json_extract(value,'$.doing') AS doing,json_extract(value,'$.due') AS due FROM json_each(?${first})),
            positions AS (SELECT overlays.ref, (SELECT count(*) FROM eligible WHERE (${order}) < (${placement})) AS rank,
              target.ref IS NOT NULL AS present FROM overlays LEFT JOIN eligible target ON target.ref=overlays.ref)
            SELECT json_object('kind','placements','items',json_group_array(json_object('ref',ref,'rank',rank,
              'present',json(iif(present,'true','false'))))) AS register FROM positions`, params: [...params,JSON.stringify(query.at.rows)]};
        }
      }
    }
    case "mentions": {
      const admitted = `FROM reference_index i JOIN resources r INDEXED BY resources_visible_refs ON r.ref=i.owner_ref
        WHERE i.target_ref=?1 AND r.visible=1`;
      if ("token" in query.at) return compileCapturedIndex(query.at, {
        members: admitted, order: "i.owner_ref", group: "''", details: "", item: "'ref',ref", matches: "",
        visible: "r.visible=1 AND EXISTS (SELECT 1 FROM reference_index i WHERE i.target_ref=?1 AND i.owner_ref=r.ref)",
        params: [query.ref],
      });
      switch (query.at.kind) {
        case "describe":
          return {sql: `WITH extent AS (SELECT count(*) AS total ${admitted}),
            slice AS (SELECT i.owner_ref AS ref ${admitted} ORDER BY i.owner_ref
              LIMIT (SELECT CASE WHEN total<=${COMPLETE_REGISTER_ROWS} THEN total ELSE 24 END FROM extent))
            SELECT json_object('kind','description','total',total,'groups',json('[]'),
              'items',json((SELECT json_group_array(json_object('ref',ref)) FROM slice))) AS register FROM extent`,
            params: [query.ref]};
        case "range": {
          const {start,limit} = query.at;
          if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > AUTHORED_INDEX_RANGE)
            throw new RangeError("Invalid mention range");
          return {sql: `WITH slice AS (SELECT i.owner_ref AS ref ${admitted} ORDER BY i.owner_ref LIMIT ?2 OFFSET ?3)
            SELECT json_object('kind','range','start',?3,'items',json_group_array(json_object('ref',ref))) AS register FROM slice`,
            params: [query.ref, limit, start]};
        }
        case "locate": {
          if (query.at.refs.length > 100) throw new RangeError("Too many mention locations");
          return {sql: `WITH targets AS (SELECT i.owner_ref AS ref ${admitted} AND i.owner_ref IN (SELECT value FROM json_each(?2))),
            ranked AS (SELECT targets.ref,(SELECT count(*) ${admitted} AND i.owner_ref<targets.ref) AS rank FROM targets)
            SELECT json_object('kind','locations','items',json_group_array(json_object('ref',ref,'rank',rank))) AS register FROM ranked`,
            params: [query.ref, JSON.stringify(query.at.refs)]};
        }
      }
    }
    case "habit_days": {
      if (!Number.isInteger(query.year) || query.year < 1 || query.year > 9999) throw new RangeError("Invalid habit year");
      const year = String(query.year).padStart(4, "0");
      return {sql: `SELECT h.local_date FROM habit_checks h JOIN resources r ON r.ref=h.ref
        WHERE h.ref=?1 AND r.visible=1 AND h.local_date BETWEEN ?2 AND ?3 AND h.checked=1
        ORDER BY h.local_date`, params: [query.ref, `${year}-01-01`, `${year}-12-31`]};
    }
    case "latest_habit_date": return {sql: `SELECT max(h.local_date) AS local_date
      FROM habit_checks h JOIN resources r ON r.ref=h.ref
      WHERE r.visible=1 AND h.checked=1`, params: []};
    case "outline_children": {
      if(query.occurrences.length>100||query.occurrences.some(item=>item.refs.length>2||item.excluded_link_ids.length>1000))throw new RangeError("Child occurrence batch exceeds bound");
      const eligible=eligibleChildren("endpoint.value", "EXISTS(SELECT 1 FROM json_each(occurrence.value,'$.excluded_link_ids') excluded WHERE excluded.value=l.link_id)");
      return {sql:`SELECT CASE WHEN EXISTS(SELECT 1 FROM json_each(occurrence.value,'$.refs') endpoint WHERE ${live("endpoint.value")}) THEN EXISTS(SELECT 1 FROM json_each(occurrence.value,'$.refs') endpoint WHERE ${eligible}) ELSE NULL END AS child_available FROM json_each(?) occurrence ORDER BY CAST(occurrence.key AS INTEGER)`,params:[JSON.stringify(query.occurrences)]};
    }
    case "positions":return positions(query);
    case "binding": {
      const key = query.key;
      if (key.kind === "daily") return { sql: "SELECT ref AS binding_id FROM resources WHERE local_date=?", params: [key.local_date] };
      if (key.kind === "link") return { sql: "SELECT link_id AS binding_id FROM links WHERE endpoint_a=? AND endpoint_b=?", params: [key.endpoint_a, key.endpoint_b] };
      return { sql: "SELECT anchor_id AS binding_id FROM passages WHERE source_ref=? AND json_extract(state_json,'$.normalized_exact')=? AND json_extract(state_json,'$.prefix')=? AND json_extract(state_json,'$.suffix')=?", params: [key.source_ref, key.normalized_exact, key.prefix, key.suffix] };
    }
    case "excerpt": return {sql:EXCERPT_ROW_SQL,params:[query.ref]};
    case "resource": return { sql: `${readable(PASSAGE_PROJECTION_SQL)} SELECT projection_json,NULL AS link_json FROM readable WHERE ref=?`, params: [query.ref] };
    case "source_alias": return { sql: SCOPE_SQL.scope_source_alias, params: [query.ref] };
    case "resolve": {
      if (query.refs.length > RESOLVE_LIMIT) throw new TypeError("At most 100 references may be resolved");
      return { sql: RESOLVE_SQL, params: query.refs };
    }
    case "daily": return { sql: "SELECT json_set(projection_json,'$.authored_by_viewer',json('true')) AS projection_json,NULL AS link_json FROM resources WHERE local_date=? AND visible=1", params: [query.local_date] };
    case "annotations": return { sql: "SELECT json_set(projection_json,'$.authored_by_viewer',json('true')) AS projection_json,NULL AS link_json FROM resources WHERE kind='highlight' AND visible=1 AND source_ref=? AND ref>? ORDER BY ref LIMIT ?", params: [query.source_ref, query.cursor ?? "", limit] };
    case "backlinks": return { sql: "SELECT json_set(r.projection_json,'$.authored_by_viewer',json('true')) AS projection_json,NULL AS link_json FROM reference_index i JOIN resources r ON r.ref=i.owner_ref WHERE i.target_ref=? AND r.visible=1 AND r.ref>? ORDER BY r.ref LIMIT ?", params: [query.ref, query.cursor ?? "", limit] };
    case "search": return { sql: SEARCH_SQL, params: [searchExpression(query.text) || '""', query.families === null ? null : JSON.stringify(query.families), query.cursor ?? "", limit] };
    case "adjacency": {
      const cursor=readAdjacencyCursor(query.cursor);
      const where=cursor===null?'':`WHERE (position,link_id)>(?,?)`;
      return {sql:`WITH bound(ref,exclude_link_id) AS (VALUES(?,NULL)),incident AS NOT MATERIALIZED (${INCIDENT}),selected AS MATERIALIZED (SELECT * FROM incident ${where} ORDER BY position,link_id LIMIT ?),wanted(ref) AS (SELECT other_ref FROM selected),readable AS NOT MATERIALIZED (${boundedReadable(PASSAGE_PROJECTION_SQL)}) SELECT r.projection_json,s.position_json AS link_json,json_array(s.position,s.link_id) AS cursor_json FROM selected s JOIN readable r ON r.ref=s.other_ref ORDER BY s.position,s.link_id`,params:[query.ref,...cursor?[cursor[0],cursor[1]]:[],limit]};
    }
  }
}

type QueryRead = (plan: CompiledQuery) => Promise<Record<string, unknown>[]>;
type SearchReading = ScopeReading & { linked_allowed: boolean; intervals: ScopeInterval[] };
type SearchText = { literal: string; lexical: string; activation_ref: string | null };
type PassageMembership = { activation_ref: string | null } | false;

/** Active published source identity only; this proves no reading permission. */
export async function sourceAliasQuery(read: QueryRead, query: Extract<AuthoredQuery, {kind: "source_alias"}>): Promise<Omit<QueryResult<"source_alias">, "store_revision">> {
  const rows = await read(compileQuery(query));
  return {canonical_source_ref: rows[0] ? String(rows[0].canonical_source_ref) : null};
}

/** Exact capture identity is loaded first. Reading aliases prove admission only, never substitute a capture. */
export async function excerptQuery(read: QueryRead, query: Extract<AuthoredQuery,{kind:"excerpt"}>): Promise<Pick<QueryResult, "rows" | "scope_available">> {
  const result = {rows: [], scope_available: true};
  const rows = await read({sql:EXCERPT_ROW_SQL,params:[query.ref]});
  if (!rows.length) return result;
  const row = rows[0]!, resource: QueryRow["resource"] = JSON.parse(String(row.projection_json));
  const state: ResourceState | PassageState = JSON.parse(String(row.state_json));
  const capture: SelectionCapture | PassageCapture = "capture" in state ? state.capture.value : state.kind === "highlight" ? state.selection.value : (() => {throw new Error("Excerpt row is not a capture");})();
  const hasTable = (nodes: ExcerptNode[]): boolean => nodes.some(node => node.kind === "table" || "children" in node && hasTable(node.children));
  const containsTable = hasTable(capture.excerpt.content);
  if (capture.locator?.type === "x_capture_offsets") {
    const locator = capture.locator, extent = capture.excerpt.source_extent;
    if (resource.source_ref !== `fragment:${locator.fragment_id}` ||
      (capture.publication === null ? !("kind" in state && state.kind === "highlight") : capture.publication.kind !== "x_capture" || capture.publication.capture_id !== locator.capture_id) ||
      extent !== null && (extent.reading_ref !== resource.source_ref || extent.document_identity !== `capture:${locator.capture_id}` || extent.fragment_id !== locator.fragment_id))
      return {...result,scope_available:false};
    if (query.reading_ref !== null && query.reading_ref !== resource.source_ref) return {...result,scope_available:false};
  }

  let scope: ExcerptScope = {kind:"capture"};
  if (query.reading_ref !== null) {
    const readings = await read({sql:EXCERPT_READING_SQL,params:[query.reading_ref]});
    const reading = readings[0];
    if (!reading) return {...result,scope_available:false};
    const locator = capture.locator;
    const physical = locator !== null && "media_id" in locator ? `media:${locator.media_id}` : resource.source_ref;
    if (String(reading.source_ref) !== physical && String(reading.reading_ref) !== resource.source_ref) return {...result,scope_available:false};
    if (reading.reading_ref !== reading.source_ref) {
      const intervals: Record<string,unknown>[] = [];
      let intervalCursor: string | null = null;
      for (;;) {
        const page = await read({sql:SEARCH_INTERVALS_SQL,params:[JSON.stringify([query.reading_ref]),intervalCursor]});
        intervals.push(...page);
        if (page.length < 100) break;
        intervalCursor = String(page.at(-1)!.cursor_json);
      }
      const samePublication = capture.publication?.kind === "reader" && capture.publication.generation === Number(reading.source_generation);
      const extent = capture.excerpt.source_extent;
      const sameExtentPublication = extent !== null && (
        extent.reading_ref === String(reading.source_ref) && reading.source_generation != null && extent.document_identity === `g${String(reading.source_generation)}` ||
        extent.reading_ref === query.reading_ref && reading.body_generation != null && extent.document_identity === `g${String(reading.body_generation)}`
      );
      const fragment = locator !== null && "fragment_id" in locator ? locator.fragment_id : null;
      const start = locator !== null && "start_offset" in locator ? locator.start_offset : null;
      const end = locator !== null && "end_offset" in locator ? locator.end_offset : null;
      const interval = samePublication && sameExtentPublication && fragment !== null && start !== null && end !== null ? intervals.find(interval => interval.purpose === "body" && interval.fragment_id === fragment && Number(interval.start_offset) <= start && Number(interval.end_offset) >= end) : null;
      if (interval && extent !== null && extent.fragment_id === fragment) {
        scope = {kind:"interval",start_offset:Number(interval.start_offset),end_offset:Number(interval.end_offset)};
      }
      else {
        const [prefix, suffix] = "capture" in state ? [state.prefix, state.suffix]
          : state.kind === "highlight" ? [state.selection.value.prefix ?? "", state.selection.value.suffix ?? ""]
          : (() => { throw new Error("Excerpt row is not a capture"); })();
        const exact = normalize(capture.quote_exact).text, normalizedPrefix = normalize(prefix).text, normalizedSuffix = normalize(suffix).text;
        const scanner = new ScopeQuoteScanner(exact,normalizedPrefix,normalizedSuffix);
        let cursor: string | null = null;
        for (;;) {
          const windows = await read({sql:SEARCH_QUOTE_WINDOWS_SQL,params:[query.reading_ref,exact,normalizedPrefix,normalizedSuffix,cursor]});
          if (!windows.length) break;
          const window = windows[0]!;
          scanner.add({fragment_id:String(window.fragment_id),start_offset:Number(window.raw_start),normalized_start_offset:Number(window.lo),normalized_text:String(window.normalized_text),edits:JSON.parse(String(window.edits_json)),start_cut:Number(window.start_cut) === 1,end_cut:Number(window.end_cut) === 1});
          if (scanner.ambiguous) break;
          cursor = String(window.cursor_json);
        }
        if (scanner.result === null) return {...result,scope_available:false};
        scope = {kind:"selection"};
      }
    }
  }
  if (scope.kind === "selection" && containsTable) return {...result,scope_available:false};
  if (scope.kind === "interval" && containsTable) {
    const scoped = scopeExcerpt(capture.excerpt,scope);
    if (scoped === null) return {...result,scope_available:false};
    if (hasTable(scoped.content)) {
      const extent = scoped.source_extent;
      if (extent === null || (await read({sql:EXCERPT_INCOMPLETE_TABLE_SQL,params:[query.reading_ref,extent.fragment_id,extent.start_offset,extent.end_offset]})).length)
        return {...result,scope_available:false};
    }
  }
  const excerpt = excerptView(capture.excerpt,"full",scope);
  const selection = (() => {
    if (scope.kind === "capture" || resource.selection === null) return resource.selection;
    const original = resource.selection, selector = original.locator.text_quote_selector;
    const text_quote_selector = selector === null ? null : {...selector,prefix:null,suffix:null};
    switch (original.locator.type) {
      case "x_capture_offsets": case "web_text_offsets": case "epub_fragment_offsets": return {...original,prefix:null,suffix:null,locator:{...original.locator,text_quote_selector}};
      case "pdf_page_geometry": return {...original,prefix:null,suffix:null,locator:{...original.locator,prefix:null,suffix:null,text_quote_selector}};
    }
  })();
  return {...result,rows:[{resource:{...resource,selection,excerpt},link:null,match_text:null,activation_ref:query.reading_ref,matched_field:null,activation_field:null}]};
}

/** Both serialized hosts execute this same bounded search. SQL filters the family
 * and broad graph scope before candidate paging. Canonical containment, normalized
 * quote uniqueness and clipped FTS matching precede the requested result limit.
 * Only positive bounded quote windows cross the storage boundary; source text and
 * derived scope inputs never replace the canonical authored projection. */
export async function searchQuery(read: QueryRead, query: Extract<AuthoredQuery, {kind: "search" | "search_preview" | "search_admission"}>,
  score: (text: string, expression: string) => Promise<number | null>): Promise<Pick<QueryResult, "rows" | "scope_available" | "next_cursor">> {
  const result: Pick<QueryResult, "rows" | "scope_available" | "next_cursor"> = {rows: [], scope_available: true, next_cursor: null};
  const preview = query.kind !== "search";
  const admission = query.kind === "search_admission";
  if (query.kind === "search_preview" && !Number.isFinite(query.limit)
    || admission && query.targets.length > 8) throw new RangeError("Search preview exceeds bound");
  const limit = admission ? 8 : Math.max(1, Math.min(preview ? 8 : 100, Math.floor(query.limit)));
  if (preview && !query.text.trim()) return result;
  const all = query.scopes.some(scope => scope.kind === "all");
  const scopeRefs = query.scopes.flatMap(scope => scope.kind === "all" ? [] : [`${scope.kind}:${scope.id}`]);
  const scopesJson = JSON.stringify(scopeRefs);
  if (!query.scopes.length) return {...result, scope_available: false};
  let requestedAvailable = true;
  if (!all || scopeRefs.length) {
    const available = await read({sql: SEARCH_SCOPE_AVAILABLE_SQL, params: [scopesJson]});
    requestedAvailable = Number(available[0]?.available) === 1;
    if (!all && !requestedAvailable) return {...result, scope_available: false};
  }
  const requestedInputs = requestedAvailable ? scopesJson : "[]";
  const expression = searchExpression(query.text) || '""';
  const readings = new Map<string, SearchReading>();
  const loadedSources = new Set<string>();
  const sourceNotes = new Map<string, boolean>();
  const annotationOwners = new Map<string, ResourceProjection>();
  const peers = new Map<string, {ref: string; resource: ResourceProjection | null; scoped: boolean}[]>();
  const aliases = new Map<string, string>();
  const highlightTexts = new Map<string, SearchText[]>();
  const passageMembership = new Map<string, PassageMembership>();
  const pageRead = async (sql: string, params: CompiledQuery["params"]) => {
    const rows: Record<string, unknown>[] = [];
    let cursor: string | null = null;
    for (;;) {
      const page = await read({sql, params: [...params, cursor]});
      rows.push(...page);
      if (page.length < 100) return rows;
      cursor = String(page.at(-1)!.cursor_json);
    }
  };
  const loadReadings = async (rows: Record<string, unknown>[]): Promise<boolean> => {
    const ready = rows.filter(row => Number(row.complete) === 1 && (row.reading_ref === row.source_ref || row.body_generation !== null && row.source_generation !== null));
    if (!all && ready.length !== rows.length) return false;
    const refs: string[] = [];
    for (const row of ready) {
      const ref = String(row.reading_ref);
      if (readings.has(ref)) continue;
      refs.push(ref);
      readings.set(ref, {kind: "reading", reading_ref: ref, source_ref: String(row.source_ref), source_kind: String(row.source_kind),
        body_generation: row.body_generation === null ? null : Number(row.body_generation), source_generation: row.source_generation === null ? null : Number(row.source_generation),
        linked_allowed: Number(row.linked_allowed) === 1, intervals: []});
    }
    if (refs.length) for (const row of await pageRead(SEARCH_INTERVALS_SQL, [JSON.stringify(refs)])) readings.get(String(row.reading_ref))!.intervals.push({
      kind: "interval", interval_key: String(row.interval_key), reading_ref: String(row.reading_ref), fragment_id: String(row.fragment_id), fragment_idx: Number(row.fragment_idx),
      start_offset: Number(row.start_offset), end_offset: Number(row.end_offset), purpose: row.purpose === "body" ? "body" : "required_note", start_cut: Number(row.start_cut) === 1, end_cut: Number(row.end_cut) === 1,
    });
    return true;
  };
  // Canonical owner order counts only body extent, never required-note bytes.
  const extent = (reading: SearchReading) => reading.intervals.filter(interval => interval.purpose === "body").reduce((sum, interval) => sum + interval.end_offset - interval.start_offset, 0);
  const readingOrder = (a: SearchReading, b: SearchReading) => Number(b.reading_ref === b.source_ref) - Number(a.reading_ref === a.source_ref)
    || extent(a) - extent(b) || (a.reading_ref < b.reading_ref ? -1 : a.reading_ref > b.reading_ref ? 1 : 0);
  const textsForHighlight = (resource: ResourceProjection, linkedOnly: boolean): SearchText[] => {
    const key = `${resource.ref}:${linkedOnly}`;
    const known = highlightTexts.get(key);
    if (known) return known;
    const selection = resource.selection;
    if (!selection) return [];
    const containing = [...readings.values()].filter(reading => {
      if (linkedOnly && !reading.linked_allowed) return false;
      if (reading.reading_ref === resource.source_ref) return true;
      if (reading.source_ref !== resource.source_ref || selection.locator.type === "pdf_page_geometry") return false;
      const locator = selection.locator;
      return highlightFitsReading([{fragment_id: locator.fragment_id, start_offset: locator.start_offset, end_offset: locator.end_offset}], reading.intervals);
    });
    // Server reading_owner_sql: root, then smallest canonical extent, then id.
    // Choose before lexical evaluation; a wider sibling cannot rescue a miss.
    containing.sort(readingOrder);
    const reading = containing[0];
    let variants: SearchText[] = [];
    if (reading) {
      let fields = selection;
      if (reading.reading_ref !== resource.source_ref && selection.locator.type !== "pdf_page_geometry") {
        const locator = selection.locator;
        const intervals = reading.intervals.filter(interval => interval.purpose === "body" && interval.fragment_id === locator.fragment_id);
        fields = {...selection, ...clippedHighlightFields(selection, locator.start_offset, locator.end_offset,
          Math.min(...intervals.map(interval => interval.start_offset)), Math.max(...intervals.map(interval => interval.end_offset)))};
      }
      const locator=selection.locator;
      const located=locator.type==="pdf_page_geometry" || highlightFitsReading([
        {fragment_id:locator.fragment_id,start_offset:locator.start_offset,end_offset:locator.end_offset},
      ],reading.intervals);
      // Full-source admission survives a retired anchor; only a proved location names a reading target.
      variants = [{literal: HIGHLIGHT_TEXT_FIELDS.map(field => fields[field] ?? "").join(""), lexical: HIGHLIGHT_TEXT_FIELDS.map(field => fields[field] ?? "").join(" "), activation_ref: located?reading.reading_ref:null}];
    }
    highlightTexts.set(key, variants);
    return variants;
  };
  const noteInScope = (ref: string): boolean => (peers.get(ref) ?? []).some(peer =>
    peer.scoped || [...readings.values()].some(reading => reading.linked_allowed && reading.reading_ref === peer.ref)
      || peer.resource?.kind === "highlight" && textsForHighlight(peer.resource, true).length > 0);
  const passageInScope = async (passage: PassageState, ref: string): Promise<PassageMembership> => {
    const known = passageMembership.get(ref);
    if (known !== undefined) return known;
    let admitted = false;
    let activation_ref: string | null = null;
    if (passage.source_ref.startsWith("highlight:")) {
      const owner=annotationOwners.get(passage.source_ref);
      admitted=Boolean(owner?.visible && owner.authored_by_viewer && owner.body_pm_json !== null
        && (all || textsForHighlight(owner,false).length));
      activation_ref=admitted?passage.source_ref:null;
    } else if (passage.source_ref.startsWith("note_block:")) admitted = sourceNotes.has(passage.source_ref)
      && (all || sourceNotes.get(passage.source_ref) === true && noteInScope(passage.source_ref));
    else {
      const source = aliases.get(passage.source_ref) ?? passage.source_ref;
      for (const reading of [...readings.values()].sort(readingOrder)) {
        if (reading.source_ref !== source && reading.reading_ref !== source) continue;
        // An admitted full source retains its stored quote even when unlocated.
        if (reading.reading_ref === reading.source_ref) {admitted = true; activation_ref = reading.reading_ref; break;}
        const scanner = new ScopeQuoteScanner(passage.normalized_exact, passage.prefix, passage.suffix);
        let cursor: string | null = null;
        for (;;) {
          const windows = await read({sql: SEARCH_QUOTE_WINDOWS_SQL, params: [reading.reading_ref, passage.normalized_exact, passage.prefix, passage.suffix, cursor]});
          if (!windows.length) break;
          const window = windows[0]!;
          scanner.add({fragment_id: String(window.fragment_id), start_offset: Number(window.raw_start), normalized_start_offset: Number(window.lo),
            normalized_text: String(window.normalized_text), edits: JSON.parse(String(window.edits_json)), start_cut: Number(window.start_cut) === 1, end_cut: Number(window.end_cut) === 1});
          if (scanner.ambiguous) break;
          cursor = String(window.cursor_json);
        }
        if (scanner.result !== null) {admitted = true; activation_ref = reading.reading_ref; break;}
      }
    }
    const member = admitted ? {activation_ref} : false;
    passageMembership.set(ref, member);
    return member;
  };
  let cursor = query.kind === "search" ? query.cursor ?? "" : "";
  let names = query.kind === "search_preview";
  let nameCount = 0;
  let accepted = 0;
  const nameOrder = (a: QueryRow, b: QueryRow): number => {
    const tiers = {exact: 0, prefix: 1, substring: 2};
    const tier = tiers[searchNameMatch(a.resource, query.text)!] - tiers[searchNameMatch(b.resource, query.text)!];
    const left = searchName(a.resource)!.trim().toLowerCase(), right = searchName(b.resource)!.trim().toLowerCase();
    return tier || (left < right ? -1 : left > right ? 1 : 0) || (a.resource.ref < b.resource.ref ? -1 : a.resource.ref > b.resource.ref ? 1 : 0);
  };
  for (;;) {
    // A preview can inspect many name batches without retaining their proof maps.
    if (preview) for (const cache of [readings, loadedSources, sourceNotes, peers, aliases, highlightTexts, annotationOwners, passageMembership]) cache.clear();
    // Preview slots hold only discovery families: an unclassified stub (fragment:)
    // never renders, so null materializes the complete vocabulary. Full search keeps its cursor.
    const families = query.families === null && !preview ? null : JSON.stringify(query.families ?? SEARCH_FAMILIES);
    const batch = names || !preview ? 100 : limit + nameCount - accepted;
    const raw = await read(admission ? {sql: SEARCH_ADMISSION_SQL, params: [JSON.stringify(query.targets.map(target => target.ref)), expression, families]}
      : names ? {sql: SEARCH_NAMES_SQL, params: [families, cursor]}
      : {sql: all ? SEARCH_SQL : SEARCH_SCOPED_SQL, params: all ? [expression, families, cursor, batch] : [scopesJson, expression, families, cursor, batch]});
    const candidates = raw.flatMap(row => {
      const resource: ResourceProjection = JSON.parse(String(row.projection_json));
      if (names && searchNameMatch(resource, query.text) === null) return [];
      if (admission && Number(row.lexical_match) !== 1 && searchNameMatch(resource, query.text) === null) return [];
      const passage: PassageState | null = row.passage_json === null ? null : JSON.parse(String(row.passage_json));
      if (resource.kind === "note") sourceNotes.set(resource.ref, resource.visible);
      return [{resource, passage}];
    });
    const existingLinks = new Map<string, LinkState>();
    if (query.kind === "search" && query.link_from && candidates.length) {
      for (const row of await read({sql: SEARCH_EXISTING_LINKS_SQL, params: [query.link_from,
        JSON.stringify(candidates.map(candidate => candidate.resource.ref))]})) {
        existingLinks.set(String(row.ref), JSON.parse(String(row.state_json)));
      }
    }
    const annotationRefs = [...new Set(candidates.flatMap(({passage}) => passage?.source_ref.startsWith("highlight:") ? [passage.source_ref] : []))];
    if (annotationRefs.length) for (const row of await read({sql:SEARCH_ANNOTATION_OWNERS_SQL,params:[JSON.stringify(annotationRefs)]})) {
      const owner:ResourceProjection=JSON.parse(String(row.projection_json));
      annotationOwners.set(owner.ref,owner);
    }
    const noteRefs = [...new Set(candidates.flatMap(({resource, passage}) => resource.kind === "note" || resource.kind === "page" ? [resource.ref]
      : passage?.source_ref.startsWith("note_block:") ? [passage.source_ref] : []))];
    const missingNotes = noteRefs.filter(ref => !peers.has(ref));
    if (missingNotes.length) {
      for (const ref of missingNotes) peers.set(ref, []);
      if (!all) {
        for (const row of await pageRead(SEARCH_LINKS_SQL, [scopesJson, JSON.stringify(missingNotes)])) {
          const resource: ResourceProjection | null = row.projection_json === null ? null : JSON.parse(String(row.projection_json));
          peers.get(String(row.owner_ref))!.push({ref: String(row.ref), resource, scoped: Number(row.external_member) === 1});
        }
      }
      for (const row of await read({sql: SEARCH_RESOURCES_SQL, params: [JSON.stringify(missingNotes)]})) {
        sourceNotes.set(String(row.ref), Number(row.visible) === 1);
      }
    }
    const sources = [...new Set([...candidates.flatMap(({resource, passage}) => passage ? [annotationOwners.get(passage.source_ref)?.source_ref ?? passage.source_ref] : resource.kind === "highlight" && resource.source_ref ? [resource.source_ref] : []),
      ...noteRefs.flatMap(ref => (peers.get(ref) ?? []).flatMap(peer => peer.scoped ? [] : peer.resource?.kind === "highlight" && peer.resource.source_ref ? [peer.resource.source_ref] : [peer.ref]))])];
    const newSources = sources.filter(ref => !loadedSources.has(ref));
    if (newSources.length) {
      for (const row of await read({sql: SEARCH_ALIASES_SQL, params: [JSON.stringify(newSources)]})) aliases.set(String(row.owner_ref), String(row.target_ref));
      const newReadings = await pageRead(SEARCH_READINGS_SQL, [requestedInputs, JSON.stringify(newSources)]);
      if (all) newReadings.push(...await pageRead(SEARCH_WORKSPACE_READINGS_SQL, [JSON.stringify(newSources.map(ref => aliases.get(ref) ?? ref))]));
      if (!await loadReadings(newReadings)) return {...result, rows: [], next_cursor: null, scope_available: false};
      for (const source of newSources) loadedSources.add(source);
    }
    for (const {resource, passage} of candidates) {
      let match: QueryRow | null = null;
      if (resource.kind === "note" || resource.kind === "page") {
        if (all || noteInScope(resource.ref)) match = {resource, link: null, match_text: null, activation_ref: null, matched_field: null, activation_field: null};
      } else if (resource.kind === "highlight") {
        const texts = textsForHighlight(resource, false);
        // A held row proves its original field; another winning field cannot rescue its loss.
        const held = admission ? query.targets.find(target => target.ref === resource.ref)! : null;
        let bestScore:number|null=null;
        if (held === null || held.field === null) for (const text of texts) {
          const witnessScore=await score(text.lexical,expression);
          if (witnessScore!==null && (bestScore===null || witnessScore<bestScore)) {
            bestScore=witnessScore;
            match={resource,link:null,match_text:text.literal,activation_ref:text.activation_ref,matched_field:"quote",activation_field:null};
          }
        }
        if ((held === null || held.field === "annotation") && resource.authored_by_viewer && resource.body_pm_json!==null && (all || texts.length)) {
          const witnessScore=await score(resource.body_text ?? "",expression);
          if (witnessScore!==null && (bestScore===null || witnessScore<bestScore)) {
            match={resource,link:null,match_text:resource.body_text,activation_ref:resource.ref,matched_field:"annotation",activation_field:"annotation"};
          }
        }
      } else if (passage) {
        const admitted = await passageInScope(passage, resource.ref);
        if (admitted) match = {resource, link: null, match_text: passage.capture.value.quote_exact, activation_ref: admitted.activation_ref, matched_field: passage.source_ref.startsWith("highlight:")?"annotation":null, activation_field: passage.source_ref.startsWith("highlight:")?"annotation":null};
      } else if (all) match = {resource, link: null, match_text: null, activation_ref: null, matched_field: null, activation_field: null};
      if (match && (resource.kind === "highlight" || passage !== null)) {
        const full = await excerptQuery(read,{kind:"excerpt",ref:resource.ref,reading_ref:match.matched_field==="annotation"?null:match.activation_ref});
        const resolved = full.rows[0]?.resource;
        if (!resolved) continue;
        const view = resolved.excerpt;
        if (view === null || view.kind !== "content") throw new Error("Full local excerpt is not content");
        const parts = excerptTextParts(view.body);
        match = {...match,resource:{...resolved,excerpt:excerptView({...view.body,source_extent:null,truncated_before:view.omitted_before,truncated_after:view.omitted_after},"compact",{kind:"capture"})},match_text:passage === null && match.matched_field==="annotation" ? match.match_text : passage === null ? parts.prefix + parts.exact + parts.suffix : parts.exact};
      }
      if (match) {
        match.link = existingLinks.get(resource.ref) ?? null;
        if (names) {
          result.rows.push(match);
          result.rows.sort(nameOrder);
          if (result.rows.length > limit) result.rows.pop();
        } else {
          accepted++;
          if (!preview || !result.rows.some(row => row.resource.ref === resource.ref)) result.rows.push(match);
          if (result.rows.length === limit || preview && accepted === limit + nameCount)
            return {...result, next_cursor: preview ? null : resource.ref};
        }
      }
    }
    if (admission) return result;
    if (raw.length < batch) {
      if (!names || result.rows.length === limit) return result;
      names = false;
      nameCount = result.rows.length;
      cursor = "";
    } else cursor = String(JSON.parse(String(raw.at(-1)!.projection_json)).ref);
  }
}

/** Host transactions load permanent same-key bindings before validating identity. */
export function bindingQueries(change: import("./types.ts").Change): { query: Extract<AuthoredQuery, {kind: "binding"}>; selector: "refs" | "link_ids" | "anchor_ids" }[] {
  return [
    ...change.resources.flatMap(resource => resource.kind === "page" && resource.local_date !== null ? [{ query: { kind: "binding" as const, key: { kind: "daily" as const, local_date: resource.local_date } }, selector: "refs" as const }] : []),
    ...change.links.map(link => ({ query: { kind: "binding" as const, key: { kind: "link" as const, endpoint_a: link.endpoint_a, endpoint_b: link.endpoint_b } }, selector: "link_ids" as const })),
    ...change.passages.map(passage => ({ query: { kind: "binding" as const, key: { kind: "passage" as const, source_ref: passage.source_ref, normalized_exact: passage.normalized_exact, prefix: passage.prefix, suffix: passage.suffix } }, selector: "anchor_ids" as const })),
  ];
}

/** Index exactly the presented canonical label/words, including a latent stored
 * daily title's date label. This changes no authored text or capture. */
export function searchText(resource: import("./types.ts").ResourceProjection): string {
  if (resource.kind === "page") return pageTitle(resource.title ?? "", resource.local_date);
  if (resource.kind === "note") return resource.body_text ?? "";
  if (resource.kind === "highlight") return resource.selection?.quote_exact ?? "";
  return resource.title ?? "";
}

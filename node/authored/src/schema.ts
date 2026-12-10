/** One device schema. Canonical JSON and derived columns commit together; projections
 * are never an independent authority. Both hosts require FTS5 and synchronous FULL. */
import { PAGE_TITLE_SQL, PAGE_WORK_RANK_SQL } from "./queries.ts";
import { FORMAT_REVISION } from "./types.ts";
/** Both outboxes read the server's maximum 64 changes in immutable source order;
 * each host then takes the prefix fitting the existing upload byte budget. */
export const PENDING_CHANGES_SQL = "SELECT change_json,byte_length FROM pending_changes ORDER BY command_seq LIMIT 64";
const WORK_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS work_selections (
    ref TEXT PRIMARY KEY REFERENCES resources(ref) ON DELETE CASCADE, state_json TEXT NOT NULL,
    role TEXT GENERATED ALWAYS AS (json_extract(state_json,'$.designation.value.kind')) STORED NOT NULL CHECK(role IN ('todo','habit','card')),
    enabled INTEGER GENERATED ALWAYS AS (json_extract(state_json,'$.designation.value.enabled')) STORED NOT NULL CHECK(enabled IN (0,1)),
    captured_lamport INTEGER GENERATED ALWAYS AS (CAST(json_extract(state_json,'$.captured.lamport') AS INTEGER)) STORED NOT NULL,
    captured_replica TEXT GENERATED ALWAYS AS (json_extract(state_json,'$.captured.replica_id')) STORED NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS work_capture_order ON work_selections(captured_lamport,captured_replica,ref)`,
  `CREATE TABLE IF NOT EXISTS todos (
    ref TEXT PRIMARY KEY REFERENCES work_selections(ref) ON DELETE CASCADE, state_json TEXT NOT NULL,
    lifecycle_state TEXT GENERATED ALWAYS AS (coalesce(json_extract(state_json,'$.lifecycle.value.state'),'backlog')) STORED NOT NULL,
    completed_on TEXT GENERATED ALWAYS AS (json_extract(state_json,'$.lifecycle.value.completed_on')) STORED,
    due_date TEXT GENERATED ALWAYS AS (json_extract(state_json,'$.due_date.value')) STORED)`,
  `CREATE INDEX IF NOT EXISTS todo_completion_days ON todos(completed_on,ref) WHERE completed_on IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS habits (ref TEXT PRIMARY KEY REFERENCES work_selections(ref) ON DELETE CASCADE, state_json TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS habit_checks (
    ref TEXT NOT NULL REFERENCES habits(ref) ON DELETE CASCADE, local_date TEXT NOT NULL, state_json TEXT NOT NULL,
    checked INTEGER GENERATED ALWAYS AS (json_extract(state_json,'$.checked.value')) STORED NOT NULL CHECK(checked IN (0,1)),
    PRIMARY KEY(ref,local_date))`,
  `CREATE INDEX IF NOT EXISTS checked_habit_days ON habit_checks(local_date,ref) WHERE checked=1`,
  `CREATE TABLE IF NOT EXISTS cards (
    ref TEXT PRIMARY KEY REFERENCES work_selections(ref) ON DELETE CASCADE, state_json TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS card_reviews (
    ref TEXT NOT NULL REFERENCES cards(ref) ON DELETE CASCADE, id TEXT NOT NULL, state_json TEXT NOT NULL,
    PRIMARY KEY(ref,id))`,
  `CREATE VIEW IF NOT EXISTS work_index AS
    SELECT r.ref,r.body_text,r.projection_json,w.role,w.enabled,w.captured_lamport,w.captured_replica,t.lifecycle_state,t.completed_on
    FROM work_selections w JOIN resources r ON r.ref=w.ref LEFT JOIN todos t ON t.ref=w.ref WHERE r.visible=1`,
] as const;
/** Empty-outbox cutover: preserve replica/source counters and re-enter verified
 * snapshot provisioning. Neither host may expose old grammar while awaiting it. */
export const REBUILD_DEVICE_SQL = [
  "DROP VIEW work_index",
  "DROP TABLE card_reviews",
  "DROP TABLE cards",
  "DROP TABLE habit_checks",
  "DROP TABLE habits",
  "DROP TABLE todos",
  "DROP TABLE work_selections",
  ...WORK_SCHEMA,
  "DELETE FROM resources",
  "DELETE FROM links",
  "DELETE FROM passages",
  "DELETE FROM source_stubs",
  "DELETE FROM reference_index",
  "DELETE FROM search_documents",
  "DELETE FROM literal_fields",
  "DELETE FROM scope_facts",
  "DELETE FROM scope_readings",
  "DELETE FROM scope_intervals",
  "DELETE FROM scope_text",
  "DELETE FROM scope_normalized",
  "DELETE FROM scope_normalized_complete",
  "DELETE FROM scope_text_complete",
  "DELETE FROM scope_text_progress",
  "DELETE FROM scope_revocations",
  "UPDATE scope_state SET active_revision=NULL,staging_revision=NULL,metadata_cursor=NULL,metadata_complete=0 WHERE singleton=1",
  `UPDATE replica_state SET format_revision=${FORMAT_REVISION},provisioning_complete=0,store_revision=store_revision+1 WHERE singleton=1`,
] as const;
export const DEVICE_PRAGMAS = ["PRAGMA foreign_keys = ON", "PRAGMA synchronous = FULL"] as const;
export const DEVICE_SCHEMA = [
  // Reading transfer state after a BLOB traverses all its SQLite overflow pages.
  `CREATE TABLE IF NOT EXISTS authored_images (
    id TEXT PRIMARY KEY, mime TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, sha256 TEXT NOT NULL,
    transfer TEXT NOT NULL CHECK(transfer IN ('owed','refused','confirmed')), reason TEXT, bytes BLOB NOT NULL,
    CHECK((transfer='refused')=(reason IS NOT NULL)))`,
  `CREATE TABLE IF NOT EXISTS device_work (lane TEXT NOT NULL,key TEXT NOT NULL,revision TEXT NOT NULL,status TEXT NOT NULL,body TEXT NOT NULL,PRIMARY KEY(lane,key))`,
  "DELETE FROM device_work WHERE lane = 'profile'",
  `CREATE INDEX IF NOT EXISTS device_work_status ON device_work(lane,status,key)`,
  `CREATE TABLE IF NOT EXISTS replica_state (singleton INTEGER PRIMARY KEY CHECK(singleton=1), account_id TEXT NOT NULL, replica_id TEXT NOT NULL, command_seq INTEGER NOT NULL, store_revision INTEGER NOT NULL, lamport INTEGER NOT NULL, server_cursor INTEGER NOT NULL, format_revision INTEGER NOT NULL, provisioning_complete INTEGER NOT NULL CHECK(provisioning_complete IN (0,1)))`,
  `CREATE TABLE IF NOT EXISTS resources (ref TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('note','page','highlight')), state_json TEXT NOT NULL, merge_bytes BLOB NOT NULL, projection_json TEXT NOT NULL, visible INTEGER NOT NULL, body_text TEXT, title TEXT, local_date TEXT UNIQUE, source_ref TEXT)`,
  `CREATE INDEX IF NOT EXISTS resources_visible_refs ON resources(ref) WHERE visible=1`,
  `CREATE INDEX IF NOT EXISTS resources_daily_pages ON resources(local_date,ref) WHERE kind='page' AND visible=1 AND local_date IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS resources_annotations ON resources(source_ref,ref) WHERE visible=1`,
  `CREATE INDEX IF NOT EXISTS resources_register ON resources(${PAGE_TITLE_SQL} COLLATE NOCASE,ref) WHERE kind='page' AND visible=1 AND local_date IS NULL`,
  `CREATE INDEX IF NOT EXISTS resources_worked ON resources(${PAGE_WORK_RANK_SQL},${PAGE_TITLE_SQL} COLLATE NOCASE,ref) WHERE kind='page' AND visible=1 AND local_date IS NULL`,
  `CREATE TEMP TABLE IF NOT EXISTS captured_index_orders (
    token TEXT NOT NULL, rank INTEGER NOT NULL, ref TEXT NOT NULL, group_name TEXT NOT NULL,
    PRIMARY KEY(token,rank), UNIQUE(token,ref)
  ) WITHOUT ROWID`,
  ...WORK_SCHEMA,
  `CREATE TABLE IF NOT EXISTS links (link_id TEXT PRIMARY KEY, endpoint_a TEXT NOT NULL, endpoint_b TEXT NOT NULL, position_a TEXT, position_b TEXT, visible INTEGER NOT NULL, state_json TEXT NOT NULL, UNIQUE(endpoint_a,endpoint_b), CHECK(endpoint_a<endpoint_b))`,
  `CREATE INDEX IF NOT EXISTS links_a ON links(endpoint_a,position_a,link_id)`,
  `CREATE INDEX IF NOT EXISTS links_b ON links(endpoint_b,position_b,link_id)`,
  `CREATE TABLE IF NOT EXISTS passages (anchor_id TEXT PRIMARY KEY, source_ref TEXT NOT NULL, semantic_key TEXT NOT NULL UNIQUE, state_json TEXT NOT NULL, projection_json TEXT NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS passage_bindings ON passages(source_ref,json_extract(state_json,'$.normalized_exact'),json_extract(state_json,'$.prefix'),json_extract(state_json,'$.suffix'))`,
  `CREATE UNIQUE INDEX IF NOT EXISTS passages_ref ON passages('passage_anchor:'||anchor_id)`,
  `CREATE TABLE IF NOT EXISTS source_stubs (source_ref TEXT PRIMARY KEY, state_json TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS pending_changes (command_seq INTEGER PRIMARY KEY, change_json TEXT NOT NULL, byte_length INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS reference_index (owner_ref TEXT NOT NULL, target_ref TEXT NOT NULL, PRIMARY KEY(owner_ref,target_ref))`,
  `CREATE INDEX IF NOT EXISTS reference_incoming ON reference_index(target_ref,owner_ref)`,
  `CREATE TABLE IF NOT EXISTS literal_fields (ref TEXT PRIMARY KEY,title TEXT NOT NULL,body TEXT NOT NULL,quote TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS search_documents (rowid INTEGER PRIMARY KEY,ref TEXT NOT NULL UNIQUE,text TEXT NOT NULL)`,
  `CREATE VIRTUAL TABLE IF NOT EXISTS search_fts USING fts5(text,content='search_documents',content_rowid='rowid',tokenize='unicode61 remove_diacritics 2')`,
  `CREATE TRIGGER IF NOT EXISTS search_documents_insert AFTER INSERT ON search_documents BEGIN INSERT INTO search_fts(rowid,text) VALUES(new.rowid,new.text); END`,
  `CREATE TRIGGER IF NOT EXISTS search_documents_delete AFTER DELETE ON search_documents BEGIN INSERT INTO search_fts(search_fts,rowid,text) VALUES('delete',old.rowid,old.text); END`,
  `CREATE TRIGGER IF NOT EXISTS search_documents_update AFTER UPDATE OF text ON search_documents WHEN old.text IS NOT new.text BEGIN INSERT INTO search_fts(search_fts,rowid,text) VALUES('delete',old.rowid,old.text); INSERT INTO search_fts(rowid,text) VALUES(new.rowid,new.text); END`,
  `CREATE TABLE IF NOT EXISTS scope_state (singleton INTEGER PRIMARY KEY, active_revision TEXT, staging_revision TEXT, metadata_cursor TEXT, metadata_complete INTEGER NOT NULL DEFAULT 0)`,
  `INSERT OR IGNORE INTO scope_state(singleton) VALUES(1)`,
  `CREATE TABLE IF NOT EXISTS scope_facts (revision TEXT NOT NULL,fact_key TEXT NOT NULL,kind TEXT NOT NULL,owner_ref TEXT NOT NULL,target_ref TEXT,state_json TEXT NOT NULL,PRIMARY KEY(revision,fact_key))`,
  `CREATE INDEX IF NOT EXISTS scope_facts_owner ON scope_facts(revision,kind,owner_ref,target_ref)`,
  `CREATE TABLE IF NOT EXISTS scope_readings (revision TEXT NOT NULL,reading_ref TEXT NOT NULL,source_ref TEXT NOT NULL,source_kind TEXT NOT NULL,body_generation INTEGER,source_generation INTEGER,PRIMARY KEY(revision,reading_ref))`,
  `CREATE INDEX IF NOT EXISTS scope_readings_source ON scope_readings(revision,source_ref,reading_ref)`,
  `CREATE TABLE IF NOT EXISTS scope_intervals (revision TEXT NOT NULL,interval_key TEXT NOT NULL,reading_ref TEXT NOT NULL,fragment_id TEXT NOT NULL,fragment_idx INTEGER NOT NULL,start_offset INTEGER NOT NULL,end_offset INTEGER NOT NULL,purpose TEXT NOT NULL,start_cut INTEGER NOT NULL,end_cut INTEGER NOT NULL,PRIMARY KEY(revision,interval_key))`,
  `CREATE INDEX IF NOT EXISTS scope_intervals_reading ON scope_intervals(revision,reading_ref,fragment_idx,start_offset,interval_key)`,
  `CREATE TABLE IF NOT EXISTS scope_text (revision TEXT NOT NULL,reading_ref TEXT NOT NULL,interval_key TEXT NOT NULL,start_offset INTEGER NOT NULL,text TEXT NOT NULL,PRIMARY KEY(revision,reading_ref,interval_key,start_offset))`,
  `CREATE TABLE IF NOT EXISTS scope_normalized (revision TEXT NOT NULL,reading_ref TEXT NOT NULL,interval_key TEXT NOT NULL,start_offset INTEGER NOT NULL,normalized_text TEXT NOT NULL,edits_json TEXT NOT NULL,PRIMARY KEY(revision,reading_ref,interval_key,start_offset))`,
  `CREATE TABLE IF NOT EXISTS scope_normalized_complete (revision TEXT NOT NULL,reading_ref TEXT NOT NULL,interval_key TEXT NOT NULL,PRIMARY KEY(revision,reading_ref,interval_key))`,
  `CREATE TABLE IF NOT EXISTS scope_text_complete (revision TEXT NOT NULL,reading_ref TEXT NOT NULL,PRIMARY KEY(revision,reading_ref))`,
  `CREATE TABLE IF NOT EXISTS scope_text_progress (revision TEXT NOT NULL,reading_ref TEXT NOT NULL,cursor TEXT,raw_complete INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(revision,reading_ref))`,
  `CREATE TABLE IF NOT EXISTS scope_revocations (scope_ref TEXT PRIMARY KEY)`,
] as const;

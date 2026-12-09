/** Transaction owner for one replica. Retry recognizes the committed source
 * sequence before revision checks; incoming cursor and complete states commit
 * together. Pending source bytes never change after local acknowledgement.
 * Scope pages retry keyed upserts and durable cursors in separate staging;
 * publication swaps one complete revision, while revocation withdraws immediately.
 * Interrupted normalization restarts only its unfinished interval from raw rows.
 * Completion requires contiguous positive chunks through the exact normalized
 * length in the final output transaction; a peer reset returns ordinary retry.
 * Pages advance only their requested durable cursor. Effective withdrawal discards
 * unfinished staging; publication seals the store revision preceding its final read.
 * Fresh complete metadata may reuse one exactly unchanged active reading's complete
 * raw/normalized rows. Unpublished first-setup work is not a cross-revision donor. */
import { validateBindings } from "@nexus/authored/identity";
import { isLocalFeedEcho, mergeAcceptedFeed, mergeChanges } from "@nexus/authored/merge";
import { encodeBytes, decodeBytes } from "@nexus/authored/documents";
import { DEVICE_SCHEMA, PENDING_CHANGES_SQL, REBUILD_DEVICE_SQL } from "@nexus/authored/schema";
import { bindingQueries, compileQuery, compileOutlineWindows, excerptQuery, searchQuery, sourceAliasQuery, INCIDENT_LINKS_SQL, SEARCH_MATCH_SQL, SEARCH_INDEX_SQL, SEARCH_REMOVE_SQL, SEARCH_STAGE_INDEX_SQL, SEARCH_STAGE_REMOVE_SQL, LITERAL_SOURCE_SQL, LITERAL_WRITE_SQL, foldedFields } from "@nexus/authored/queries";
import { FORMAT_REVISION, MAX_COMMAND_BYTES, WORK_TABLES, isCapturedIndexQuery, isWorkRegisterKind, type AuthoredQuery, type CapturedImage, type CommandKey, type CommitFrame, type CommitResult, type Corpus, type MergeResult, type QueryResult, type ReplicaState, type StateSelection, type Change, type FeedChange, type LinkState, type OutlineWindowProof, type OutlineWindowSlice, type ResourceProjection } from "@nexus/authored/types";
import type { Database } from "./sqlite";
import { SCOPE_SQL, type ScopeInputsPage, type ScopeProgress, type ScopeTextPage, type ScopeNormalizationInterval, type ScopeRawChunk, type ScopeNormalizationObservation, type NormalizedScopeChunk } from "@nexus/authored/scope";

export function decodeOutlineWindow(raw: Record<string, unknown>[], rootRef: string): OutlineWindowSlice {
  const resources = new Map<string, ResourceProjection>();
  const oversized_refs: string[] = [];
  const value = <T,>(record: Record<string, unknown>) => (typeof record.value_json === "string" ? JSON.parse(record.value_json) : record.value_json) as T;
  for (const record of raw) if (record.part === "resource") {
    const resource = value<ResourceProjection>(record);
    resources.set(resource.ref, resource);
    if (record.oversized === true) oversized_refs.push(resource.ref);
  }
  const meta = raw.find(record => record.part === "meta");
  if (!meta) throw new Error("outline window metadata is missing");
  const rows: QueryResult["rows"] = [], children: QueryResult<"outline_children">["children"] = [];
  const sole_membership: boolean[] = [];
  const proof: OutlineWindowProof = {root: resources.get(rootRef) ?? null, oversized_refs, before: null, after: null, tail: null};
  for (const record of raw) {
    if (record.part === "resource" || record.part === "meta") continue;
    const link = value<LinkState>(record);
    if (record.part === "raw") {
      const resource = resources.get(String(record.ref));
      if (!resource) throw new Error("outline row resource is missing from its proven revision");
      rows.push({resource, link, match_text: null, activation_ref: null, matched_field: null, activation_field: null});
      children.push(record.child_available === null ? null : Number(record.child_available) === 1);
      sole_membership.push(Number(record.sole_membership) === 1);
    } else if (record.part === "before" || record.part === "after" || record.part === "tail") proof[record.part] = link;
    else throw new Error("unknown outline window record");
  }
  const total = Number(meta.total), start_rank = meta.start_rank === null ? null : Number(meta.start_rank);
  if (!Number.isSafeInteger(total) || total < 0 ||
      start_rank !== null && (!Number.isSafeInteger(start_rank) || start_rank < 0 || start_rank >= total))
    throw new Error("outline window has invalid ranks");
  return {rows, children, sole_membership, proof, total, start_rank, next_cursor: meta.next_cursor === null ? null : String(meta.next_cursor),
    previous_cursor: meta.previous_cursor === null ? null : String(meta.previous_cursor)};
}

export class Persistence {
  constructor(readonly db: Database) {}
  async initialize(accountId: string) {
    await this.db.transaction(async () => {
      const [existing] = await this.db.all("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='replica_state'");
      let rebuild = false;
      if (existing) {
        const [state] = await this.db.all("SELECT account_id,format_revision FROM replica_state WHERE singleton=1");
        if (state) {
          if (state.account_id !== accountId) throw new Error("authored account mismatch");
          const format = Number(state.format_revision);
          rebuild = format === FORMAT_REVISION - 1;
          if (!rebuild && format !== FORMAT_REVISION)
            throw new Error("authored format mismatch; drain the previous client before reprovisioning this device");
          if (rebuild && await this.hasPending())
            throw Object.assign(new Error("sync all writing with the previous client before updating this device"), { code: "E_AUTHORED_UPGRADE_PENDING" });
        }
      }
      for (const sql of DEVICE_SCHEMA) await this.db.run(sql);
      await this.db.run("INSERT OR IGNORE INTO replica_state VALUES (1,?,?,0,0,0,0,?,0)", [accountId, crypto.randomUUID(), FORMAT_REVISION]);
      if (rebuild) for (const sql of REBUILD_DEVICE_SQL) await this.db.run(sql);
    });
  }
  private async indexLiteral(ref: string) {
    const [source] = await this.db.all(LITERAL_SOURCE_SQL, [ref]);
    if (source) await this.db.run(LITERAL_WRITE_SQL, [ref, ...foldedFields(source)]);
    else await this.db.run("DELETE FROM literal_fields WHERE ref=?", [ref]);
  }
  async readSnapshot(selection: StateSelection): Promise<{ replica: ReplicaState; states: Corpus }> {
    return { replica: await this.replica(), states: await this.states(selection) };
  }
  async replica(): Promise<ReplicaState> {
    const [row] = await this.db.all("SELECT account_id,replica_id,CAST(command_seq AS TEXT) AS command_seq,CAST(store_revision AS TEXT) AS store_revision,CAST(lamport AS TEXT) AS lamport,CAST(server_cursor AS TEXT) AS server_cursor,format_revision,provisioning_complete FROM replica_state WHERE singleton=1");
    if (!row) throw new Error("authored replica missing");
    return { account_id: String(row.account_id), replica_id: String(row.replica_id), command_seq: String(row.command_seq), store_revision: String(row.store_revision), lamport: String(row.lamport), server_cursor: String(row.server_cursor), format_revision: Number(row.format_revision), provisioning_complete: row.provisioning_complete === 1 };
  }
  async states(selection: StateSelection): Promise<Corpus> {
    const read = async <T>(table: string, key: string, ids: string[]): Promise<T[]> => {
      if (ids.length === 0) return [];
      if (ids.length > 1000) throw new Error("authored state read exceeds bound");
      const rows = await this.db.all(`SELECT state_json${table === "resources" ? ",merge_bytes" : ""} FROM ${table} WHERE ${key} IN (${ids.map(() => "?").join(",")})`, ids);
      return rows.map(row => {
        const state = JSON.parse(String(row.state_json));
        if (table === "resources") {
          if (!(row.merge_bytes instanceof Uint8Array)) throw new Error("authored merge bytes missing");
          state[state.kind === "page" ? "title_state" : "body_state"] = encodeBytes(row.merge_bytes);
        }
        return state as T;
      });
    };
    const links = new Map((await read<LinkState>("links", "link_id", selection.link_ids)).map(link => [link.link_id, link]));
    for (const ref of selection.incident_refs ?? []) for (const {state_json} of await this.db.all(INCIDENT_LINKS_SQL, [ref])) {
      const edge: LinkState = JSON.parse(String(state_json));
      links.set(edge.link_id, edge);
    }
    return { resources: await read("resources", "ref", selection.refs), links: [...links.values()],
      passages: await read("passages", "anchor_id", selection.anchor_ids), source_stubs: await read("source_stubs", "source_ref", selection.source_refs),
      work_selections: await read("work_selections", "ref", selection.refs), todos: await read("todos", "ref", selection.refs),
      habits: await read("habits", "ref", selection.refs), habit_checks: await read("habit_checks", "ref", selection.refs),
      cards: await read("cards", "ref", selection.refs), card_reviews: await read("card_reviews", "ref", selection.refs) };
  }
  async changeStates(change: Change): Promise<Corpus> {
    const selection = selectionFor(change);
    for (const binding of bindingQueries(change)) {
      const known = await this.query(binding.query);
      if (known.binding_id != null) selection[binding.selector].push(known.binding_id);
    }
    return this.states(selection);
  }
  async query<K extends AuthoredQuery["kind"]>(query: AuthoredQuery & {kind: K}): Promise<QueryResult<K>>;
  async query(query: AuthoredQuery): Promise<QueryResult<AuthoredQuery["kind"]>> {
    // The worker keeps this revision fixed across every statement of the query.
    const { provisioning_complete, store_revision, command_seq } = await this.replica();
    if (!provisioning_complete) throw new Error("authored corpus is still preparing");
    if ("expected_revision" in query || query.kind === "cards_due" || query.kind === "work_row" || query.kind === "register_label" || query.kind === "habit_days" || query.kind === "latest_habit_date") {
      const plan = compileQuery(query);
      const field = isWorkRegisterKind(query.kind) || query.kind === "work_row" ? "work_index" : query.kind;
      if ("expected_revision" in query && query.expected_revision !== null && store_revision !== query.expected_revision) {
        return {[field]: {kind: "changed"}, store_revision} as QueryResult<typeof query.kind>;
      }
      const rows = await this.db.all(plan.sql, plan.params);
      const [record] = rows;
      if (isCapturedIndexQuery(query) &&
        (query.at.kind === "retain" || query.at.kind === "release")) {
        return {[field]: query.at.kind === "retain" ? {kind: "retained"} : null, store_revision} as QueryResult<typeof query.kind>;
      }
      if (query.kind === "habit_days") {
        return {store_revision, habit_days: rows.map(row => String(row.local_date))};
      } else if (query.kind === "latest_habit_date") {
        return {store_revision, latest_habit_date: typeof record?.local_date === "string" ? record.local_date : null};
      } else if (query.kind === "register_label") {
        return {store_revision, register_label: record ? {label: typeof record.label === "string" ? record.label : null, oversized: Number(record.oversized) === 1} : null};
      }
      if (query.kind !== "outline_filter") {
        return {[field]: JSON.parse(String(record!.register)), store_revision} as QueryResult<typeof query.kind>;
      }
      const total = Number(record!.total), start = query.start;
      const raw: [string,string,number][] = JSON.parse(String(record!.items));
      return {store_revision, outline_filter: {kind: "range", start, total, items: raw.map(([link_id,other_ref,matched]) => ({link_id,other_ref,matched: matched === 1}))}};
    }
    if (query.kind === "excerpt") {
      const result = await excerptQuery(plan => this.db.all(plan.sql,plan.params),query);
      return {store_revision,...result};
    }
    if (query.kind === "source_alias") {
      const result = await sourceAliasQuery(plan => this.db.all(plan.sql, plan.params), query);
      return {store_revision,...result};
    }
    if (query.kind === "search" || query.kind === "search_preview" || query.kind === "search_admission") {
      const result = await searchQuery(plan => this.db.all(plan.sql, plan.params), query, async (text, expression) => {
        await this.db.run(SEARCH_MATCH_SQL.search_match_create);
        await this.db.run(SEARCH_MATCH_SQL.search_match_clear);
        try {
          await this.db.run(SEARCH_MATCH_SQL.search_match_insert, [text]);
          const [row]=await this.db.all(SEARCH_MATCH_SQL.search_match_read, [expression]);
          return row ? Number(row.score) : null;
        } finally { await this.db.run(SEARCH_MATCH_SQL.search_match_clear); }
      });
      return {store_revision,...result};
    }
    if (query.kind === "outline_windows") {
      const windows: OutlineWindowSlice[] = [];
      for (const compiled of compileOutlineWindows(query)) windows.push(decodeOutlineWindow(await this.db.all(compiled.sql, compiled.params), query.ref));
      return {store_revision, command_seq, outline_windows: windows, scope_available: true};
    }
    const compiled = compileQuery(query);
    const raw = await this.db.all(compiled.sql, compiled.params);
    if (query.kind === "outline_children") return {store_revision,
      children: raw.map(row => row.child_available === null ? null : Number(row.child_available) === 1)};
    if (query.kind === "binding") return {store_revision, binding_id: raw[0] ? String(raw[0].binding_id) : null};
    if (query.kind === "positions") {
      const positions = raw.map(row => JSON.parse(String(row.position_json)));
      return {store_revision, positions, next_cursor: query.at.kind === "tie" && positions.length === Math.min(100, query.at.limit) ? String(raw.at(-1)?.cursor_json) : null};
    }
    const rows = raw.map(row => ({ resource: JSON.parse(String(row.projection_json)), link: row.link_json === null ? null : JSON.parse(String(row.link_json)), match_text: null, activation_ref: null, matched_field: null, activation_field: null }));
    const last = rows.at(-1);
    let next: string | null = null;
    if (last && "limit" in query && rows.length === Math.min(100, query.limit)) {
      const cursor = raw.at(-1)?.cursor_json;
      next = typeof cursor === "string" ? cursor : last.resource.ref;
    }
    return {store_revision, rows, next_cursor: next, scope_available: true};
  }
  private async write(states: MergeResult, mode: "change" | "snapshot" = "change") {
    for (const state of states.resources) {
      const projection = states.projections.find(value => value.ref === state.ref);
      if (!projection) throw new Error("missing authored projection");
      const { body_state: _body, title_state: _title, ...metadata } = { body_state: null, title_state: null, ...state };
      const bytes = state.kind === "page" ? state.title_state : state.body_state;
      await this.db.run("INSERT INTO resources(ref,kind,state_json,merge_bytes,projection_json,visible,body_text,title,local_date,source_ref) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(ref) DO UPDATE SET state_json=excluded.state_json,merge_bytes=excluded.merge_bytes,projection_json=excluded.projection_json,visible=excluded.visible,body_text=excluded.body_text,title=excluded.title,local_date=excluded.local_date,source_ref=excluded.source_ref", [state.ref, state.kind, JSON.stringify(metadata), decodeBytes(bytes), JSON.stringify(projection), Number(projection.visible), projection.body_text, projection.title, projection.local_date, projection.source_ref]);
      await this.db.run("DELETE FROM reference_index WHERE owner_ref=?", [state.ref]);
      for (const ref of new Set(projection.embedded_refs)) await this.db.run("INSERT INTO reference_index(owner_ref,target_ref) VALUES(?,?)", [state.ref, ref]);
    }
    for (const table of WORK_TABLES) {
      if (table === "habit_checks") {
        for (const row of states[table])
          await this.db.run("INSERT INTO habit_checks(ref,local_date,state_json) VALUES(?,?,?) ON CONFLICT(ref,local_date) DO UPDATE SET state_json=excluded.state_json", [row.ref, row.local_date, JSON.stringify(row)]);
      } else if (table === "card_reviews") {
        for (const row of states[table])
          await this.db.run("INSERT INTO card_reviews(ref,id,state_json) VALUES(?,?,?) ON CONFLICT(ref,id) DO UPDATE SET state_json=excluded.state_json", [row.ref, row.id, JSON.stringify(row)]);
      } else {
        for (const row of states[table])
          await this.db.run(`INSERT INTO ${table}(ref,state_json) VALUES(?,?) ON CONFLICT(ref) DO UPDATE SET state_json=excluded.state_json`, [row.ref, JSON.stringify(row)]);
      }
    }
    for (const state of states.links) {
      const visible = Object.entries(state.add_vv).some(([id, value]) => BigInt(value) > BigInt(state.remove_vv[id] ?? "0"));
      await this.db.run("INSERT INTO links VALUES(?,?,?,?,?,?,?) ON CONFLICT(link_id) DO UPDATE SET position_a=excluded.position_a,position_b=excluded.position_b,visible=excluded.visible,state_json=excluded.state_json", [state.link_id, state.endpoint_a, state.endpoint_b, state.position_a?.value ?? null, state.position_b?.value ?? null, Number(visible), JSON.stringify(state)]);
    }
    for (const state of states.passages) {
      const projection = states.projections.find(value => value.ref === `passage_anchor:${state.anchor_id}`);
      if (!projection) throw new Error("missing passage projection");
      await this.db.run("INSERT INTO passages VALUES(?,?,?,?,?) ON CONFLICT(anchor_id) DO UPDATE SET state_json=excluded.state_json,projection_json=excluded.projection_json", [state.anchor_id, state.source_ref, JSON.stringify([state.source_ref, state.normalized_exact, state.prefix, state.suffix]), JSON.stringify(state), JSON.stringify(projection)]);
    }
    for (const state of states.source_stubs) await this.db.run("INSERT INTO source_stubs VALUES(?,?) ON CONFLICT(source_ref) DO UPDATE SET state_json=excluded.state_json", [state.source_ref, JSON.stringify(state)]);
    const indexed = new Set([...states.resources.map(state => state.ref), ...states.passages.map(state => `passage_anchor:${state.anchor_id}`), ...states.source_stubs.map(state => state.source_ref)]);
    for (const ref of indexed) await this.indexLiteral(ref);
    if (!indexed.size) return;
    if (mode === "snapshot") {
      const refs = JSON.stringify([...indexed]);
      await this.db.run(SEARCH_STAGE_REMOVE_SQL, [refs]);
      await this.db.run(SEARCH_STAGE_INDEX_SQL, [refs]);
      return;
    }
    for (const ref of indexed) {
      await this.db.run(SEARCH_REMOVE_SQL, [ref]);
      await this.db.run(SEARCH_INDEX_SQL, [ref]);
    }
  }
  async imageDebt(): Promise<{owed:boolean;refused:boolean}> {
    const [row] = await this.db.all("SELECT EXISTS(SELECT 1 FROM authored_images WHERE transfer='owed') AS owed, EXISTS(SELECT 1 FROM authored_images WHERE transfer='refused') AS refused");
    return {owed:row.owed === 1, refused:row.refused === 1};
  }
  async image(id: string): Promise<CapturedImage | null> {
    const [row] = await this.db.all("SELECT id,mime,width,height,sha256,bytes FROM authored_images WHERE id=?", [id]);
    if (!row) return null;
    if (!(row.bytes instanceof Uint8Array) || (row.mime !== "image/png" && row.mime !== "image/jpeg" && row.mime !== "image/webp")) throw new Error("invalid stored image");
    return {id,mime:row.mime,width:Number(row.width),height:Number(row.height),sha256:String(row.sha256),bytes:Uint8Array.from(row.bytes).buffer};
  }
  async nextOwedImage(after: string): Promise<CapturedImage | null> {
    const [row] = await this.db.all("SELECT id FROM authored_images WHERE transfer='owed' ORDER BY (id<=?),id LIMIT 1", [after]);
    return row ? this.image(String(row.id)) : null;
  }
  async saveImage(image: CapturedImage, transfer: "owed" | "confirmed") {
    // A fetched original can race the originating account's local read. Its id
    // is immutable; a mismatched replay must never replace the saved original.
    const rows = await this.db.all("INSERT INTO authored_images(id,mime,width,height,sha256,bytes,transfer,reason) VALUES(?,?,?,?,?,?,?,NULL) ON CONFLICT(id) DO NOTHING RETURNING id",
      [image.id,image.mime,image.width,image.height,image.sha256,new Uint8Array(image.bytes),transfer]);
    if (!rows.length) {
      const [same] = await this.db.all("SELECT 1 AS same FROM authored_images WHERE id=? AND mime=? AND width=? AND height=? AND sha256=? AND bytes=?", [image.id,image.mime,image.width,image.height,image.sha256,new Uint8Array(image.bytes)]);
      if (!same) throw new Error("image id already holds a different original");
    }
  }
  async commit(frame: CommitFrame): Promise<(Extract<CommitResult, {kind: "committed"}> & {pending: boolean}) | Extract<CommitResult, {kind: "stale"}>> {
    const bytes = JSON.stringify(frame.change);
    if (new TextEncoder().encode(bytes).byteLength > MAX_COMMAND_BYTES) throw new Error("authored command exceeds 2 mib");
    return this.db.transaction(async () => {
      const current = await this.replica();
      if (!current.provisioning_complete) throw new Error("authored corpus is still preparing");
      if (frame.replica_id !== current.replica_id) throw new Error("wrong authored replica");
      if (BigInt(frame.change.command_seq) <= BigInt(current.command_seq)) return { kind: "committed", command_seq: frame.change.command_seq, store_revision: current.store_revision, pending: await this.hasPending() };
      if (BigInt(frame.change.command_seq) !== BigInt(current.command_seq) + BigInt(1)) throw new Error("authored command sequence gap");
      if (frame.expected_store_revision !== current.store_revision) return { kind: "stale", store_revision: current.store_revision };
      const states = await this.changeStates(frame.change);
      await validateBindings(current.account_id, states, [frame.change]);
      const merged = mergeChanges(states, [frame.change]);
      await this.write(merged);
      for (const image of frame.images ?? []) await this.saveImage(image, "owed");
      await this.db.run("INSERT INTO pending_changes VALUES(?,?,?)", [BigInt(frame.change.command_seq), bytes, new TextEncoder().encode(bytes).byteLength]);
      const revision = (BigInt(current.store_revision) + BigInt(1)).toString();
      await this.db.run("UPDATE replica_state SET command_seq=?,store_revision=?,lamport=MAX(lamport,?) WHERE singleton=1", [BigInt(frame.change.command_seq), BigInt(revision), BigInt(frame.change.lamport)]);
      return { kind: "committed", command_seq: frame.change.command_seq, store_revision: revision, pending: true };
    });
  }
  async applyRemote(entries: FeedChange[], nextCursor: string): Promise<{ replica: ReplicaState; applied: Change[] }> {
    return this.db.transaction(async () => {
      const current = await this.replica();
      if (!current.provisioning_complete) throw new Error("authored corpus is still preparing");
      let cursor = BigInt(current.server_cursor);
      let lamport = BigInt(current.lamport);
      const applied: Change[] = [];
      for (const entry of entries) {
        const sequence = BigInt(entry.server_seq);
        if (sequence <= cursor) continue;
        if (sequence !== cursor + 1n) throw new Error("authored feed sequence gap");
        cursor = sequence;
        const clock = BigInt(entry.change.lamport);
        if (clock > lamport) lamport = clock;
        if (isLocalFeedEcho(entry, current)) continue;
        const change = entry.change;
        const states = await this.changeStates(change);
        const merged = await mergeAcceptedFeed(current.account_id, states, [change]);
        await this.write(merged);
        applied.push(change);
      }
      if (cursor.toString() !== nextCursor) throw new Error("authored feed cursor disagrees with applied commands");
      if (current.server_cursor === nextCursor) return { replica: current, applied };
      await this.db.run("UPDATE replica_state SET server_cursor=?,store_revision=store_revision+?,lamport=? WHERE singleton=1", [cursor, applied.length, lamport]);
      return { replica: await this.replica(), applied };
    });
  }
  async resetProvisioning() {
    await this.db.transaction(async () => {
      for (const table of ["resources", "links", "passages", "source_stubs", "reference_index", "search_documents", "literal_fields"]) await this.db.run(`DELETE FROM ${table}`);
    });
  }
  async stage(states: MergeResult) { await this.db.transaction(() => this.write(states, "snapshot")); }
  async finishProvisioning(cursor: string, counts: Record<string, number>, lamport: string) {
    await this.db.transaction(async () => {
      for (const table of ["resources", "links", "passages", "source_stubs", ...WORK_TABLES]) {
        const [row] = await this.db.all(`SELECT COUNT(*) AS count FROM ${table}`);
        if (Number(row.count) !== counts[table]) throw new Error("authored snapshot contains duplicate identities");
      }
      await this.db.run("UPDATE replica_state SET provisioning_complete=1,server_cursor=?,store_revision=store_revision+1,lamport=MAX(lamport,?) WHERE singleton=1", [BigInt(cursor), BigInt(lamport)]);
    });
  }
  async hasPending(): Promise<boolean> {
    return (await this.db.all("SELECT 1 FROM pending_changes LIMIT 1")).length > 0;
  }
  async pending(): Promise<Change[]> {
    const rows = await this.db.all(PENDING_CHANGES_SQL);
    const changes: Change[] = [];
    let bytes = 256;
    for (const row of rows) { if (bytes + Number(row.byte_length) > 3 * 1024 * 1024 - 1024) break; bytes += Number(row.byte_length) + 1; changes.push(JSON.parse(String(row.change_json))); }
    return changes;
  }
  async acknowledge(key: CommandKey) {
    return this.db.transaction(async () => {
      const state = await this.replica();
      if (key.account_id !== state.account_id || key.replica_id !== state.replica_id || BigInt(key.command_seq) < 0n || BigInt(key.command_seq) > BigInt(state.command_seq)) throw new Error("server acknowledged unknown authored command");
      await this.db.run("DELETE FROM pending_changes WHERE command_seq<=?", [BigInt(key.command_seq)]);
      return this.hasPending();
    });
  }
  async scopeProgress(): Promise<ScopeProgress> {
    const [state] = await this.db.all(SCOPE_SQL.scope_state);
    const [reading] = state.metadata_complete === 1 ? await this.db.all(SCOPE_SQL.scope_pending_reading) : [];
    return {active_revision: state.active_revision === null ? null : String(state.active_revision), staging_revision: state.staging_revision === null ? null : String(state.staging_revision),
      metadata_cursor: state.metadata_cursor === null ? null : String(state.metadata_cursor), metadata_complete: state.metadata_complete === 1,
      reading_ref: reading ? String(reading.reading_ref) : null, text_cursor: reading?.cursor == null ? null : String(reading.cursor), raw_complete: reading?.raw_complete === 1,
      metadata_records: Number(state.metadata_records), readings_total: Number(state.readings_total), readings_complete: Number(state.readings_complete)};
  }
  async scopeRefs(after: string | null): Promise<string[]> { return (await this.db.all(SCOPE_SQL.scope_active_refs, [after, after])).map(row => String(row.scope_ref)); }
  async scopeRepairRefs(refs: string[]): Promise<string[]> { return (await this.db.all(SCOPE_SQL.scope_repair_refs, [JSON.stringify(refs)])).map(row => String(row.scope_ref)); }
  async scopeNeedsRepair(): Promise<boolean> { const [row] = await this.db.all(SCOPE_SQL.scope_needs_repair); return Number(row.needed) === 1; }
  async scopeReset(revision: string, repair = false) {
    await this.db.transaction(async () => {
      const state = await this.scopeProgress();
      if (state.staging_revision === revision) return;
      for (const [key, sql] of Object.entries(SCOPE_SQL)) if (key.endsWith("_prune")) await this.db.run(sql);
      if (state.active_revision === revision && !repair) await this.db.run(SCOPE_SQL.scope_discard);
      else await this.db.run(SCOPE_SQL.scope_begin, [revision]);
    });
  }
  async scopeRevoke(refs: string[]): Promise<boolean> {
    if (!refs.length) return false;
    return this.db.transaction(async () => {
      const input = [JSON.stringify(refs)];
      const [effect] = await this.db.all(SCOPE_SQL.scope_revoke_effective, input);
      if (Number(effect.effective) !== 1) return false;
      for (const key of ["scope_revoke", "scope_revoke_text", "scope_revoke_complete", "scope_revoke_progress", "scope_revoke_intervals", "scope_revoke_normalized", "scope_revoke_normalized_complete"] as const) await this.db.run(SCOPE_SQL[key], input);
      await this.db.run(SCOPE_SQL.scope_discard);
      await this.db.run(SCOPE_SQL.scope_changed);
      return true;
    });
  }
  async scopeMetadata(page: ScopeInputsPage, requestedCursor: string | null): Promise<boolean> {
    return this.db.transaction(async () => {
      const state = await this.scopeProgress();
      if (state.staging_revision !== page.revision || state.metadata_complete || state.metadata_cursor !== requestedCursor) return false;
      const input = [page.revision, JSON.stringify(page.records)];
      for (const key of ["scope_metadata_facts", "scope_metadata_readings", "scope_metadata_intervals"] as const) await this.db.run(SCOPE_SQL[key], input);
      await this.db.run(SCOPE_SQL.scope_metadata_cursor, [page.next_cursor, Number(page.next_cursor === null), page.revision]);
      return true;
    });
  }
  async scopeText(page: ScopeTextPage, requestedCursor: string | null): Promise<boolean> {
    return this.db.transaction(async () => {
      const state = await this.scopeProgress();
      if (state.staging_revision !== page.revision || !state.metadata_complete || state.reading_ref !== page.reading_ref || state.raw_complete || state.text_cursor !== requestedCursor) return false;
      await this.db.run(SCOPE_SQL.scope_text_chunks, [page.revision, page.reading_ref, JSON.stringify(page.chunks)]);
      await this.db.run(SCOPE_SQL.scope_text_cursor, [page.revision, page.reading_ref, page.next_cursor, Number(page.next_cursor === null)]);
      return true;
    });
  }
  async scopeReuse(revision: string, readingRef: string): Promise<boolean> {
    return this.db.transaction(async () => {
      const state = await this.scopeProgress();
      if (state.staging_revision !== revision || !state.metadata_complete || state.reading_ref !== readingRef || state.raw_complete || state.text_cursor !== null) return false;
      if (!(await this.db.all(SCOPE_SQL.scope_reusable_reading, [revision, readingRef])).length) return false;
      for (const key of ["scope_reuse_text", "scope_reuse_normalized", "scope_reuse_normalized_complete", "scope_reuse_progress", "scope_text_done"] as const) await this.db.run(SCOPE_SQL[key], [revision, readingRef]);
      return true;
    });
  }
  async scopeNormalizationNext(revision: string, readingRef: string): Promise<ScopeNormalizationInterval | null> {
    const [row] = await this.db.all(SCOPE_SQL.scope_normalization_next, [revision, readingRef]);
    return row ? {interval_key: String(row.interval_key), start_offset: Number(row.start_offset), end_offset: Number(row.end_offset)} : null;
  }
  async scopeNormalizationRead(revision: string, readingRef: string, intervalKey: string, after: number | null): Promise<ScopeRawChunk | null> {
    const [row] = await this.db.all(SCOPE_SQL.scope_normalization_raw, [revision, readingRef, intervalKey, after, after]);
    return row ? {start_offset: Number(row.start_offset), text: String(row.text)} : null;
  }
  async scopeNormalizationObservation(revision: string, readingRef: string, intervalKey: string, after: number | null): Promise<ScopeNormalizationObservation> {
    return this.db.transaction(async () => ({
      progress: await this.scopeProgress(),
      interval: await this.scopeNormalizationNext(revision, readingRef),
      chunk: await this.scopeNormalizationRead(revision, readingRef, intervalKey, after),
    }));
  }
  async scopeNormalizationReset(revision: string, readingRef: string, intervalKey: string) {
    await this.db.transaction(async () => {
      if ((await this.scopeProgress()).staging_revision !== revision) return;
      await this.db.run(SCOPE_SQL.scope_normalization_reset, [revision, readingRef, intervalKey]);
    });
  }
  async scopeNormalized(revision: string, readingRef: string, intervalKey: string, chunks: NormalizedScopeChunk[], normalizedLength: number | null): Promise<boolean> {
    return this.db.transaction(async () => {
      const state = await this.scopeProgress();
      if (state.staging_revision !== revision) return state.active_revision === revision;
      if ((await this.db.all(SCOPE_SQL.scope_normalized_is_complete, [revision, readingRef, intervalKey])).length) return true;
      await this.db.run(SCOPE_SQL.scope_normalized_chunks, [revision, readingRef, intervalKey, JSON.stringify(chunks)]);
      if (normalizedLength !== null) {
        const [coverage] = await this.db.all(SCOPE_SQL.scope_normalized_coverage, [revision, readingRef, intervalKey, normalizedLength]);
        if (Number(coverage.accepted) !== 1) throw new Error("scope normalization coverage is incomplete");
        await this.db.run(SCOPE_SQL.scope_normalized_done, [revision, readingRef, intervalKey]);
      }
      return true;
    });
  }
  async scopeTextComplete(revision: string, readingRef: string): Promise<boolean> {
    return this.db.transaction(async () => {
      const state = await this.scopeProgress();
      if (state.staging_revision !== revision || state.reading_ref !== readingRef || !state.raw_complete || await this.scopeNormalizationNext(revision, readingRef) !== null) return false;
      await this.db.run(SCOPE_SQL.scope_text_done, [revision, readingRef]);
      return true;
    });
  }
  async scopePublish(revision: string, expectedStoreRevision: string): Promise<boolean> {
    return this.db.transaction(async () => {
      if ((await this.replica()).store_revision !== expectedStoreRevision) return false;
      const state = await this.scopeProgress();
      if (state.active_revision === revision && state.staging_revision === null) return true;
      if (state.staging_revision !== revision || !state.metadata_complete || state.reading_ref !== null) return false;
      await this.db.run(SCOPE_SQL.scope_publish);
      await this.db.run(SCOPE_SQL.scope_readmitted);
      for (const [key, sql] of Object.entries(SCOPE_SQL)) if (key.endsWith("_prune")) await this.db.run(sql);
      await this.db.run(SCOPE_SQL.scope_changed);
      return true;
    });
  }
}
export function selectionFor(change: Change): StateSelection {
  return { refs: change.resources.map(state => state.ref), link_ids: change.links.map(state => state.link_id), anchor_ids: change.passages.map(state => state.anchor_id), source_refs: change.source_stubs.map(state => state.source_ref) };
}

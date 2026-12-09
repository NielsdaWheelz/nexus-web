/** The account's sole browser SQL connection. FULL sync reaches the VFS's strict
 * IndexedDB transaction completion before COMMIT acknowledges local writing.
 * A failed rollback that leaves an active transaction stops this connection:
 * its provisional rows cannot prove a durable commit. Copy/drain unsaved input
 * before restarting that owner; ordinary SQLite auto-aborts remain retryable. */
// The pinned VFS patch returns SQLite error codes after an IndexedDB abort;
// rejected Asyncify callbacks otherwise strand the account's SQL queue.
import { authoredBrowserDatabase } from "./workerProtocol";
import * as SQLite from "@journeyapps/wa-sqlite";
import { DEVICE_PRAGMAS } from "@nexus/authored/schema";
import SQLiteFactory from "@journeyapps/wa-sqlite/dist/wa-sqlite-async.mjs";
import { IDBBatchAtomicVFS } from "@journeyapps/wa-sqlite/src/examples/IDBBatchAtomicVFS.js";

export type SqlValue = string | number | bigint | Uint8Array | number[] | null;
export interface Database {
  all(sql: string, params?: SqlValue[]): Promise<Record<string, SqlValue>[]>;
  run(sql: string, params?: SqlValue[]): Promise<void>;
  transaction<T>(operation: () => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
export async function openDatabase(accountId: string): Promise<Database> {
  const sqliteModule = await SQLiteFactory({ locateFile: (name: string) => `/_nexus/authored/${name}` });
  const sqlite = SQLite.Factory(sqliteModule);
  // The package's bundled ambient declarations still describe its retired
  // one-argument constructor; the pinned JS exports create(name,module).
  const factory = IDBBatchAtomicVFS as unknown as { create(name: string, module: Parameters<typeof SQLite.Factory>[0]): Promise<Parameters<ReturnType<typeof SQLite.Factory>["vfs_register"]>[0]> };
  const vfs = await factory.create(authoredBrowserDatabase(accountId), sqliteModule);
  sqlite.vfs_register(vfs, true);
  const handle = await sqlite.open_v2("authored.sqlite3");
  let unavailable: Error | null = null;
  const all = async (sql: string, params: SqlValue[] = []) => {
    if (unavailable !== null) throw unavailable;
    const rows: Record<string, SqlValue>[] = [];
    try {
    for await (const stmt of sqlite.statements(handle, sql)) {
      sqlite.bind_collection(stmt, params);
      const columns = sqlite.column_names(stmt);
      while (await sqlite.step(stmt) === SQLite.SQLITE_ROW) {
        const values = sqlite.row(stmt);
        rows.push(Object.fromEntries(columns.map((name, index) => [name, values[index]])));
      }
    }
    return rows;
    } catch (error) { throw Object.assign(new Error("couldn’t open or save notes on this device", { cause: error }), { code: "E_AUTHORED_LOCAL" }); }
  };
  for (const sql of DEVICE_PRAGMAS) await all(sql);
  // Missing FTS5 is an unsupported binary, never permission for a memory store.
  await all("CREATE VIRTUAL TABLE temp.authored_fts_probe USING fts5(text)");
  await all("DROP TABLE temp.authored_fts_probe");
  return {
    all,
    run: async (sql, params) => { await all(sql, params); },
    transaction: async operation => {
      await all("BEGIN IMMEDIATE");
      try { const result = await operation(); await all("COMMIT"); return result; }
      catch (error) {
        if (!sqlite.get_autocommit(handle)) {
          try { await all("ROLLBACK"); }
          catch (rollbackError) {
            const failure = Object.assign(new AggregateError([error, rollbackError], "couldn’t finish or roll back notes on this device"), { code: "E_AUTHORED_LOCAL" });
            if (!sqlite.get_autocommit(handle)) unavailable = failure;
            throw failure;
          }
        }
        throw error;
      }
    },
    close: async () => { await sqlite.close(handle); await vfs.close(); },
  };
}

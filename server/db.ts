import { Pool, type PoolClient } from "pg";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import {
  createSeedState,
  stateSchema,
  captureOrigins,
  type ResearchState,
} from "../src/lib/research-store";
import { isDeepStrictEqual } from "node:util";
export const pool = new Pool({
  connectionString: process.env["DATABASE_URL"],
  max: 8,
  connectionTimeoutMillis: 5000,
});
export type DB = Pick<PoolClient, "query">;
export async function transaction<T>(fn: (db: DB) => Promise<T>) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await fn(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}
export async function migrate(db: DB) {
  await db.query("SELECT pg_advisory_xact_lock(74102)");
  await db.query(
    "CREATE TABLE IF NOT EXISTS schema_versions(name text PRIMARY KEY,digest text NOT NULL,applied_at timestamptz DEFAULT now())",
  );
  const dir = "db/migrations";
  for (const name of (await readdir(dir)).filter((n) => n.endsWith(".sql")).sort()) {
    const sql = await readFile(dir + "/" + name, "utf8");
    const hash = createHash("sha256").update(sql.replaceAll("\r\n", "\n")).digest("hex");
    const old = (await db.query("SELECT digest FROM schema_versions WHERE name=$1", [name]))
      .rows[0];
    if (old) {
      if (old.digest !== hash) throw Error("Migration checksum mismatch: " + name);
      continue;
    }
    for (const statement of sql.split(/;\s*\n(?=CREATE )/)) await db.query(statement);
    await db.query("INSERT INTO schema_versions(name,digest) VALUES($1,$2)", [name, hash]);
  }
  const seed = createSeedState();
  const init = await db.query(
    "INSERT INTO workspace(body) VALUES($1) ON CONFLICT DO NOTHING RETURNING revision",
    [seed],
  );
  if (init.rows.length)
    await db.query("INSERT INTO history(revision,actor,action,body) VALUES(0,'system','seed',$1)", [
      seed,
    ]);
}
export async function log(db: DB, actor: string, action: string, detail: object) {
  await db.query("INSERT INTO audit(actor,action,detail) VALUES($1,$2,$3)", [
    actor,
    action,
    detail,
  ]);
}
export async function snapshot(
  db: DB,
  lock = false,
): Promise<{ revision: number; body: ResearchState }> {
  const row = (await db.query("SELECT revision,body FROM workspace" + (lock ? " FOR UPDATE" : "")))
    .rows[0];
  return { revision: row.revision, body: stateSchema.parse(row.body) };
}
export class Conflict extends Error {}
export async function commit(
  db: DB,
  revision: number,
  raw: unknown,
  actor: string,
  action: string,
) {
  const previous = await snapshot(db, true);
  if (previous.revision !== revision) throw new Conflict();
  const parsed = stateSchema.parse(raw);
  if (!isDeepStrictEqual(parsed, raw)) throw new Conflict("Unsupported fields");
  const body = captureOrigins(action === "legacy import" ? parsed : previous.body, parsed);
  const id = revision + 1;
  await db.query("UPDATE workspace SET revision=$1,body=$2 WHERE revision=$3", [
    id,
    body,
    revision,
  ]);
  await db.query("INSERT INTO history(revision,actor,action,body) VALUES($1,$2,$3,$4)", [
    id,
    actor,
    action,
    body,
  ]);
  await log(db, actor, action, { revision: id });
  return { revision: id, body };
}

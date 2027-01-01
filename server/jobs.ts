import { type DB, commit, snapshot, log } from "./db";
import type { ResearchState } from "../src/lib/research-store";
export const retryOptions = {
  attempts: 4,
  backoff: { type: "exponential", delay: 5000 },
  removeOnComplete: 100,
  removeOnFail: 100,
};
export async function schedule(db: DB, date: string) {
  return db.query(
    "INSERT INTO research_jobs(slot,actor) SELECT $1,'scheduler' FROM workspace WHERE body#>>'{agent,daily}'='true' ON CONFLICT DO NOTHING",
    [date],
  );
}
export async function finish(db: DB, id: string, version: number, result: ResearchState) {
  const job = (await db.query("SELECT * FROM research_jobs WHERE id=$1 FOR UPDATE", [id])).rows[0];
  if (!job || job.state !== "pending") return false;
  const saved = await commit(db, version, result, "worker", "research");
  await db.query(
    "UPDATE research_jobs SET state='done',completed_at=now(),revision=$1 WHERE id=$2",
    [saved.revision, id],
  );
  await log(db, "worker", "completed", { id, requestedBy: job.actor, revision: saved.revision });
  return true;
}
export async function retry(db: DB, id: string, actor: string) {
  const result = await db.query(
    "UPDATE research_jobs SET state='pending' WHERE id=$1 AND state='failed' RETURNING id",
    [id],
  );
  if (result.rows.length) await log(db, actor, "retry", { id });
  return !!result.rows.length;
}

import { pool, transaction } from "../server/db";
import { randomUUID } from "node:crypto";
try {
  await transaction(async (db) => {
    await db.query("INSERT INTO research_jobs(slot,actor) VALUES($1,$2)", [
      randomUUID(),
      "operator",
    ]);
  });
  console.log("Research queued in PostgreSQL");
} finally {
  await pool.end();
}

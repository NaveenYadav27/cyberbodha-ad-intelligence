import { pool, snapshot } from "../server/db";
import { readObject } from "../server/storage";
try {
  const state = await snapshot(pool);
  const history = await pool.query(
    "SELECT 1 FROM history WHERE revision=$1 AND body=(SELECT body FROM workspace)",
    [state.revision],
  );
  if (!history.rows.length) throw Error("Snapshot mismatch");
  const assets = await pool.query("SELECT object_key,sha256 FROM evidence");
  for (const row of assets.rows) await readObject(row.object_key, row.sha256);
  console.log("Verified revision", state.revision, "and", assets.rows.length, "objects");
} finally {
  await pool.end();
}

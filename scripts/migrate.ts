import { pool, migrate, transaction, log } from "../server/db";
import { credentials, hash } from "../server/auth";
try {
  await transaction(async (db) => {
    await migrate(db);
    const password = process.env["DB_PASSWORD"];
    if (password) {
      if (!/^[a-f0-9]{64}$/.test(password)) throw Error("Use ops/setup.mjs for DB_PASSWORD");
      if (!(await db.query("SELECT 1 FROM pg_roles WHERE rolname='research'")).rows.length)
        await db.query("CREATE ROLE research LOGIN");
      await db.query("ALTER ROLE research PASSWORD '" + password + "'");
      await db.query(
        "GRANT SELECT,INSERT ON accounts,audit,evidence,history,research_jobs,sessions TO research",
      );
      await db.query("GRANT UPDATE ON workspace,research_jobs TO research");
      await db.query("GRANT SELECT ON workspace TO research");
      await db.query("GRANT DELETE ON sessions TO research");
      await db.query("GRANT USAGE ON SEQUENCE audit_id_seq TO research");
    }
    if (!(await db.query("SELECT id FROM accounts LIMIT 1")).rows.length) {
      const user = credentials.parse({
        username: process.env["ADMIN_USER"] ?? "admin",
        password: process.env["ADMIN_PASSWORD"],
      });
      const result = await db.query(
        "INSERT INTO accounts(username,password_hash,role) VALUES($1,$2,'admin') RETURNING id",
        [user.username, await hash(user.password)],
      );
      await log(db, result.rows[0].id, "bootstrap", {});
    }
  });
} finally {
  await pool.end();
}

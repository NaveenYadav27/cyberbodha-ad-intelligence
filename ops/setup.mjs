import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
const env = ["PG_PASSWORD", "DB_PASSWORD", "S3_PASSWORD", "ADMIN_PASSWORD"]
  .map((k) => k + "=" + randomBytes(32).toString("hex"))
  .join("\n");
writeFileSync(".env.stack", env + "\n", { flag: "wx", mode: 0o600 });
console.log("Created .env.stack. Keep it private and store an encrypted recovery copy.");

import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { z } from "zod";
export const role = z.enum(["admin", "analyst", "viewer"]);
export type Role = z.infer<typeof role>;
export const credentials = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._@-]{1,100}$/),
  password: z.string().min(14).max(256),
});
export function permits(r: Role, operation: "read" | "write" | "manage") {
  return (
    r === "admin" ||
    (r === "analyst" && operation !== "manage") ||
    (r === "viewer" && operation === "read")
  );
}
export const digest = (text: string | Buffer) => createHash("sha256").update(text).digest("hex");
export async function hash(password: string, salt = randomBytes(16).toString("hex")) {
  const key = await new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 }, (e, v) =>
      e ? reject(e) : resolve(v),
    ),
  );
  return salt + ":" + key.toString("hex");
}
export async function verify(password: string, stored?: string) {
  const calculated = await hash(password, stored?.split(":")[0]);
  return (
    !!stored &&
    stored.length === calculated.length &&
    timingSafeEqual(Buffer.from(calculated), Buffer.from(stored))
  );
}

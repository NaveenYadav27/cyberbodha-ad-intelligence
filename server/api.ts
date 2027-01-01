import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { setCookie, getCookie, deleteCookie } from "hono/cookie";
import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { credentials, digest, hash, verify, permits, role, type Role } from "./auth";
import { pool, transaction, log, snapshot, commit, Conflict } from "./db";
import { retry } from "./jobs";
import { readObject, upload } from "./storage";
import { provider } from "../src/lib/agent-gateway.server";
import { initialAgent } from "../src/lib/agent-schema";
import { stateSchema } from "../src/lib/research-store";
import { isDeepStrictEqual } from "node:util";
type User = { id: string; role: Role; username: string };
const origin = process.env["APP_ORIGIN"] ?? "http://localhost:3000";
export const api = new Hono<{ Variables: { user: User } }>();
api.onError((err, c) =>
  c.json(
    {
      error:
        err instanceof Conflict
          ? "Refresh before saving"
          : err instanceof z.ZodError
            ? "Invalid input"
            : "Operation failed",
    },
    err instanceof Conflict ? 409 : err instanceof z.ZodError ? 400 : 500,
  ),
);
api.use("*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  c.header("X-Content-Type-Options", "nosniff");
  if (
    c.req.method !== "GET" &&
    (c.req.header("origin") !== origin || c.req.header("x-research") !== "1")
  )
    return c.json({ error: "Origin rejected" }, 403);
  return next();
});
api.get("/health", async (c) => {
  await pool.query("SELECT revision FROM workspace");
  return c.json({ ok: true });
});
api.use("*", bodyLimit({ maxSize: 21 * 1024 * 1024 }));
let busy = 0;
const attempts = new Map<string, number[]>();
api.post("/login", bodyLimit({ maxSize: 4096 }), async (c) => {
  const { username, password } = credentials.parse(await c.req.json());
  const now = Date.now(),
    recent = (attempts.get(username) ?? []).filter((t) => t > now - 60000);
  if (recent.length >= 6 || busy >= 2) return c.json({ error: "Wait before retrying" }, 429);
  if (attempts.size >= 1000) attempts.delete(attempts.keys().next().value!);
  attempts.set(username, [...recent, now]);
  busy++;
  try {
    const account = (
      await pool.query("SELECT * FROM accounts WHERE username=$1 AND enabled", [username])
    ).rows[0];
    if (!(await verify(password, account?.password_hash)))
      return c.json({ error: "Invalid credentials" }, 401);
    const token = randomBytes(32).toString("hex");
    await transaction(async (db) => {
      await db.query("DELETE FROM sessions WHERE expires<=now()");
      await db.query("INSERT INTO sessions VALUES($1,$2,now()+interval '8 hours')", [
        digest(token),
        account.id,
      ]);
      await log(db, account.id, "login", {});
    });
    setCookie(c, "cb_session", token, {
      path: "/",
      httpOnly: true,
      sameSite: "Strict",
      secure: origin.startsWith("https:"),
      maxAge: 28800,
    });
    return c.json({ ok: true });
  } finally {
    busy--;
  }
});
api.use("*", async (c, next) => {
  const token = getCookie(c, "cb_session");
  const account =
    token &&
    (
      await pool.query(
        "SELECT a.id,a.username,a.role FROM accounts a JOIN sessions s ON s.account=a.id WHERE s.token_hash=$1 AND s.expires>now() AND a.enabled",
        [digest(token)],
      )
    ).rows[0];
  if (!account) return c.json({ error: "Sign in required" }, 401);
  c.set("user", account);
  if (c.req.method !== "GET" && !c.req.path.endsWith("/logout") && !permits(account.role, "write"))
    return c.json({ error: "Read only" }, 403);
  return next();
});
api.post("/logout", async (c) => {
  await pool.query("DELETE FROM sessions WHERE token_hash=$1", [
    digest(getCookie(c, "cb_session")!),
  ]);
  deleteCookie(c, "cb_session", { path: "/" });
  return c.json({ ok: true });
});
api.get("/state", async (c) => {
  const state = await snapshot(pool);
  const assets = (
    await pool.query(
      'SELECT id,record_id AS "recordId",filename AS name,mime,actor,captured_at,observed_at,source_url,sha256 FROM evidence ORDER BY captured_at DESC',
    )
  ).rows;
  return c.json({
    ...state,
    user: c.get("user"),
    assets: assets.map((a) => ({
      ...a,
      url: "/api/assets/" + a.id,
      kind: a.mime.startsWith("video") ? "video" : "image",
    })),
  });
});
api.put("/state", async (c) => {
  const { body, revision } = z
    .object({ body: z.unknown(), revision: z.number().int().nonnegative() })
    .parse(await c.req.json());
  const actor = c.get("user");
  const result = await transaction(async (db) => {
    const before = await snapshot(db, true);
    const next = stateSchema.parse(body);
    const prev = before.body.agent ?? initialAgent(),
      agent = next.agent ?? initialAgent();
    if (
      !permits(actor.role, "manage") &&
      (!isDeepStrictEqual(next.settings, before.body.settings) || prev.daily !== agent.daily)
    )
      return null;
    if (
      !isDeepStrictEqual(prev.entries, agent.entries) ||
      !isDeepStrictEqual(prev.reports, agent.reports) ||
      !isDeepStrictEqual(prev.reviews, agent.reviews) ||
      !isDeepStrictEqual(
        prev.pages.filter((p) => p.origin),
        agent.pages.filter((p) => p.origin),
      )
    )
      throw new Conflict();
    return commit(db, revision, body, actor.id, "edit");
  });
  return result ? c.json(result) : c.json({ error: "Admin required" }, 403);
});
api.post("/import", async (c) => {
  const actor = c.get("user");
  if (!permits(actor.role, "manage")) return c.json({ error: "Admin required" }, 403);
  const body = await c.req.json();
  return c.json(await transaction(async (db) => commit(db, 0, body, actor.id, "legacy import")));
});
api.post("/accounts", async (c) => {
  const actor = c.get("user");
  if (!permits(actor.role, "manage")) return c.json({ error: "Admin required" }, 403);
  const input = credentials.extend({ role }).parse(await c.req.json());
  await transaction(async (db) => {
    await db.query("INSERT INTO accounts(username,password_hash,role) VALUES($1,$2,$3)", [
      input.username,
      await hash(input.password),
      input.role,
    ]);
    await log(db, actor.id, "create account", { username: input.username, role: input.role });
  });
  return c.json({ ok: true });
});
api.post("/assets", async (c) => {
  const form = await c.req.formData(),
    file = form.get("file");
  if (!(file instanceof File)) return c.json({ error: "File required" }, 400);
  const record = z.string().min(1).max(200).parse(form.get("record"));
  const source = z
    .union([z.literal(""), z.url({ protocol: /^https?$/ })])
    .parse(form.get("source") ?? "");
  const observed = z.iso.datetime().nullable().parse(form.get("observed"));
  const id = await upload(c.get("user").id, record, file, source, observed);
  return id ? c.json({ id }) : c.json({ error: "Invalid file" }, 400);
});
api.get("/assets/:id", async (c) => {
  const asset = (
    await pool.query("SELECT * FROM evidence WHERE id=$1", [z.uuid().parse(c.req.param("id"))])
  ).rows[0];
  if (!asset) return c.notFound();
  const bytes = await readObject(asset.object_key, asset.sha256);
  c.header("Content-Type", asset.mime);
  c.header("Content-Security-Policy", "default-src 'none'; sandbox");
  return c.body(new Uint8Array(bytes));
});
api.post("/jobs", async (c) => {
  const id = randomUUID(),
    actor = c.get("user").id;
  await transaction(async (db) => {
    await db.query("INSERT INTO research_jobs(id,slot,actor) VALUES($1,$2,$3)", [id, id, actor]);
    await log(db, actor, "enqueue", { id });
  });
  return c.json({ id }, 202);
});
api.get("/jobs", async (c) =>
  c.json(
    (
      await pool.query(
        "SELECT id,state,created_at,completed_at,revision FROM research_jobs ORDER BY created_at DESC LIMIT 20",
      )
    ).rows,
  ),
);
api.get("/audit", async (c) => {
  if (!permits(c.get("user").role, "manage")) return c.json({ error: "Admin required" }, 403);
  return c.json(
    (
      await pool.query(
        "SELECT actor,action,recorded_at,detail FROM audit ORDER BY id DESC LIMIT 200",
      )
    ).rows,
  );
});
api.get("/jobs/:id", async (c) =>
  c.json(
    (
      await pool.query("SELECT state,revision FROM research_jobs WHERE id=$1", [
        z.uuid().parse(c.req.param("id")),
      ])
    ).rows[0] ?? {},
  ),
);
api.post("/retry/:id", async (c) => {
  if (!permits(c.get("user").role, "manage")) return c.json({ error: "Admin required" }, 403);
  return c.json({
    ok: await transaction((db) => retry(db, z.uuid().parse(c.req.param("id")), c.get("user").id)),
  });
});
api.post("/ai", async (c) => {
  const { key, context } = z
    .object({ key: z.string().max(9000), context: z.string().max(2000) })
    .parse(await c.req.json());
  const current = await snapshot(pool);
  const { rank } = await import("../src/lib/agent");
  if (!rank(current.body).some((r) => r.key === key && r.context === context)) throw new Conflict();
  const choice = await provider().select(context);
  const agent = current.body.agent ?? initialAgent();
  agent.reviews.push({ key, context, at: new Date().toISOString(), choice });
  return c.json(
    await transaction((db) =>
      commit(db, current.revision, { ...current.body, agent }, c.get("user").id, "AI selection"),
    ),
  );
});

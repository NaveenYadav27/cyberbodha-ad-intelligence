// @vitest-environment node
import { it, expect, describe, beforeAll, afterAll, vi } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { parse } from "yaml";
import { migrate, commit, Conflict, pool, snapshot, type DB } from "../../server/db";
import { finish, retry, schedule } from "../../server/jobs";
import { investigate } from "../../server/research";
import { media } from "../../server/storage";
import { publicAddress, destination } from "../../server/outbound";
import { hash, verify, permits, digest } from "../../server/auth";
import { api } from "../../server/api";
import { initialAgent } from "@/lib/agent-schema";
import { ollama } from "@/lib/agent-gateway.server";

const pg = new PGlite();
const db = pg as unknown as DB;
beforeAll(async () => {
  await pg.waitReady;
  await migrate(db);
  await migrate(db);
}, 90000);
afterAll(async () => {
  vi.restoreAllMocks();
  await pg.close();
});
describe("Independent persistence and recovery", () => {
  it("replays migrations and seeds once", async () => {
    expect((await pg.query("SELECT * FROM schema_versions")).rows).toHaveLength(2);
    expect((await pg.query("SELECT * FROM history")).rows).toHaveLength(1);
  });
  it("keeps provenance, actor and previous revisions after writes and rejects conflicts", async () => {
    const start = await snapshot(db);
    const original = start.body.competitors[0]!.sourceUrl;
    start.body.competitors[0]!.sourceUrl = "https://example.org";
    const saved = await commit(db, start.revision, start.body, "analyst-1", "edit");
    expect(saved.body.origins?.[0]?.source).toBe(original);
    await expect(commit(db, start.revision, start.body, "other", "edit")).rejects.toBeInstanceOf(
      Conflict,
    );
    expect((await pg.query("SELECT actor FROM history WHERE revision=1")).rows[0]).toEqual({
      actor: "analyst-1",
    });
    await expect(pg.query("DELETE FROM history")).rejects.toThrow(/append-only/);
    await expect(pg.query("UPDATE audit SET actor=actor")).rejects.toThrow(/append-only/);
  });
  it("recovers a queued job and commits exactly once after duplicate delivery", async () => {
    const previous = await snapshot(db);
    previous.body.agent = { ...initialAgent(), daily: true };
    const current = await commit(db, previous.revision, previous.body, "admin", "enable");
    await schedule(db, "2027-01-02");
    await schedule(db, "2027-01-02");
    const jobs = await pg.query<{ id: string }>("SELECT id FROM research_jobs");
    expect(jobs.rows).toHaveLength(1);
    const id = jobs.rows[0]!.id;
    await pg.query("UPDATE research_jobs SET state='failed'");
    expect(await retry(db, id, "admin")).toBe(true);
    expect(await retry(db, id, "admin")).toBe(false);
    const result = await investigate(current.body);
    await expect(finish(db, id, previous.revision, result)).rejects.toBeInstanceOf(Conflict);
    expect(await finish(db, id, current.revision, result)).toBe(true);
    expect(await finish(db, id, current.revision, result)).toBe(false);
    expect((await snapshot(db)).body.agent?.reports).toHaveLength(1);
    expect((await pg.query("SELECT state FROM research_jobs")).rows[0]).toEqual({ state: "done" });
  });
  it("restores a PostgreSQL data directory including research and audit history", async () => {
    const backup = await pg.dumpDataDir("gzip");
    const restored = await PGlite.create({ loadDataDir: backup });
    try {
      expect(await snapshot(restored as unknown as DB)).toEqual(await snapshot(db));
      expect((await restored.query("SELECT * FROM audit ORDER BY id")).rows).toEqual(
        (await pg.query("SELECT * FROM audit ORDER BY id")).rows,
      );
    } finally {
      await restored.close();
    }
  }, 60000);
  it("rejects altered migration digests", async () => {
    await pg.query("UPDATE schema_versions SET digest='invalid'");
    await expect(migrate(db)).rejects.toThrow("checksum");
  });
});
describe("Independent permissions", () => {
  it("enforces HTTP login, read-only and admin-only paths using PostgreSQL sessions", async () => {
    const query = pg.query.bind(pg);
    Object.assign(pool, { query, connect: async () => ({ query, release: () => {} }) });
    const headers = {
      "x-research": "1",
      origin: "http://localhost:3000",
      "content-type": "application/json",
    };
    expect((await api.request("/state")).status).toBe(401);
    expect((await api.request("/jobs", { method: "POST" })).status).toBe(403);
    const password = "test-fixture-only-not-a-credential";
    const encoded = await hash(password);
    expect(await verify(password + "x", encoded)).toBe(false);
    for (const role of ["viewer", "analyst", "admin"] as const) {
      await pg.query("INSERT INTO accounts(username,password_hash,role) VALUES($1,$2,$3)", [
        role,
        encoded,
        role,
      ]);
      const res = await api.request("/login", {
        method: "POST",
        headers,
        body: JSON.stringify({ username: role, password }),
      });
      expect(res.status).toBe(200);
      expect(res.headers.get("set-cookie")).toMatch(/HttpOnly/i);
      const cookie = res.headers.get("set-cookie")!.split(";")[0]!;
      const session = { ...headers, cookie };
      const view = await api.request("/state", { headers: session });
      expect(view.status).toBe(200);
      const state = await view.json();
      expect(state.user.role).toBe(role);
      const write = await api.request("/jobs", { method: "POST", headers: session });
      expect(write.status).toBe(role === "viewer" ? 403 : 202);
      state.body.settings.role = "Owner";
      const settings = await api.request("/state", {
        method: "PUT",
        headers: session,
        body: JSON.stringify(state),
      });
      expect(settings.status).toBe(role === "admin" ? 200 : 403);
      expect(permits(role, "manage")).toBe(role === "admin");
      expect((await api.request("/logout", { method: "POST", headers: session })).status).toBe(200);
      expect((await api.request("/state", { headers: session })).status).toBe(401);
    }
  }, 60000);
  it("rejects unsupported or mismatched media signatures", () => {
    expect(media(Buffer.from("<svg/>"))).toBeUndefined();
    expect(media(Buffer.from("89504e470d0a1a0a", "hex"))).toBe("image/png");
    expect(digest("a")).not.toBe(digest("b"));
  });
  it("restricts the model to experiment choices", async () => {
    const provider = ollama("model", "http://ollama:11434", async () =>
      Response.json({
        message: {
          content: JSON.stringify({
            angle: "proof",
            test: "callback",
            audience: "beginners",
            revenue: 9,
          }),
        },
      }),
    );
    await expect(provider.select("test")).rejects.toThrow();
  });
});
describe("network policy and stack", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "169.254.169.254",
    "172.16.0.1",
    "192.168.0.1",
    "0.0.0.0",
    "100.64.1.2",
    "::1",
    "::ffff:127.0.0.1",
    "fe80::1",
    "fc00::1",
    "2001:db8::1",
  ])("denies restricted address %s", (ip) => expect(publicAddress(ip)).toBe(false));
  it("rejects mixed DNS answers and unlisted destinations before connection", async () => {
    const url = "https://course.example/path",
      allowed = new Set([url]);
    const records = [{ address: "8.8.8.8", family: 4 }];
    await expect(
      destination(url, allowed, async () => [...records, { address: "127.0.0.1", family: 4 }]),
    ).rejects.toThrow();
    await expect(destination(url + "/other", allowed, async () => records)).rejects.toThrow();
    expect((await destination(url, allowed, async () => records)).record).toEqual(records[0]);
  });
  it("keeps data services off host ports and points browser and worker at one database", () => {
    const stack = parse(readFileSync("compose.yaml", "utf8"), { merge: true });
    const s = stack.services;
    for (const key of ["objects", "ollama", "redis", "db"]) expect(s[key].ports).toBeUndefined();
    expect(s.web.environment.DATABASE_URL).toBe(s.worker.environment.DATABASE_URL);
    expect(s.web.environment.DATABASE_URL).not.toBe(s.migrate.environment.DATABASE_URL);
    expect(s.worker.depends_on.redis.condition).toBe("service_healthy");
  });
});

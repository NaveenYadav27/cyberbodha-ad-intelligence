import { describe, it, expect, vi } from "vitest";
import {
  browserStore,
  calculateLeads,
  captureOrigins,
  createSeedState,
} from "@/lib/research-store";
import { migrationPreview, importResearch } from "@/lib/research-migration";

describe("local integrity", () => {
  it("protects unreadable and future data", () => {
    const db = browserStore();
    for (const raw of ["{", "", JSON.stringify({ ...createSeedState(), future: 1 })]) {
      localStorage.setItem("cyberbodha-research-v1", raw);
      expect(db.load().error).toBeTruthy();
      expect(db.save(createSeedState())).toBeTruthy();
      expect(localStorage.getItem("cyberbodha-research-v1")).toBe(raw);
    }
    localStorage.clear();
  });
  it("round trips legacy data and rejects stale writes", () => {
    const a = browserStore(),
      b = browserStore();
    const { data } = a.load();
    b.load();
    expect(a.save(data)).toBe("");
    expect(b.save(createSeedState())).toBeTruthy();
    expect(b.load().data).toEqual(data);
    localStorage.clear();
  });
  it("retains original attribution across edits", () => {
    const data = createSeedState();
    const changed = structuredClone(data);
    changed.competitors[0]!.sourceUrl = "https://example.com/";
    const first = captureOrigins(data, changed);
    expect(first.origins?.[0]!.source).toBe(data.competitors[0]!.sourceUrl);
    expect(captureOrigins(first, changed).origins).toEqual(first.origins);
  });
  it("rejects fractional impressions", () => {
    expect(calculateLeads({ ...createSeedState().scenarios[0]!, impressions: 1.1 })).toBeNull();
  });
});
describe("migration and authorization contract", () => {
  const team = "12345678-1234-4123-8123-123456789012",
    user = "12345678-1234-4123-8123-123456789013",
    operation = "12345678-1234-4123-8123-123456789014";
  const api = () => ({
    user: async () => user,
    membership: async () => ({ team, user, role: "admin" }),
    commit: vi.fn(async () => ({ team, operation, revision: 1 })),
  });
  it("excludes samples, browser roles and private settings", () => {
    const preview = migrationPreview(createSeedState());
    expect(preview.records.competitors.map((c) => c.id)).toEqual(["secueyes"]);
    expect(preview.records.ads).toEqual([]);
    expect(preview.records.scenarios).toEqual([]);
    expect(preview).not.toHaveProperty("settings");
  });
  it("blocks orphans and duplicates", () => {
    const data = createSeedState();
    data.notes.push({ id: "n", competitorId: "missing", text: "" });
    expect(() => migrationPreview(data)).toThrow(/Missing competitor/);
    data.notes = [];
    data.ads.push(data.ads[0]!);
    expect(() => migrationPreview(data)).toThrow(/duplicate/);
  });
  it.each(["viewer", "analyst", "unknown", "anonymous", "other team", "other user"])(
    "denies %s despite local Admin",
    async (role) => {
      const gateway = api();
      if (role === "anonymous") gateway.user = async () => "";
      gateway.membership = async () => ({
        role: role.startsWith("other") ? "admin" : role,
        team: role === "other team" ? operation : team,
        user: role === "other user" ? operation : user,
      });
      await expect(importResearch(gateway, team, operation, createSeedState())).rejects.toThrow();
      expect(gateway.commit).not.toHaveBeenCalled();
    },
  );
  it("requires a matching receipt and preserves input on retry", async () => {
    const gateway = api(),
      data = createSeedState(),
      before = JSON.stringify(data);
    gateway.commit.mockResolvedValueOnce({ team, operation: user, revision: 1 });
    await expect(importResearch(gateway, team, operation, data)).rejects.toThrow(/Unconfirmed/);
    await expect(importResearch(gateway, team, operation, data)).resolves.toMatchObject({
      revision: 1,
    });
    expect(gateway.commit.mock.calls[0]).toEqual(gateway.commit.mock.calls[1]);
    expect(JSON.stringify(data)).toBe(before);
  });
});

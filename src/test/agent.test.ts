import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
const feed = readFileSync("public/india-agent.json", "utf8");
import { rank, run, model, extract, due } from "@/lib/agent";
import { feedSchema, initialAgent, weightsSchema, agentSchema, defaults } from "@/lib/agent-schema";
import { createSeedState, stateSchema } from "@/lib/research-store";
import { prepare } from "@/lib/campaigns";
import { readFeed } from "@/lib/agent-feed";
import { inspectHTML, reviewPage } from "@/lib/agent-page.server";
import { ollama } from "@/lib/agent-gateway.server";

const rows = feedSchema.parse(JSON.parse(feed));
const one = rows[0]!;
const at = "2027-01-01T12:00:00.000Z";
const source = createSeedState();
const data = { ...source, agent: run(source, rows, at) };
const inputs = { price: 10000, margin: 60, visitors: 1000, conversion: 2, cac: 2500 };
describe("Opportunity evidence", () => {
  it("discovers additional records without manual entries and separates advertiser claims", () => {
    expect(rank(source)).toEqual([]);
    const results = rank(data);
    expect(results).toHaveLength(2);
    const ceh = results.find((r) => r.course === "CEH")!;
    expect(ceh.variants).toBe(2);
    expect(ceh.rows.some((r) => r.claim?.includes("98%"))).toBe(true);
    expect(ceh.scenarios).toEqual([]);
    expect(ceh.pages[0]?.signals.duration).toBe("40-hour");
    expect(ceh.parts.find((p) => p.name === "page")?.points).toBeNull();
    expect(ceh.parts.find((p) => p.name === "persistence")?.points).toBeNull();
    expect(ceh.recommendation.metric).toBeTruthy();
    expect(ceh.parts.every((p) => p.reason && p.evidence && p.confidence)).toBe(true);
  });
  it("consolidates Phase 2 without double counting matching source observations", () => {
    const merged = prepare(data, [one.ad]).next;
    expect(rank(merged).find((r) => r.course === "CEH")?.variants).toBe(2);
    expect(rank(prepare(source, [one.ad]).next)[0]?.rows[0]?.origin).toBe("User evidence");
  });
  it("tracks repeated observations across dates without counting refreshes", () => {
    const old = { ...one, ad: { ...one.ad, observedAt: "2026-12-27" } };
    const result = rank({ ...data, agent: run(data, [old, one], at) }).find(
      (r) => r.course === "CEH",
    )!;
    expect(result.repeats).toBe(1);
    expect(result.parts[0]?.points).toBe(7);
    expect(result.variants).toBe(2);
  });
  it("uses a configurable 100 point scale and keeps nulls", () => {
    expect(() => weightsSchema.parse({ ...defaults, offer: 90 })).toThrow();
    const weights = { persistence: 0, testing: 100, offer: 0, page: 0, funnel: 0, economics: 0 };
    const list = rank({ ...data, agent: { ...data.agent, weights } });
    expect(list.map((r) => r.score)).toEqual([50, 0]);
  });
  it("gives no credit for missing evidence and no commercial credit for longevity", () => {
    const minimal = { ...one, ad: { ...one.ad, cta: "", copy: "" } };
    const result = rank({ ...source, agent: run(source, [minimal], at) })[0]!;
    expect(result.score).toBe(0);
    expect(result.parts.every((p) => p.points === null)).toBe(true);
  });
  it("uses only explicit saved assumptions for the economics component", () => {
    const key = rank(data)[0]!.key;
    const result = rank({
      ...data,
      agent: { ...data.agent, models: [{ key, name: "Test", savedAt: at, inputs }] },
    })[0]!;
    expect(result.parts.at(-1)?.points).toBe(12);
    expect(result.scenarios[0]?.estimatedINR.revenue).toBe(200000);
  });
  it("does not credit a mismatched landing page", () => {
    expect(() =>
      run(source, [{ ...one, page: { ...one.page, relation: "Ad destination" } }], at),
    ).toThrow();
  });
  it("recognises a sourced destination and recommendations remain hypotheses", () => {
    const page = {
      relation: "Ad destination",
      url: "https://course.example/",
      text: "₹22,000 8 weeks Accredited Book demo Contact form",
    };
    const r = rank({
      ...source,
      agent: run(source, [{ ...one, ad: { ...one.ad, landingPage: page.url }, page }], at),
    })[0]!;
    expect(r.parts.find((p) => p.name === "page")?.points).toBe(15);
    expect(r.parts.find((p) => p.name === "funnel")?.points).toBe(15);
    expect(r.recommendation.basis).toMatch(/hypothesis/);
  });
});
describe("Economics", () => {
  it("models revenue, break-even CAC and contribution after acquisition", () => {
    expect(model(inputs)).toEqual({
      customers: 20,
      revenue: 200000,
      breakEvenCAC: 6000,
      contribution: 70000,
      contributionPercent: 35,
    });
    expect(model({ ...inputs, conversion: 0 }).contributionPercent).toBeNull();
    expect(model({ ...inputs, cac: 7000 }).contribution).toBe(-20000);
  });
  it.each([
    { price: 0 },
    { visitors: 1.5 },
    { conversion: 101 },
    { margin: -1 },
    { cac: Infinity },
    { cac: -1 },
  ])("rejects invalid assumptions %j", (patch) =>
    expect(() => model({ ...inputs, ...patch })).toThrow(),
  );
});
describe("Source and schedule integrity", () => {
  it("covers both sources for every keyword and records UTC evidence", () => {
    expect(data.agent.tasks).toHaveLength(initialAgent().keywords.length * 2);
    expect(
      data.agent.tasks.find((t) => t.keyword === "CEH" && t.source === "Google"),
    ).toMatchObject({ checkedAt: at, status: "Investigating", priority: "High" });
    expect(
      data.agent.tasks.filter((t) => t.source === "Meta").every((t) => !t.evidence.length),
    ).toBe(true);
    expect(stateSchema.parse(data).agent).toEqual(data.agent);
  });
  it("replaces the same UTC date, preserves review state and caps history at seven", () => {
    const agent = structuredClone(data.agent);
    agent.daily = true;
    agent.tasks[0]!.status = "Reviewed";
    expect(due(agent, at)).toBe(false);
    expect(due(agent, "2027-01-02T00:00:00Z")).toBe(true);
    let next = run({ ...data, agent }, rows, at);
    expect(next.tasks[0]?.status).toBe("Reviewed");
    expect(JSON.parse(next.reports[0]!.json).added).toBe(0);
    for (let day = 2; day < 10; day++)
      next = run({ ...data, agent: next }, rows, "2027-01-0" + day + "T12:00:00Z");
    expect(agentSchema.parse(next).reports).toHaveLength(7);
  });
  it("rejects identity conflicts and future source timestamps", () => {
    expect(() => run(data, [{ ...one, ad: { ...one.ad, advertiser: "Other" } }], at)).toThrow();
    expect(() => run(data, [{ ...one, recordedAt: "2999-01-01T00:00:00Z" }], at)).toThrow();
  });
  it("reads JSON only without credentials or redirects", async () => {
    const request = vi.fn(async () => Response.json(rows));
    await expect(readFeed("https://feed.example", request)).resolves.toEqual(rows);
    expect(request).toHaveBeenCalledWith(
      "https://feed.example",
      expect.objectContaining({ credentials: "omit", redirect: "error" }),
    );
    await expect(readFeed("http://feed.example", request)).rejects.toThrow();
    await expect(
      readFeed("https://feed.example", async () => new Response("blocked")),
    ).rejects.toThrow();
  });
  it("extracts visible offers and routes from nonexecuting HTML, ignoring script and hidden text", async () => {
    const html =
      '<script>₹100</script><p hidden>₹1</p>₹30,000 4 weeks Free demo 25% off Testimonials <a href="tel:+911234567890">Call</a><a href="https://wa.me/123">Chat</a><form></form><a href="/checkout">Buy now</a>';
    const url = "https://course.example/";
    const text = inspectHTML(html, url);
    expect(extract(text)).toMatchObject({
      price: "₹30,000",
      duration: "4 weeks",
      discount: "25% off",
      offer: "Free demo",
      trust: "Testimonials",
      cta: "Buy now",
      whatsapp: "https://wa.me/123",
      form: "form present",
      direct: "https://course.example/checkout",
    });
    expect(text).toContain("tel:+911234567890");
    const request = vi.fn(
      async () => new Response(html, { headers: { "content-type": "text/html" } }),
    );
    await expect(reviewPage(url, new Set(), request)).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
    await expect(reviewPage(url, new Set([url]), request)).resolves.toBe(text);
  });
  it("constrains gateway responses and ignores unsupported performance fields", async () => {
    const result = { angle: "proof", test: "callback", audience: "practitioners" };
    const mock = (value: unknown) => async () =>
      Response.json({ message: { content: JSON.stringify(value) } });
    await expect(
      ollama("fixture", "http://localhost:11434", mock(result)).select("{}"),
    ).resolves.toEqual(result);
    await expect(
      ollama("fixture", "http://localhost:11434", mock({ ...result, revenue: 100 })).select("{}"),
    ).rejects.toThrow();
    await expect(
      ollama(
        "fixture",
        "http://localhost:11434",
        async () => new Response("", { status: 403 }),
      ).select("{}"),
    ).rejects.toThrow();
  });
});

it("does not treat an unknown CTA or generic form as a confirmed enquiry route", () => {
  const url = "https://test.example/";
  const agent = run(
    source,
    [
      {
        ...one,
        ad: { ...one.ad, landingPage: url, cta: "Unknown" },
        page: { url, relation: "Ad destination", text: "form present" },
      },
    ],
    at,
  );
  const result = rank({ ...source, agent })[0]!;
  expect(result.parts.find((p) => p.name === "funnel")?.points).toBeNull();
  expect(result.recommendation.strategy).toBe("Unknown");
});
it("records discovery separately from the latest check", () => {
  const task = data.agent.tasks.find((t) => t.source === "Google" && t.keyword === "CEH");
  expect(task?.discoveredAt).toBe(one.recordedAt);
  expect(task?.checkedAt).toBe(at);
});
it("supports a provider-supplied Meta record and reopens reviewed work after a new variation", () => {
  const meta = {
    ad: {
      ...one.ad,
      source: "Meta",
      libraryId: "1234",
      url: "https://www.facebook.com/ads/library/?id=1234",
    },
    recordedAt: at,
  };
  const first = run(source, [meta], at);
  const task = first.tasks.find((t) => t.keyword === "CEH" && t.source === "Meta")!;
  task.status = "Reviewed";
  expect(
    run({ ...source, agent: first }, [meta], at).tasks.find((t) => t.id === task.id)?.status,
  ).toBe("Reviewed");
  const next = run(
    { ...source, agent: first },
    [{ ...meta, ad: { ...meta.ad, copy: "Different" } }],
    at,
  );
  expect(next.tasks.find((t) => t.id === task.id)?.status).toBe("Investigating");
});

import disclosures from "@/lib/india-observations.json";
import { it, expect, describe } from "vitest";
import { blankCapture, identity, searchLinks } from "@/lib/campaign-source";
import { parseBulk, prepare, campaigns, funnel } from "@/lib/campaigns";
import { browserStore, createSeedState, emptyScenario } from "@/lib/research-store";
import { migrationPreview } from "@/lib/research-migration";

const row = {
  ...blankCapture(),
  advertiser: "Test institute",
  observedAt: "2024-02-01",
  libraryId: "12345",
  url: "https://www.facebook.com/ads/library/?id=12345",
  campaign: "Course launch",
  creative: "Test banner",
  cta: "Apply",
};
const google = {
  ...row,
  source: "Google",
  url: "https://adstransparency.google.com/advertiser/AR123/creative/CR456",
  libraryId: "CR456",
};
describe("public discovery", () => {
  it("encodes India, category and keyword without filter injection", () => {
    const links = searchLinks("VAPT", "Delhi &country=US", "test.example");
    const meta = new URL(links.meta),
      google = new URL(links.google);
    expect(meta.searchParams.getAll("country")).toEqual(["IN"]);
    expect(meta.searchParams.get("q")).toBe("VAPT Delhi &country=US");
    expect(google.searchParams.get("region")).toBe("IN");
    expect(google.searchParams.get("domain")).toBe("test.example");
    expect(searchLinks("", "", "https://test.example/").google).toBe(
      "https://adstransparency.google.com/?region=IN",
    );
  });
  it("extracts library IDs from both public sources", () => {
    expect(identity(row.url + "&ref=share")?.url).toBe(row.url);
    expect(identity(google.url)?.id).toBe(google.libraryId);
  });
  it.each([
    { url: row.url + "&id=111" },
    { libraryId: "321" },
    { url: "https://facebook.com.example/ads/library/?id=12345" },
    { country: "US" },
    { observedAt: "2024-02-30" },
    { observedAt: "2999-01-01" },
    { landingPage: "javascript:alert(1)" },
    { enquiry: "WhatsApp", enquiryUrl: "https://wa.me.example/test" },
    { spend: 1 },
    { advertiser: "" },
  ])("rejects invalid capture %j atomically", (patch) => {
    const data = createSeedState(),
      before = JSON.stringify(data);
    expect(() => prepare(data, [google, { ...row, ...patch }])).toThrow(/Row 2/);
    expect(JSON.stringify(data)).toBe(before);
  });
});
describe("bulk and evidence history", () => {
  it("handles quoted multiline CSV and JSON", () => {
    const csv =
      Object.keys(row).join(",") + "\r\n" + Object.values({ ...row, copy: '"A, B\nC"' }).join(",");
    expect(prepare(createSeedState(), parseBulk(csv)).accepted[0]?.copy).toBe("A, B\nC");
    expect(parseBulk(JSON.stringify([google]))).toEqual([google]);
  });
  it.each(["", "url,url\na,b", "[broken", "unexpected\n123", JSON.stringify(Array(501).fill({}))])(
    "rejects malformed or excessive batches",
    (raw) => expect(() => parseBulk(raw)).toThrow(),
  );
  it("deduplicates across imports and keeps out of order variations across reload and migration", () => {
    const older = { ...row, creative: "First", observedAt: "2024-01-01" };
    const { next, skipped } = prepare(createSeedState(), [
      row,
      older,
      { ...row, url: row.url + "&ref=share" },
    ]);
    expect(skipped).toBe(1);
    expect(prepare(next, [row]).skipped).toBe(1);
    expect(next.ads.at(-1)).toMatchObject({
      headline: row.creative,
      firstSeen: older.observedAt,
      lastSeen: row.observedAt,
      spend: "",
      status: "Unknown",
    });
    const store = browserStore();
    store.load();
    expect(store.save(next)).toBe("");
    expect(migrationPreview(store.load().data).records.ads[0]?.captures).toEqual([older, row]);
    localStorage.clear();
  });
  it("rejects an ID attributed to another advertiser", () => {
    expect(() => prepare(createSeedState(), [row, { ...row, advertiser: "Other" }])).toThrow(
      /conflicts/,
    );
  });
  it("maps only supplied funnel evidence", () => {
    expect(funnel(row)).toEqual(["Meta 12345", "Landing page unknown", "Enquiry unknown"]);
    for (const enquiry of ["Form", "WhatsApp"] as const) {
      const r = {
        ...row,
        landingPage: "https://test.example",
        enquiry,
        enquiryUrl: enquiry === "Form" ? "https://test.example/form" : "https://wa.me/123",
      };
      expect(funnel(prepare(createSeedState(), [r]).accepted[0]!)).toEqual([
        "Meta 12345",
        r.landingPage,
        enquiry + " " + r.enquiryUrl,
      ]);
    }
  });
  it("compares campaigns, filters observations and separates linked model outputs", () => {
    const { next } = prepare(createSeedState(), [
      row,
      { ...google, creative: "Variation" },
      {
        ...google,
        campaign: "Separate",
        libraryId: "CR789",
        url: google.url.replace("456", "789"),
      },
    ]);
    expect(campaigns(next)).toHaveLength(2);
    expect(campaigns(next, "VAPT")).toHaveLength(0);
    expect(campaigns(next, "cybersecurity", "variation")[0]?.observations).toHaveLength(1);
    const ad = next.ads.find((a) => a.url === row.url)!;
    expect(campaigns(next)[0]?.estimates).toEqual([]);
    next.scenarios.push({
      ...emptyScenario(ad.competitorId),
      campaignAdId: ad.id,
      methodology: "Fixture",
    });
    expect(campaigns(next)[0]?.estimates[0]?.estimatedLeads).toBeNull();
    Object.assign(next.scenarios.at(-1)!, {
      impressions: 10000,
      ctrLow: 1,
      ctrBase: 2,
      ctrHigh: 3,
      conversionLow: 1,
      conversionBase: 2,
      conversionHigh: 3,
    });
    const report = campaigns(next);
    expect(report[0]?.variations).toBe(2);
    expect(report[0]?.estimates[0]?.estimatedLeads).toEqual({ low: 1, base: 4, high: 9 });
    expect(report[1]?.estimates).toEqual([]);
    expect(report[0]?.observations.map((o) => o.publicReference)).toContain(row.url);
  });
});

it("preserves manual vault fields when observing a later variation", () => {
  const { next } = prepare(createSeedState(), [row]);
  Object.assign(next.ads.at(-1)!, {
    status: "Inactive",
    evidence: "Manual note",
    headline: "Manual headline",
  });
  const saved = prepare(next, [
    { ...row, creative: "Updated", observedAt: "2024-02-02" },
  ]).next.ads.at(-1)!;
  expect(saved).toMatchObject({
    status: "Inactive",
    evidence: "Manual note",
    headline: "Manual headline",
  });
  expect(saved.captures?.at(-1)?.creative).toBe("Updated");
});

it("imports the source-linked India observations once with no inferred outcomes", () => {
  const batch = prepare(createSeedState(), disclosures);
  expect(batch.accepted).toHaveLength(2);
  expect(prepare(batch.next, disclosures).skipped).toBe(2);
  expect(campaigns(batch.next).map((g) => g.estimates)).toEqual([[], []]);
  expect(
    batch.accepted.every((r) => r.country === "IN" && r.enquiry === "Unknown" && !r.landingPage),
  ).toBe(true);
});

import { parse } from "csv-parse/browser/esm/sync";
import { captureSchema, identity, indiaDate, type Capture } from "./campaign-source";
import {
  calculateLeads,
  emptyAd,
  emptyCompetitor,
  type ResearchState,
  type Ad,
} from "./research-store";

export function parseBulk(raw: string): unknown[] {
  if (new TextEncoder().encode(raw).length > 2000000) throw Error("Maximum 2 MB");
  const input = raw.trimStart();
  const rows: unknown = input.startsWith("[")
    ? JSON.parse(input)
    : parse(input, {
        bom: true,
        skip_empty_lines: true,
        trim: true,
        columns: (keys: string[]) => {
          if (
            keys.some((k) => !Object.hasOwn(captureSchema.shape, k)) ||
            new Set(keys).size !== keys.length
          )
            throw Error("Unknown or duplicate CSV column");
          return keys;
        },
      });
  if (!Array.isArray(rows) || !rows.length || rows.length > 500)
    throw Error("Expected 1–500 records");
  return rows;
}

const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
export function prepare(data: ResearchState, rows: unknown[]) {
  const next = { ...data, ads: [...data.ads], competitors: [...data.competitors] };
  let skipped = 0;
  const accepted: Capture[] = [];
  rows.forEach((raw, index) => {
    const label = "Row " + (index + 1) + ": ";
    const parsed = captureSchema.safeParse(raw);
    if (!parsed.success)
      throw Error(
        label + parsed.error.issues.map((i) => i.path.join(".") + " " + i.message).join(", "),
      );
    const r = parsed.data;
    if (r.observedAt > indiaDate()) throw Error(label + "Future observation");
    const ref = identity(r.url)!;
    r.url = ref.url;
    const matches = next.competitors.filter(
      (c) => !c.sample && normalize(c.name) === normalize(r.advertiser),
    );
    if (matches.length > 1) throw Error(label + "Ambiguous advertiser name");
    const owner = matches[0] ?? {
      ...emptyCompetitor(),
      name: r.advertiser,
      sourceUrl: r.url,
      courses: r.course,
    };
    if (!matches.length) next.competitors.push(owner);
    r.advertiser = owner.name;
    const found = next.ads.filter((a) => {
      const key = identity(a.captures?.[0]?.url ?? a.url);
      return key?.source === ref.source && key.id === ref.id;
    });
    const prior = found[0];
    if (
      found.length > 1 ||
      (prior &&
        (!prior.captures?.length ||
          prior.sample ||
          prior.competitorId !== owner.id ||
          prior.captures[0]?.url !== r.url))
    )
      throw Error(label + "Library ID conflicts with an existing ad. Review in Ad Library.");
    const history = prior?.captures ?? [];
    if (history.some((h) => JSON.stringify(h) === JSON.stringify(r))) {
      skipped++;
      return;
    }
    const captures = [...history, r].sort((a, b) => a.observedAt.localeCompare(b.observedAt));
    const latest = captures.at(-1)!;
    const last = history.at(-1);
    // Preserve manual overrides in the vault while keeping each observation intact.
    const project = (field: keyof Ad, oldValue: string | undefined, newValue: string) => {
      const current = prior?.[field];
      return typeof current === "string" && current !== oldValue ? current : newValue;
    };
    const ad: Ad = {
      ...(prior ?? emptyAd(owner.id)),
      captures,
      platform: r.source,
      url: r.url,
      firstSeen: captures[0]!.observedAt,
      lastSeen: latest.observedAt,
      status: prior?.status ?? "Unknown",
      format: prior?.format ?? "Unknown",
      headline: project("headline", last?.creative, latest.creative),
      primaryText: project("primaryText", last?.copy, latest.copy),
      cta: project("cta", last?.cta || "Unknown", latest.cta || "Unknown"),
      course: project("course", last?.course, latest.course),
      landingPage: project("landingPage", last?.landingPage, latest.landingPage),
      whatsapp: project(
        "whatsapp",
        last?.enquiry === "WhatsApp" ? last.enquiryUrl : "",
        latest.enquiry === "WhatsApp" ? latest.enquiryUrl : "",
      ),
      evidence: prior?.evidence ?? r.url,
      provenance: prior?.provenance ?? "User supplied",
    };
    if (prior) next.ads[next.ads.indexOf(prior)] = ad;
    else next.ads.push(ad);
    accepted.push(r);
  });
  return { next, accepted, skipped };
}

export function funnel(r: Capture) {
  return [
    r.source + " " + r.libraryId,
    r.landingPage || "Landing page unknown",
    r.enquiry === "Unknown" ? "Enquiry unknown" : r.enquiry + " " + r.enquiryUrl,
  ];
}
export function campaigns(data: ResearchState, course = "", query = "") {
  const groups = new Map<string, Capture[]>();
  for (const ad of data.ads) {
    if (ad.sample) continue;
    for (const row of ad.captures ?? []) {
      if (course && row.course.toLowerCase() !== course.toLowerCase()) continue;
      if (!normalize(Object.values(row).join(" ")).includes(normalize(query))) continue;
      const key = JSON.stringify([ad.competitorId, normalize(row.campaign)]);
      const list = groups.get(key) ?? [];
      list.push(row);
      groups.set(key, list);
    }
  }
  return Array.from(groups, ([key, rows]) => {
    rows.sort((a, b) => b.observedAt.localeCompare(a.observedAt));
    const latest = rows[0]!;
    const ads = data.ads.filter((a) => a.captures?.some((c) => rows.includes(c)));
    return {
      key,
      competitorId: ads[0]!.competitorId,
      advertiser: latest.advertiser,
      campaign: latest.campaign,
      first: rows.at(-1)!.observedAt,
      last: latest.observedAt,
      variations: new Set(rows.map((r) => JSON.stringify([r.creative, r.copy, r.cta]))).size,
      observations: rows.map((r) => ({
        publicReference: r.url,
        userCapture: r,
        journey: funnel(r),
      })),
      estimates: ads.flatMap((a) =>
        data.scenarios
          .filter((s) => s.campaignAdId === a.id && s.competitorId === a.competitorId && !s.sample)
          .map((s) => ({
            adId: a.id,
            libraryId: a.captures![0]!.libraryId,
            assumptions: s,
            estimatedLeads: calculateLeads(s),
          })),
      ),
    };
  });
}

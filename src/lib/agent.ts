import {
  type Agent,
  type Inputs,
  scenario,
  weightsSchema,
  initialAgent,
  feedSchema,
  type decision,
} from "./agent-schema";
import { type Capture, identity, indiaDate } from "./campaign-source";
import type { ResearchState } from "./research-store";
import type { z } from "zod";

export function model(inputs: Inputs) {
  const { price, margin, conversion, cac, visitors } = scenario.parse(inputs);
  const customers = (visitors * conversion) / 100;
  const breakEvenCAC = (price * margin) / 100;
  return {
    customers,
    breakEvenCAC,
    revenue: customers * price,
    contribution: customers * (breakEvenCAC - cac),
    contributionPercent: customers ? (100 * (breakEvenCAC - cac)) / price : null,
  };
}
export function extract(text: string) {
  const find = (pattern: RegExp) => text.match(pattern)?.[0] ?? null;
  return {
    price: find(/(?:₹|INR\s*|Rs\.?\s*)\s*[\d,]+(?:\.\d+)?/i),
    duration: find(/\b\d+(?:\.\d+)?[- ]*(?:hours?|weeks?|days?|months?|hrs?)\b/i),
    discount: find(/(?:up\s*to\s*)?\d+(?:\.\d+)?\s*%\s*(?:off|discount)/i),
    offer: find(
      /\b(?:free (?:demo|trial|workshop)|live (?:instructor-led )?training|guided labs|mentorship|exam prep|installments?|scholarships?)\b/i,
    ),
    trust: find(
      /\b(?:testimonials?|verified reviews?|accredited|certified program|CPE credits|trainer profiles?)\b/i,
    ),
    cta: find(
      /\b(?:enroll? (?:today|now)|join now|contact us|book (?:a )?demo|apply now|request (?:a )?callback|buy now|register now)\b/i,
    ),
    whatsapp: find(/https:\/\/(?:wa\.me|(?:api\.|www\.)?whatsapp\.com)\/[^\s<>"']+/i),
    call: find(/tel:\+?[\d -]{7,18}/i),
    form: find(/\b(?:application|registration|enquiry|inquiry|contact|lead) form|form present\b/i),
    direct: find(
      /https?:\/\/[^\s<>"']+\/(?:checkout|enroll?|payment|register)(?:[/?#][^\s<>"']*)?(?=\s|$)/i,
    ),
  };
}
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
const keyOf = (r: Capture) => JSON.stringify([norm(r.advertiser), norm(r.campaign)]);
const variant = (r: Capture) => JSON.stringify([r.creative, r.copy, r.cta].map(norm));
const signature = (r: Capture) =>
  JSON.stringify([r.source, r.libraryId, r.observedAt, variant(r), r.landingPage, r.enquiryUrl]);
type Observation = {
  ad: Capture;
  recordedAt: string | null;
  origin: "Public disclosure" | "User evidence";
  claim?: string | undefined;
};
export function rank(data: ResearchState) {
  const agent = data.agent ?? initialAgent();
  const w = weightsSchema.parse(agent.weights);
  const groups = new Map<string, Observation[]>();
  function add(item: Observation) {
    const key = keyOf(item.ad),
      rows = groups.get(key) ?? [];
    if (!rows.some((r) => signature(r.ad) === signature(item.ad))) rows.push(item);
    groups.set(key, rows);
  }
  for (const entry of agent.entries) add({ ...entry, origin: "Public disclosure" });
  for (const ad of data.ads)
    if (!ad.sample)
      for (const r of ad.captures ?? []) add({ ad: r, origin: "User evidence", recordedAt: null });
  return Array.from(groups, ([key, rows]) => {
    rows.sort((a, b) => a.ad.observedAt.localeCompare(b.ad.observedAt));
    const latest = rows.at(-1)!.ad;
    const days = new Set(rows.map((r) => r.ad.observedAt));
    const variants = new Set(rows.map((r) => variant(r.ad))).size;
    const repeats = rows.filter((r, i) =>
      rows
        .slice(0, i)
        .some((x) => variant(r.ad) === variant(x.ad) && r.ad.observedAt !== x.ad.observedAt),
    ).length;
    const pages = [
      ...agent.entries
        .filter((e) => keyOf(e.ad) === key && e.page)
        .map((e) => ({ page: e.page!, savedAt: e.recordedAt, origin: "Public snapshot" })),
      ...agent.pages
        .filter((p) => p.key === key)
        .map((p) => ({ ...p, origin: p.origin ?? "User evidence" })),
    ].map((p) => ({ ...p, signals: extract(p.page.text) }));
    const landing = pages
      .filter((p) => p.page.relation === "Ad destination")
      .sort((a, b) => a.savedAt.localeCompare(b.savedAt))
      .at(-1);
    const signals = landing?.signals;
    const offers = extract(
      rows.map((r) => r.ad.copy).join("\n") + "\n" + (landing?.page.text ?? ""),
    );
    const destinations = [
      ...new Set(
        [
          signals?.whatsapp,
          signals?.call,
          signals?.form === "form present" ? null : signals?.form,
          signals?.direct,
          ...rows.map((r) => r.ad.enquiryUrl),
        ].filter(Boolean),
      ),
    ];
    const scenarios = agent.models
      .filter((m) => m.key === key)
      .map((m) => ({ ...m, estimatedINR: model(m.inputs) }));
    const base = scenarios.at(-1);
    const cta =
      rows
        .map((r) => r.ad.cta)
        .reverse()
        .find((v) => v && !/^(unknown|n\/a)$/i.test(v)) || signals?.cta;
    const offerEvidence = [offers.offer, offers.discount, offers.duration].filter(Boolean);
    const pageEvidence = [signals?.price, signals?.duration, signals?.trust, signals?.cta].filter(
      Boolean,
    );
    const component = (
      name: keyof typeof w,
      fraction: number | null,
      evidence: string,
      reason: string,
    ) => ({
      name,
      weight: w[name],
      points: fraction === null ? null : Math.round(fraction * w[name]),
      evidence: evidence || "Unknown",
      reason,
      confidence:
        fraction === null
          ? "Unknown"
          : name === "economics" ||
              rows.some((r) => r.origin === "User evidence") ||
              landing?.origin === "User evidence"
            ? "Low"
            : "Medium",
    });
    const parts = [
      component(
        "persistence",
        days.size > 1 ? Math.min(1, (days.size - 1) / 3) : null,
        [...days].join(", "),
        "Three repeat observation dates earn full credit. Delivery between dates is unknown.",
      ),
      component(
        "testing",
        variants > 1 ? Math.min(1, (variants - 1) / 2) : null,
        variants + " observed combinations",
        "Two additional creative or CTA versions earn full credit. Testing intent is unknown.",
      ),
      component(
        "offer",
        offerEvidence.length ? Math.min(1, offerEvidence.length / 2) : null,
        offerEvidence.join(" · "),
        "Two explicit offer, duration or discount cues earn full credit.",
      ),
      component(
        "page",
        pageEvidence.length ? pageEvidence.length / 4 : null,
        pageEvidence.join(" · "),
        "One quarter each for price, duration, trust cue and CTA on the reported destination.",
      ),
      component(
        "funnel",
        cta || destinations.length
          ? ((cta ? 1 : 0) + (destinations.length ? 1 : 0) + (landing ? 1 : 0)) / 3
          : null,
        [cta, ...destinations, landing?.page.url].filter(Boolean).join(" · "),
        "One third each for CTA, reported destination page evidence and an enquiry or enrolment route.",
      ),
      component(
        "economics",
        base && base.estimatedINR.breakEvenCAC > 0 && base.inputs.conversion > 0
          ? Math.max(0, 1 - base.inputs.cac / base.estimatedINR.breakEvenCAC)
          : null,
        base ? JSON.stringify(base.inputs) : "",
        "Latest scenario only. Fraction of assumed gross profit left after assumed CAC, floored at zero.",
      ),
    ];
    const score = parts.reduce((n, p) => n + (p.points ?? 0), 0);
    const confidence =
      days.size >= 2 &&
      landing?.origin === "Public snapshot" &&
      rows.every((r) => r.origin === "Public disclosure")
        ? "Medium"
        : "Low";
    const context = JSON.stringify({
      course: latest.course,
      cta: cta || "Unknown",
      offerEvidence,
      pageEvidence,
      channels: [
        signals?.form && signals.form !== "form present" ? "form" : "",
        signals?.call ? "call" : "",
        signals?.whatsapp ? "WhatsApp" : "",
        signals?.direct ? "checkout" : "",
        latest.enquiry,
      ].filter(Boolean),
      variants,
    });
    const review = [...agent.reviews].reverse().find((r) => r.key === key && r.context === context);
    const choice: z.infer<typeof decision> = review?.choice ?? {
      audience: /certif|ceh|cissp/i.test(latest.course) ? "exam candidates" : "unknown",
      angle: offers.duration
        ? "schedule"
        : offers.discount
          ? "price"
          : signals?.trust
            ? "proof"
            : "syllabus",
      test: signals?.direct ? "checkout" : signals?.call ? "callback" : "demo",
    };
    const recommendation = {
      selectedAt: review?.at ?? null,
      basis: review ? "Lovable AI selection" : "Rule-based hypothesis",
      appeal: offerEvidence.join(" · ") || "Offer appeal unknown",
      audience: choice.audience,
      strategy: cta ? cta + " → " + (destinations.join(", ") || "destination unknown") : "Unknown",
      experiment:
        "For " +
        latest.course +
        ", compare a " +
        choice.angle +
        "-led page with the current page using the same " +
        choice.test +
        " CTA and equal traffic.",
      metric:
        choice.test === "checkout"
          ? "Completed checkouts per unique visitor"
          : choice.test === "callback"
            ? "Qualified callbacks per unique visitor"
            : "Attended demos per unique visitor",
    };
    return {
      key,
      advertiser: latest.advertiser,
      campaign: latest.campaign,
      course: latest.course,
      score,
      confidence,
      parts,
      variants,
      repeats,
      rows,
      pages,
      scenarios,
      offers,
      context,
      recommendation,
    };
  }).sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
}

export function due(a: Agent, now: string) {
  return a.daily && a.reports[0]?.at.slice(0, 10) !== now.slice(0, 10);
}
export function run(data: ResearchState, feed: unknown, at: string) {
  const a = data.agent ?? initialAgent();
  const entries = [...a.entries];
  for (const item of feedSchema.parse(feed)) {
    if (
      Date.parse(item.recordedAt) > Date.parse(at) ||
      item.ad.observedAt > indiaDate() ||
      item.ad.observedAt >
        new Date(Date.parse(item.recordedAt) + 19800000).toISOString().slice(0, 10)
    )
      throw Error("Future evidence");
    item.ad.url = identity(item.ad.url)!.url;
    if (
      entries.some(
        (e) =>
          e.ad.source === item.ad.source &&
          e.ad.libraryId === item.ad.libraryId &&
          (norm(e.ad.advertiser) !== norm(item.ad.advertiser) || e.ad.url !== item.ad.url),
      )
    )
      throw Error("Conflicting public identity");
    if (!entries.some((e) => JSON.stringify(e) === JSON.stringify(item))) entries.push(item);
  }
  const tasks: Agent["tasks"] = a.keywords.flatMap((keyword) =>
    (["Google", "Meta"] as const).map((source) => {
      const id = JSON.stringify([keyword, source]);
      const old = a.tasks.find((t) => t.id === id);
      const found = entries.filter(
        (e) =>
          e.ad.source === source &&
          norm(
            [
              e.ad.course,
              e.ad.course === "CEH" ? "Ethical Hacking" : "",
              e.ad.creative,
              e.ad.copy,
              e.ad.advertiser,
            ].join(" "),
          ).includes(norm(keyword).replace(/bootcamps$/, "bootcamp")),
      );
      const evidence = [...new Set(found.map((e) => e.ad.url))];
      const changed =
        found.some(
          (e) => !a.entries.some((previous) => JSON.stringify(previous) === JSON.stringify(e)),
        ) || evidence.some((url) => !old?.evidence.includes(url));
      return {
        id,
        keyword,
        source,
        createdAt: old?.createdAt ?? at,
        checkedAt: at,
        discoveredAt:
          found
            .map((e) => e.recordedAt)
            .sort()
            .at(-1) ?? null,
        status: changed ? ("Investigating" as const) : (old?.status ?? ("Queued" as const)),
        priority: old?.priority ?? (found.length ? ("High" as const) : ("Normal" as const)),
        confidence: found.length ? ("Medium" as const) : ("Low" as const),
        evidence,
        advertisers: [...new Set(found.map((e) => e.ad.advertiser))],
        next: changed
          ? "Verify offer and landing path"
          : (old?.next ?? "Check India library and obtain a public ad link"),
      };
    }),
  );
  const agent = { ...a, entries, tasks };
  const rankings = rank({ ...data, agent });
  const json = JSON.stringify({
    at,
    scope:
      "Cumulative evidence as of UTC run. Unknowns receive no points. No verified financial outcomes.",
    weights: a.weights,
    added: entries.length - a.entries.length,
    tasks,
    rankings,
  });
  return {
    ...agent,
    reports: [
      { at, json },
      ...a.reports.filter((r) => r.at.slice(0, 10) !== at.slice(0, 10)),
    ].slice(0, 7),
  };
}

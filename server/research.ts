import { restricted } from "./outbound";
// Single-run entry point for an authorized scheduler. No access to browser state.
import { readFile } from "node:fs/promises";
import { initialAgent, agentSchema, feedSchema } from "../src/lib/agent-schema";
import { readFeed } from "../src/lib/agent-feed";
import { reviewPage } from "../src/lib/agent-page.server";
import { provider } from "../src/lib/agent-gateway.server";
import { run, rank } from "../src/lib/agent";
import type { ResearchState } from "../src/lib/research-store";

export async function investigate(body: ResearchState) {
  const agent = body.agent ?? initialAgent();
  const data = { ...body, agent };
  const feed = feedSchema.parse(JSON.parse(await readFile("public/india-agent.json", "utf8")));
  const endpoint = process.env["RESEARCH_PUBLIC_FEED"];
  if (endpoint) feed.push(...(await readFeed(endpoint, restricted(new Set([endpoint])))));
  const at = new Date().toISOString();
  data.agent = run(data, feed, at);
  const approved = new Set(
    (process.env["RESEARCH_APPROVED_PAGES"] ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  );
  const urls = new Map<string, string>();
  for (const item of rank(data)) {
    for (const { ad } of item.rows) {
      if (!approved.has(ad.landingPage)) continue;
      if (!urls.has(ad.landingPage))
        urls.set(ad.landingPage, await reviewPage(ad.landingPage, approved, restricted(approved)));
      const text = urls.get(ad.landingPage);
      if (
        text &&
        !data.agent.pages.some(
          (p) => p.key === item.key && p.page.text === text && p.page.url === ad.landingPage,
        )
      )
        data.agent.pages.push({
          key: item.key,
          savedAt: new Date().toISOString(),
          origin: "Public snapshot",
          page: { url: ad.landingPage, text, relation: "Ad destination" },
        });
    }
  }
  if (process.env["RESEARCH_ENABLE_AI"] === "true") {
    const ai = provider();
    for (const item of rank(data)
      .filter((r) => r.recommendation.basis !== "AI selection")
      .slice(0, 5)) {
      const choice = await ai.select(item.context);
      data.agent.reviews.push({
        key: item.key,
        at: new Date().toISOString(),
        context: item.context,
        choice,
      });
    }
  }
  const final = agentSchema.parse(
    run(
      { ...data, agent: { ...data.agent, entries: agent.entries } },
      feed,
      new Date().toISOString(),
    ),
  );
  return { ...body, agent: final };
}

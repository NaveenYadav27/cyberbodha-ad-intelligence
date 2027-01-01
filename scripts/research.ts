// Single-run entry point for an authorized scheduler. No access to browser state.
import { readFile, mkdir, writeFile, rename } from "node:fs/promises";
import { existsSync } from "node:fs";
import { initialAgent, agentSchema, feedSchema } from "../src/lib/agent-schema";
import { readFeed } from "../src/lib/agent-feed";
import { reviewPage } from "../src/lib/agent-page.server";
import { recommend } from "../src/lib/agent-gateway.server";
import { run, rank } from "../src/lib/agent";
import { createSeedState } from "../src/lib/research-store";

const out = ".research-output";
await mkdir(out, { recursive: true, mode: 0o700 });
const store = out + "/state.json";
const agent = existsSync(store)
  ? agentSchema.parse(JSON.parse(await readFile(store, "utf8")))
  : initialAgent();
const data = { ...createSeedState(), agent };
const feed = feedSchema.parse(JSON.parse(await readFile("public/india-agent.json", "utf8")));
const endpoint = process.env["RESEARCH_PUBLIC_FEED"];
if (endpoint) feed.push(...(await readFeed(endpoint)));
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
      urls.set(ad.landingPage, await reviewPage(ad.landingPage, approved));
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
const key = process.env["LOVABLE_API_KEY"],
  model = process.env["RESEARCH_MODEL"];
if (process.env["RESEARCH_ENABLE_AI"] === "true") {
  if (!key || !model) throw Error("Missing Lovable configuration");
  for (const item of rank(data)
    .filter((r) => r.recommendation.basis !== "Lovable AI selection")
    .slice(0, 5)) {
    const choice = await recommend(item.context, key, model);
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
const report = final.reports[0]!;
async function persist(path: string, body: string) {
  const temp = path + "." + crypto.randomUUID() + ".tmp";
  await writeFile(temp, body, { mode: 0o600, flag: "wx" });
  await rename(temp, path);
}
await persist(store, JSON.stringify(final));
await persist(out + "/" + report.at.slice(0, 10) + ".json", report.json);
console.log(report.at, final.tasks.length, "tasks", final.entries.length, "source observations");

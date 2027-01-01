import { z } from "zod";
import {
  calculateLeads,
  collections,
  safeUrl,
  stateSchema,
  validSpend,
  type ResearchState,
} from "./research-store";

export function migrationPreview(input: ResearchState) {
  const data = stateSchema.parse(input);
  const parents = new Map(data.competitors.map((row) => [row.id, row]));
  for (const key of collections) {
    const ids = new Set<string>();
    for (const row of data[key]) {
      if (!row.id.trim() || ids.has(row.id)) throw Error("Missing or duplicate ID in " + key);
      ids.add(row.id);
      if ("competitorId" in row && !parents.has(row.competitorId))
        throw Error("Missing competitor in " + key);
    }
  }
  const include = (row: { sample?: boolean; competitorId?: string }) =>
    !row.sample && (!row.competitorId || !parents.get(row.competitorId)?.sample);
  const records = {
    competitors: data.competitors.filter(include),
    ads: data.ads.filter(include),
    scenarios: data.scenarios.filter(include),
    observations: data.observations.filter(include),
    funnelSteps: data.funnelSteps.filter(include),
    evidenceSources: data.evidenceSources.filter(include),
    notes: data.notes.filter(include),
  };
  for (const ad of records.ads)
    if (!validSpend(ad) || ad.firstSeen > ad.lastSeen)
      throw Error("Review ad spend source or dates");
  for (const scenario of records.scenarios)
    if (!calculateLeads(scenario) || !scenario.methodology.trim())
      throw Error("Review scenario assumptions and methodology");
  const links = [
    ...records.competitors.flatMap((c) => [c.sourceUrl, c.website]),
    ...records.ads.flatMap((a) => [a.url, a.landingPage]),
    ...records.observations.map((o) => o.url),
    ...records.evidenceSources.map((e) => e.url),
  ];
  if (links.some((url) => url && !safeUrl(url))) throw Error("Review invalid research links");
  const origins =
    data.origins?.filter((o) =>
      collections.some(
        (key) => key === o.collection && records[key].some((row) => row.id === o.id),
      ),
    ) ?? [];
  const excluded = collections.reduce((n, key) => n + data[key].length - records[key].length, 0);
  return {
    version: 1 as const,
    model: "impressions-ctr-conversion-v1",
    records,
    origins,
    excluded,
  };
}

const membership = z.object({
  team: z.string().uuid(),
  user: z.string().uuid(),
  role: z.enum(["admin", "analyst", "viewer"]),
});
const receipt = z.object({
  team: z.string().uuid(),
  operation: z.string().uuid(),
  revision: z.number().int().positive(),
});
type Batch = ReturnType<typeof migrationPreview>;
export interface TeamGateway {
  user(): Promise<string | null>;
  membership(team: string): Promise<unknown>;
  commit(request: {
    team: string;
    operation: string;
    expectedRevision: number;
    batch: Batch;
    actor: string;
  }): Promise<unknown>;
}

// The server must independently authorize and commit the batch atomically.
// Retry the same operation ID after a timeout. Never delete the browser copy.
export async function importResearch(
  api: TeamGateway,
  team: string,
  operation: string,
  input: ResearchState,
) {
  z.string().uuid().parse(operation);
  z.string().uuid().parse(team);
  const actor = await api.user();
  if (!actor) throw Error("Sign in required");
  const member = membership.parse(await api.membership(team));
  if (member.team !== team || member.user !== actor || member.role !== "admin")
    throw Error("Team admin required");
  const batch = migrationPreview(input);
  if (!batch.records.competitors.length) throw Error("Empty migration");
  const result = receipt.parse(
    await api.commit({ team, operation, expectedRevision: 0, batch, actor }),
  );
  if (result.team !== team || result.operation !== operation) throw Error("Unconfirmed import");
  return result;
}

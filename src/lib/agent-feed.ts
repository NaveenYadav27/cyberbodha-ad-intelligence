import { feedSchema } from "./agent-schema";
export async function readFeed(url: string, request: typeof fetch = fetch) {
  if (
    url !== "/india-agent.json" &&
    (!url.startsWith("https://") || new URL(url).username || new URL(url).password)
  )
    throw Error("Expected an approved HTTPS feed");
  const res = await request(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok || !res.headers.get("content-type")?.includes("application/json"))
    throw Error("Feed unavailable");
  const raw = await res.text();
  if (raw.length > 500000) throw Error("Feed too large");
  return feedSchema.parse(JSON.parse(raw));
}
export const integration = import.meta.env?.["VITE_RESEARCH_PUBLIC_FEED"] as string | undefined;
export async function discover() {
  const local = await readFeed("/india-agent.json");
  return integration ? [...local, ...(await readFeed(integration))] : local;
}

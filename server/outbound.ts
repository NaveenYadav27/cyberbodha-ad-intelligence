import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";
import { Agent, fetch as http } from "undici";
export function publicAddress(address: string) {
  if (!isIP(address)) return false;
  const ip = ipaddr.parse(address);
  return ip.range() === "unicast" && (ip.kind() === "ipv4" || (ip.toByteArray()[0]! & 224) === 32);
}
export async function destination(
  url: string,
  allowed: Set<string>,
  resolve = async (host: string) => lookup(host, { all: true }),
) {
  const target = new URL(url);
  if (
    !allowed.has(url) ||
    target.protocol !== "https:" ||
    target.username ||
    target.password ||
    target.port ||
    target.hash ||
    isIP(target.hostname.replace("[", "").replace("]", "")) ||
    !target.hostname.includes(".")
  )
    throw Error("Unapproved destination");
  const records = await resolve(target.hostname);
  if (!records.length || !records.every((r) => publicAddress(r.address)))
    throw Error("Non-public address");
  return { target, record: records[0]! };
}
export function restricted(allowed: Set<string>): typeof fetch {
  return async (input) => {
    const url = String(input);
    const signal = AbortSignal.timeout(15000);
    const { target, record } = await Promise.race([
      destination(url, allowed),
      new Promise<never>((_, reject) =>
        signal.addEventListener("abort", () => reject(Error("DNS timeout")), { once: true }),
      ),
    ]);
    const agent = new Agent({
      connect: {
        timeout: 5000,
        autoSelectFamily: false,
        lookup: (_host, _options, cb) => cb(null, record.address, record.family),
      },
    });
    try {
      const response = await http(target, {
        dispatcher: agent,
        redirect: "error",
        signal,
        credentials: "omit",
        headers: { accept: "application/json,text/html" },
      });
      if (!response.ok || !response.body) throw Error("Source unavailable");
      const chunks: Buffer[] = [];
      let length = 0;
      for await (const chunk of response.body) {
        length += chunk.length;
        if (length > 2000000) throw Error("Source too large");
        chunks.push(Buffer.from(chunk));
      }
      return new Response(Buffer.concat(chunks), {
        headers: { "content-type": response.headers.get("content-type") ?? "" },
      });
    } finally {
      await agent.destroy();
    }
  };
}

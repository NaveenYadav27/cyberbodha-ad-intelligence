import { parse, type DefaultTreeAdapterMap } from "parse5";
import { extract } from "./agent";

// Only operator-configured URLs may be fetched. No links or form actions are followed.
export function inspectHTML(html: string, base: string) {
  const evidence: string[] = [];
  const walk = (node: DefaultTreeAdapterMap["node"]) => {
    if ("value" in node && node.nodeName === "#text") evidence.push(node.value);
    if ("tagName" in node) {
      const attr = (name: string) => node.attrs.find((a) => a.name === name)?.value;
      if (
        ["script", "noscript", "style", "template", "head", "svg"].includes(node.tagName) ||
        attr("hidden") !== undefined ||
        attr("aria-hidden") === "true"
      )
        return;
      if (node.tagName === "form") evidence.push("form present");
      if (node.tagName === "a" && attr("href")) {
        try {
          const url = new URL(attr("href")!, base);
          if (["tel:", "https:"].includes(url.protocol) && !url.username && !url.password) {
            url.search = "";
            url.hash = "";
            evidence.push(url.href);
          }
        } catch {
          /* Ignore malformed anchors. */
        }
      }
    }
    if ("childNodes" in node) node.childNodes.forEach(walk);
  };
  walk(parse(html));
  const text = evidence.join(" ").replace(/\s+/g, " ");
  const signals = extract(text);
  return Object.values(signals).filter(Boolean).join(" · ").slice(0, 4000);
}

export async function reviewPage(
  url: string,
  approved: Set<string>,
  request: typeof fetch = fetch,
) {
  const page = new URL(url);
  if (
    !approved.has(url) ||
    page.protocol !== "https:" ||
    page.username ||
    page.password ||
    page.port ||
    page.search ||
    page.hash
  )
    throw Error("Page not approved");
  const response = await request(url, {
    signal: AbortSignal.timeout(12000),
    redirect: "error",
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok || !response.headers.get("content-type")?.includes("text/html"))
    throw Error("Page inaccessible");
  const html = await response.text();
  if (html.length > 2000000) throw Error("Page too large");
  return inspectHTML(html, url);
}

import { z } from "zod";

export const categories = [
  "Cybersecurity", "CEH", "Bug Bounty", "Cybersecurity Bootcamps", "Internship",
  "Ethical hacking",
  "VAPT",
  "SOC analyst",
  "Cloud security",
  "Network security",
  "Digital forensics",
  "GRC",
  "Penetration testing",
];
export const indiaDate = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
export function searchLinks(category: string, keywords: string, website: string) {
  const meta = new URL("https://www.facebook.com/ads/library/");
  meta.search = new URLSearchParams({
    country: "IN",
    active_status: "active",
    ad_type: "all",
    search_type: "keyword_unordered",
    q: [category, keywords.trim()].filter(Boolean).join(" "),
  }).toString();
  const google = new URL("https://adstransparency.google.com/?region=IN");
  if (website.trim() && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(website.trim()))
    google.searchParams.set("domain", website.trim());
  return { meta: meta.href, google: google.href };
}

export function identity(value: string) {
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password || u.port) return;
    const id = u.searchParams.get("id");
    if (
      ["www.facebook.com", "facebook.com", "m.facebook.com"].includes(u.hostname) &&
      /^\/ads\/library\/?$/.test(u.pathname) &&
      id &&
      /^\d+$/.test(id) &&
      u.searchParams.getAll("id").length === 1
    )
      return { source: "Meta", id, url: "https://www.facebook.com/ads/library/?id=" + id };
    const parts = u.pathname.match(/^\/advertiser\/(AR\d+)\/creative\/(CR\d+)\/?$/);
    if (u.hostname === "adstransparency.google.com" && parts)
      return {
        source: "Google",
        id: parts[2]!,
        url: u.origin + "/advertiser/" + parts[1] + "/creative/" + parts[2] + "?region=IN",
      };
    return undefined;
  } catch {
    return;
  }
}
const text = z.string().trim().max(4000);
const required = text.min(1);
const link = text.refine((v) => {
  if (!v) return true;
  try {
    const u = new URL(v);
    return ["https:", "http:"].includes(u.protocol) && !u.username && !u.password;
  } catch {
    return false;
  }
}, "Expected HTTP(S) URL");
export const captureSchema = z
  .strictObject({
    advertiser: required,
    source: z.enum(["Meta", "Google"]),
    libraryId: required,
    url: required,
    observedAt: z.iso.date(),
    country: z.literal("IN"),
    course: required,
    campaign: required,
    creative: required,
    copy: text.default(""),
    cta: text.default(""),
    landingPage: link.default(""),
    enquiry: z.enum(["Unknown", "WhatsApp", "Form"]).default("Unknown"),
    enquiryUrl: link.default(""),
    notes: text.default(""),
  })
  .superRefine((r, ctx) => {
    const ref = identity(r.url);
    if (!ref || ref.source !== r.source || ref.id !== r.libraryId)
      ctx.addIssue({
        code: "custom",
        path: ["url"],
        message: "Use a matching public Meta library or Google creative link and ID",
      });
    if (
      (r.enquiry === "Unknown" && r.enquiryUrl) ||
      (r.enquiry === "Form" && !r.enquiryUrl) ||
      (r.enquiry === "WhatsApp" &&
        !/^https:\/\/(wa\.me|(?:api\.|www\.)?whatsapp\.com)\//i.test(r.enquiryUrl))
    )
      ctx.addIssue({
        code: "custom",
        path: ["enquiryUrl"],
        message: "Check enquiry type and evidence URL",
      });
  });
export type Capture = z.infer<typeof captureSchema>;
export const blankCapture = (): Capture => ({
  advertiser: "",
  source: "Meta",
  libraryId: "",
  url: "",
  observedAt: indiaDate(),
  country: "IN",
  course: categories[0]!,
  campaign: "",
  creative: "",
  copy: "",
  cta: "",
  landingPage: "",
  enquiry: "Unknown",
  enquiryUrl: "",
  notes: "",
});

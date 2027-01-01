import { z } from "zod";
import { captureSchema } from "./campaign-source";

export const topics = [
  "Bug Bounty",
  "CEH",
  "Ethical Hacking",
  "SOC Analyst",
  "VAPT",
  "Penetration Testing",
  "Cybersecurity Bootcamps",
  "Internship",
  "CISSP",
];
const weight = z.number().int().min(0).max(100);
export const weightsSchema = z
  .strictObject({
    persistence: weight,
    testing: weight,
    offer: weight,
    page: weight,
    funnel: weight,
    economics: weight,
  })
  .refine((w) => Object.values(w).reduce((a, b) => a + b, 0) === 100, "Weights must total 100");
export const defaults = {
  persistence: 20,
  testing: 15,
  offer: 15,
  page: 15,
  funnel: 15,
  economics: 20,
};
export const scenario = z.strictObject({
  price: z.number().min(0.01).max(1e8),
  margin: z.number().min(0).max(100),
  conversion: z.number().min(0).max(100),
  cac: z.number().nonnegative().max(1e8),
  visitors: z.number().int().positive().max(1e7),
});
export type Inputs = z.infer<typeof scenario>;
const utc = z.iso.datetime();
export const pageSchema = z.strictObject({
  url: z.url({ protocol: /^https?$/ }).refine((v) => {
    if (!URL.canParse(v)) return false;
    const u = new URL(v);
    return !u.username && !u.password;
  }),
  text: z.string().trim().min(1).max(16000),
  relation: z.enum(["Related course", "Ad destination"]),
});
export const feedItem = z
  .strictObject({
    ad: captureSchema,
    recordedAt: utc,
    claim: z.string().max(500).optional(),
    page: pageSchema.optional(),
  })
  .refine(
    (r) => r.page?.relation !== "Ad destination" || r.page.url === r.ad.landingPage,
    "Destination must match the capture",
  );
export const feedSchema = z.array(feedItem).max(500);
export const decision = z.strictObject({
  angle: z.enum(["syllabus", "schedule", "price", "proof"]),
  test: z.enum(["demo", "callback", "checkout"]),
  audience: z.enum(["beginners", "practitioners", "exam candidates", "unknown"]),
});
export const agentSchema = z.object({
  weights: weightsSchema,
  daily: z.boolean(),
  keywords: z.array(z.string().trim().min(1).max(80)).max(40),
  entries: z.array(feedItem),
  pages: z.array(
    z.object({
      key: z.string(),
      savedAt: utc,
      origin: z.literal("Public snapshot").optional(),
      page: pageSchema,
    }),
  ),
  models: z.array(
    z.object({
      key: z.string(),
      name: z.string().trim().min(1).max(80),
      savedAt: utc,
      inputs: scenario,
    }),
  ),
  tasks: z.array(
    z.object({
      id: z.string(),
      keyword: z.string(),
      source: z.enum(["Google", "Meta"]),
      createdAt: utc,
      checkedAt: utc,
      discoveredAt: utc.nullable().optional(),
      status: z.enum(["Queued", "Investigating", "Reviewed"]),
      priority: z.enum(["High", "Normal"]),
      next: z.string().max(500),
      evidence: z.array(z.string()),
      advertisers: z.array(z.string()),
      confidence: z.enum(["Low", "Medium"]),
    }),
  ),
  reports: z.array(z.object({ at: utc, json: z.string() })),
  reviews: z.array(z.object({ key: z.string(), at: utc, choice: decision, context: z.string() })),
});
export type Agent = z.infer<typeof agentSchema>;
export function initialAgent(): Agent {
  return {
    weights: defaults,
    daily: false,
    keywords: topics,
    entries: [],
    pages: [],
    models: [],
    tasks: [],
    reports: [],
    reviews: [],
  };
}

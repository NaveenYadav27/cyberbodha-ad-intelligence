import { agentSchema } from './agent-schema';
import { captureSchema } from './campaign-source';
import { z } from 'zod';

export const integrityLabels = ['Observed', 'User supplied', 'Estimated', 'Unknown'] as const;
export type Provenance = typeof integrityLabels[number];
const source = z.enum(integrityLabels);
export const competitorSchema = z.object({
  id: z.string(), name: z.string(), handle: z.string(), website: z.string(), location: z.string(), courses: z.string(), contact: z.string(), notes: z.string(), verification: z.string(), sourceUrl: z.string(), provenance: source, sample: z.boolean(), fee: z.string(), duration: z.string(), proof: z.string(),
});
export type Competitor = z.infer<typeof competitorSchema>;
export const adSchema = z.object({ captures: z.array(captureSchema).optional(),
  id: z.string(), competitorId: z.string(), url: z.string(), platform: z.string(), firstSeen: z.string(), lastSeen: z.string(), status: z.string(), format: z.string(), headline: z.string(), primaryText: z.string(), offer: z.string(), cta: z.string(), landingPage: z.string(), whatsapp: z.string(), geography: z.string(), course: z.string(), price: z.string(), duration: z.string(), claims: z.string(), evidence: z.string(), provenance: source, sample: z.boolean(), hook: z.string(), audience: z.string(), painPoint: z.string(), proof: z.string(), rationale: z.string(), spend: z.string(), spendSource: z.string(),
});
export type Ad = z.infer<typeof adSchema>;
export const scenarioSchema = z.object({ campaignAdId: z.string().optional(), id: z.string(), competitorId: z.string(), name: z.string(), impressions: z.number().nullable(), ctrLow: z.number().nullable(), ctrBase: z.number().nullable(), ctrHigh: z.number().nullable(), conversionLow: z.number().nullable(), conversionBase: z.number().nullable(), conversionHigh: z.number().nullable(), confidence: z.string(), methodology: z.string(), updatedAt: z.string(), sample: z.boolean() });
export type Scenario = z.infer<typeof scenarioSchema>;
const observationSchema = z.object({ id: z.string(), competitorId: z.string(), url: z.string(), text: z.string(), tags: z.string(), status: z.string(), date: z.string(), provenance: source, sample: z.boolean() });
export type Observation = z.infer<typeof observationSchema>;
const funnelSchema = z.object({ id: z.string(), competitorId: z.string(), title: z.string(), destination: z.string(), friction: z.string(), responseTime: z.string(), followUp: z.string(), evidence: z.string(), confidence: z.string(), provenance: source, sample: z.boolean() });
export type FunnelStep = z.infer<typeof funnelSchema>;
const evidenceSchema = z.object({ id: z.string(), competitorId: z.string(), title: z.string(), url: z.string(), notes: z.string(), provenance: source, sample: z.boolean() });
const noteSchema = z.object({ id: z.string(), competitorId: z.string(), text: z.string() });
export const stateSchema = z.object({ agent:agentSchema.optional(), origins: z.array(z.object({collection:z.string(), id:z.string(), source:z.string(), provenance:source, capturedAt:z.string(), existing:z.boolean()})).optional(), version: z.literal(1), competitors: z.array(competitorSchema), ads: z.array(adSchema), scenarios: z.array(scenarioSchema), observations: z.array(observationSchema), funnelSteps: z.array(funnelSchema), evidenceSources: z.array(evidenceSchema), notes: z.array(noteSchema), tags: z.array(z.string()), settings: z.object({ role: z.string(), retentionDays: z.number(), ownLeads: z.number().nullable(), ownLeadSource: z.string() }) });
export type ResearchState = z.infer<typeof stateSchema>;
export type CreativeAsset = { id: string; recordId: string; name: string; url: string; kind: 'image' | 'video' };
export const today = () => new Date().toISOString().slice(0, 10);
export const uid = () => crypto.randomUUID();
export function calculateLeads(s: Pick<Scenario, 'impressions' | 'ctrLow' | 'ctrBase' | 'ctrHigh' | 'conversionLow' | 'conversionBase' | 'conversionHigh'>): { low: number; base: number; high: number } | null {
  const values = [s.impressions, s.ctrLow, s.ctrBase, s.ctrHigh, s.conversionLow, s.conversionBase, s.conversionHigh];
  if (values.some(v => v === null || !Number.isFinite(v) || v < 0)) return null;
  const { impressions, ctrLow, ctrBase, ctrHigh, conversionLow, conversionBase, conversionHigh } = s;
  if (!Number.isSafeInteger(impressions) || impressions === null || ctrLow === null || ctrBase === null || ctrHigh === null || conversionLow === null || conversionBase === null || conversionHigh === null) return null;
  if ([ctrLow, ctrBase, ctrHigh, conversionLow, conversionBase, conversionHigh].some(v => v > 100) || ctrLow > ctrBase || ctrBase > ctrHigh || conversionLow > conversionBase || conversionBase > conversionHigh) return null;
  return { low: Math.round(impressions * ctrLow / 100 * conversionLow / 100), base: Math.round(impressions * ctrBase / 100 * conversionBase / 100), high: Math.round(impressions * ctrHigh / 100 * conversionHigh / 100) };
}
export function validSpend(ad: Pick<Ad, 'spend' | 'spendSource'>) { return !ad.spend || (/^\d+(?:\.\d+)?$/.test(ad.spend) && Number.isFinite(Number(ad.spend)) && Number(ad.spend) >= 0 && ['Publicly disclosed', 'User supplied'].includes(ad.spendSource)); }
export function safeUrl(value: string) { try { const u = new URL(value); return ['https:', 'http:'].includes(u.protocol) ? u.href : ''; } catch { return ''; } }
export function emptyCompetitor(): Competitor { return { id: uid(), name: '', handle: '', website: '', location: '', courses: '', contact: '', notes: '', verification: 'Unverified', sourceUrl: '', provenance: 'User supplied', sample: false, fee: '', duration: '', proof: '' }; }
export function emptyAd(competitorId: string): Ad { return { id: uid(), competitorId, url: '', platform: 'Instagram', firstSeen: today(), lastSeen: today(), status: 'Active', format: 'Image', headline: '', primaryText: '', offer: '', cta: 'Learn more', landingPage: '', whatsapp: '', geography: 'India', course: '', price: '', duration: '', claims: '', evidence: '', provenance: 'User supplied', sample: false, hook: '', audience: '', painPoint: '', proof: '', rationale: '', spend: '', spendSource: 'Unknown' }; }
export function emptyScenario(competitorId: string): Scenario { return { id: uid(), competitorId, name: 'New scenario', impressions: null, ctrLow: null, ctrBase: null, ctrHigh: null, conversionLow: null, conversionBase: null, conversionHigh: null, confidence: 'Low', methodology: '', updatedAt: today(), sample: false }; }
const sampleNames = ['Cipher Academy', 'RedTeam Institute', 'HackLab Learning', 'Shield School', 'ByteSecure Academy'];
const hooks = ['Career outcome', 'Free demo', 'Certification', 'Placement', 'Fear / problem', 'Discount'];
const headlines = ['Your next chapter. In cybersecurity.', 'Think like a hacker. Defend like a pro.', 'Build skills. Not just a certificate.', 'From curious to cyber-ready.', 'Your career deserves a stronger firewall.', 'Turn ambition into your advantage.'];
const courses = ['Ethical Hacking', 'VAPT', 'SOC Analyst', 'Cybersecurity', 'Cloud Security'];
export function createSeedState(): ResearchState {
  const competitors: Competitor[] = [{ id: 'secueyes', name: 'SecuEyes Technologies', handle: '@secueyestechnologies', website: 'https://secueyes.in', location: 'India · location unverified', courses: 'Cybersecurity, No-Code VAPT', contact: '', notes: 'User-described screenshot: 19 posts, 146 followers, 3 following. These are screenshot observations, NOT current live metrics. Profile claims cybersecurity training, No-Code VAPT, placement assistance, “Learn • Practice • Get Hired”. Screenshot not attached in this version. Do not conflate with SecurEyes Techno Services.', verification: 'Unverified', sourceUrl: 'https://www.instagram.com/secueyestechnologies/', provenance: 'User supplied', sample: false, fee: '', duration: '', proof: 'Screenshot profile claims; not independently verified' }, ...sampleNames.map((name, i) => ({ id: `sample-${i}`, name, handle: `@${name.toLowerCase().replaceAll(' ', '')}_demo`, website: '', location: ['Bengaluru', 'Hyderabad', 'Mumbai', 'Delhi NCR', 'Pune'][i] ?? 'India', courses: `${courses[i]}, Ethical Hacking`, contact: '', notes: 'Fictional institute for product demonstration. No real advertiser or performance is represented.', verification: 'Sample only', sourceUrl: '', provenance: 'Unknown' as const, sample: true, fee: ['₹35,000', '₹42,000', '₹29,999', '₹48,000', '₹39,000'][i] ?? '', duration: ['12 weeks', '16 weeks', '10 weeks', '6 months', '14 weeks'][i] ?? '', proof: 'Fictional demo: practical labs & mentor support' }))];
  const ads: Ad[] = Array.from({ length: 24 }, (_, i) => ({ id: `ad-${i}`, competitorId: `sample-${i % 5}`, url: '', platform: i % 3 === 0 ? 'Facebook' : 'Instagram', firstSeen: `2026-12-${String(i < 6 ? 29 - i % 3 : 3 + i % 22).padStart(2, '0')}`, lastSeen: '2026-12-31', status: i < 18 ? 'Active' : 'Inactive', format: i % 4 === 0 ? 'Video' : i % 4 === 2 ? 'Carousel' : 'Image', headline: headlines[i % 6] ?? '', primaryText: 'A fictional creative illustrating hands-on learning, mentor guidance and practical career skills. Sample copy, not a real competitor ad.', offer: ['Career-ready training', 'Free demo class', 'Certification prep', 'Placement assistance', 'Hands-on labs', 'Early-bird discount'][i % 6] ?? '', cta: ['WhatsApp', 'Learn more', 'Sign up', 'WhatsApp', 'Book a demo', 'Learn more'][i % 6] ?? '', landingPage: '', whatsapp: '', geography: ['India', 'Bengaluru', 'Hyderabad'][i % 3] ?? 'India', course: courses[i % 5] ?? '', price: ['₹35,000', '₹42,000', '₹29,999'][i % 3] ?? '', duration: '12 weeks', claims: 'Sample claim: practical labs and placement assistance. Not verified.', evidence: 'Fictional sample creative. No public ad URL or real source evidence.', provenance: 'Unknown', sample: true, hook: hooks[i % 6] ?? '', audience: 'Students and early-career professionals', painPoint: 'Gap between theory and practical experience', proof: 'Sample: hands-on labs', rationale: 'Manual sample interpretation: outcome-led headline paired with a low-friction CTA. No AI model was called. Validate against real creative evidence.', spend: '', spendSource: 'Unknown' }));
  const scenarios: Scenario[] = [0, 1, 2].map(i => ({ id: `scenario-${i}`, competitorId: `sample-${i}`, name: 'Illustrative monthly scenario', impressions: 50000 + i * 25000, ctrLow: 0.6, ctrBase: 1, ctrHigh: 1.4, conversionLow: 3, conversionBase: 5, conversionHigh: 8, confidence: 'Low', methodology: 'Fictional sample assumptions only. No real impressions, clicks or competitor leads are known. Intended to demonstrate sensitivity, not forecast a real institute.', updatedAt: '2026-12-31', sample: true }));
  const observations: Observation[] = [{ id: 'screenshot-note', competitorId: 'secueyes', url: 'https://www.instagram.com/secueyestechnologies/', text: 'User-described profile screenshot: 19 posts · 146 followers · 3 following. Not current live metrics. Original screenshot attachment needed for verification.', tags: 'Profile, Needs evidence', status: 'To review', date: '2026-12-31', provenance: 'User supplied', sample: false }, { id: 'demo-inbox', competitorId: 'sample-1', url: '', text: 'Fictional sample: compare the free demo offer with a WhatsApp-first journey.', tags: 'Free demo, Funnel', status: 'To review', date: '2026-12-30', provenance: 'Unknown', sample: true }];
  const titles = ['Instagram / Facebook ad', 'Instagram profile', 'Landing page / form', 'WhatsApp / call', 'Counselling', 'Payment / enrolment'];
  return { version: 1, competitors, ads, scenarios, observations, funnelSteps: titles.map((title, i) => ({ id: `step-${i}`, competitorId: 'sample-0', title, destination: '', friction: ['Sample: unclear course duration', 'Sample: several links', 'Sample: long enquiry form', 'Sample: no published hours', 'Unknown', 'Unknown'][i] ?? 'Unknown', responseTime: 'Unknown — no contact initiated', followUp: 'Unknown — no messages sent', evidence: 'Fictional example journey; no observed interaction.', confidence: 'Low', provenance: 'Unknown', sample: true })), evidenceSources: [{ id: 'evidence-secu', competitorId: 'secueyes', title: 'User-described Instagram profile screenshot', url: 'https://www.instagram.com/secueyestechnologies/', notes: 'Screenshot not attached; observations supplied by user. Not independently verified.', provenance: 'User supplied', sample: false }], notes: [], tags: hooks, settings: { role: 'Admin', retentionDays: 90, ownLeads: null, ownLeadSource: '' } };
}
const STORAGE_KEY = 'cyberbodha-research-v1';


function sameFields(input: unknown, parsed: unknown): boolean {
  if (input === parsed) return true;
  if (!input || !parsed || typeof input !== 'object' || typeof parsed !== 'object') return false;
  return Object.keys(input).length === Object.keys(parsed).length &&
    Object.entries(input).every(([key,value]) => sameFields(value, Reflect.get(parsed,key)));
}


export const collections = ['competitors','ads','observations','funnelSteps','scenarios','evidenceSources','notes'] as const;

// Preserve what the browser first saw. Legacy import time is not observation time.
export function captureOrigins(previous: ResearchState, next: ResearchState): ResearchState {
  const origins = [...(previous.origins ?? [])];
  const seen = new Set(origins.map(o => o.collection + ':' + o.id));
  const capturedAt = new Date().toISOString();
  for (const collection of collections) {
    for (const snapshot of [previous,next]) {
      for (const row of snapshot[collection]) {
        const key = collection + ':' + row.id;
        if (seen.has(key) || ('sample' in row && row.sample)) continue;
        if (!next[collection].some(item => item.id === row.id)) continue;
        seen.add(key);
        origins.push({collection,id:row.id,capturedAt,existing:snapshot===previous,
          provenance:'provenance' in row ? row.provenance : collection==='scenarios'?'Estimated':'Unknown',
          source:'sourceUrl' in row ? row.sourceUrl : 'url' in row ? row.url || ('evidence' in row ? row.evidence : '') : 'evidence' in row ? row.evidence : 'methodology' in row ? row.methodology : ''});
      }
    }
  }
  return {...next,origins:origins.filter(o=>collections.some(c=>c===o.collection && next[c].some(r=>r.id===o.id)))};
}

export interface ResearchProviderStore {
  load(): {data: ResearchState; error: string};
  save(data: ResearchState): string;
}

export function browserStore(storage: () => Storage = () => localStorage): ResearchProviderStore {
  let revision: string | null | undefined;
  return {
    load() {
      revision = undefined;
      try {
        const raw = storage().getItem(STORAGE_KEY);
        const input = raw === null ? createSeedState() : JSON.parse(raw);
        const data = stateSchema.parse(input);
        // Zod strips unknown fields. Never silently downgrade a newer snapshot.
        if (!sameFields(input, data)) throw Error();
        revision = raw;
        return { data, error: '' };
      } catch {
        return {data:createSeedState(), error:'Browser data unreadable. Showing read-only examples. Back up the original browser data before recovery.'};
      }
    },
    save(data) {
      if (revision === undefined) return 'Storage unavailable or unreadable. No changes saved.';
      try {
        const db = storage();
        if (db.getItem(STORAGE_KEY) !== revision) return 'Browser data changed. Reload before editing. No changes saved.';
        const raw = JSON.stringify(stateSchema.parse(data));
        db.setItem(STORAGE_KEY, raw);
        revision = raw;
        return '';
      } catch { return 'Invalid data or storage full. No changes saved.'; }
    }
  };
}
export function deleteCompetitor(data: ResearchState, id: string): ResearchState { return { ...data, competitors: data.competitors.filter(c => c.id !== id), ads: data.ads.filter(a => a.competitorId !== id), scenarios: data.scenarios.filter(s => s.competitorId !== id), funnelSteps: data.funnelSteps.filter(f => f.competitorId !== id), observations: data.observations.filter(o => o.competitorId !== id), evidenceSources: data.evidenceSources.filter(e => e.competitorId !== id), notes: data.notes.filter(n => n.competitorId !== id) }; }
export function upsert<T extends { id: string }>(list: T[], item: T): T[] { return list.some(x => x.id === item.id) ? list.map(x => x.id === item.id ? item : x) : [...list, item]; }
export function downloadText(text: string, filename: string, type = 'application/json') { const url = URL.createObjectURL(new Blob([text], { type })); const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); }
export function metadata(title: string) { const description = 'Internal cybersecurity competitor research with public-source evidence and transparent lead modelling.'; return { meta: [{ title: `${title} · CyberBodha Ad Intelligence` }, { name: 'description', content: description }, { property: 'og:title', content: `${title} · CyberBodha Ad Intelligence` }, { property: 'og:description', content: description }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }, { name: 'robots', content: 'noindex, nofollow' }] }; }
export const searchSchema = z.object({ q: z.string().optional(), competitor: z.string().optional(), platform: z.string().optional(), course: z.string().optional(), format: z.string().optional(), cta: z.string().optional(), offer: z.string().optional(), geography: z.string().optional(), status: z.string().optional(), from: z.string().optional(), to: z.string().optional(), view: z.string().optional() });

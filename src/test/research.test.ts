import { describe, expect, it } from 'vitest';
import { calculateLeads, createSeedState, deleteCompetitor, emptyScenario, safeUrl, validSpend } from '@/lib/research-store';
describe('Research integrity', () => {
  const assumptions = { impressions: 100000, ctrLow: 0.5, ctrBase: 1, ctrHigh: 2, conversionLow: 2, conversionBase: 5, conversionHigh: 10 };
  it('uses impressions × CTR × lead conversion for low/base/high', () => { expect(calculateLeads(assumptions)).toEqual({ low: 10, base: 50, high: 200 }); });
  it('never supplies leads when an assumption is missing', () => { expect(calculateLeads({ ...assumptions, impressions: null })).toBeNull(); expect(calculateLeads(emptyScenario('secueyes'))).toBeNull(); });
  it('rejects invalid and unordered percentage ranges', () => { expect(calculateLeads({ ...assumptions, ctrHigh: 101 })).toBeNull(); expect(calculateLeads({ ...assumptions, ctrLow: 3 })).toBeNull(); expect(calculateLeads({ ...assumptions, conversionLow: -1 })).toBeNull(); expect(calculateLeads({ ...assumptions, impressions: Infinity })).toBeNull(); });
  it('requires a supplied or publicly disclosed spend source', () => { expect(validSpend({ spend: '10000', spendSource: 'Unknown' })).toBe(false); expect(validSpend({ spend: '10000', spendSource: 'User supplied' })).toBe(true); expect(validSpend({ spend: '-1', spendSource: 'Publicly disclosed' })).toBe(false); });
  it('seeds SecuEyes without fictional ads or lead scenarios', () => { const data = createSeedState(); expect(data.competitors.find(c => c.id === 'secueyes')?.notes).toContain('19 posts, 146 followers, 3 following'); expect(data.ads.filter(a => a.competitorId === 'secueyes')).toHaveLength(0); expect(data.scenarios.filter(s => s.competitorId === 'secueyes')).toHaveLength(0); expect(data.ads.every(a => a.sample)).toBe(true); });
  it('deleting an institute removes its related research', () => { const next = deleteCompetitor(createSeedState(), 'sample-0'); expect(next.ads.some(a => a.competitorId === 'sample-0')).toBe(false); expect(next.scenarios.some(a => a.competitorId === 'sample-0')).toBe(false); expect(next.funnelSteps.some(a => a.competitorId === 'sample-0')).toBe(false); });
  it('does not create unsafe external links', () => { expect(safeUrl('javascript:alert(1)')).toBe(''); expect(safeUrl('https://secueyes.in')).toBe('https://secueyes.in/'); });
});

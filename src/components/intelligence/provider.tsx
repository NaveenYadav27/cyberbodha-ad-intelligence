import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { createSeedState, readResearch, writeResearch, type ResearchState, type CreativeAsset } from '@/lib/research-store';
import { toast } from 'sonner';
const ResearchContext = createContext<{ data: ResearchState; update: (fn: (data: ResearchState) => ResearchState) => void; ready: boolean; storageError: string; assets: CreativeAsset[]; addAsset: (file: File, recordId: string) => void } | null>(null);
export function ResearchProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<ResearchState>(createSeedState);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState('');
  const [assets, setAssets] = useState<CreativeAsset[]>([]);
  useEffect(() => { const saved = readResearch(); setData(saved.data); setStorageError(saved.error); setReady(true); }, []);
  const update = (fn: (current: ResearchState) => ResearchState) => { setData(current => { const next = fn(current); const error = writeResearch(next); setStorageError(error); if (error) toast.error(error); return next; }); };
  const addAsset = (file: File, recordId: string) => { if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) { toast.error('Choose an image or video.'); return; } if (file.size > 20 * 1024 * 1024) { toast.error('Choose a file smaller than 20 MB.'); return; } setAssets(current => [...current, { id: crypto.randomUUID(), recordId, name: file.name, url: URL.createObjectURL(file), kind: file.type.startsWith('image/') ? 'image' : 'video' }]); toast.info('File added for this session only. It is not saved yet.'); };
  return <ResearchContext.Provider value={{ data, update, ready, storageError, assets, addAsset }}>{children}</ResearchContext.Provider>;
}
export function useResearch() { const value = useContext(ResearchContext); if (!value) throw new Error('ResearchProvider is required'); return value; }

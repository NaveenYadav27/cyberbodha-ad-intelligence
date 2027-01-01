import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  createSeedState,
  browserStore,
  captureOrigins,
  type ResearchProviderStore,
  type ResearchState,
  type CreativeAsset,
} from "@/lib/research-store";
import { toast } from "sonner";
const ResearchContext = createContext<{
  data: ResearchState;
  update: (fn: (data: ResearchState) => ResearchState) => boolean;
  ready: boolean;
  storageError: string;
  assets: CreativeAsset[];
  addAsset: (file: File, recordId: string) => void;
} | null>(null);
export function ResearchProvider({
  children,
  store,
}: {
  children: ReactNode;
  store?: ResearchProviderStore;
}) {
  const [data, setData] = useState<ResearchState>(createSeedState);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [assets, setAssets] = useState<CreativeAsset[]>([]);
  const [backend] = useState(() => store ?? browserStore());
  const current = useRef(data);
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const active = urls.current;
    return () => {
      active.forEach((url) => URL.revokeObjectURL(url));
      active.clear();
    };
  }, []);
  useEffect(() => {
    const saved = backend.load();
    current.current = saved.data;
    setData(saved.data);
    setStorageError(saved.error);
    setReady(true);
  }, [backend]);
  const update = (fn: (current: ResearchState) => ResearchState) => {
    if (!ready) return false;
    const next = captureOrigins(current.current, fn(current.current));
    const error = backend.save(next);
    setStorageError(error);
    if (error) {
      toast.error(error);
      return false;
    }
    current.current = next;
    setData(next);
    return true;
  };
  const addAsset = (file: File, recordId: string) => {
    if (
      !file.size ||
      !["image/png", "image/jpeg", "image/webp", "image/gif", "video/mp4", "video/webm"].includes(
        file.type,
      )
    ) {
      toast.error("Choose an image or video.");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast.error("Choose a file smaller than 20 MB.");
      return;
    }
    const url = URL.createObjectURL(file);
    urls.current.add(url);
    setAssets((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        recordId,
        name: file.name,
        url,
        kind: file.type.startsWith("image/") ? "image" : "video",
      },
    ]);
    toast.info("File added for this session only. It is not saved yet.");
  };
  return (
    <ResearchContext.Provider value={{ data, update, ready, storageError, assets, addAsset }}>
      {children}
    </ResearchContext.Provider>
  );
}
export function useResearch() {
  const value = useContext(ResearchContext);
  if (!value) throw new Error("ResearchProvider is required");
  return value;
}

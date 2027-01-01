import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useResearch } from "./provider";
import { run, due } from "@/lib/agent";
import { discover } from "@/lib/agent-feed";

export function AgentSchedule() {
  const { data, ready, update, storageError } = useResearch();
  const latest = useRef({ data, ready, update, storageError });
  useEffect(() => {
    latest.current = { data, ready, update, storageError };
  });
  useEffect(() => {
    let cancelled = false,
      running = false;
    async function tick() {
      const state = latest.current;
      const at = new Date().toISOString();
      if (
        running ||
        !state.ready ||
        state.storageError ||
        !state.data.agent ||
        !due(state.data.agent, at)
      )
        return;
      running = true;
      try {
        const feed = await discover();
        if (!cancelled && latest.current.data.agent && due(latest.current.data.agent, at)) {
          latest.current.update((d) => ({ ...d, agent: run(d, feed, at) }));
        }
      } catch {
        if (!cancelled) toast.error("Daily research failed. Existing reports retained.");
      } finally {
        running = false;
      }
    }
    if (!ready || !data.agent?.daily) return;
    void tick();
    const id = setInterval(() => void tick(), 15 * 60000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [ready, data.agent?.daily]);
  return null;
}

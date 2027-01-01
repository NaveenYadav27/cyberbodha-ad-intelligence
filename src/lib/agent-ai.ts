import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { recommend } from "./agent-gateway.server";

export const selectExperiment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(z.string().min(1).max(2000))
  .handler(async ({ data, context }) => {
    const key = process.env["LOVABLE_API_KEY"];
    const model = process.env["RESEARCH_MODEL"];
    const allowed = process.env["RESEARCH_USER_IDS"]?.split(",").map((s) => s.trim());
    if (!key || !model || !allowed?.includes(context.userId))
      throw Error("Research AI unavailable");
    return recommend(data, key, model);
  });

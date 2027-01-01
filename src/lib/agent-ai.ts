import { api } from "../components/intelligence/provider";
export async function selectExperiment(key: string, context: string) {
  await api("ai", "POST", { key, context });
  location.reload();
}
export async function submitResearch() {
  const { id } = await api("jobs", "POST");
  for (let i = 0; i < 60; i++) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const { state } = await api("jobs/" + id);
    if (state === "done") {
      location.reload();
      return;
    }
    if (state === "failed") throw Error("Research failed");
  }
  throw Error("Research pending");
}

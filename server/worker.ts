import { Queue, Worker } from "bullmq";
import { pool, transaction, snapshot } from "./db";
import { schedule, finish, retryOptions } from "./jobs";
import { investigate } from "./research";
const connection = {
  host: process.env["REDIS_HOST"] ?? "127.0.0.1",
  port: 6379,
  maxRetriesPerRequest: null,
};
const queue = new Queue("research", { connection });
const worker = new Worker(
  "research",
  async (job) => {
    const id = job.data.id;
    if (
      !(await pool.query("SELECT id FROM research_jobs WHERE id=$1 AND state='pending'", [id])).rows
        .length
    )
      return;
    const { body, revision } = await snapshot(pool);
    const result = await investigate(body);
    await transaction((db) => finish(db, id, revision, result));
  },
  { connection, concurrency: 1, lockDuration: 90000 },
);
worker.on("error", () => console.error("Queue unavailable"));
queue.on("error", () => console.error("Redis unavailable"));
async function dispatch() {
  await schedule(pool, new Date().toISOString().slice(0, 10));
  const pending = await pool.query(
    "SELECT id FROM research_jobs WHERE state='pending' ORDER BY created_at LIMIT 100",
  );
  for (const { id } of pending.rows) {
    const job = await queue.getJob(id);
    if (job && (await job.getState()) === "failed") {
      await pool.query("UPDATE research_jobs SET state='failed' WHERE id=$1 AND state='pending'", [
        id,
      ]);
      await job.remove();
    } else if (!job) await queue.add("run", { id }, { ...retryOptions, jobId: id });
  }
}
let stopped = false;
async function tick() {
  try {
    await dispatch();
  } catch {
    console.error("Dispatch deferred");
  }
  if (!stopped) setTimeout(() => void tick(), 10000).unref();
}
void tick();
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, async () => {
    stopped = true;
    await worker.close();
    await queue.close();
    await pool.end();
  });

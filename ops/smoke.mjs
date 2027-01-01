// Run only against a new disposable Compose workspace.
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
const url = "http://127.0.0.1:3000/api/";
const headers = { origin: "http://localhost:3000", "x-research": "1" };
async function send(path, body) {
  const form = body instanceof FormData;
  const res = await fetch(url + path, {
    method: "POST",
    headers: { ...headers, ...(form ? {} : { "content-type": "application/json" }) },
    body: form ? body : JSON.stringify(body),
    redirect: "error",
  });
  assert(res.ok, path + " returned " + res.status);
  return res;
}
const get = async (path) => {
  const r = await fetch(url + path, { headers });
  assert(r.ok);
  return r.json();
};
assert.equal((await fetch(url + "state")).status, 401);
const login = await send("login", { username: "admin", password: process.env.ADMIN_PASSWORD });
headers.cookie = login.headers.get("set-cookie").split(";")[0];
const start = await get("state");
assert.equal(start.user.role, "admin");
if (process.argv.includes("--verify")) {
  assert(start.revision > 0);
  assert(start.body.agent.reports.length > 0);
  const asset = start.assets.find((a) => a.recordId === "stack-smoke-only");
  assert(asset);
  assert.equal((await fetch(url + "assets/" + asset.id, { headers })).status, 200);
  console.log("Report and private evidence survived restart");
} else {
  assert.equal(start.revision, 0, "Use a clean disposable workspace only");
  assert.equal(start.assets.length, 0);
  const file = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+iZl8AAAAASUVORK5CYII=",
    "base64",
  );
  const form = new FormData();
  form.set("file", new Blob([file], { type: "image/png" }), "stack-smoke-only.png");
  form.set("record", "stack-smoke-only");
  const asset = await (await send("assets", form)).json();
  const link = url + "assets/" + asset.id;
  assert.equal((await fetch(link)).status, 401);
  assert.deepEqual(Buffer.from(await (await fetch(link, { headers })).arrayBuffer()), file);
  const job = await (await send("jobs", {})).json();
  let done = false;
  for (let i = 0; i < 90; i++) {
    await wait(1000);
    const status = await get("jobs/" + job.id);
    assert.notEqual(status.state, "failed");
    if (status.state === "done") {
      done = true;
      break;
    }
  }
  assert(done, "Worker did not finish within 90 seconds");
  const updated = await get("state");
  assert.equal(updated.revision, 1);
  assert(updated.body.agent.reports.length);
  console.log("Team authentication, private evidence and worker commit passed");
}
await send("logout", {});

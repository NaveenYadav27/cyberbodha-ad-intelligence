import { createContext, useContext, useEffect, useState, useRef, type ReactNode } from "react";
import { toast } from "sonner";
import { type ResearchState, type CreativeAsset } from "@/lib/research-store";
import "./session.css";
type Workspace = {
  body: ResearchState;
  revision: number;
  assets: CreativeAsset[];
  user: { username: string; role: string };
};
export async function api(path: string, method = "GET", body?: unknown) {
  const response = await fetch("/api/" + path, {
    method,
    cache: "no-store",
    credentials: "same-origin",
    headers: {
      "X-Research": "1",
      ...(body instanceof FormData ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: body instanceof FormData ? body : JSON.stringify(body) }),
  });
  if (!response.ok)
    throw Error(
      response.status === 409
        ? "Workspace changed. Reload before saving."
        : response.status === 403
          ? "Permission denied."
          : response.status === 401
            ? "Please sign in."
            : "Request failed. Check the input and service status.",
    );
  return response.json();
}
const ResearchContext = createContext<{
  data: ResearchState;
  user: Workspace["user"];
  revision: number;
  ready: boolean;
  storageError: string;
  assets: CreativeAsset[];
  update: (fn: (current: ResearchState) => ResearchState) => Promise<boolean>;
  addAsset: (file: File, record: string, source?: string) => void;
} | null>(null);
export function ResearchProvider({ children }: { children: ReactNode }) {
  const [workspace, setWorkspace] = useState<Workspace>();
  const [ready, setReady] = useState(false);
  const [storageError, setError] = useState("");
  const saving = useRef(false);
  async function load() {
    try {
      setWorkspace(await api("state"));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReady(true);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  if (!ready) return <main className="session">Loading workspace…</main>;
  if (!workspace)
    return (
      <main className="session">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            try {
              await api("login", "POST", data);
              await load();
            } catch {
              setError("Unable to sign in. Check credentials and service availability.");
            }
          }}
        >
          <small>CYBERBODHA · AD INTELLIGENCE</small>
          <h1>Team sign in</h1>
          <label>
            Username
            <input name="username" autoComplete="username" required />
          </label>
          <label>
            Password
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          <button>Sign in</button>
          {storageError && storageError !== "Please sign in." && <p role="alert">{storageError}</p>}
        </form>
      </main>
    );
  async function update(fn: (d: ResearchState) => ResearchState) {
    if (!workspace || saving.current) return false;
    saving.current = true;
    try {
      const saved = await api("state", "PUT", {
        revision: workspace.revision,
        body: fn(workspace.body),
      });
      setWorkspace((current) => ({ ...current!, ...saved }));
      setError("");
      return true;
    } catch (e) {
      const text = (e as Error).message;
      toast.error(text);
      setError(text);
      return false;
    } finally {
      saving.current = false;
    }
  }
  async function addAsset(file: File, record: string, source = "") {
    if (!file.size || file.size > 20971520) {
      toast.error("Choose a file up to 20 MB.");
      return;
    }
    const form = new FormData();
    form.set("record", record);
    form.set("file", file);
    form.set("source", source);
    const observed = window.prompt(
      "Original observation timestamp, if known (UTC ISO format ending in Z). Leave blank if unknown.",
      "",
    );
    if (observed === null) return;
    if (observed) form.set("observed", observed);
    try {
      await api("assets", "POST", form);
      const { assets } = await api("state");
      setWorkspace((w) => w && { ...w, assets });
      toast.success("Evidence saved privately.");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  return (
    <ResearchContext.Provider
      value={{
        data: workspace.body,
        user: workspace.user,
        revision: workspace.revision,
        ready,
        storageError,
        assets: workspace.assets,
        update,
        addAsset,
      }}
    >
      {children}
    </ResearchContext.Provider>
  );
}
export function useResearch() {
  const value = useContext(ResearchContext);
  if (!value) throw Error("ResearchProvider required");
  return value;
}
export function TeamControls() {
  const { user, revision } = useResearch();
  return (
    <section className="team-controls">
      <strong>
        {user.username} · {user.role} · revision {revision}
      </strong>
      <button
        onClick={async () => {
          await api("logout", "POST");
          location.reload();
        }}
      >
        Sign out
      </button>
      <a href="/api/jobs" target="_blank" rel="noreferrer">
        Recent worker jobs (JSON)
      </a>
      {user.role === "admin" && (
        <>
          <a href="/api/audit" target="_blank" rel="noreferrer">
            Recent audit history (JSON)
          </a>
          <details>
            <summary>Add team member</summary>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const target = e.currentTarget;
                try {
                  await api("accounts", "POST", Object.fromEntries(new FormData(target)));
                  target.reset();
                  toast.success("Account created.");
                } catch {
                  toast.error("Could not create account.");
                }
              }}
            >
              <input required name="username" aria-label="New username" placeholder="Username" />
              <input
                required
                name="password"
                aria-label="New password"
                placeholder="Password (14+ characters)"
                type="password"
                minLength={14}
                autoComplete="new-password"
              />
              <select name="role" aria-label="Team role">
                <option>viewer</option>
                <option>analyst</option>
                <option>admin</option>
              </select>
              <button>Create account</button>
            </form>
          </details>
          {revision === 0 && (
            <label>
              Import a full Phase 1–3 export
              <input
                type="file"
                accept=".json"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (
                    !file ||
                    !confirm("Replace the initial research with this backup for all team members?")
                  )
                    return;
                  try {
                    await api("import", "POST", JSON.parse(await file.text()));
                    location.reload();
                  } catch {
                    toast.error(
                      "Could not import. Use a full version 1 research export on revision zero.",
                    );
                  }
                }}
              />
            </label>
          )}
          {revision === 0 && (
            <button
              onClick={async () => {
                try {
                  const raw = localStorage.getItem("cyberbodha-research-v1");
                  if (!raw) return void toast.error("No previous browser records on this origin.");
                  if (
                    !confirm(
                      "Share this browser’s full research and settings with the team in this new workspace? Keep a backup first.",
                    )
                  )
                    return;
                  await api("import", "POST", JSON.parse(raw));
                  location.reload();
                } catch {
                  toast.error("Import failed. Browser copy retained.");
                }
              }}
            >
              Import previous browser workspace
            </button>
          )}
        </>
      )}
    </section>
  );
}

import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { useResearch } from "./provider";
import { Button, ExternalSource, Field, Notice, PageHeading, Panel } from "./common";
import { extract, model, rank, run } from "@/lib/agent";
import { type Agent, initialAgent, scenario, weightsSchema, pageSchema } from "@/lib/agent-schema";
import { discover, integration } from "@/lib/agent-feed";
import { selectExperiment } from "@/lib/agent-ai";
import { downloadText } from "@/lib/research-store";
import { searchLinks } from "@/lib/campaign-source";
import "./discovery.css";
import "./opportunity-agent.css";

const now = () => new Date().toISOString();
type Result = ReturnType<typeof rank>[number];
type Save = (change: (agent: Agent) => Agent) => boolean;
const labels = {
  price: "Selling price ₹",
  margin: "Gross margin %",
  conversion: "Visitor to paid %",
  cac: "Acquisition cost ₹",
  visitors: "Visitors",
};
function Opportunity({ item, save }: { item: Result; save: Save }) {
  const [url, setUrl] = useState(item.rows.at(-1)?.ad.landingPage ?? "");
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [inputs, setInputs] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const parsed = scenario.safeParse(inputs);
  const rec = item.recommendation;
  const key = item.key;
  const linked = item.rows.some((r) => r.ad.landingPage === url) && !!url;
  async function ask() {
    setBusy(true);
    try {
      const choice = await selectExperiment({ data: item.context });
      save((a) => ({
        ...a,
        reviews: [...a.reviews, { key, at: now(), context: item.context, choice }],
      }));
    } catch {
      toast.error(
        "AI unavailable. Requires an approved signed-in researcher and configured Lovable gateway.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <article>
      <div className="agent-score">
        {item.score}
        <small> / 100</small>
      </div>
      <h3>{item.campaign}</h3>
      <p>
        {item.advertiser} · {item.confidence} evidence confidence
      </p>
      <p>
        {item.rows.length} observations · {item.variants} creative combinations · {item.repeats}{" "}
        repeats across dates
      </p>
      <details>
        <summary>Score evidence and rationale</summary>
        {item.parts.map((p) => (
          <p key={p.name}>
            <b>
              {p.name} · {p.points ?? "Unknown"} / {p.weight} · {p.confidence} confidence
            </b>
            <br />
            {p.evidence}
            <br />
            {p.reason}
          </p>
        ))}
        {item.rows.map(({ ad, origin, recordedAt, claim }, i) => (
          <section key={i}>
            <ExternalSource url={ad.url} label={ad.source + " · " + ad.libraryId} />
            <p>
              {origin} · {ad.observedAt} · recorded UTC {recordedAt ?? "unknown"}
              <br />
              {ad.creative} · {ad.copy || "Copy unknown"} · {ad.cta || "CTA unknown"}
            </p>
            {ad.landingPage && <ExternalSource url={ad.landingPage} label="Reported destination" />}
            <p>Advertiser performance claim · {claim ?? "Unknown"}</p>
          </section>
        ))}
      </details>
      <details>
        <summary>Course and landing evidence ({item.pages.length})</summary>
        {item.pages.map((p, i) => (
          <section key={i}>
            <ExternalSource url={p.page.url} label={p.page.relation} />
            <p>
              {p.origin} · {p.savedAt}
            </p>
            <p>{p.page.text}</p>
            {Object.entries(p.signals).map(([name, value]) => (
              <div key={name}>
                {name} · {value ?? "Unknown"}
              </div>
            ))}
          </section>
        ))}
        <Field label="Public page URL" value={url} onChange={setUrl} />
        {url && <ExternalSource url={url} label="Review public page" />}
        <Field
          label="Visible page text and public destination URLs"
          value={text}
          onChange={setText}
          multiline
        />
        <p>
          {linked
            ? "Matches a reported ad destination"
            : "Related course only. Excluded from destination scoring."}
        </p>
        {text && (
          <p>
            {Object.entries(extract(text))
              .filter(([, v]) => v)
              .map(([k, v]) => k + " · " + v)
              .join(" / ") || "No supported cues found"}
          </p>
        )}
        <Button
          onClick={() => {
            const page = pageSchema.safeParse({
              url,
              text,
              relation: linked ? "Ad destination" : "Related course",
            });
            if (!page.success)
              return void toast.error(
                "Enter a public HTTP(S) URL and 1–16,000 characters of visible evidence.",
              );
            if (
              save((a) => ({ ...a, pages: [...a.pages, { key, page: page.data, savedAt: now() }] }))
            )
              setText("");
          }}
        >
          Save user evidence
        </Button>
      </details>
      <details>
        <summary>Model economics ({item.scenarios.length})</summary>
        <p>
          Hypothetical inputs only. Latest saved scenario affects the score. Break-even CAC = price
          × margin. Contribution excludes overhead.
        </p>
        {item.scenarios.map((s, i) => (
          <section key={i}>
            <b>
              {s.name} · {s.savedAt}
            </b>
            <p>
              {Object.entries(s.inputs)
                .map(([k, v]) => k + " " + v)
                .join(" · ")}
            </p>
            <p>
              Modelled ·{" "}
              {Object.entries(s.estimatedINR)
                .map(([k, v]) => k + " " + (v?.toFixed(2) ?? "Unknown"))
                .join(" · ")}
            </p>
          </section>
        ))}
        <Field label="Scenario name" value={title} onChange={setTitle} />
        {Object.entries(labels).map(([k, label]) => (
          <Field
            key={k}
            label={"Assumed " + label}
            type="number"
            value={inputs[k] ?? ""}
            onChange={(v) => {
              const next = { ...inputs };
              if (v === "") delete next[k];
              else next[k] = Number(v);
              setInputs(next);
            }}
          />
        ))}
        {parsed.success ? (
          <p>
            Estimated revenue ₹{model(parsed.data).revenue.toFixed(2)} · contribution ₹
            {model(parsed.data).contribution.toFixed(2)} · break-even CAC ₹
            {model(parsed.data).breakEvenCAC.toFixed(2)}
          </p>
        ) : (
          <p>Enter all five assumptions. Use 0–100% and a positive whole visitor count.</p>
        )}
        <Button
          disabled={!parsed.success || !title.trim() || title.length > 80}
          onClick={() => {
            if (
              parsed.success &&
              save((a) => ({
                ...a,
                models: [
                  ...a.models,
                  { key, name: title.trim(), inputs: parsed.data, savedAt: now() },
                ],
              }))
            ) {
              setTitle("");
              setInputs({});
            }
          }}
        >
          Save scenario
        </Button>
      </details>
      <details open>
        <summary>CyberBodha experiment · {rec.basis}</summary>
        <p>
          Appeal · {rec.appeal}
          <br />
          Possible audience · {rec.audience}
          <br />
          Apparent path · {rec.strategy}
        </p>
        <p>
          {rec.experiment}
          <br />
          Measure · {rec.metric}
        </p>
        <Button disabled={busy} onClick={ask}>
          {busy ? "Reviewing…" : "Request AI selection"}
        </Button>
        <p>
          Shares course, CTA, extracted cues, channel types and variation count with Lovable AI.
        </p>
      </details>
    </article>
  );
}

export function OpportunityAgent() {
  const { ready } = useResearch();
  return ready ? <AgentBody /> : <p>Loading research…</p>;
}
function AgentBody() {
  const { data, ready, update } = useResearch();
  const agent = data.agent ?? initialAgent();
  const [weights, setWeights] = useState(agent.weights);
  const [keywords, setKeywords] = useState(agent.keywords.join(", "));
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [domain, setDomain] = useState("");
  const results = useMemo(() => rank(data), [data]);
  const save: Save = (change) =>
    update((d) => ({ ...d, agent: change(d.agent ?? initialAgent()) }));
  async function research() {
    setBusy(true);
    try {
      const feed = await discover();
      if (save((a) => run({ ...data, agent: a }, feed, now())))
        toast.success("Research queue and daily report updated.");
    } catch {
      toast.error(
        "Research could not refresh. Check feed availability and validation. Previous evidence retained.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="discovery opportunity">
      <PageHeading
        eyebrow="INDIA · PUBLIC RESEARCH"
        title="Opportunity agent"
        description="Rank marketing experiments using observable evidence. No competitor profit or customer outcomes are verified."
      >
        <Button variant="primary" disabled={!ready || busy} onClick={research}>
          {busy ? "Checking sources…" : "Run research"}
        </Button>
      </PageHeading>
      <Notice>
        {integration
          ? "Public snapshot and configured research feed"
          : "Bundled India snapshot only. No live feed configured."}{" "}
        Library searches open externally. Rechecking saved evidence never extends the observation
        period. Unknowns add no points. Longevity alone cannot establish profitability.
      </Notice>
      <Panel
        title="Research plan"
        subtitle="Daily runs check on app open and every 15 minutes while open. One report per UTC date, latest seven dates retained."
      >
        <div className="panel-padding">
          <div className="discovery-actions">
            <Button disabled={!ready} onClick={() => save((a) => ({ ...a, daily: !a.daily }))}>
              {agent.daily ? "Pause daily research" : "Enable daily research"}
            </Button>
            <Link className="text-link" to="/ads" search={{ view: "discovery" }}>
              Capture public ad
            </Link>
            {agent.reports.map((r) => (
              <Button
                key={r.at}
                onClick={() => downloadText(r.json, "research-" + r.at.slice(0, 10) + ".json")}
              >
                Report · {r.at.slice(0, 10)}
              </Button>
            ))}
          </div>
          <details>
            <summary>Keywords and score weights</summary>
            <Field label="Keywords, separated by commas" value={keywords} onChange={setKeywords} />
            <div className="discovery-grid">
              {Object.entries(weights).map(([k, v]) => (
                <Field
                  key={k}
                  label={k}
                  value={v}
                  type="number"
                  min={0}
                  max={100}
                  onChange={(s) => setWeights({ ...weights, [k]: Number(s) })}
                />
              ))}
            </div>
            <Button
              onClick={() => {
                const words = [
                  ...new Set(
                    keywords
                      .split(",")
                      .map((w) => w.trim())
                      .filter(Boolean),
                  ),
                ];
                if (
                  !weightsSchema.safeParse(weights).success ||
                  !words.length ||
                  words.length > 40 ||
                  words.some((w) => w.length > 80)
                )
                  return void toast.error(
                    "Use whole weights totalling 100 and 1–40 keywords of up to 80 characters.",
                  );
                if (save((a) => ({ ...a, keywords: words, weights })))
                  toast.success("Plan saved. Run research to refresh tasks and report.");
              }}
            >
              Save plan · {Object.values(weights).reduce((a, b) => a + b, 0)} / 100
            </Button>
          </details>
          <details>
            <summary>Task queue · {agent.tasks.length}</summary>
            <Field label="Optional Google search domain" value={domain} onChange={setDomain} />
            <p>
              Google searches by advertiser or domain. Use the task keyword to inspect results. No
              matching feed result means coverage is unknown.
            </p>
            {agent.tasks
              .slice()
              .sort((a, b) => a.priority.localeCompare(b.priority))
              .map((t) => {
                const links = searchLinks(t.keyword, "", domain);
                const patch = (values: Partial<typeof t>) =>
                  save((a) => ({
                    ...a,
                    tasks: a.tasks.map((row) => (row.id === t.id ? { ...row, ...values } : row)),
                  }));
                return (
                  <details key={t.id}>
                    <summary>
                      {t.priority} · {t.keyword} · {t.source} · {t.status} · {t.evidence.length}{" "}
                      references
                    </summary>
                    <p>
                      Latest discovery {t.discoveredAt ?? "unknown"} · created {t.createdAt} ·
                      checked {t.checkedAt} · {t.confidence} confidence ·{" "}
                      {t.advertisers.join(", ") || "Advertiser unknown"}
                    </p>
                    <ExternalSource
                      url={t.source === "Meta" ? links.meta : links.google}
                      label={"Open " + t.source + " India"}
                    />
                    {t.evidence.map((url) => (
                      <div key={url}>
                        <ExternalSource url={url} />
                      </div>
                    ))}
                    <p>Next · {t.next}</p>
                    <div className="discovery-actions">
                      <Button
                        onClick={() =>
                          patch({ priority: t.priority === "High" ? "Normal" : "High" })
                        }
                      >
                        Toggle priority
                      </Button>
                      <Button
                        onClick={() =>
                          patch(
                            t.status === "Reviewed"
                              ? { status: "Investigating", next: "Review public source" }
                              : { status: "Reviewed", next: "Check for new evidence on next run" },
                          )
                        }
                      >
                        {t.status === "Reviewed" ? "Reopen" : "Mark reviewed"}
                      </Button>
                    </div>
                  </details>
                );
              })}
          </details>
        </div>
      </Panel>
      <Field
        label="Filter rankings by advertiser, campaign or course"
        value={query}
        onChange={setQuery}
      />
      {!results.length && (
        <Notice>
          Run research to discover campaigns from the public snapshot or approved feed without
          entering an ad.
        </Notice>
      )}
      <div className="discovery-results">
        {results
          .filter((r) =>
            [r.advertiser, r.campaign, r.course]
              .join(" ")
              .toLowerCase()
              .includes(query.toLowerCase()),
          )
          .map((item) => (
            <Opportunity key={item.key} item={item} save={save} />
          ))}
      </div>
    </div>
  );
}

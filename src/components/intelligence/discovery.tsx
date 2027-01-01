import observations from "@/lib/india-observations.json";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  blankCapture,
  categories,
  identity,
  searchLinks,
  type Capture,
} from "@/lib/campaign-source";
import { campaigns, parseBulk, prepare } from "@/lib/campaigns";
import { downloadText } from "@/lib/research-store";
import { useResearch } from "./provider";
import { Button, ChoiceField, ExternalSource, Field, Notice, PageHeading, Panel } from "./common";
import "./discovery.css";

export function Discovery() {
  const { data, update, ready } = useResearch();
  const [course, setCourse] = useState("");
  const [keyword, setKeyword] = useState("");
  const [website, setWebsite] = useState("");
  const [draft, setDraft] = useState(blankCapture);
  const [mode, setMode] = useState("history");
  const [bulk, setBulk] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<ReturnType<typeof prepare>>();
  const links = searchLinks(course, keyword, website);
  const reports = campaigns(data, course, keyword);
  const courses = Array.from(
    new Set([...categories, ...data.ads.flatMap((a) => a.captures?.map((r) => r.course) ?? [])]),
  );
  function open(tab: string) {
    setMode(tab);
    setPreview(undefined);
    setError("");
  }
  function change(key: keyof Capture, value: string) {
    const ref = key === "url" ? identity(value) : undefined;
    setDraft((d) => ({
      ...d,
      [key]: value,
      ...(ref ? { source: ref.source as Capture["source"], libraryId: ref.id } : {}),
    }));
    setPreview(undefined);
    setError("");
  }
  function field(key: keyof Capture, label: string, multiline = false) {
    return (
      <Field
        label={label}
        value={draft[key]}
        type={key === "observedAt" ? "date" : "text"}
        multiline={multiline}
        onChange={(v) => change(key, v)}
      />
    );
  }
  function review() {
    try {
      setError("");
      setPreview(prepare(data, mode === "bulk" ? parseBulk(bulk) : [draft]));
    } catch (e) {
      setPreview(undefined);
      setError(e instanceof Error ? e.message : "Check input");
    }
  }
  async function commit() {
    if (!preview || !await update(() => preview.next)) return;
    toast.success(preview.accepted.length + " observations saved to the team workspace");
    setDraft(blankCapture());
    setBulk("");
    setKeyword("");
    setCourse("");
    open("history");
  }
  return (
    <div className="discovery">
      <PageHeading
        eyebrow="PUBLIC AD RESEARCH · INDIA"
        title="Campaign discovery"
        description="Find a public ad, verify its India listing and record what you saw."
      >
        <Link to="/ads" search={{}} className="text-link">
          Back to Ad Library
        </Link>
      </PageHeading>
      <Panel
        title="Search public libraries"
        subtitle="Open the source in a new tab. Confirm India and the advertiser before capture."
      >
        <div className="panel-padding">
          <div className="discovery-grid">
            <ChoiceField label="Course" options={courses} value={course} onChange={setCourse} />
            <Field label="Meta keywords or institute" value={keyword} onChange={setKeyword} />
            <Field
              label="Google advertiser domain"
              value={website}
              onChange={setWebsite}
              hint="Use a bare domain, or enter an advertiser name on Google."
            />
          </div>
          <div className="discovery-actions">
            <ExternalSource label="Meta Ad Library · India" url={links.meta} />
            <ExternalSource label="Google Ads Transparency Center · India" url={links.google} />
          </div>
          <p className="muted-text">
            Course and keywords also filter saved observations. Google searches advertisers and
            domains. No collection runs automatically.
          </p>
        </div>
      </Panel>
      <div className="discovery-actions">
        <Button
          variant={mode === "history" ? "primary" : "secondary"}
          onClick={() => open("history")}
        >
          Compare & report
        </Button>
        <Button
          variant={mode === "single" ? "primary" : "secondary"}
          onClick={() => {
            if (!draft.url && course) change("course", course);
            open("single");
          }}
        >
          Capture ad
        </Button>
        <Button variant={mode === "bulk" ? "primary" : "secondary"} onClick={() => open("bulk")}>
          Import CSV / JSON
        </Button>
        {!bulk && (
          <Button
            onClick={() => {
              open("bulk");
              setBulk(JSON.stringify(observations, null, 2));
            }}
          >
            Review 2 InfosecTrain ads
          </Button>
        )}
      </div>
      {mode !== "history" ? (
        <Panel
          title={mode === "bulk" ? "Review a batch" : "Record an India observation"}
          subtitle="Public links are references. All entries are user supplied. Leave unobserved optional fields blank."
        >
          <div className="panel-padding">
            {mode === "single" ? (
              <div className="form-grid">
                {field("url", "Public Meta or Google creative URL")}
                {field("libraryId", draft.source + " library / creative ID")}
                {field("advertiser", "Advertiser as listed")}
                {field("observedAt", "Observed in India on")}
                {field("course", "Course")}
                {field("campaign", "Your campaign grouping")}
                {field("creative", "Creative description or asset reference", true)}
                {field("copy", "Ad copy", true)}
                {field("cta", "CTA")}
                {field("landingPage", "Landing page URL")}
                <ChoiceField
                  label="Enquiry"
                  value={draft.enquiry}
                  options={["Unknown", "WhatsApp", "Form"]}
                  onChange={(v) => change("enquiry", v || "Unknown")}
                />
                {field("enquiryUrl", "WhatsApp or form URL")}
                {field("notes", "Researcher notes", true)}
              </div>
            ) : (
              <>
                <p>
                  Up to 500 rows, 2 MB. Use the CSV headings as JSON keys in an array. IDs must be
                  strings. Use Meta or Google, IN, YYYY-MM-DD and Unknown, WhatsApp or Form.
                </p>
                <div className="discovery-actions">
                  <Button
                    onClick={() =>
                      downloadText(
                        Object.keys(blankCapture()).join(",") + "\r\n",
                        "campaigns.csv",
                        "text/csv",
                      )
                    }
                  >
                    CSV template
                  </Button>
                  <Button
                    onClick={() =>
                      downloadText(JSON.stringify([blankCapture()], null, 2), "campaigns.json")
                    }
                  >
                    JSON template
                  </Button>
                  <input
                    type="file"
                    accept=".csv,.json"
                    aria-label="Select import file"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      setPreview(undefined);
                      setBulk("");
                      setError("");
                      if (!file) return;
                      if (file.size > 2000000) {
                        setError("Maximum 2 MB");
                        return;
                      }
                      try {
                        setBulk(await file.text());
                      } catch {
                        setError("File could not be read");
                      }
                    }}
                  />
                </div>
                <Field
                  label="CSV or JSON"
                  multiline
                  value={bulk}
                  onChange={(v) => {
                    setBulk(v);
                    setPreview(undefined);
                    setError("");
                  }}
                />
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <div className="discovery-actions">
              <Button disabled={!ready} onClick={review}>
                Validate & preview
              </Button>
            </div>
            {preview && (
              <>
                <Notice>
                  {preview.accepted.length} new observations · {preview.skipped} duplicates skipped
                  · {preview.next.competitors.length - data.competitors.length} new advertisers.
                  Matching names link to existing non-sample profiles.
                </Notice>
                <div className="discovery-preview">
                  {preview.accepted.map((r, i) => (
                    <p key={i}>
                      {r.observedAt} · {r.advertiser} · {r.campaign} · {r.creative} ·{" "}
                      <ExternalSource url={r.url} label={r.libraryId} />
                    </p>
                  ))}
                </div>
                <Button variant="primary" disabled={!preview.accepted.length} onClick={commit}>
                  Confirm India observations & save
                </Button>
              </>
            )}
          </div>
        </Panel>
      ) : (
        <>
          <Panel
            title={"Campaign comparison · " + reports.length}
            subtitle="Grouped by advertiser and your campaign label. Variations count distinct creative, copy and CTA combinations in this selection."
            action={
              <Button
                disabled={!reports.length}
                onClick={() =>
                  downloadText(
                    JSON.stringify(
                      {
                        generatedAt: new Date().toISOString(),
                        filters: { course, keyword },
                        method:
                          "Estimated leads only. Round impressions × CTR% × conversion% for each bound. No verified performance.",
                        reports,
                      },
                      null,
                      2,
                    ),
                    "campaign-report.json",
                  )
                }
              >
                Export report
              </Button>
            }
          >
            <div className="panel-padding">
              {!reports.length && (
                <Notice>
                  No matching public observations. Capture an ad or clear the search filters.
                </Notice>
              )}
              <div className="discovery-results">
                {reports.map((group) => (
                  <article key={group.key}>
                    <h3>
                      {group.advertiser} · {group.campaign}
                    </h3>
                    <p>
                      {group.first} – {group.last} · {group.observations.length} observations ·{" "}
                      {group.variations} variations
                    </p>
                    {group.observations.map(({ userCapture: r, journey }, i) => (
                      <details key={i} open={i === 0}>
                        <summary>
                          {r.observedAt} · {r.source} · {r.cta || "CTA unknown"}
                        </summary>
                        <ExternalSource url={r.url} label={"Public reference · " + r.libraryId} />
                        <p>
                          User observation · {r.course} · {r.creative}
                        </p>
                        <p>{r.copy || "Copy unknown"}</p>
                        <p>{journey.join(" → ")}</p>
                        {r.notes && <p>Research notes · {r.notes}</p>}
                        <Button
                          onClick={() => {
                            setDraft({ ...r, observedAt: blankCapture().observedAt });
                            open("single");
                          }}
                        >
                          Record another observation
                        </Button>
                      </details>
                    ))}
                    <p>Estimates only · low / base / high</p>
                    {!group.estimates.length && <p>Unknown until assumptions are supplied.</p>}
                    {group.estimates.map(({ assumptions: s, estimatedLeads: v, libraryId }) => (
                      <p key={s.id}>
                        {libraryId} · {s.name} ·{" "}
                        {v ? [v.low, v.base, v.high].join(" / ") : "Incomplete"} · {s.confidence}{" "}
                        confidence · {s.methodology}
                      </p>
                    ))}
                    <Link
                      className="text-link"
                      to="/lead-intelligence"
                      search={{ competitor: group.competitorId }}
                    >
                      Model assumptions for an ad
                    </Link>
                  </article>
                ))}
              </div>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}

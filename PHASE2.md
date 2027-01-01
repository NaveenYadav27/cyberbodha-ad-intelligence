# Phase 2 engineering report

## Scope and review

Based on the inspected head of [PR #1](https://github.com/NaveenYadav27/cyberbodha-ad-intelligence/pull/1), fca4992. That PR was open and unmerged when this branch was cut. The upstream main comparison includes its prerequisite commit. Review Phase 2 alone with `git diff fca4992..HEAD`. Review Phase 1 first. No managed schema, secrets, generated routes or history changes.

The existing TanStack Ad Library route exposes `/ads?view=discovery`. Sidebar and vault links lead to the same view. All persistence uses the Phase 1 provider and browser key. New optional capture arrays live on ads. Scenarios optionally reference the internal ad ID. Legacy documents require no rewrite. Public captures are shown in the vault and a separate comparison timeline, excluded from the fixed December demo charts.

## Public observations

On January 1, 2027 (India), the [Google public domain search](https://adstransparency.google.com/?region=IN&domain=infosectrain.com) led to two image disclosures for Azpirantz Technologies LLP. Both detail pages indicated India and December 31, 2026 as last shown. Both creatives displayed Infosectrain.com and an enrollment CTA.

| Public reference | Observed creative | Limits |
| --- | --- | --- |
| [ISO/IEC 42001](https://adstransparency.google.com/advertiser/AR09274789323738185729/creative/CR17633882042192101377?region=IN) | AI auditing course with a blue AI tile | Inspected one of five listed variations |
| [Data Protection Officer](https://adstransparency.google.com/advertiser/AR09274789323738185729/creative/CR03631381560139186177?region=IN) | Privacy training with an instructor portrait | Inspected the visible image |

Use **Campaign discovery → Review 2 InfosecTrain ads → Validate & preview** to inspect the bundled JSON before confirming. There is no automatic seed or upload. These are two public creatives from one advertiser. Research group labels are analyst choices. Original platform campaign structure, exact click destinations, enquiry routes, current activity and performance remain unknown. The material includes short excerpts and descriptions. No ad was clicked and no enquiry was sent.

## Discovery and evidence workflow

1. Pick a course and enter keywords. [Meta Ad Library](https://www.facebook.com/ads/library/?country=IN&ad_type=all&active_status=active) opens with India and active ad parameters. Google accepts a bare domain or an advertiser search in its own interface. Confirm the source filters, training relevance and identity manually. Meta deep links were unit tested only. No live Meta record was verified.
2. Paste an HTTPS Meta library detail URL with a numeric id or a Google advertiser/AR…/creative/CR… URL. The form extracts the source and ID. Record the India date, creative description, advertiser, course and a research group. Add copy, CTA, landing URL, enquiry type, evidence URL and notes when observed. Do not include private enquiry data. File attachments in the original vault remain temporary.
3. For bulk work download a template. Use a UTF-8 CSV with matching headers or an array of JSON objects. Required keys are advertiser, source, libraryId, url, observedAt, country, course, campaign and creative. Keep IDs as strings. Use IN and YYYY-MM-DD. Optional keys are copy, cta, landingPage, enquiry, enquiryUrl and notes. Use Unknown, Form or WhatsApp. Maximum 500 observations and 2 MB per batch. CSV parsing uses csv-parse. Review errors and duplicates before the single browser write.
4. Source and ID identify an ad. Canonical URLs remove tracking parameters. Exact normalized repeat rows are skipped. Changes including new dates append observations. Ambiguous non-sample names, conflicting owners, legacy URL collisions and invalid rows stop the entire batch. Name matching ignores case and repeated whitespace. Verify matches before committing because unrelated entities can share a name. A vault record can still be manually deleted along with its history.
5. Comparison groups by advertiser and normalized research label. It counts distinct descriptions, copy and CTA combinations within the filter. These counts are sensitive to transcription differences. Each observation maps ad → landing page → enquiry with explicit unknowns. Export includes the public references, user captures, filter settings and linked estimates. Form and WhatsApp URLs remain user reports. The system performs no network validation of destination content.
6. In Lead Intelligence select the advertiser and optional public ad. Supply impressions and ordered low/base/high CTR and conversion percentages, confidence and methodology. Each result rounds impressions × CTR / 100 × conversion / 100. The export includes the scenario assumptions and timestamp. No measured performance is inferred. Ad-level scenarios may appear in multiple research groups for the same ad. Do not sum across groups.

## Verification

- TypeScript noEmit and production Vite/Nitro build passed. Large chunk and bundler warnings remain.
- Vitest passed 45 tests across four suites. The 24 Phase 2 cases cover search links, URL and ID checks, invalid data and atomic rejection, CSV and JSON parsing, deduplication, history, manual field preservation, storage reload, migration preview, both enquiry paths, filtering, comparisons, linked estimates and the two public records. Test fixtures are isolated from the application.
- New TypeScript modules pass ESLint. Source lint with Prettier disabled reports zero errors and eight Fast Refresh warnings. Phase 1 repository-wide formatting debt remains.
- Headless Edge in a fresh profile exercised manual capture, validation, confirmation, reload and report export with synthetic data. Capture, comparison and bulk views had zero document-level horizontal overflow at 390, 768 and 1440 CSS pixels. The optional two-record bundle was checked separately in Vitest.

## Risks and rollback

The app does not scrape or manage personal accounts. External library parameters can change. Link syntax does not establish authenticity, country, completeness or ownership. Public disclosures may expire. Browser storage has quota, access and concurrent-write limits. No cloud collaboration or immutable server audit trail is introduced. Keep exports secure.

Back up full research JSON before rollout and before rollback. Close the draft before merge or revert only the Phase 2 commit through a new PR after merge. Retain the original browser value separately. The Phase 1 unknown-field protection may open a Phase 2 snapshot read-only. Recover using the compatible build or restore a verified pre-upgrade backup in an isolated profile after preserving subsequent observations. Never reset unreadable data. No database rollback is needed.

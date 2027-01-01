# Phase 1 engineering audit and release notes

Baseline 49435d1 on main. This PR is a local integrity and migration preparation release. Keep team rollout disabled. No user research was uploaded or migrated.

## Existing application

React and TanStack Start render ten file routes. The root wraps the shared AppShell and Outlet in QueryClientProvider and ResearchProvider. Filters use route search state. The query client does not synchronize research. The browser hydrates one Zod-validated version 1 JSON document after rendering seed data. Competitor IDs connect ads, observations, evidence references, scenarios, funnel steps and notes. Tags are separate strings. Deleting a competitor cascades through these collections in memory.

| Screen | Baseline status | Scope and limitations |
| --- | --- | --- |
| Overview | Functional locally | Derived summaries include fictional examples. Never interpret a mixed dashboard as market totals. |
| Directory | Functional locally | Profile CRUD, verification labels, sources and contact fields. SecuEyes is user-described and unverified. |
| Ad Library | Partial | Metadata, filtering, views, dates, claims and spend source checks work. Binary attachments are temporary. |
| Creative Analysis | Functional manually | Editable ad fields and rationale. No AI or external verification. |
| Funnel Mapper | Partial | Step editing and evidence text work. Attachments disappear on reload. |
| Lead Intelligence | Functional locally | Scenario assumptions, sensitivity and rounded ranges. No competitor actuals. |
| Comparison | Functional locally | Compares stored profiles and research. No independent verification. |
| Research Inbox | Partial | Capture and archive work. Files are session-only. |
| Reports | Functional locally | Print and HTML brief export use local records. Exported files require separate access controls. |
| Settings | Mixed | JSON export, reset and own-lead entry work. Role and retention are UI preferences only. |

Supabase browser and server scaffolding exists. Start attaches bearer tokens to server functions and applies CSRF middleware. The auth middleware checks token claims and subject when invoked. Research uses neither protected server functions nor authenticated database calls. Generated public types list no tables or functions. Drizzle schema is blank. This is repository evidence only. Deployed policies, buckets and accounts were unavailable for inspection.

## Findings and changes

- **High risk of losing local data.** A failed read previously fell back to writable examples. The injectable browser store now refuses writes after invalid JSON, unknown fields or an inaccessible read. It checks the previous raw value before writes. Save failures keep the draft and suppress success feedback. This check cannot serialize simultaneous writes in two tabs. Use one editing tab.
- **No team security boundary.** Anyone with access to the browser profile or same-origin script execution can read or alter research. Role selection grants no cloud capability. Full JSON exports can include contacts, personal notes and internal lead counts. Store them privately.
- **Attribution.** The provider captures the initial source, provenance and UTC capture time on successful saves. Existing rows are flagged as legacy. Capture time is never a reconstructed observation time. Edits preserve the original snapshot. Deletion removes associated snapshots. Browser clocks and JSON can be modified. This is not an immutable audit log.
- **Files.** Session previews reject empty files, restrict declared MIME types to JPEG, PNG, GIF, WebP, MP4 and WebM, retain the 20 MiB cap and release object URLs on provider teardown. MIME declarations are untrusted. No private storage or durable attachment transfer is enabled. Keep originals separately.
- **Estimation.** Model impressions-ctr-conversion-v1 rounds impressions × CTR / 100 × conversion / 100 separately for low, base and high. All seven inputs must be explicit, finite and nonnegative. Percentages must be ordered within 0–100. Impressions must be safe integers. Sensitivity is preview-only. Saved scenarios use baseline inputs and new saves use UTC timestamps. Spend requires a decimal amount and an explicit public or user source. Observed, user supplied, estimated and unknown remain separate labels. No performance data was collected.
- **Migration.** Settings downloads a local review file. The original full export remains separate. Preview checks duplicate IDs per collection, parent references, links, ad date order, spend and model inputs. It excludes samples, children of sample competitors, browser settings, standalone tags and binary files. Review excluded counts and retain the full backup. User-supplied seed observations remain unverified. The typed import function is deliberately disconnected from the UI pending a trusted gateway. It requires verified user and matching admin membership, requests an empty destination revision and checks the receipt. Client checks cannot enforce access or server idempotency.

## Required Lovable editor work before team rollout

Use the connected project editor to provision these changes and regenerate types. The session had no Lovable schema messaging tool. No managed migrations, generated sources or secrets are included in this change.

1. Provision authenticated teams and memberships with unique team/user pairs. Restrict membership management and migration to admins. Enforce team-scoped reads for members, writes for analysts and admins, and no access for anonymous or unrelated identities. Apply row-level security to every research and association table, including insert and update checks. Bind all child references to their team and parent.
2. Implement append-only source and scenario revisions with server-assigned actor, UTC creation time and model version. Reject changes to original attribution and team ownership. Validate payloads independently. Store legacy timestamps as supplied metadata.
3. Create a private evidence bucket with team and record scoped object policies, unique immutable paths, verified file signatures, size limits and short-lived authorized reads. Test revoked membership and cross-team object access. Never expose a privileged key to the browser.
4. Implement the TeamGateway transaction with authenticated identity, empty revision precondition, operation ID and payload binding. Retry identical requests with the same receipt. Reject changed payloads and roll back partial writes. Connect sign-in, team selection and a separate asynchronous shared provider only after policy tests pass.
5. In staging use two teams and admin, analyst, viewer and anonymous sessions. Exercise direct reads, inserts, updates, deletes, membership escalation, forged attribution, storage and concurrent retries. Compare every imported ID, source, assumption and count against the reviewed file. Keep the browser backup until sign-off.

## Verification on Windows

Bun installed the frozen lockfile. Device Guard blocked generated executable shims, so validation used the packages' Node entry points.

| Check | Result |
| --- | --- |
| TypeScript noEmit | Passed after tightening test fixture indexing |
| Vitest | 21 passed across three suites. Baseline covered root route and seven research tests. Added 13 storage, attribution, estimation, migration and mock authorization cases. |
| ESLint full repository | Failed with 5,996 auto-fixable errors and eight warnings. No broad formatting rewrite applied. |
| ESLint src with Prettier rule disabled | Zero errors, eight Fast Refresh warnings |
| Production Vite and Nitro build | Passed. Large chunk and bundling configuration warnings remain. |
| Headless Edge | All ten routes rendered a heading at 390, 768 and 1440 CSS pixels with no document-level horizontal overflow. Automated smoke check only. Modal usability and visual accessibility remain unverified. |
| Live authorization, migration and private storage | Blocked pending managed backend. Mock gateway tests cannot certify database policies. |

## Rollback and recovery

Before rollout, download full JSON and retain original files. If storage is unreadable, copy the raw cyberbodha-research-v1 value using browser storage tools before any reset. Never substitute the displayed examples. On a stale-write warning, preserve draft text separately and reload the latest saved state.

Before merge close the PR to abandon rollout. After merge use a new revert PR and redeploy the prior build. Preserve raw JSON first because older readers may strip optional origins on save. Validate a backup in an isolated browser profile before restoring it to the same origin and key with other tabs closed. Check counts, source links and scenario outputs before resuming edits. No database rollback is needed for this PR. For a future failed cloud import disable writes, preserve the operation receipt and reconcile the team transaction in Lovable before retrying.

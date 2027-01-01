# Phase 4 · Independent architecture

## Release decision

**Draft. Production readiness is unverified.** This change branches from 4d45fad, the inspected head of PR #3, which includes PRs #1 and #2. Compare against that commit to review only Phase 4. No earlier PR was changed. No deployment, platform API activation or automatic merge was performed.

The web process, worker, model, database, object store, queue, build and recovery tools require no Lovable workspace, authentication, keys, proxy, SDK or hosted service. The Vite integration now uses the TanStack Start, Tailwind and React plugins directly. Previous generated Supabase source remains unreferenced, excluded from TypeScript and omitted from the Docker context. The old tracked environment file is untracked on this branch. No historical secrets were rewritten. Rotate any previously exposed credentials independently. The old hosted project binding, telemetry and browser scheduler were removed. Historical reports describe earlier architectures.

## Start on a clean machine

Use Linux containers, Docker Engine or Docker Desktop with recent Docker Compose v2 or newer, and Node.js 24 for the bootstrap and host-side smoke checks. Run from the repository root. First installation needs access to the container and package registries. The model download is separate. The app can run without a downloaded model.

```sh
node ops/setup.mjs
docker compose --env-file .env.stack config --quiet
docker compose --env-file .env.stack up -d --build --wait --wait-timeout 240
docker compose --env-file .env.stack ps -a
```

Open [http://localhost:3000](http://localhost:3000). Use username **admin** and the generated ADMIN_PASSWORD in the private .env.stack file. The setup script refuses to overwrite an existing file. Store a protected recovery copy. Avoid printing the resolved Compose configuration or sharing logs containing credentials. Changing ADMIN_PASSWORD later does not change an existing account. APP_ORIGIN must match the exact browser origin. The default web port binds only to loopback. Do not publish the data services.

For optional local model selection run the following once the model service is running.

```sh
docker compose --env-file .env.stack exec ollama ollama pull qwen2.5:1.5b
docker compose --env-file .env.stack exec ollama ollama list
```

Use the agent's **Request AI selection** button on an existing result. To use a different installed model set AI_MODEL in .env.stack. To enable optional model selections in scheduled runs add RESEARCH_ENABLE_AI=true. Recreate web and worker after configuration changes. The worker can request up to five uncached experiment choices per run. No inference is needed for the evidence score. Ollama is the implemented adapter. Other model backends can implement AIProvider.select and register in provider() without modifying scoring. Strict structured output accepts only a bounded audience, experiment and positioning choice. No free-form model content can populate competitor leads, spend, revenue, profit or sales. Scenario results remain hypothetical and use explicit inputs.

For development use Bun 1.5.0 to install the frozen lockfile, with Node 24 to run the project. Run the infrastructure and API through Compose as above. To use Vite hot reload instead of the built client, configure APP_ORIGIN=http://localhost:5173 on web and recreate web, then run `bun install --frozen-lockfile` and `npm run dev -- --port 5173 --strictPort`. The Vite proxy forwards /api to the independent API on port 3000. Restore the normal APP_ORIGIN when returning to the built app.

## Architecture and access

| Service | Responsibility |
| --- | --- |
| web | Node 24, Hono API and TanStack SSR, static client, authentication, edit conflict checks and evidence streaming |
| migrate | One-shot PostgreSQL owner process. Advisory lock, checksummed SQL migrations, grants and initial admin |
| db | PostgreSQL 17. A single team workspace, immutable revisions, hashed sessions, accounts, evidence metadata, audit events and job ledger |
| worker | Independent BullMQ consumer and dispatcher. Uses the same PostgreSQL workspace and research functions as the browser |
| redis | Persistent BullMQ delivery with AOF and no eviction. Pending work can be regenerated from SQL |
| objects | Private RustFS S3-compatible object storage with a named volume. No public bucket policy or published endpoint |
| ollama | Internal inference service with a separate model cache volume |

Compose also provides a volume permission initializer and an archive helper under the maintenance profile. Image digests are pinned. See [RustFS Docker instructions](https://docs.rustfs.com/en/installation/container/docker) for its non-root volume conventions.

Settings shows account, revision, job history and sign-out. Admins can provision new accounts and view recent audit history. Account identity comes from an opaque HTTP-only SameSite Strict session, with an eight-hour expiry and Secure cookies on HTTPS origins. The server stores a token digest. Passwords use salted scrypt. Mutations require an exact Origin and X-Research header. Login throttling is in-process. The legacy role label in settings grants no access.

| Operation | Viewer | Analyst | Admin |
| --- | --- | --- | --- |
| Read team research, private evidence and job statuses | Yes | Yes | Yes |
| Edit research, upload evidence, request experiments and manual jobs | No | Yes | Yes |
| Manage accounts, settings, daily schedule, initial import, audit access and retries | No | No | Yes |

Authorization is enforced by the API for one shared team. This is not multi-tenant row-level isolation. Database runtime grants are separate from migration ownership. Access to the database owner or infrastructure credentials bypasses application policy. There is no public signup or password recovery email. To revoke an account, use the controlled administrator database console to disable the account and delete its sessions in a transaction. Provision a replacement using a second administrator. Preserve at least one active administrator.

## Data migration and evidence

1. Back up the previous browser's complete version 1 JSON using Settings. The filtered migration preview is intentionally incomplete. Retain old browser values and any original files. Prior temporary attachments cannot be recovered from JSON.
2. Start a fresh database and sign in before the first edit or research run. At revision zero an admin may import the previous same-origin browser value or a complete JSON file from a different origin. This is an explicit team-wide import. Review private notes, settings and prior source labels first. Use only trusted exports. The server rejects stale revisions, invalid schemas and silently stripped fields. It preserves legacy origin records and records the import actor. Historical browser attribution remains user-controlled.
3. Compare record counts, public references, scenario inputs and observation dates. The legacy standalone worker's .research-output files remain separate archives. No unattended merge or browser deletion occurs.
4. Upload original files through the research forms. Uploads are stored immediately, including when the containing draft is later cancelled. Evidence uses random object keys, signature and type checks, a 20 MiB cap, a SHA-256 digest, researcher ID, record reference, supplied source link when available, optional observation time and database capture timestamp. Downloads require an active team session and verify the digest. A missing observation timestamp remains unknown. Application resets retain evidence and agent history. Database triggers reject history, evidence and audit updates or deletes. They do not replace off-site immutable backups.

SQL files live under db/migrations. Do not edit applied migrations. Append a new numbered file and take a backup before upgrades. Stop writers, rebuild the image, run the migrate service and restart the stack. The shared workspace uses a JSONB version 1 document, row locking, revision comparison and a full history snapshot per change. Reload and reconcile a stale draft instead of overwriting another writer. All source dates and report timestamps remain distinct. Large histories will require retention planning. The HTTP request cap is 21 MiB. Object storage and SQL are separate systems. A failed metadata transaction can leave an unreferenced private object requiring reconciliation.

## Research, outbound policy and job recovery

The previous public Google India snapshot and manual Meta/Google discovery workflows remain. No new ad claims or measured outcomes were added. The independent worker performs the searches against the snapshot and an optional approved public JSON feed. It does not retrieve live Meta or Google library results directly. Use RESEARCH_PUBLIC_FEED for a reviewed HTTPS endpoint and RESEARCH_APPROVED_PAGES for comma-separated exact HTTPS URLs eligible for static inspection. Never put credentials in these URLs. Only matching reported landing pages are inspected.

The public request transport requires exact configured destinations and HTTPS, blocks credentials, fragments, nonstandard ports and IP literals, validates all DNS answers and pins a validated address while retaining the original hostname for TLS. It refuses redirects, omits cookies, bounds decoded data and timeouts, and does not execute scripts or follow page links. Internal PostgreSQL, Redis, S3 and Ollama use separately configured service addresses. Keep all service endpoint settings under operator control. Enforce an independent network egress policy before public deployment. See [OWASP SSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).

Enable daily research in Opportunity agent as an admin. The worker checks every ten seconds and inserts one unique UTC date slot when enabled. It catches the current date on restart without manufacturing missed observations. Browser polling displays manual job completion. Closing the browser does not stop the job. The worker uses four attempts with exponential backoff. Duplicate delivery cannot commit a completed job again. A concurrent edit causes a fresh attempt against the current revision. A failed job is retained in PostgreSQL.

```sh
docker compose --env-file .env.stack logs --tail 100 worker redis
docker compose --env-file .env.stack restart redis worker
docker compose --env-file .env.stack exec -T db psql -U postgres -d research -c "SELECT id,state,created_at,revision FROM research_jobs ORDER BY created_at DESC LIMIT 20"
docker compose --env-file .env.stack exec -T worker node --import tsx scripts/research.ts
```

The last command deliberately queues a new manual job. For a failed job fix the source or service first, then use the authenticated admin endpoint POST /api/retry/{job-uuid} with the normal origin and X-Research: 1 header. A pending job missing from Redis is automatically re-enqueued. Do not delete the database or flush a shared Redis instance. Inspect the audit log and resulting report revision after recovery.

## Backup, restore and rollback

Use a POSIX shell with Docker Compose, tar support in the app image and sha256sum on the host. Run from the project root. Schedule a maintenance window. Block any additional writers and stop any external clients before backup. The script pauses the web and worker, takes a PostgreSQL custom dump, stops the object server, archives its named volume, checksums both files and restarts services through an exit trap. Check service health afterward.

```sh
sh ops/backup.sh
RESTORE_PROJECT=restore-drill01 sh ops/restore.sh backups/YYYYMMDDTHHMMSSZ
```

Store encrypted off-host copies of the backup, trusted checksums, the matching revision, .env.stack, model identifiers and recovery instructions separately. Redis and model caches are rebuildable. Only restore trusted archives. Restore refuses an existing target project or labeled volumes. It creates an isolated database and object volume, restores without old grants, invalidates sessions, reapplies migrations and grants, then checks the latest revision and every evidence checksum. The original stack is retained. Stop the original web and worker before starting the recovered project on the same port. Use the same restore project name for all subsequent Compose commands.

```sh
docker compose --env-file .env.stack stop web worker
docker compose --project-name restore-drill01 --env-file .env.stack up -d --wait
```

Verify accounts, revision, histories, object access, reports and job states before allowing writes. Stop the restored project and resume the original if verification fails. Never use down -v for rollback. For releases restore the matching pre-upgrade backup and application image to fresh volumes. Earlier browser-only builds cannot consume this database. Keep the original Phase 1–3 backup available and separately preserve newer data. Avoid rewriting published Git history.

## Test evidence and release gates

- Frozen dependency installation passed. The production Vite build succeeded. A direct request to the built SSR handler returned 200. An unsigned API state request returned 401. The built client and server JavaScript scan found no legacy gateway, Supabase endpoint or hosted cron secret references.
- TypeScript passed. Six Vitest suites passed, **91 tests** total. All 69 earlier cases remain, with the gateway fixture adapted to Ollama's chat response and a Node-compatible shared setup. The 22 new tests use embedded PostgreSQL via PGlite, Node HTTP handlers and controlled fixtures. They cover migration replay and checksums, immutable attribution, role enforcement, session invalidation, concurrent writes, duplicate worker delivery, failed-job retry, database export and restore, DNS and IP restrictions, file signatures, bounded model output and Compose wiring. They do not exercise real Redis delivery, object storage or model weights.
- Targeted ESLint passed with two React Fast Refresh warnings. The historical repository formatting debt is outside this verification. Reproduce using `node node_modules/typescript/bin/tsc --noEmit`, `node node_modules/vitest/vitest.mjs run --maxWorkers=2` and `npm run build`.
- Docker Compose v5.8.1 accepted the configuration including the maintenance profile. Registry digests and shell syntax were checked. This Windows host had no Docker engine or WSL installation. The named pipe probe failed. The actual Linux image build, networked PostgreSQL grants, full container startup, Redis/BullMQ processing, RustFS transfers, Ollama inference, whole-stack restart and real dump/volume restore remain unverified.
- On a disposable Linux runner with an empty project, no .env.stack and port 3000 free, run `sh ops/integration.sh`. It generates temporary credentials, starts Compose, checks authenticated and unauthenticated evidence access with a synthetic test file, waits for a real worker commit, restarts services, verifies persistence and runs a backup and isolated restore drill. Volumes remain available for inspection. Run an additional live Ollama selection after pulling the chosen model. No production readiness claim is made.

Before deployment add TLS termination, restricted S3 service credentials instead of the local stack's storage administrator, managed secrets, centralized throttling, malware scanning, operational monitoring, tested credential rotation and disaster recovery. Confirm that all production feeds are authorized and policy-compliant.

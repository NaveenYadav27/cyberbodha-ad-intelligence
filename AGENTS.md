# CyberBodha independent architecture
Keep the application, AI, authentication, storage, jobs, tests and recovery self-hostable. Use versioned SQL under db/migrations and never rewrite published history. Keep secrets outside the repository.

## Application architecture
- Use TanStack file routes for each research screen and a shared dashboard shell; this keeps navigation independently addressable.
- Use the shared research provider and PostgreSQL revision checks. Preserve version 1 local snapshots for explicit migration.
- Keep lead modelling in a pure tested function and never derive competitor actual leads; estimates require explicit ordered percentage assumptions.

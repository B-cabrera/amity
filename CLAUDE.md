# Amity

iOS friend-matching app. pnpm monorepo: `backend/` (Express 5, Drizzle, Supabase), `frontend/` (Expo Router, NativeWind; see `frontend/AGENTS.md`), `validation/` (shared zod schemas and the API route map). Node version is in `.nvmrc`.

## Workflow

- Work on a branch, never on `main`. Commit in small, logical commits.
- Run `pnpm check` (prettier check, lint, typecheck, tests) before every push.
- One PR per piece of work, small enough to review in about 10 minutes. The description covers what changed, what to test in the simulator, and the risks.
- Never push to or merge into `main`. The user merges; the planner thread reviews workers' PRs first.
- Answer review comments by pushing new commits to the same branch.
- Stop and ask before:
  - migrations or anything else run against the live Supabase project
  - Supabase dashboard settings
  - `.env` files or secrets
  - new dependencies
  - big design decisions
- Only one agent at a time runs the simulator, Metro, or the smoke script against Supabase.

## Public repo

This repo is public. Never commit secrets, real phone numbers or OTP codes (use fictional 555-01xx numbers in tests), or `docs/` (gitignored, stays local).

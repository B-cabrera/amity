# Amity

iOS friend-matching app. pnpm monorepo: `backend/` (Express 5, Drizzle, Supabase), `frontend/` (Expo Router, NativeWind; see `frontend/AGENTS.md`), `validation/` (shared zod schemas and the API route map). Node version is in `.nvmrc`.

## Workflow

- Work on a branch, never on `main`. Commit in small, logical commits.
- Run `pnpm check` (prettier check, lint, typecheck, tests) before every push.
- One PR per piece of work, small enough to review in about 10 minutes.
- Never force-push or rebase a pushed branch. To catch up with `main`, merge it in.
- Never push to or merge into `main`. The user merges; the planner thread reviews workers' PRs first.
- Answer review comments by pushing new commits to the same branch.
- Stop and ask before:
  - migrations or anything else run against the live Supabase project
  - Supabase dashboard settings
  - `.env` files or secrets
  - new dependencies
  - big design decisions
- Only one agent at a time runs the simulator, Metro, or the smoke script against Supabase.

## Commits

One short lowercase line saying what the commit does, then a blank line and the co-author trailer for the model that wrote it:

```
store avatar path on users + cache photos by path + avatar_required error code

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

- Start with a lowercase verb (add, fix, move, show, stub). No `feat:`-style prefixes, no capital letter, no trailing period.
- Join related changes with `+`. Use `w/` for "with".
- Keep it under about 100 characters. Add a body only if the reason isn't obvious from the diff.
- Each commit should pass `pnpm check` on its own.

## Branches

Short kebab-case names for the work, like `m1-about` or `fix-otp-resend`.

## Pull requests

- **Title:** the same style as a commit. `main` squash-merges, so the title becomes the commit on `main`. Planned milestone work can start with its label, like `m1 groundwork B1: …`.
- **Description:** fill in `.github/pull_request_template.md`. GitHub pre-fills it for PRs made in the web UI; with `gh` or other tools, copy it in yourself.
  - Write in plain words for someone who hasn't seen the work.
  - Say what you checked and how. If you didn't check something, say so.
  - If there is nothing to check in the simulator, say why.
  - Take screenshots of UI changes. Attach them to the PR if your tool can; otherwise save them in `docs/walkthroughs/<date>-<branch>/` (local only) and say so. PRs are public: no real phone numbers or codes on screen.
- **Updates:** when later commits or checks change what the description says, edit the description to match.

## Public repo

This repo is public. Never commit secrets, real phone numbers or OTP codes (use fictional 555-01xx numbers in tests), or `docs/` (gitignored, stays local).

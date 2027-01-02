# AGENTS.md

## What this is

The records behind RTC's Country Ban Map, and the tools that check them. `README.md` says how it works.

- Every record needs a date and a source, and nothing on it may be invented
- `npm run types` and `npm test` have to pass

## Conventions

- Never add co-author trailers, "Generated with" lines, session links or any other AI attribution to commits, pull requests, issues or files
- Use Conventional Commits with a scope where it helps, such as `feat(maps): ...` or `fix: ...`
- Keep commit messages to the title. Add a short body only when the reason is not clear without it
- Work on a branch such as `feat/search` or `fix/nav-clicks`, never on `main`, and don't rewrite the history of `main`
- Don't get around the commit hook with `--no-verify`

The full text is in [CONTRIBUTING.md](https://github.com/RTC-Media-Holdings-LLC/.github/blob/main/CONTRIBUTING.md) of the organization.

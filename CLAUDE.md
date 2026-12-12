# Instructions for Claude Code

You are building the SkyRelief Sentinel website from this kit.

1. Read `MASTER_PROMPT.md` completely before doing anything. It is the specification. Follow it exactly.
2. `data/facts.json` is the only source of truth for names, numbers, awards and claims. Never add a fact that isn't in it. Never use anything in `facts.json → excluded_until_proven`.
3. Copy `data/*` into `src/data/`, `assets/*` into `src/assets/`, `docs/*` into `public/docs/`, and `scripts/slop-lint.sh` into the project.
4. Work in the order given in MASTER_PROMPT Part N. Commit after each step.
5. Run `bash scripts/slop-lint.sh src` before every commit and `bash scripts/slop-lint.sh dist` after every build. Both must pass.
6. Do not ask the team for design opinions; the prompt makes those decisions. Ask only when a TODO blocks you, and keep building around it (MASTER_PROMPT Part M).
7. All team members are minors. Never publish their phone numbers, addresses, birthdays or personal emails, even if they appear in other files.
8. When finished, write `QA.md` (Part K results) and `CHANGES.md` (any deviations, with reasons).

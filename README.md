# SkyRelief Sentinel website kit

Everything Claude Code needs to build the Skylab Dynamics website.

## How to use

1. Unzip this folder and open it in a terminal.
2. Run `claude` (Claude Code) inside the folder. It reads `CLAUDE.md` automatically.
3. Say: "Build the website exactly as specified in MASTER_PROMPT.md."
4. When it finishes, check `QA.md` and `CHANGES.md`, then deploy to Vercel or Netlify.

## What's inside

| Path | What it is |
|---|---|
| `CLAUDE.md` | Short rules Claude Code loads automatically |
| `MASTER_PROMPT.md` | The full specification: truth rules, design system, banned patterns, where each visual style goes, every page's copy, form spec, features, accessibility, torture tests, definition of done |
| `data/facts.json` | The only source of facts for the site, plus the list of claims that must not appear |
| `data/evidence.json` | Every proof item with title, date, file and alt text |
| `data/build-log.csv` | 63 dated work sessions from the CREST Gantt chart (231 hours) |
| `data/drop-error.csv` | Measured drop error at 8 release heights |
| `assets/photos/` | Build and hardware photos from your files |
| `assets/evidence/` | CREST and Conrad emails, hand-drawn wiring diagram, Mission Planner screenshot |
| `assets/team/` | Photos of Arjun, Amanat and Veer |
| `assets/team/unconfirmed/` | Two portraits from the IRIS deck, probably Aarav and Abhinav. Rename them `aarav-jalan.jpg` and `abhinav-patro.jpg` once you've confirmed who is who |
| `docs/` | Verified one-page brief, 5-page concept and prototyping guide, and the support-letter template |
| `scripts/slop-lint.sh` | Fails the build if banned design patterns or unverified claims appear |

## Supply these before launch

The site builds without them and hides the missing parts:

- Team email address and domain
- Instagram link
- Founder portraits (see `assets/team/unconfirmed/`) and Abhinav's school
- CREST award date and IRIS outcome
- The 20 test-flight videos (YouTube links, numbered and dated)
- Captions for the three failure-log panels (what broke and what you changed)
- Roadmap target dates
- Confirmed SkyRelief roles for Arjun, Amanat and Veer
- How big the "target zone" was in the 19/20 test
- A thrust-stand re-measurement before publishing any thrust, efficiency or payload-limit numbers

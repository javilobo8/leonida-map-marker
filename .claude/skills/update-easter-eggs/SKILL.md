---
name: update-easter-eggs
description: Use when asked to look for, research, refresh, verify or publish new GTA VI easter eggs for the Leonida map in this repository (for example "busca easter eggs nuevos", "actualiza los easter eggs", "súbelos a la web"), or when public/easter-eggs.json needs new research.
---

# Update the easter egg list

## Overview

The research is already automated: `npm run eggs:update` runs headless Claude
calls limited to web search/fetch, validates the answers against a schema and
merges them into `public/easter-eggs.json` without ever deleting an egg. Your
job is to drive it, curate the result, publish it and report without spoilers.
Do not research easter eggs yourself in this conversation; the pipeline does it
better, in parallel and for less.

Where to look is in `scripts/easter-eggs/sources.ts`: hub pages every run
re-reads first, sites that work for single eggs, sites that always block
bots, and the themes that `--focus auto` rotates through.

## Quick reference

| Step | Command | Notes |
| --- | --- | --- |
| Research pass | `npm run eggs:update -- --focus auto` | 6–10 min, ~5–9 USD estimated; picks the theme searched least recently |
| General pass | `npm run eggs:update` | hub pages + broad searches, no theme |
| Retry a pass whose discovery hit its cap | same command `--budget 12` | the log shows `Error: descubrimiento: … error_max_budget_usd` |
| Re-merge a saved run (free) | `npm run eggs:update -- --replay data/easter-eggs/runs/<file>.json` | when a run saved its answer but the merge failed |
| Review (spoilers inside) | `npm run eggs:review` | compares with `HEAD`; `--fix-links` drops dead sources |
| Merge a duplicate | `npm run eggs:merge -- <published-id> <new-id>` | keeps the published id, the other becomes an alias |
| Re-date eggs (free) | `npm run eggs:dates` | when a run log says `Fechas de descubrimiento sin actualizar`; never while a pass runs |
| Live check | see step 5 | |

## Procedure

1. **Preflight** (read-only):
   - `git status --short` and `git fetch origin && git status -sb`. Only the
     paths listed in step 4 are ever staged; everything else in the tree
     (the owner keeps files like `image.png` there) stays out.
   - If `main` is behind `origin/main`, fast-forward first: `git merge --ff-only origin/main`.
   - If there is a lock or a run in progress (`pgrep -af easter-eggs/update.ts`), wait for it.
     Each run rewrites the dataset at the end.
   - `claude --version` must work (the pipeline calls the CLI).

2. **Research: two passes, one after the other**, unless the owner asks for
   something else:
   - Each is `npm run eggs:update -- --focus auto 2>&1 | grep -v '^Progreso' > <scratchpad>/eggs-N.log`, with `run_in_background`.
   - Wait with an until-loop on the log for `Guardado en|^Error:`.
   - Each pass picks the next theme by itself.
   - Never run two passes at once.
   - Never edit `public/easter-eggs.json` while one runs: the run overwrites it when it finishes.
   - Never use `--verbose`: it prints the searches and pages, which name the eggs.
   - Tell the owner once that a pass looks idle for several minutes by design: progress lines only show counts, so nothing gets spoiled.
   - After saving, each pass dates the eggs from their sources' publication dates (no model, no cost). The log's `Fechas de descubrimiento:` line gives the count; if it says `sin actualizar`, run `npm run eggs:dates` once both passes are done.

3. **Review and curate.** Run `npm run eggs:review` and work through each section:
   - **Integridad.**
     - `bien` means it compared with `HEAD`. A line about "sin versión anterior" means the comparison didn't run: find out why before going on.
     - Lines starting with `✗` block publishing. Fix them, or use `--replay` from `data/easter-eggs/runs/`.
     - Lines starting with `⚠` (an egg no longer confirmed) need a look, not a fix by default.
   - **Duplicates.** For each similar-name pair, and for each area listing where a NUEVO egg sits next to older ones, print both records:
     ```bash
     node -e "const d=require('./public/easter-eggs.json');for(const id of process.argv.slice(1)){const e=d.eggs.find(x=>x.id===id);console.log(id,'|',e.name.en,'\n  start:',e.start.en,'\n  summary:',e.summary.en)}" <id-a> <id-b>
     ```
     - Same place and the same idea (same encounter, object or chain): it is a duplicate. Merge with `npm run eggs:merge -- <the one already published> <the NUEVO one>`.
     - Both are NUEVO: keep the one with the exact pin, or with more different sites.
     - Same landmark but a different secret: keep both.
     - Matching summaries and shared source sites are the signal. A shared place word in the name is not.
     - A NUEVO egg alone in its area never shows up in the area listing. Print it anyway and grep the whole dataset for its key words (place, object, character) before calling it unique.
     - `eggs:merge` keeps the description with more different sites. If the published egg covers more than the NUEVO one (two things where the new one has one), merging would drop part of it: keep both.
   - **Spoilers.** The review checks new eggs and published eggs whose visible text changed. A flagged word that says where to look (garage, poster, radio, tower, motel room) is fine. A word that says what it is (the creature, character, film, object or reward) must go:
     - rewrite that egg's `label` (and `start` if needed) in both `es` and `en` with a small node edit of `public/easter-eggs.json`;
     - keep it short and neutral: place plus a neutral noun.
   - **Dead links.** If any are reported, run `npm run eggs:review -- --fix-links`.
   - **Hub suggestions.** Add each suggested page to `HUB_PAGES` in `scripts/easter-eggs/sources.ts`.
   - **Blocked sites.** Sites that run reports call blocked (`grep -o '[^.]*403[^.]*' data/easter-eggs/runs/<new files>`) go in `BLOCKED_SITES`.
   - Run `npm run eggs:review` again until Integridad is `bien` and nothing is left to decide.

4. **Publish** if the dataset changed (new eggs, or updates such as confirmations):
   - Stage by path only:
     ```bash
     git add public/easter-eggs.json scripts/easter-eggs/sources.ts
     git diff --cached --name-only   # only those paths
     ```
     Never use `git add -A`, `git add .` or `commit -a`.
   - Write the commit message without egg names: it is public and would spoil them. Example: `Add N easter eggs (themes: <short theme names>)`, plus counts and the attribution trailer the session requires.
   - `git fetch origin && git status -sb` must show `ahead 1`, not behind. If behind, stop and ask: there is no authority to rebase.
   - `git push origin main`. Pages deploys every push to `main`.

5. **Verify live:**
   ```bash
   SHA=$(git rev-parse HEAD)
   until ID=$(gh run list --workflow pages.yml --commit "$SHA" --limit 1 --json databaseId --jq '.[0].databaseId') && [ -n "$ID" ]; do sleep 5; done
   gh run watch "$ID" --exit-status
   curl -fsS "https://javilobo8.github.io/leonida-map-marker/easter-eggs.json?v=$(date +%s)" | sha256sum
   git show HEAD:public/easter-eggs.json | sha256sum
   ```
   - The two hashes must match.
   - If they don't, wait a few minutes for the CDN and check again, up to about three times. Then report the mismatch.

6. **Report to the owner, in Spanish, with counts only.**
   - Include:
     - the themes searched (short generic names);
     - new / updated / merged / total;
     - confirmed vs unconfirmed;
     - the estimated cost;
     - the commit and that the live file matches.
   - No egg names, no descriptions, no search queries and no source titles: the owner plays the game and the guide is spoiler-free on purpose. List the spoiler-free labels only if asked.

## Common mistakes

| Mistake | Instead |
| --- | --- |
| Searching the web yourself for eggs | run `eggs:update`; it reads the hubs, verifies and writes both languages |
| Two passes in parallel | one after the other (lock + each run rewrites the file) |
| Treating a quiet log as stuck | progress lines are filtered by design; check `pgrep -af "claude -p"` |
| Merging two different secrets at one landmark | merge only same place + same idea |
| Keeping the new id when merging | keep the published id; people's progress is stored under it |
| `git add -A` | stage `public/easter-eggs.json` (and `sources.ts`) by path |
| Naming eggs in the report or commit | counts and generic theme names only |

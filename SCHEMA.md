# Data Structure & JSON Schema Specification (`SCHEMA.md`)

All structured review datasets in `reviews/` conform to **JSON Schema Draft 2020-12** and are verified programmatically via `repro/verify_reviews.mjs` (AJV + `ajv-formats` + live `git rev-parse` checks).

## 1. Directory & File Formats

| File | Format | Schema | Contents |
|---|---|---|---|
| `reviews/playtest_sessions.jsonl` | UTF-8 JSON Lines (1 JSON object / line) | `reviews/schema/playtest_session.schema.json` | 16 persona-stratified playtest sessions across `v1.0.0-launch` (5), `v1.0.1-hotfix` (5), and `v1.1.0-liveops` (6) |
| `reviews/issues_and_bugs.json` | UTF-8 JSON | `reviews/schema/issue_bug.schema.json` | 20 version- & scene-anchored items (`BUG-001`..`BUG-008` automated repro bugs + `UX-009`..`UX-020` commercial economy/retention/UX findings) |
| `reviews/version_diff_matrix.json` | UTF-8 JSON | `reviews/schema/version_diff.schema.json` | Quantitative cross-version convergence matrix (`v1.0.0-launch -> v1.0.1-hotfix -> v1.1.0-liveops`) |
| `repro/repro-report.json` | UTF-8 JSON | Verified by `verify_reviews.mjs` | Live Playwright worktree execution results for all 8 bugs (reproduced on buggy tag, fixed on `v1.1.0-liveops`, console/page error counts, PNG paths) |

## 2. Version & Scene Anchor Contract
Every playtest session and every issue/bug record MUST bind directly to verifiable repository artifacts:

- **`git_tag`**: One of `v1.0.0-launch`, `v1.0.1-hotfix`, `v1.1.0-liveops` (real Git Annotated Tags in this repository).
- **`commit_sha`**: Exact 40-character hexadecimal Git commit SHA matching `git rev-parse <git_tag>^{commit}`:
  - `v1.0.0-launch` -> `9f006141eabac7e8a06585bd8885dc164d38c919`
  - `v1.0.1-hotfix` -> `c5437449175884e5b49d6c7aab3bb482d4748664`
  - `v1.1.0-liveops` -> `799b4d90d6089bb619c4734b582fd43277391653`
- **`scene_id`**: Canonical enum mapped to `game-target/src/types.ts` (`SceneId`):
  - `ftue` — First-Time User Experience 3-step onboarding funnel
  - `outpost` — Base construction queue & tech discount economy
  - `battle` — Live Canvas2D orbital tower-defense arena & speed toggle
  - `shop` — Sandbox First-Recharge pack, Flash Discount sale, and Season Pass track
  - `gacha` — 90-pull hard-pity Orbital Supply banner & daily rollover
  - `settlement` — High-wave season leaderboard settlement & `localStorage` autosave persistence
- **`ui_selector`**: Exact DOM CSS selector present in the target scene (e.g., `#btn-inventory`, `#discount-ribbon`, `#btn-speed-toggle`, `#btn-claim-pass-xp`).
- **`repro_id`** (required non-null for all `kind == "reproducible_bug"` items): `REPRO-BUG-001` .. `REPRO-BUG-008`, cross-checked against `repro/repro-report.json`.
- **`screenshots`**: Relative paths to genuine Playwright-captured PNGs (`repro/screenshots/BUG-00X-repro.png` and `repro/screenshots/BUG-00X-fixed.png`), verified non-empty and valid PNG magic bytes (`89 50 4E 47`) by `verify_reviews.mjs`.

## 3. Player Persona Taxonomy (`persona.archetype`)
1. `f2p_optimizer` — Zero-spend player tracking alloy efficiency, hard-pity preservation, and Season Pass value
2. `mid_spender` — Sandbox First-Recharge & Flash Sale buyer testing payment idempotency and bundle UX
3. `hardcore_strategist` — High-wave tower-defense player verifying 1x/2x combat determinism and leaderboard persistence
4. `newbie_ftue` — First-time commander evaluating onboarding flow, tooltip clarity, and soft-lock risks
5. `mobile_viewport_commuter` — Narrow/compact viewport tester (`390x844` / `1280x720`) auditing UI overlap and tap targets
6. `returning_veteran` — Multi-day session player checking daily rollover behavior, build queue refunds, and LiveOps stability

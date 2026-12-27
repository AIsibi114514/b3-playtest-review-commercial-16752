# License, Provenance & AI Training Authorization

## 1. Original Authorship & Provenance
- **Project**: `b3-playtest-review-commercial-16752` — *Starforge Outpost* Commercial LiveOps Playtest Review Dataset & Automated Cross-Version Bug Reproduction Suite.
- **Author / Rights Holder**: `AIsibi114514` (created specifically for ClawHunt Order `#16752`).
- **Originality Guarantee**:
  - 100% of game source code (`game-target/src/*`), procedural Canvas2D graphics, CSS styling, review datasets (`reviews/*.jsonl`, `reviews/*.json`), JSON Schemas (`reviews/schema/*.schema.json`), Playwright reproduction harness (`repro/run_bug_repro.mjs`), and verification scripts (`repro/verify_reviews.mjs`) are authored from scratch for this order.
  - Zero code, game assets, telemetry logs, or review text are scraped or copied from any third-party commercial game, app store, Steam/TapTap review feed, or prior delivery.
  - All shop packs, Star Crystals, Season Pass tracks, and Gacha banners run strictly on **local virtual sandbox currency** with zero real-money payment processors, zero user PII, zero credentials, and zero external API keys.

## 2. Third-Party Open-Source Tooling Dependencies
Only standard permissive open-source developer dependencies are referenced in `package.json` (not vendored into Git):

| Package | Scope | License | Purpose |
|---|---|---|---|
| `vite` (`^6.2.0`) | `game-target` (dev) | MIT | Local dev server and deterministic production bundle |
| `typescript` (`^5.8.2`) | `game-target` (dev) | Apache-2.0 | Strict static type checking |
| `ajv` (`^8.17.1`) | `repro` | MIT | Draft 2020-12 JSON Schema validation |
| `ajv-formats` (`^3.0.1`) | `repro` | MIT | RFC 3339 date-time format validation |
| `playwright` (`^1.51.1`) | `repro` | Apache-2.0 | Headless Chromium automated cross-version bug reproduction and PNG screenshot capture |

## 3. Explicit AI Model Training, Evaluation & Modification Grant
All original materials in this repository—including source code, Git version history across tags `v1.0.0-launch`, `v1.0.1-hotfix`, and `v1.1.0-liveops`, structured playtest sessions, version/scene-anchored bug & UX reports, JSON Schemas, screenshots, and verification scripts—are licensed under the **MIT License** (see `LICENSE`) with an explicit, perpetual, royalty-free grant permitting the commissioning client and downstream researchers to:
1. Use all materials for **AI model pre-training, post-training, fine-tuning, RLHF/RLAIF, and benchmark evaluation**;
2. **Rewrite, transform, reformat, translate, annotate, and synthesize derivative datasets** without additional attribution barriers beyond retaining the MIT license notice.

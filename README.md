# Starforge Outpost — Commercial LiveOps Playtest Review Dataset & Automated Bug Repro Suite (ClawHunt #16752)

A complete, 100% original **B3 Commercial LiveOps Playtest Review** package built for ClawHunt Order `#16752` (`B3 试玩评审·商业化上线项目·困难·#07740`). It pairs a runnable multi-release browser strategy tower-defense & LiveOps economy game (**Starforge Outpost**, tagged across `v1.0.0-launch`, `v1.0.1-hotfix`, and `v1.1.0-liveops`) with **16 persona-stratified playtest sessions**, **20 version- and scene-anchored issues/bugs**, **3 Draft 2020-12 JSON Schemas**, **8 cross-version Playwright automated bug reproductions** (with 16 before/after PNG screenshots), and full supply-capacity and AI-training provenance documentation.

> **Sandbox Compliance Notice**: All monetization surfaces (First-Recharge Double Pack, Flash Alloy Bundle, Season Pass, 90-Pull Supply Gacha) run strictly on local virtual sandbox currency with zero real-money billing, zero personal data, and zero third-party copyright assets.

---

## 1. Repository Structure

```text
b3-playtest-review-commercial-16752/
├── README.md                              # Overview, release tag anchors, and reproducible verification steps
├── SCHEMA.md                              # Draft 2020-12 data format & version/scene anchor specification
├── SUPPLY_CAPACITY.md                     # Monthly supply volume (4-6 sets/month) & expandable commercial genres
├── LICENSE                                # MIT License
├── LICENSE_AND_PROVENANCE.md              # 100% original provenance & explicit AI training/eval/rewrite grant
├── game-target/                           # Runnable Vite + TypeScript + Canvas2D commercial-architecture game
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── index.html
│   └── src/                               # types.ts / engine.ts / main.ts / styles.css
├── reviews/
│   ├── schema/
│   │   ├── playtest_session.schema.json   # Draft 2020-12 schema for player sessions
│   │   ├── issue_bug.schema.json          # Draft 2020-12 schema for anchored issues/bugs
│   │   └── version_diff.schema.json       # Draft 2020-12 schema for release convergence matrix
│   ├── playtest_sessions.jsonl            # 16 multi-persona playtest sessions across 3 release tags
│   ├── issues_and_bugs.json               # 20 version/scene-anchored items (8 reproducible bugs + 12 UX/economy items)
│   └── version_diff_matrix.json           # Quantitative cross-version convergence matrix
└── repro/
    ├── package.json                       # ajv, ajv-formats, playwright
    ├── run_bug_repro.mjs                  # Real git-worktree + Playwright cross-version repro harness (8/8 bugs)
    ├── verify_reviews.mjs                 # AJV schema + git rev-parse + screenshot + repro-report verifier
    ├── screenshots/                       # 16 real Playwright PNG screenshots (BUG-001..008 before/after)
    └── repro-report.json                  # Machine-readable cross-version verification report
```

---

## 2. Anchored Release Tags & Commit SHAs

| Git Annotated Tag | Exact Commit SHA | Release Role | Tracked Reproducible Bugs |
|---|---|---|---|
| `v1.0.0-launch` | `9f006141eabac7e8a06585bd8885dc164d38c919` | Commercial Launch Build | `BUG-001`, `BUG-002`, `BUG-003`, `BUG-004` reproduced |
| `v1.0.1-hotfix` | `c5437449175884e5b49d6c7aab3bb482d4748664` | Day-3 LiveOps Hotfix & Promo Patch | `BUG-005`, `BUG-006`, `BUG-007`, `BUG-008` introduced & reproduced |
| `v1.1.0-liveops` | `799b4d90d6089bb619c4734b582fd43277391653` | Season 1 Stability Release | **All 8/8 bugs (`BUG-001`..`BUG-008`) verified fixed** |

---

## 3. Reproducible Verification Commands

Run in a clean checkout with Node.js `>= 20` and Chromium/Chrome available for Playwright:

```bash
# 1. Typecheck and build the latest runnable commercial game target (v1.1.0-liveops)
cd game-target
npm ci
npm run typecheck
npm run build

# 2. Run all 8 cross-version Playwright bug reproductions via real git worktrees
cd ../repro
npm ci
node run_bug_repro.mjs

# 3. Validate all 3 JSON Schemas, 16 JSONL reviews, 20 anchored issues, Git tags/SHAs, PNGs & repro-report
node verify_reviews.mjs
```

Expected passing checks:
- `game-target`: `tsc --noEmit` and `vite build` exit `0`.
- `repro/run_bug_repro.mjs`: `8/8` bugs reproduced on their buggy tag (`v1.0.0-launch` or `v1.0.1-hotfix`), `8/8` verified fixed on `v1.1.0-liveops`, `0` browser console/page errors, `16` real PNG screenshots saved to `repro/screenshots/`, machine-readable `repro/repro-report.json` written.
- `repro/verify_reviews.mjs`: `16/16` JSONL sessions valid, `20/20` issues valid, all Git tags & commit SHAs match `git rev-parse`, all KPI stats match, all 16 PNGs valid, and `repro-report.json` 100% consistent.

---

## 4. Supply Capacity & Licensing
- **Ongoing Supply Capacity**: **4–6 independent original commercial-architecture packages/month** (48–72h turnaround per package). Full details in [`SUPPLY_CAPACITY.md`](./SUPPLY_CAPACITY.md).
- **License & AI Training Grant**: MIT License ([`LICENSE`](./LICENSE)) with explicit AI training, evaluation, and derivative rewriting authorization in [`LICENSE_AND_PROVENANCE.md`](./LICENSE_AND_PROVENANCE.md).

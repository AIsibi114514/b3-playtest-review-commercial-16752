import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const WORKTREE_BASE = path.join(ROOT_DIR, ".worktrees");
const SHOT_DIR = path.join(__dirname, "screenshots");
const VITE_BIN = path.join(ROOT_DIR, "game-target", "node_modules", "vite", "bin", "vite.js");
const ROOT_GAME_NM = path.join(ROOT_DIR, "game-target", "node_modules");

fs.mkdirSync(SHOT_DIR, { recursive: true });
fs.mkdirSync(WORKTREE_BASE, { recursive: true });

function git(args) {
  return execFileSync("git", args, { cwd: ROOT_DIR, encoding: "utf8" }).trim();
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || "/").split("?")[0];
      if (cleanUrl === "/favicon.ico") {
        res.writeHead(204);
        res.end();
        return;
      }
      const rel = cleanUrl === "/" ? "index.html" : cleanUrl.replace(/^\/+/, "");
      const filePath = path.resolve(rootDir, rel);
      if (
        !filePath.startsWith(path.resolve(rootDir)) ||
        !fs.existsSync(filePath) ||
        fs.statSync(filePath).isDirectory()
      ) {
        res.writeHead(404);
        res.end("Not Found");
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function launchBrowser() {
  const attempts = [
    { label: "bundled-chromium", opts: { headless: true } },
    { label: "system-chrome", opts: { headless: true, channel: "chrome" } },
    { label: "system-msedge", opts: { headless: true, channel: "msedge" } },
  ];
  let lastErr;
  for (const a of attempts) {
    try {
      const browser = await chromium.launch(a.opts);
      return { browser, channel: a.label, version: browser.version() };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

function cleanupWorktrees(tags) {
  for (const tag of tags) {
    const wt = path.join(WORKTREE_BASE, tag);
    try {
      execFileSync("git", ["worktree", "remove", "--force", wt], {
        cwd: ROOT_DIR,
        stdio: "ignore",
      });
    } catch {
      // ignore if already removed
    }
    if (fs.existsSync(wt)) {
      fs.rmSync(wt, { recursive: true, force: true });
    }
  }
  try {
    execFileSync("git", ["worktree", "prune"], { cwd: ROOT_DIR, stdio: "ignore" });
  } catch {
    // ignore
  }
}

async function openFreshPage(browser, baseUrl, query) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => {
    pageErrors.push(String(err));
  });
  await page.goto(`${baseUrl}/?${query}`, { waitUntil: "networkidle" });
  await page.evaluate(() => window.localStorage.clear());
  await page.goto(`${baseUrl}/?${query}`, { waitUntil: "networkidle" });
  return { context, page, consoleErrors, pageErrors };
}

const BUG_TESTS = [
  {
    issue_id: "BUG-001",
    repro_id: "REPRO-BUG-001",
    scene_id: "shop",
    buggy_tag: "v1.0.0-launch",
    fixed_tag: "v1.1.0-liveops",
    run: async (page, expectBug) => {
      await page.click("#btn-simulate-reconnect-claim");
      await page.waitForTimeout(180);
      const state = await page.evaluate(() => window.__STARFORGE__.getState());
      const detail = {
        crystals: state.resources.crystals,
        firstChargeClaimCount: state.shop.firstChargeClaimCount,
        claimedOrderIds: state.shop.claimedOrderIds,
      };
      const ok = expectBug
        ? detail.crystals === 2700 && detail.firstChargeClaimCount === 2
        : detail.crystals === 1500 && detail.firstChargeClaimCount === 1;
      return { ok, detail };
    },
  },
  {
    issue_id: "BUG-002",
    repro_id: "REPRO-BUG-002",
    scene_id: "gacha",
    buggy_tag: "v1.0.0-launch",
    fixed_tag: "v1.1.0-liveops",
    run: async (page, expectBug) => {
      await page.click("#btn-fast-forward-89");
      await page.click("#btn-next-day-rollover");
      const mid = await page.evaluate(() => window.__STARFORGE__.getState());
      const pityAfterRollover = mid.gacha.pityCount;
      await page.click("#btn-pull-1");
      const after = await page.evaluate(() => window.__STARFORGE__.getState());
      const detail = {
        dayNumber: after.dayNumber,
        pityAfterRollover,
        ssrCountAfter90thPull: after.gacha.ssrOwned.length,
        lastPull: after.gacha.history[0] || null,
      };
      const ok = expectBug
        ? pityAfterRollover === 0 && detail.ssrCountAfter90thPull === 0
        : pityAfterRollover === 89 && detail.ssrCountAfter90thPull === 1;
      return { ok, detail };
    },
  },
  {
    issue_id: "BUG-003",
    repro_id: "REPRO-BUG-003",
    scene_id: "ftue",
    buggy_tag: "v1.0.0-launch",
    fixed_tag: "v1.1.0-liveops",
    run: async (page, expectBug) => {
      await page.click("#btn-ftue-step1");
      await page.click("#btn-ftue-step2");
      const hitInfo = await page.evaluate(() => {
        const btn = document.getElementById("btn-inventory");
        const rect = btn.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const hit = document.elementFromPoint(cx, cy);
        return { cx, cy, hitId: hit ? hit.id : null, hitClass: hit ? hit.className : null };
      });
      await page.mouse.click(hitInfo.cx, hitInfo.cy);
      await page.waitForTimeout(80);
      const state = await page.evaluate(() => window.__STARFORGE__.getState());
      const detail = {
        hitId: hitInfo.hitId,
        ftueStep: state.ftue.step,
        inventoryOpened: state.ftue.inventoryOpened,
        ftueCompleted: state.ftue.completed,
      };
      const ok = expectBug
        ? hitInfo.hitId === "ftue-overlay" && !state.ftue.completed && !state.ftue.inventoryOpened
        : hitInfo.hitId === "btn-inventory" && state.ftue.completed && state.ftue.inventoryOpened;
      return { ok, detail };
    },
  },
  {
    issue_id: "BUG-004",
    repro_id: "REPRO-BUG-004",
    scene_id: "shop",
    buggy_tag: "v1.0.0-launch",
    fixed_tag: "v1.1.0-liveops",
    run: async (page, expectBug) => {
      await page.click("#btn-claim-pass-xp");
      await page.waitForTimeout(60);
      const state = await page.evaluate(() => window.__STARFORGE__.getState());
      const detail = {
        seasonPassLevel: state.shop.seasonPassLevel,
        claimedPassTiers: state.shop.claimedPassTiers,
        alloy: state.resources.alloy,
        hasTier2Reward: state.shop.passInventoryRewards.includes("tier_2_alloy_crate"),
      };
      const ok = expectBug
        ? state.shop.seasonPassLevel === 3 && !detail.hasTier2Reward && detail.alloy === 650
        : state.shop.seasonPassLevel === 3 && detail.hasTier2Reward && detail.alloy === 950;
      return { ok, detail };
    },
  },
  {
    issue_id: "BUG-005",
    repro_id: "REPRO-BUG-005",
    scene_id: "shop",
    buggy_tag: "v1.0.1-hotfix",
    fixed_tag: "v1.1.0-liveops",
    run: async (page, expectBug) => {
      const geom = await page.evaluate(() => {
        const ribbon = document.getElementById("discount-ribbon").getBoundingClientRect();
        const btn = document.getElementById("btn-confirm-purchase").getBoundingClientRect();
        const ox = Math.max(0, Math.min(ribbon.right, btn.right) - Math.max(ribbon.left, btn.left));
        const oy = Math.max(0, Math.min(ribbon.bottom, btn.bottom) - Math.max(ribbon.top, btn.top));
        const cx = btn.left + btn.width / 2;
        const cy = btn.top + btn.height / 2;
        const hit = document.elementFromPoint(cx, cy);
        return {
          overlapArea: Math.round(ox * oy),
          cx,
          cy,
          hitId: hit ? hit.id : null,
        };
      });
      await page.mouse.click(geom.cx, geom.cy);
      await page.waitForTimeout(80);
      const state = await page.evaluate(() => window.__STARFORGE__.getState());
      const detail = {
        overlapArea: geom.overlapArea,
        hitId: geom.hitId,
        flashPackPurchasedCount: state.shop.flashPackPurchasedCount,
        crystals: state.resources.crystals,
      };
      const ok = expectBug
        ? geom.overlapArea > 0 && geom.hitId === "discount-ribbon" && detail.flashPackPurchasedCount === 0
        : geom.overlapArea === 0 && geom.hitId === "btn-confirm-purchase" && detail.flashPackPurchasedCount === 1;
      return { ok, detail };
    },
  },
  {
    issue_id: "BUG-006",
    repro_id: "REPRO-BUG-006",
    scene_id: "battle",
    buggy_tag: "v1.0.1-hotfix",
    fixed_tag: "v1.1.0-liveops",
    run: async (page, expectBug) => {
      await page.click("#btn-speed-toggle"); // 1x -> 2x
      await page.click("#btn-speed-toggle"); // 2x -> 1x
      await page.waitForTimeout(60);
      const state = await page.evaluate(() => window.__STARFORGE__.getState());
      const detail = {
        speedMultiplier: state.battle.speedMultiplier,
        enemyCooldownScale: state.battle.enemyCooldownScale,
      };
      const ok = expectBug
        ? detail.speedMultiplier === 1 && Math.abs(detail.enemyCooldownScale - 0.75) < 0.001
        : detail.speedMultiplier === 1 && Math.abs(detail.enemyCooldownScale - 1.0) < 0.001;
      return { ok, detail };
    },
  },
  {
    issue_id: "BUG-007",
    repro_id: "REPRO-BUG-007",
    scene_id: "outpost",
    buggy_tag: "v1.0.1-hotfix",
    fixed_tag: "v1.1.0-liveops",
    run: async (page, expectBug) => {
      const before = await page.evaluate(() => window.__STARFORGE__.getState().resources.alloy);
      await page.click("#btn-queue-reactor");
      const mid = await page.evaluate(() => window.__STARFORGE__.getState().resources.alloy);
      await page.click(".btn-cancel-queue");
      await page.waitForTimeout(60);
      const after = await page.evaluate(() => window.__STARFORGE__.getState().resources.alloy);
      const detail = { alloyBefore: before, alloyAfterQueue: mid, alloyAfterCancel: after, netDelta: after - before };
      const ok = expectBug
        ? before === 500 && mid === 415 && after === 515 && detail.netDelta === 15
        : before === 500 && mid === 415 && after === 500 && detail.netDelta === 0;
      return { ok, detail };
    },
  },
  {
    issue_id: "BUG-008",
    repro_id: "REPRO-BUG-008",
    scene_id: "settlement",
    buggy_tag: "v1.0.1-hotfix",
    fixed_tag: "v1.1.0-liveops",
    run: async (page, expectBug) => {
      await page.click("#btn-trigger-autosave-race");
      await page.waitForTimeout(160);
      await page.reload({ waitUntil: "networkidle" });
      const state = await page.evaluate(() => window.__STARFORGE__.getState());
      const detail = {
        seasonScoreAfterReload: state.settlement.seasonScore,
        saveRevisionAfterReload: state.saveRevision,
        autosaveEvents: state.settlement.autosaveEvents,
      };
      const ok = expectBug
        ? detail.seasonScoreAfterReload === 1200
        : detail.seasonScoreAfterReload === 1650 && detail.saveRevisionAfterReload === 2;
      return { ok, detail };
    },
  },
];

async function main() {
  const tags = ["v1.0.0-launch", "v1.0.1-hotfix", "v1.1.0-liveops"];
  const tagShas = {};
  const servers = {};

  if (!fs.existsSync(VITE_BIN)) {
    throw new Error(`Vite CLI not found at ${VITE_BIN}. Run 'cd game-target && npm ci' first.`);
  }

  cleanupWorktrees(tags);

  let browser;
  try {
    // 1. Checkout real git worktrees and run real vite build for each tag
    for (const tag of tags) {
      const sha = git(["rev-parse", `${tag}^{commit}`]);
      tagShas[tag] = sha;
      const wt = path.join(WORKTREE_BASE, tag);
      execFileSync("git", ["worktree", "add", "--detach", wt, tag], { cwd: ROOT_DIR, stdio: "pipe" });
      const gtDir = path.join(wt, "game-target");
      const wtNm = path.join(gtDir, "node_modules");
      if (!fs.existsSync(wtNm)) {
        fs.symlinkSync(ROOT_GAME_NM, wtNm, "junction");
      }
      execFileSync(process.execPath, [VITE_BIN, "build"], { cwd: gtDir, stdio: "pipe" });
      fs.unlinkSync(wtNm);
      const distDir = path.join(gtDir, "dist");
      servers[tag] = await startStaticServer(distDir);
      console.log(`[BUILD] Built worktree ${tag} (${sha.slice(0, 7)}) -> ${servers[tag].url}`);
    }

    // 2. Launch Playwright browser
    const launched = await launchBrowser();
    browser = launched.browser;
    console.log(`[BROWSER] Launched ${launched.channel} (${launched.version})`);

    const results = [];
    let consoleErrorsTotal = 0;
    let pageErrorsTotal = 0;

    // 3. Execute all 8 cross-version bug repros (buggy tag + fixed tag)
    for (const test of BUG_TESTS) {
      const buggyRun = await openFreshPage(
        browser,
        servers[test.buggy_tag].url,
        `scene=${test.scene_id}&seed=16752`
      );
      const reproOut = await test.run(buggyRun.page, true);
      const beforeShot = path.join(SHOT_DIR, `${test.issue_id}-repro.png`);
      await buggyRun.page.screenshot({ path: beforeShot, fullPage: true });
      await buggyRun.context.close();

      const fixedRun = await openFreshPage(
        browser,
        servers[test.fixed_tag].url,
        `scene=${test.scene_id}&seed=16752`
      );
      const fixedOut = await test.run(fixedRun.page, false);
      const afterShot = path.join(SHOT_DIR, `${test.issue_id}-fixed.png`);
      await fixedRun.page.screenshot({ path: afterShot, fullPage: true });
      await fixedRun.context.close();

      const cErrs = buggyRun.consoleErrors.length + fixedRun.consoleErrors.length;
      const pErrs = buggyRun.pageErrors.length + fixedRun.pageErrors.length;
      consoleErrorsTotal += cErrs;
      pageErrorsTotal += pErrs;

      const passed = reproOut.ok && fixedOut.ok && cErrs === 0 && pErrs === 0;
      const rec = {
        issue_id: test.issue_id,
        repro_id: test.repro_id,
        scene_id: test.scene_id,
        buggy_tag: test.buggy_tag,
        buggy_commit: tagShas[test.buggy_tag],
        fixed_tag: test.fixed_tag,
        fixed_commit: tagShas[test.fixed_tag],
        reproduced_on_buggy_tag: reproOut.ok,
        fixed_on_target_tag: fixedOut.ok,
        buggy_evidence: reproOut.detail,
        fixed_evidence: fixedOut.detail,
        console_errors: [...buggyRun.consoleErrors, ...fixedRun.consoleErrors],
        page_errors: [...buggyRun.pageErrors, ...fixedRun.pageErrors],
        screenshots: {
          before: `repro/screenshots/${test.issue_id}-repro.png`,
          after: `repro/screenshots/${test.issue_id}-fixed.png`,
        },
        passed,
      };
      results.push(rec);
      console.log(
        `[${passed ? "PASS" : "FAIL"}] ${test.issue_id} (${test.buggy_tag} -> ${test.fixed_tag}) | repro=${reproOut.ok} fixed=${fixedOut.ok} consoleErr=${cErrs}`
      );
    }

    const passedCount = results.filter((r) => r.passed).length;
    const report = {
      generated_at_utc: new Date().toISOString(),
      game_title: "Starforge Outpost",
      node_version: process.version,
      browser_channel: launched.channel,
      browser_version: launched.version,
      tags: tagShas,
      total_bugs: results.length,
      passed_count: passedCount,
      console_errors_total: consoleErrorsTotal,
      page_errors_total: pageErrorsTotal,
      results,
    };

    const reportPath = path.join(__dirname, "repro-report.json");
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), "utf8");
    console.log(
      `\nSUMMARY: ${passedCount}/${results.length} cross-version bug repros PASSED | console_errors=${consoleErrorsTotal} | page_errors=${pageErrorsTotal}`
    );
    if (passedCount !== results.length || consoleErrorsTotal > 0 || pageErrorsTotal > 0) {
      process.exitCode = 1;
    }
  } finally {
    if (browser) await browser.close();
    for (const s of Object.values(servers)) {
      s.server.close();
    }
    cleanupWorktrees(tags);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

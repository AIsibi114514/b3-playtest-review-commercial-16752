import "./styles.css";
import { APP_VERSION, PASS_REWARDS, StarforgeEngine } from "./engine";
import { SceneId } from "./types";

declare global {
  interface Window {
    __STARFORGE__: {
      version: string;
      getState: () => ReturnType<StarforgeEngine["getSnapshot"]>;
      engine: StarforgeEngine;
    };
  }
}

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get("seed")) || 16752;
const initialScene = (params.get("scene") as SceneId) || null;

const engine = new StarforgeEngine(seed);
if (initialScene) {
  engine.state.activeScene = initialScene;
}

const app = document.getElementById("app")!;

function renderBattleCanvas(): void {
  const canvas = document.getElementById("battle-canvas") as HTMLCanvasElement | null;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Deep orbital grid
  ctx.fillStyle = "#070d1d";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(56, 189, 248, 0.12)";
  ctx.lineWidth = 1;
  for (let gx = 0; gx < w; gx += 40) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, h);
    ctx.stroke();
  }
  for (let gy = 0; gy < h; gy += 40) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
  }

  // Lane corridor
  ctx.fillStyle = "rgba(30, 58, 138, 0.28)";
  ctx.fillRect(0, 145, w, 90);
  ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
  ctx.strokeRect(0, 145, w, 90);

  // Command core at right end
  ctx.fillStyle = "#10b981";
  ctx.fillRect(w - 34, 155, 24, 70);
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "bold 11px Segoe UI";
  ctx.fillText("CORE", w - 36, 148);

  // Turrets
  for (const t of engine.state.battle.turrets) {
    ctx.beginPath();
    ctx.arc(t.x, t.y, 16, 0, Math.PI * 2);
    ctx.fillStyle = "#0284c7";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#7dd3fc";
    ctx.stroke();
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 10px Segoe UI";
    ctx.fillText(`T${t.id}`, t.x - 6, t.y + 4);
  }

  // Enemies
  for (const e of engine.state.battle.enemies) {
    ctx.fillStyle = "#f43f5e";
    ctx.beginPath();
    ctx.arc(e.x, e.y, 12, 0, Math.PI * 2);
    ctx.fill();
    const ratio = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(e.x - 14, e.y - 22, 28, 5);
    ctx.fillStyle = "#34d399";
    ctx.fillRect(e.x - 14, e.y - 22, 28 * ratio, 5);
  }

  // Active laser beam
  const beam = engine.state.battle.lastBeam;
  if (beam) {
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(beam.x1, beam.y1);
    ctx.lineTo(beam.x2, beam.y2);
    ctx.stroke();
  }

  // HUD telemetry overlay
  ctx.fillStyle = "rgba(9, 14, 28, 0.85)";
  ctx.fillRect(10, 10, 320, 28);
  ctx.fillStyle = "#38bdf8";
  ctx.font = "12px Consolas, monospace";
  ctx.fillText(
    `WAVE ${engine.state.battle.wave} | SPEED ${engine.state.battle.speedMultiplier}x | CD_SCALE ${engine.state.battle.enemyCooldownScale.toFixed(2)}`,
    18,
    28
  );
}

function render(): void {
  const s = engine.state;
  const tabs: Array<{ id: SceneId; label: string }> = [
    { id: "ftue", label: "1. FTUE Onboarding" },
    { id: "outpost", label: "2. Outpost Queue" },
    { id: "battle", label: "3. Orbital Battle" },
    { id: "shop", label: "4. Shop & Season Pass" },
    { id: "gacha", label: "5. Supply Gacha (90 Pity)" },
    { id: "settlement", label: "6. Season Settlement" },
  ];

  let sceneHtml = "";

  if (s.activeScene === "ftue") {
    sceneHtml = `
      <div class="panel ftue-stage" data-scene="ftue">
        <h2>Commander FTUE Onboarding (Step ${s.ftue.step} / 4)</h2>
        <p>Guided first-time user experience funnel: claim starter alloy, deploy an orbital laser turret, then open Inventory to equip the Core Module.</p>
        <div class="stat-grid">
          <div class="stat-box"><span class="label">Current FTUE Step</span><span class="val" id="ftue-step-val">${s.ftue.step}</span></div>
          <div class="stat-box"><span class="label">Inventory Opened</span><span class="val" id="ftue-inv-val">${s.ftue.inventoryOpened ? "YES" : "NO"}</span></div>
          <div class="stat-box"><span class="label">FTUE Completed</span><span class="val" id="ftue-done-val">${s.ftue.completed ? "COMPLETED" : "IN PROGRESS"}</span></div>
        </div>
        <div class="btn-row">
          <button class="btn" id="btn-ftue-step1" ${s.ftue.step !== 1 ? "disabled" : ""}>Step 1: Claim Welcome Alloy (+200)</button>
          <button class="btn btn-emerald" id="btn-ftue-step2" ${s.ftue.step !== 2 ? "disabled" : ""}>Step 2: Deploy First Laser Turret</button>
          <button class="btn btn-amber" id="btn-inventory">Step 3: Open Inventory & Equip Core</button>
        </div>
        ${
          s.ftue.step === 3
            ? `<div class="ftue-overlay" id="ftue-overlay">
                 <div class="ftue-tooltip">
                   <strong>Commander Guide — Step 3</strong>
                   <p style="margin:6px 0 0;color:#e2e8f0;">Click <em>Step 3: Open Inventory &amp; Equip Core</em> above to equip your Orbital Core Module and finish onboarding.</p>
                 </div>
               </div>`
            : ""
        }
      </div>
    `;
  } else if (s.activeScene === "outpost") {
    const queueRows =
      s.outpost.queue.length === 0
        ? `<div class="card"><p style="margin:0;">Construction queue is empty.</p></div>`
        : s.outpost.queue
            .map(
              (q) => `
            <div class="card" data-queue-id="${q.id}">
              <h3>${q.name} (${q.id})</h3>
              <p>Base Cost: ${q.baseCost} Alloy | Paid: ${q.paidAlloy} Alloy</p>
              <button class="btn btn-rose btn-cancel-queue" data-cancel-id="${q.id}">Cancel &amp; Refund</button>
            </div>`
            )
            .join("");

    sceneHtml = `
      <div class="panel" data-scene="outpost">
        <h2>Outpost Construction Queue</h2>
        <p>Manage orbital infrastructure upgrades. Tech Discount Rate: <strong id="outpost-discount">${Math.round(
          (1 - s.outpost.discountRate) * 100
        )}% OFF</strong>.</p>
        <div class="stat-grid">
          <div class="stat-box"><span class="label">Current Alloy</span><span class="val" id="outpost-alloy-val">${s.resources.alloy}</span></div>
          <div class="stat-box"><span class="label">Active Queue</span><span class="val" id="outpost-queue-count">${s.outpost.queue.length}</span></div>
        </div>
        <div class="btn-row">
          <button class="btn" id="btn-queue-reactor">Queue Fusion Reactor (Base 100 Alloy)</button>
          <button class="btn btn-emerald" id="btn-queue-shield">Queue Shield Array (Base 140 Alloy)</button>
        </div>
        <div style="margin-top:14px;">${queueRows}</div>
      </div>
    `;
  } else if (s.activeScene === "battle") {
    sceneHtml = `
      <div class="panel" data-scene="battle">
        <h2>Orbital Wave Defense Battlefield</h2>
        <p>Live Canvas2D tower defense arena. Defend the Command Core against invading drones.</p>
        <canvas id="battle-canvas" class="battle-canvas" width="680" height="360"></canvas>
        <div class="stat-grid">
          <div class="stat-box"><span class="label">Battle Speed</span><span class="val" id="battle-speed-val">${s.battle.speedMultiplier}x</span></div>
          <div class="stat-box"><span class="label">Enemy Cooldown Scale</span><span class="val" id="battle-cd-scale" data-enemy-cd-rate="${s.battle.enemyCooldownScale.toFixed(
            3
          )}">${s.battle.enemyCooldownScale.toFixed(3)}</span></div>
          <div class="stat-box"><span class="label">Drones Defeated</span><span class="val" id="battle-defeated-val">${s.battle.enemiesDefeated}</span></div>
        </div>
        <div class="btn-row">
          <button class="btn btn-amber" id="btn-speed-toggle">Toggle Speed (${s.battle.speedMultiplier}x -> ${
      s.battle.speedMultiplier === 1 ? "2x" : "1x"
    })</button>
        </div>
      </div>
    `;
  } else if (s.activeScene === "shop") {
    const tierCells = [1, 2, 3, 4, 5]
      .map((lv) => {
        const claimed = s.shop.claimedPassTiers.includes(lv);
        const missed = lv <= s.shop.seasonPassLevel && !claimed;
        const cls = claimed ? "claimed" : missed ? "missed" : "";
        return `
          <div class="tier-cell ${cls}" data-tier="${lv}" data-tier-claimed="${claimed}">
            <strong>Lv.${lv}</strong><br/>
            <span>${PASS_REWARDS[lv].alloy} Alloy</span><br/>
            <span class="${claimed ? "badge-ok" : missed ? "badge-err" : ""}">${
          claimed ? "CLAIMED" : missed ? "MISSED!" : "LOCKED"
        }</span>
          </div>`;
      })
      .join("");

    sceneHtml = `
      <div class="grid-2" data-scene="shop">
        <div class="panel">
          <h2>First-Recharge Double Pack (Sandbox)</h2>
          <p>One-time starter bundle granting 600 + 600 bonus = 1,200 Star Crystals. Virtual sandbox currency only.</p>
          <div class="stat-grid">
            <div class="stat-box"><span class="label">Star Crystals</span><span class="val" id="shop-crystals-val">${s.resources.crystals}</span></div>
            <div class="stat-box"><span class="label">Claim Count</span><span class="val" id="shop-fc-count">${s.shop.firstChargeClaimCount}</span></div>
          </div>
          <div class="btn-row">
            <button class="btn btn-amber" id="btn-first-charge" ${s.shop.firstChargeClaimed ? "disabled" : ""}>Claim First-Recharge (+1200)</button>
            <button class="btn btn-ghost" id="btn-simulate-reconnect-claim">Simulate Offline Reconnect Double-Claim</button>
          </div>
          <div class="card flash-sale-card" style="margin-top:14px;">
            <h3>Limited Flash Alloy Bundle</h3>
            <p>Exchange 150 Star Crystals for +400 Orbital Alloy. Purchases: <strong id="flash-pack-count">${s.shop.flashPackPurchasedCount}</strong></p>
            <div class="discount-ribbon" id="discount-ribbon">LIMITED -50% HOTFIX SALE</div>
            <div class="flash-buy-row">
              <button class="btn btn-emerald" id="btn-confirm-purchase">Confirm Purchase (150 Crystals)</button>
            </div>
          </div>
        </div>

        <div class="panel">
          <h2>Season Pass Track (Lv.${s.shop.seasonPassLevel} / 5)</h2>
          <p>100 XP per tier. Claiming a weekly mega-mission (+220 XP) jumps multiple tiers at once.</p>
          <div class="stat-grid">
            <div class="stat-box"><span class="label">Pass XP</span><span class="val" id="pass-xp-val">${s.shop.seasonPassXp}</span></div>
            <div class="stat-box"><span class="label">Claimed Tiers</span><span class="val" id="pass-tiers-val">${s.shop.claimedPassTiers.join(
              ","
            )}</span></div>
          </div>
          <div class="btn-row">
            <button class="btn btn-emerald" id="btn-claim-pass-xp">Claim Weekly Mega-Mission (+220 XP)</button>
          </div>
          <div class="tier-strip">${tierCells}</div>
        </div>
      </div>
    `;
  } else if (s.activeScene === "gacha") {
    sceneHtml = `
      <div class="panel" data-scene="gacha">
        <h2>Orbital Supply Banner — 90-Pull Hard Pity</h2>
        <p>Every 90th pull guarantees <strong>SSR Vanguard Orbital Core</strong>. Hard pity must persist across daily server rollovers.</p>
        <div class="stat-grid">
          <div class="stat-box"><span class="label">Server Day</span><span class="val" id="gacha-day-val">Day ${s.dayNumber}</span></div>
          <div class="stat-box"><span class="label">Hard Pity Counter</span><span class="val" id="gacha-pity-val">${s.gacha.pityCount} / 90</span></div>
          <div class="stat-box"><span class="label">SSR Owned</span><span class="val" id="gacha-ssr-count">${s.gacha.ssrOwned.length}</span></div>
        </div>
        <div class="btn-row">
          <button class="btn" id="btn-fast-forward-89">Simulate 89 Pulls (Set 89/90)</button>
          <button class="btn btn-rose" id="btn-next-day-rollover">Trigger Daily Rollover (+1 Day)</button>
          <button class="btn btn-amber" id="btn-pull-1">Pull x1 Supply</button>
        </div>
        <div class="log-box" id="gacha-history">
          ${
            s.gacha.history.length === 0
              ? "<div>No pulls recorded yet.</div>"
              : s.gacha.history
                  .map(
                    (h) =>
                      `<div>#${h.pullIndex} [Day ${h.day}] <strong>[${h.rarity}]</strong> ${h.itemName}</div>`
                  )
                  .join("")
          }
        </div>
      </div>
    `;
  } else if (s.activeScene === "settlement") {
    sceneHtml = `
      <div class="panel" data-scene="settlement">
        <h2>High-Wave Season Leaderboard Settlement</h2>
        <p>Commit wave victories to persistent local save storage (<code>starforge_save_v1</code>).</p>
        <div class="stat-grid">
          <div class="stat-box"><span class="label">Season Score</span><span class="val" id="settle-score-val">${s.settlement.seasonScore}</span></div>
          <div class="stat-box"><span class="label">Last Settled Wave</span><span class="val" id="settle-wave-val">Wave ${s.settlement.lastSettledWave}</span></div>
          <div class="stat-box"><span class="label">Save Revision</span><span class="val" id="settle-rev-val">r${s.saveRevision}</span></div>
        </div>
        <div class="btn-row">
          <button class="btn btn-emerald" id="btn-settle-wave">Settle High-Wave Victory (+450 Score)</button>
          <button class="btn btn-amber" id="btn-trigger-autosave-race">Settle During Background Autosave</button>
        </div>
      </div>
    `;
  }

  app.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="brand">
          <h1>Starforge Outpost</h1>
          <span class="version-pill" id="app-version">${APP_VERSION}</span>
          <span class="sandbox-pill">SANDBOX VIRTUAL CURRENCY</span>
        </div>
        <div class="resource-bar">
          <div class="res-chip">Alloy <strong id="hud-alloy">${s.resources.alloy}</strong></div>
          <div class="res-chip">Crystals <strong id="hud-crystals">${s.resources.crystals}</strong></div>
          <div class="res-chip">Season Score <strong id="hud-score">${s.settlement.seasonScore}</strong></div>
          <button class="btn btn-ghost" id="btn-reset-save">Reset State</button>
        </div>
      </header>
      <nav class="nav-tabs">
        ${tabs
          .map(
            (t) =>
              `<button class="nav-btn ${s.activeScene === t.id ? "active" : ""}" data-nav="${t.id}">${t.label}</button>`
          )
          .join("")}
      </nav>
      <main>${sceneHtml}</main>
      <section class="log-box" aria-label="Telemetry Event Log">
        ${s.logs.slice(0, 8).map((l) => `<div>${l}</div>`).join("")}
      </section>
    </div>
  `;

  bindEvents();
  if (s.activeScene === "battle") renderBattleCanvas();
}

function bindEvents(): void {
  document.querySelectorAll<HTMLButtonElement>("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => {
      engine.setScene(btn.dataset.nav as SceneId);
    });
  });

  document.getElementById("btn-reset-save")?.addEventListener("click", () => {
    engine.reset(seed);
  });

  document.getElementById("btn-ftue-step1")?.addEventListener("click", () => engine.ftueAdvanceStep1());
  document.getElementById("btn-ftue-step2")?.addEventListener("click", () => engine.ftueAdvanceStep2());
  document.getElementById("btn-inventory")?.addEventListener("click", () => engine.ftueOpenInventory());

  document.getElementById("btn-queue-reactor")?.addEventListener("click", () => {
    engine.queueBuilding("reactor", "Fusion Reactor", 100);
  });
  document.getElementById("btn-queue-shield")?.addEventListener("click", () => {
    engine.queueBuilding("shield_array", "Shield Array", 140);
  });
  document.querySelectorAll<HTMLButtonElement>(".btn-cancel-queue").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.cancelId;
      if (id) engine.cancelQueuedBuilding(id);
    });
  });

  document.getElementById("btn-first-charge")?.addEventListener("click", () => {
    void engine.claimFirstChargePack("ORDER-FC-001");
  });
  document.getElementById("btn-simulate-reconnect-claim")?.addEventListener("click", () => {
    void engine.claimFirstChargePack("ORDER-FC-001");
    void engine.claimFirstChargePack("ORDER-FC-001");
  });

  document.getElementById("btn-claim-pass-xp")?.addEventListener("click", () => {
    engine.claimSeasonPassMissionXp(220);
  });

  document.getElementById("btn-fast-forward-89")?.addEventListener("click", () => {
    engine.fastForwardPityTo89();
  });
  document.getElementById("btn-next-day-rollover")?.addEventListener("click", () => {
    engine.advanceDailyRollover();
  });
  document.getElementById("btn-pull-1")?.addEventListener("click", () => {
    engine.pullSupplyOnce();
  });

  document.getElementById("btn-settle-wave")?.addEventListener("click", () => {
    engine.settleHighWave(450);
  });
  document.getElementById("btn-trigger-autosave-race")?.addEventListener("click", () => {
    void engine.triggerSettlementWithAutosaveRace(450);
  });
  document.getElementById("btn-speed-toggle")?.addEventListener("click", () => {
    engine.toggleBattleSpeed();
  });
  document.getElementById("btn-confirm-purchase")?.addEventListener("click", () => {
    engine.purchaseFlashDiscountPack();
  });
}

window.__STARFORGE__ = {
  version: APP_VERSION,
  getState: () => engine.getSnapshot(),
  engine,
};

engine.subscribe(render);
render();

let lastTs = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;
  if (engine.state.activeScene === "battle") {
    engine.stepBattle(dt);
    renderBattleCanvas();
  }
  window.requestAnimationFrame(loop);
}
window.requestAnimationFrame(loop);

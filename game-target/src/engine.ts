import { GameState, SceneId } from "./types";

export const SAVE_STORAGE_KEY = "starforge_save_v1";
export const APP_VERSION = "1.1.0-liveops";

export const PASS_REWARDS: Record<number, { id: string; label: string; alloy: number }> = {
  1: { id: "tier_1_starter", label: "Tier 1: Starter Rations", alloy: 50 },
  2: { id: "tier_2_alloy_crate", label: "Tier 2: Heavy Alloy Crate (+300)", alloy: 300 },
  3: { id: "tier_3_plasma_core", label: "Tier 3: Plasma Turret Core (+150)", alloy: 150 },
  4: { id: "tier_4_shield_matrix", label: "Tier 4: Aegis Shield Matrix (+200)", alloy: 200 },
  5: { id: "tier_5_orbital_skin", label: "Tier 5: Starforge Commander Skin (+500)", alloy: 500 },
};

export function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createInitialState(seed = 16752): GameState {
  return {
    version: APP_VERSION,
    seed,
    activeScene: "ftue",
    dayNumber: 1,
    saveRevision: 1,
    resources: {
      alloy: 500,
      crystals: 300,
      energy: 120,
    },
    ftue: {
      step: 1,
      completed: false,
      inventoryOpened: false,
      coreModuleEquipped: false,
    },
    outpost: {
      discountRate: 0.85,
      turretLevel: 1,
      queue: [],
      completedBuildings: ["Command Hub Lv.1"],
    },
    battle: {
      wave: 1,
      baseHp: 100,
      speedMultiplier: 1,
      enemyCooldownBase: 2.0,
      enemyCooldownScale: 1.0,
      enemiesDefeated: 0,
      running: true,
      enemies: [
        { id: 1, x: 40, y: 180, hp: 60, maxHp: 60, speed: 34, cooldownTimer: 2.0 },
        { id: 2, x: 140, y: 180, hp: 60, maxHp: 60, speed: 34, cooldownTimer: 2.0 },
      ],
      turrets: [
        { id: 1, slotIndex: 0, x: 240, y: 110, fireCooldown: 0.4, range: 175 },
        { id: 2, slotIndex: 1, x: 420, y: 250, fireCooldown: 0.2, range: 175 },
      ],
      lastBeam: null,
    },
    shop: {
      firstChargeClaimed: false,
      firstChargeClaimCount: 0,
      claimedOrderIds: [],
      flashPackPurchasedCount: 0,
      seasonPassXp: 100,
      seasonPassLevel: 1,
      claimedPassTiers: [1],
      passInventoryRewards: [PASS_REWARDS[1].id],
    },
    gacha: {
      pityCount: 0,
      totalPulls: 0,
      dailyFreePullUsed: false,
      ssrOwned: [],
      history: [],
    },
    settlement: {
      seasonScore: 1200,
      lastSettledWave: 4,
      lastSavedAt: null,
      autosaveEvents: [],
    },
    logs: [`[${APP_VERSION}] Starforge Outpost initialized (seed=${seed}).`],
  };
}

export class StarforgeEngine {
  state: GameState;
  private rng: () => number;
  private listeners: Array<() => void> = [];
  private nextEnemyId = 10;
  private nextQueueId = 1;
  private inFlightOrders = new Set<string>();

  constructor(seed = 16752) {
    this.rng = createMulberry32(seed);
    this.state = this.loadOrInit(seed);
  }

  private loadOrInit(seed: number): GameState {
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as GameState;
        if (parsed && parsed.resources && parsed.settlement) {
          parsed.version = APP_VERSION;
          return parsed;
        }
      }
    } catch {
      // ignore corrupted storage
    }
    return createInitialState(seed);
  }

  subscribe(fn: () => void): void {
    this.listeners.push(fn);
  }

  emit(): void {
    for (const fn of this.listeners) fn();
  }

  getSnapshot(): GameState {
    return JSON.parse(JSON.stringify(this.state)) as GameState;
  }

  log(msg: string): void {
    this.state.logs.unshift(msg);
    if (this.state.logs.length > 40) this.state.logs.length = 40;
  }

  reset(seed = 16752): void {
    window.localStorage.removeItem(SAVE_STORAGE_KEY);
    this.rng = createMulberry32(seed);
    this.state = createInitialState(seed);
    this.emit();
  }

  setScene(scene: SceneId): void {
    this.state.activeScene = scene;
    this.emit();
  }

  // --- FTUE ---
  ftueAdvanceStep1(): void {
    if (this.state.ftue.step !== 1) return;
    this.state.resources.alloy += 200;
    this.state.ftue.step = 2;
    this.log("[FTUE] Step 1 complete: Claimed +200 Welcome Alloy.");
    this.emit();
  }

  ftueAdvanceStep2(): void {
    if (this.state.ftue.step !== 2) return;
    this.state.battle.turrets.push({
      id: this.state.battle.turrets.length + 1,
      slotIndex: 2,
      x: 520,
      y: 120,
      fireCooldown: 0,
      range: 185,
    });
    this.state.ftue.step = 3;
    this.log("[FTUE] Step 2 complete: Deployed Orbital Laser Turret. Proceed to Inventory.");
    this.emit();
  }

  ftueOpenInventory(): void {
    this.state.ftue.inventoryOpened = true;
    if (this.state.ftue.step === 3) {
      this.state.ftue.coreModuleEquipped = true;
      this.state.ftue.step = 4;
      this.state.ftue.completed = true;
      this.log("[FTUE] Step 3 complete: Inventory opened and Core Module equipped!");
    }
    this.emit();
  }

  // --- SHOP: First-Recharge Pack (v1.1.0-liveops FIX BUG-001: synchronous idempotency lock) ---
  claimFirstChargePack(orderId = "ORDER-FC-001"): Promise<boolean> {
    if (
      this.state.shop.firstChargeClaimed ||
      this.state.shop.claimedOrderIds.includes(orderId) ||
      this.inFlightOrders.has(orderId)
    ) {
      this.log(`[SHOP] Blocked duplicate/in-flight first-recharge claim (order=${orderId}).`);
      this.emit();
      return Promise.resolve(false);
    }
    this.inFlightOrders.add(orderId);
    return new Promise((resolve) => {
      window.setTimeout(() => {
        try {
          if (this.state.shop.firstChargeClaimed || this.state.shop.claimedOrderIds.includes(orderId)) {
            resolve(false);
            return;
          }
          this.state.resources.crystals += 1200;
          this.state.shop.firstChargeClaimed = true;
          this.state.shop.firstChargeClaimCount += 1;
          this.state.shop.claimedOrderIds.push(orderId);
          this.log(
            `[SHOP] First-recharge double pack credited +1200 Crystals once (order=${orderId}).`
          );
          this.emit();
          resolve(true);
        } finally {
          this.inFlightOrders.delete(orderId);
        }
      }, 45);
    });
  }

  // --- SHOP: Season Pass XP Overflow (v1.1.0-liveops FIX BUG-004: iterate every crossed tier) ---
  claimSeasonPassMissionXp(xpGain = 220): void {
    const oldLevel = this.state.shop.seasonPassLevel;
    this.state.shop.seasonPassXp += xpGain;
    const newLevel = Math.min(5, Math.floor(this.state.shop.seasonPassXp / 100));
    this.state.shop.seasonPassLevel = newLevel;

    const grantedLabels: string[] = [];
    for (let lv = oldLevel + 1; lv <= newLevel; lv++) {
      const reward = PASS_REWARDS[lv];
      if (reward && !this.state.shop.claimedPassTiers.includes(lv)) {
        this.state.shop.claimedPassTiers.push(lv);
        this.state.shop.passInventoryRewards.push(reward.id);
        this.state.resources.alloy += reward.alloy;
        grantedLabels.push(reward.label);
      }
    }
    if (grantedLabels.length > 0) {
      this.log(
        `[PASS] +${xpGain} XP -> Lv.${oldLevel} to Lv.${newLevel}. Awarded all tiers: ${grantedLabels.join("; ")}.`
      );
    }
    this.emit();
  }

  // --- GACHA: 90-Pull Hard Pity (v1.1.0-liveops FIX BUG-002: preserve hard pity across day rollover) ---
  fastForwardPityTo89(): void {
    this.state.gacha.pityCount = 89;
    this.state.gacha.totalPulls = Math.max(this.state.gacha.totalPulls, 89);
    this.log("[GACHA] Simulated 89 pulls without SSR -> Hard Pity is now 89 / 90.");
    this.emit();
  }

  advanceDailyRollover(): void {
    this.state.dayNumber += 1;
    this.state.gacha.dailyFreePullUsed = false;
    // Persistent hard pityCount is intentionally preserved across daily rollover
    this.log(
      `[GACHA] Daily rollover -> Day ${this.state.dayNumber}. Daily free pull reset; hard pity preserved (${this.state.gacha.pityCount}/90).`
    );
    this.emit();
  }

  pullSupplyOnce(): void {
    if (this.state.resources.crystals < 100 && this.state.gacha.dailyFreePullUsed) {
      this.log("[GACHA] Insufficient Star Crystals (need 100).");
      this.emit();
      return;
    }
    if (!this.state.gacha.dailyFreePullUsed) {
      this.state.gacha.dailyFreePullUsed = true;
    } else {
      this.state.resources.crystals -= 100;
    }

    this.state.gacha.totalPulls += 1;
    const nextPity = this.state.gacha.pityCount + 1;
    const roll = this.rng();

    let rarity: "R" | "SR" | "SSR" = "R";
    let itemName = "Standard Alloy Module";

    if (nextPity >= 90 || roll < 0.015) {
      rarity = "SSR";
      itemName = "SSR Vanguard Orbital Core";
      this.state.gacha.pityCount = 0;
      this.state.gacha.ssrOwned.push(itemName);
    } else if (roll < 0.14) {
      rarity = "SR";
      itemName = "SR Pulse Capacitor";
      this.state.gacha.pityCount = nextPity;
    } else {
      this.state.gacha.pityCount = nextPity;
    }

    this.state.gacha.history.unshift({
      pullIndex: this.state.gacha.totalPulls,
      rarity,
      itemName,
      day: this.state.dayNumber,
    });
    if (this.state.gacha.history.length > 15) this.state.gacha.history.length = 15;
    this.log(`[GACHA] Pull #${this.state.gacha.totalPulls}: [${rarity}] ${itemName} (pity=${this.state.gacha.pityCount}/90).`);
    this.emit();
  }

  // --- OUTPOST ---
  queueBuilding(
    buildingType: "reactor" | "turret_bay" | "shield_array" | "refinery",
    name: string,
    baseCost = 100
  ): boolean {
    const cost = Math.floor(baseCost * this.state.outpost.discountRate);
    if (this.state.resources.alloy < cost) {
      this.log(`[OUTPOST] Not enough Alloy for ${name} (need ${cost}).`);
      this.emit();
      return false;
    }
    this.state.resources.alloy -= cost;
    this.state.outpost.queue.push({
      id: `Q-${this.nextQueueId++}`,
      buildingType,
      name,
      baseCost,
      paidAlloy: cost,
      remainingTicks: 3,
    });
    this.log(`[OUTPOST] Queued ${name} (paid ${cost} Alloy).`);
    this.emit();
    return true;
  }

  cancelQueuedBuilding(queueId: string): boolean {
    const idx = this.state.outpost.queue.findIndex((q) => q.id === queueId);
    if (idx === -1) return false;
    const item = this.state.outpost.queue[idx];
    this.state.outpost.queue.splice(idx, 1);
    // v1.1.0-liveops FIX BUG-007: refund exact paidAlloy recorded at enqueue time (zero arbitrage)
    const refund = item.paidAlloy;
    this.state.resources.alloy += refund;
    this.log(`[OUTPOST] Cancelled ${item.name}, refunded exact paid ${refund} Alloy.`);
    this.emit();
    return true;
  }

  // --- SHOP: Flash Discount Pack ---
  purchaseFlashDiscountPack(): boolean {
    if (this.state.resources.crystals < 150) {
      this.log("[SHOP] Not enough Star Crystals for Flash Pack (need 150).");
      this.emit();
      return false;
    }
    this.state.resources.crystals -= 150;
    this.state.resources.alloy += 400;
    this.state.shop.flashPackPurchasedCount += 1;
    this.log(`[SHOP] Flash Discount Pack purchased (-150 Crystals, +400 Alloy).`);
    this.emit();
    return true;
  }

  // --- BATTLE: 1x / 2x Speed Toggle (v1.1.0-liveops FIX BUG-006: invariant enemyCooldownScale = 1.0) ---
  toggleBattleSpeed(): void {
    this.state.battle.speedMultiplier = this.state.battle.speedMultiplier === 1 ? 2 : 1;
    this.state.battle.enemyCooldownScale = 1.0;
    this.log(
      `[BATTLE] Toggled speed -> ${this.state.battle.speedMultiplier}x (enemyCooldownScale=1.000 invariant).`
    );
    this.emit();
  }

  // --- BATTLE ---
  stepBattle(dtSec: number): void {
    if (!this.state.battle.running) return;
    const effDt = dtSec * this.state.battle.speedMultiplier;

    if (this.state.battle.lastBeam) {
      this.state.battle.lastBeam.ttl -= dtSec;
      if (this.state.battle.lastBeam.ttl <= 0) this.state.battle.lastBeam = null;
    }

    for (const enemy of this.state.battle.enemies) {
      enemy.x += enemy.speed * effDt;
      enemy.cooldownTimer -= effDt / this.state.battle.enemyCooldownScale;
      if (enemy.cooldownTimer <= 0) {
        enemy.cooldownTimer = this.state.battle.enemyCooldownBase * this.state.battle.enemyCooldownScale;
      }
      if (enemy.x > 640) {
        enemy.x = 20;
        this.state.battle.baseHp = Math.max(10, this.state.battle.baseHp - 5);
      }
    }

    for (const turret of this.state.battle.turrets) {
      turret.fireCooldown -= effDt;
      if (turret.fireCooldown <= 0 && this.state.battle.enemies.length > 0) {
        const target = this.state.battle.enemies[0];
        const dx = target.x - turret.x;
        const dy = target.y - turret.y;
        if (Math.hypot(dx, dy) <= turret.range + 160) {
          target.hp -= 20;
          turret.fireCooldown = 0.65;
          this.state.battle.lastBeam = {
            x1: turret.x,
            y1: turret.y,
            x2: target.x,
            y2: target.y,
            ttl: 0.14,
          };
          if (target.hp <= 0) {
            this.state.battle.enemiesDefeated += 1;
            this.state.resources.alloy += 15;
            this.state.battle.enemies.shift();
          }
        }
      }
    }

    if (this.state.battle.enemies.length < 2) {
      this.state.battle.enemies.push({
        id: this.nextEnemyId++,
        x: 24,
        y: 160 + Math.floor(this.rng() * 60),
        hp: 60 + this.state.battle.wave * 10,
        maxHp: 60 + this.state.battle.wave * 10,
        speed: 32 + this.state.battle.wave * 2,
        cooldownTimer: this.state.battle.enemyCooldownBase * this.state.battle.enemyCooldownScale,
      });
    }
  }

  // --- SETTLEMENT (v1.1.0-liveops FIX BUG-008: monotonic saveRevision guards against stale autosaves) ---
  private persistGuarded(candidate: GameState): boolean {
    try {
      const existingRaw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (existingRaw) {
        const existing = JSON.parse(existingRaw) as Partial<GameState>;
        if (typeof existing.saveRevision === "number" && candidate.saveRevision < existing.saveRevision) {
          return false;
        }
      }
    } catch {
      // ignore corrupted storage and overwrite with valid candidate
    }
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(candidate));
    return true;
  }

  settleHighWave(scoreGain = 450): void {
    this.state.settlement.lastSettledWave += 1;
    this.state.settlement.seasonScore += scoreGain;
    this.state.saveRevision += 1;
    this.state.settlement.lastSavedAt = new Date().toISOString();
    this.persistGuarded(this.state);
    this.log(
      `[SETTLEMENT] Wave ${this.state.settlement.lastSettledWave} settled (+${scoreGain} -> seasonScore=${this.state.settlement.seasonScore}, rev=${this.state.saveRevision}).`
    );
    this.emit();
  }

  triggerSettlementWithAutosaveRace(scoreGain = 450): Promise<void> {
    const staleSnapshot = this.getSnapshot();
    this.state.settlement.autosaveEvents.push(`captured_stale_rev_${staleSnapshot.saveRevision}`);
    this.settleHighWave(scoreGain);
    return new Promise((resolve) => {
      window.setTimeout(() => {
        const wrote = this.persistGuarded(staleSnapshot);
        this.state.settlement.autosaveEvents.push(
          wrote ? "stale_autosave_flushed_to_storage" : "stale_autosave_rejected_by_revision_guard"
        );
        this.log(
          wrote
            ? "[SETTLEMENT] Background autosave flushed snapshot."
            : `[SETTLEMENT] Rejected stale autosave rev=${staleSnapshot.saveRevision} (latest rev=${this.state.saveRevision}).`
        );
        this.emit();
        resolve();
      }, 40);
    });
  }
}

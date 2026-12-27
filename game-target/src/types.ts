export type SceneId =
  | "ftue"
  | "outpost"
  | "battle"
  | "shop"
  | "gacha"
  | "settlement";

export interface BuildQueueItem {
  id: string;
  buildingType: "reactor" | "turret_bay" | "shield_array" | "refinery";
  name: string;
  baseCost: number;
  paidAlloy: number;
  remainingTicks: number;
}

export interface EnemyUnit {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  cooldownTimer: number;
}

export interface TurretUnit {
  id: number;
  slotIndex: number;
  x: number;
  y: number;
  fireCooldown: number;
  range: number;
}

export interface GachaRecord {
  pullIndex: number;
  rarity: "R" | "SR" | "SSR";
  itemName: string;
  day: number;
}

export interface GameState {
  version: string;
  seed: number;
  activeScene: SceneId;
  dayNumber: number;
  saveRevision: number;
  resources: {
    alloy: number;
    crystals: number;
    energy: number;
  };
  ftue: {
    step: 1 | 2 | 3 | 4;
    completed: boolean;
    inventoryOpened: boolean;
    coreModuleEquipped: boolean;
  };
  outpost: {
    discountRate: number;
    turretLevel: number;
    queue: BuildQueueItem[];
    completedBuildings: string[];
  };
  battle: {
    wave: number;
    baseHp: number;
    speedMultiplier: 1 | 2;
    enemyCooldownBase: number;
    enemyCooldownScale: number;
    enemiesDefeated: number;
    running: boolean;
    enemies: EnemyUnit[];
    turrets: TurretUnit[];
    lastBeam: { x1: number; y1: number; x2: number; y2: number; ttl: number } | null;
  };
  shop: {
    firstChargeClaimed: boolean;
    firstChargeClaimCount: number;
    claimedOrderIds: string[];
    flashPackPurchasedCount: number;
    seasonPassXp: number;
    seasonPassLevel: number;
    claimedPassTiers: number[];
    passInventoryRewards: string[];
  };
  gacha: {
    pityCount: number;
    totalPulls: number;
    dailyFreePullUsed: boolean;
    ssrOwned: string[];
    history: GachaRecord[];
  };
  settlement: {
    seasonScore: number;
    lastSettledWave: number;
    lastSavedAt: string | null;
    autosaveEvents: string[];
  };
  logs: string[];
}

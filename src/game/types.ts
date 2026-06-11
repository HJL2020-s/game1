/** 角色职业 */
export type Role = 'mage' | 'warrior' | 'assassin';

/** 角色职业中文名 */
export const RoleNames: Record<Role, string> = {
  mage: '法师',
  warrior: '战士',
  assassin: '刺客',
};

/** 角色基础属性 */
export interface CharacterStats {
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  speed: number;
  minDamage: number;
  maxDamage: number;
  critRate: number;    // 0~1
  critDamage: number;  // 加成倍数，如 0.5 = +50%
}

/** 游戏角色 */
export interface GameCharacter {
  name: string;
  role: Role;
  level: number;
  stats: CharacterStats;
}

/** 装备ID */
export type ItemId =
  | 'healPotion'       // 恢复药
  | 'shieldPotion'     // 护盾药
  | 'comboBlade'       // 连击刀
  | 'vampiricDagger'   // 吸血匕首
  | 'greatShield'      // 大盾
  | 'probabilityDice'  // 概率筛子
  | 'greedBlade'       // 贪婪刀
  | 'suicideTruck'     // 自爆卡车
  | 'spikedShield'     // 尖刺护盾
  | 'russianRoulette'  // 我赌你的枪里没有子弹
  | 'rage';            // 愤怒

/** 装备信息 */
export interface ItemInfo {
  id: ItemId;
  name: string;
  description: string;
  /** 是否为消耗品（战斗中使用） */
  consumable: boolean;
  /** 是否为被动装备（持续生效） */
  passive: boolean;
  /** 基础价格 */
  basePrice: number;
  /** 一次性消耗品 */
  singleUse: boolean;
}

/** 背包中的物品 */
export interface InventoryItem {
  id: ItemId;
  name: string;
  consumed: boolean; // 一次性消耗品是否已使用
}

/** 怪物类型 */
export type EnemyType = 'normal' | 'elite' | 'boss';

/** 战斗日志条目（单次攻击） */
export interface BattleLogEntry {
  round: number;
  attacker: string;
  target: string;
  damage: number;
  isCrit: boolean;
  shieldDamage: number;
  hpDamage: number;
  shieldBroken: boolean;
  targetHpAfter: number;
  targetShieldAfter: number;
  /** 额外效果描述 */
  extra?: string;
}

/** 单回合战斗结果 */
export interface RoundResult {
  round: number;
  logs: BattleLogEntry[];
}

/** 道具使用结果 */
export interface ItemUseResult {
  used: boolean;
  message: string;
  extraDamage?: number; // 自爆卡车等对敌方伤害
  selfDamage?: number;  // 自爆卡车等对自身伤害
  healHp?: number;
  healShield?: number;
  skipAttack?: boolean; // 俄罗斯轮盘赌
  rouletteTriggered?: boolean; // 俄罗斯轮盘赌判定成功
  greedGold?: number;  // 贪婪刀获得的金币
  greedSkipped?: boolean; // 贪婪刀是否选择规避
}

/** 回合制战斗状态 */
export interface TurnBasedBattle {
  player: GameCharacter;
  enemy: GameCharacter;
  round: number;
  logs: BattleLogEntry[];
  roundLogs: BattleLogEntry[];
  finished: boolean;
  winner: 'player' | 'enemy' | null;
  /** 俄罗斯轮盘赌累计触发次数 */
  rouletteCount: number;
  /** 本回合是否已使用消耗品 */
  itemUsedThisRound: boolean;
  /** 贪婪刀本回合是否规避 */
  greedSkippedThisRound: boolean;
  /** 贪婪刀规避获得的金币 */
  greedGoldThisRound: number;
}

/** 战斗结果 */
export interface BattleResult {
  winner: 'player' | 'enemy';
  rounds: number;
  logs: BattleLogEntry[];
  playerFinalHp: number;
  playerFinalShield: number;
  enemyFinalHp: number;
  enemyFinalShield: number;
  goldReward: number;
  expReward: number;
  droppedItem: InventoryItem | null;
}

/** 商店商品 */
export interface ShopItem {
  item: ItemInfo;
  price: number; // 随机后的实际价格
}

/** 楼层选择 */
export type FloorChoice = 'battle' | 'shop';

/** 游戏阶段 */
export type GamePhase = 'title' | 'select' | 'floorChoice' | 'shop' | 'battle' | 'battleEnd' | 'gameOver' | 'victory';

/** 游戏状态 */
export interface GameState {
  phase: GamePhase;
  playerRole: Role | null;
  playerLevel: number;
  player: GameCharacter | null;
  currentFloor: number;     // 当前楼层 (1-20)
  gold: number;             // 金币
  inventory: InventoryItem[]; // 背包
  shopItems: ShopItem[];    // 当前商店商品
  turnBattle: TurnBasedBattle | null;
  battleResult: BattleResult | null;
  message: string;
  /** 精英怪/Boss击败获得的装备 */
  lastDropItem: InventoryItem | null;
}

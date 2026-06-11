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

/** 怪物类型 */
export type MonsterType = 'normal' | 'elite' | 'boss';

/** 怪物定义 */
export interface MonsterDef {
  type: MonsterType;
  name: string;
  role: Role;
  level: number;
  hpMultiplier: number;  // 血量倍率
  shieldAdd: number;     // 额外护盾
  damageAdd: number;     // 额外伤害
  goldReward: [number, number]; // 金币奖励范围
}

/** 装备类型 */
export type EquipType = 'weapon' | 'armor' | 'accessory';

/** 装备定义 */
export interface EquipDef {
  id: string;
  name: string;
  type: EquipType;
  price: number;
  description: string;
  effect: Partial<CharacterStats>; // 增加的属性
}

/** 药水定义 */
export interface PotionDef {
  id: string;
  name: string;
  price: number;
  description: string;
  healHp: number;
  healShield: number;
}

/** 商店物品 */
export type ShopItem = { kind: 'equip'; def: EquipDef } | { kind: 'potion'; def: PotionDef };

/** 楼层节点类型 */
export type FloorNodeType = 'battle' | 'shop' | 'boss';

/** 楼层节点 */
export interface FloorNode {
  type: FloorNodeType;
  monsterType?: MonsterType;  // battle 节点的怪物类型
  monsterDef?: MonsterDef;    // 生成后填充
  shopItems?: ShopItem[];     // shop 节点的商品
  visited: boolean;
}

/** 楼层定义（每层2-3个节点，玩家选一条路） */
export interface TowerFloor {
  floor: number;
  nodes: FloorNode[];
}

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
}

/** 游戏阶段 */
export type GamePhase =
  | 'title'
  | 'select'
  | 'tower'        // 爬塔路线选择
  | 'battle'       // 战斗中
  | 'shop'         // 商店
  | 'battleWin'    // 战斗胜利（展示奖励）
  | 'battleLose'   // 战斗失败
  | 'victory';     // 通关

/** 玩家背包 */
export interface PlayerInventory {
  equips: EquipDef[];
  gold: number;
}

/** 游戏状态 */
export interface GameState {
  phase: GamePhase;
  playerRole: Role | null;
  playerLevel: number;
  player: GameCharacter | null;
  inventory: PlayerInventory;
  currentFloor: number;     // 当前楼层 1-10
  tower: TowerFloor[];      // 塔层结构
  turnBattle: TurnBasedBattle | null;
  battleGoldReward: number;  // 本场战斗金币奖励
  message: string;
}

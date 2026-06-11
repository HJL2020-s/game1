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
  hpMultiplier: number;
  shieldAdd: number;
  damageAdd: number;
  goldReward: [number, number];
}

/** 道具/装备ID */
export type ItemId =
  | 'healPotion'       // 恢复药
  | 'shieldPotion'     // 护盾药
  | 'comboBlade'       // 连击刀
  | 'vampDagger'       // 吸血匕首
  | 'greatShield'      // 大盾
  | 'luckDice'         // 概率筛子
  | 'greedBlade'       // 贪婪刀
  | 'kamikaze'         // 自爆卡车
  | 'spikeShield'      // 尖刺护盾
  | 'russianRoulette'  // 我赌你的枪里没有子弹
  | 'fury';            // 愤怒

/** 道具使用类型 */
export type ItemUseType = 'battle' | 'passive' | 'onAttack' | 'onDefend' | 'onRoundStart';

/** 道具定义 */
export interface ItemDef {
  id: ItemId;
  name: string;
  description: string;
  priceRange: [number, number]; // 价格随机范围
  useType: ItemUseType;         // 使用方式
  stackable: boolean;           // 是否可叠加
}

/** 玩家拥有的道具 */
export interface OwnedItem {
  id: ItemId;
  count: number;
}

/** 商店物品条目 */
export interface ShopEntry {
  item: ItemDef;
  price: number;  // 随机后的实际价格
  sold: boolean;
}

/** 楼层节点类型 */
export type FloorNodeType = 'battle' | 'elite' | 'boss' | 'shop';

/** 楼层节点 */
export interface FloorNode {
  type: FloorNodeType;
  monsterDef?: MonsterDef;
  shopItems?: ShopEntry[];
  visited: boolean;
  cleared: boolean;
}

/** 楼层定义（每层3个选项） */
export interface TowerFloor {
  floor: number;
  nodes: FloorNode[];  // 3个选项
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
  special?: string;  // 特殊效果描述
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
  russianRouletteCount: number;    // 俄罗斯轮盘触发次数
  playerUsedItems: Set<ItemId>;    // 本场已用的一次性道具
  greedBladeChoice: 'damage' | 'gold' | null; // 贪婪刀选择
  kamikazeUsed: boolean;           // 自爆卡车是否已用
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
  items: OwnedItem[];  // 道具列表
  gold: number;
}

/** 游戏状态 */
export interface GameState {
  phase: GamePhase;
  playerRole: Role | null;
  playerLevel: number;
  player: GameCharacter | null;
  inventory: PlayerInventory;
  currentFloor: number;     // 当前楼层 1-20
  selectedNodeIndex: number; // 当前层选中的节点索引 0-2
  tower: TowerFloor[];      // 塔层结构
  turnBattle: TurnBasedBattle | null;
  battleGoldReward: number;
  battleItemReward: ItemDef | null;  // BOSS掉落装备
  message: string;
}

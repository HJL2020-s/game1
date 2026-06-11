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

/** 单回合战斗结果（包含两次攻击） */
export interface RoundResult {
  round: number;
  logs: BattleLogEntry[];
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

/** 战斗结果 */
export interface BattleResult {
  winner: 'player' | 'enemy';
  rounds: number;
  logs: BattleLogEntry[];
  playerFinalHp: number;
  playerFinalShield: number;
  enemyFinalHp: number;
  enemyFinalShield: number;
}

/** 游戏阶段 */
export type GamePhase = 'title' | 'select' | 'battle' | 'result' | 'victory';

/** 游戏状态 */
export interface GameState {
  phase: GamePhase;
  playerRole: Role | null;
  playerLevel: number;
  player: GameCharacter | null;
  currentBattle: number;   // 当前第几场战斗 (1-10)
  battleResult: BattleResult | null;
  turnBattle: TurnBasedBattle | null;  // 回合制战斗状态
  message: string;
}
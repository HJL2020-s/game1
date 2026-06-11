import { Role, GameCharacter, CharacterStats, EnemyType } from './types';

/**
 * 根据等级计算法师伤害范围
 * lv1: 1~5, 每级 min+1 max+4
 * lvN: (1+(N-1)) ~ (5+4*(N-1))
 * lv10: 10~41
 */
function mageDamageRange(level: number): [number, number] {
  return [1 + (level - 1), 5 + 4 * (level - 1)];
}

/**
 * 根据等级计算战士伤害范围
 * lv1: 1~6, 每级 min+1 max+2
 * lvN: (1+(N-1)) ~ (6+2*(N-1))
 * lv10: 10~24
 */
function warriorDamageRange(level: number): [number, number] {
  return [1 + (level - 1), 6 + 2 * (level - 1)];
}

/**
 * 根据等级计算刺客伤害范围
 * lv1: 1~4, 每级 min+1 max+2
 * lvN: (1+(N-1)) ~ (4+2*(N-1))
 * lv10: 10~22
 */
function assassinDamageRange(level: number): [number, number] {
  return [1 + (level - 1), 4 + 2 * (level - 1)];
}

/** 获取角色属性（按等级成长） */
function getBaseStats(role: Role, level: number): CharacterStats {
  const [minDmg, maxDmg] =
    role === 'mage' ? mageDamageRange(level) : 
    role === 'assassin' ? assassinDamageRange(level) : 
    warriorDamageRange(level);

  const base: Record<Role, { hp: number; shield: number; speed: number; critRate: number; critDamage: number }> = {
    mage: { hp: 80, shield: 100, speed: 8, critRate: 0.05, critDamage: 0.5 },
    warrior: { hp: 120, shield: 50, speed: 6, critRate: 0.05, critDamage: 0.5 },
    assassin: { hp: 60, shield: 20, speed: 12, critRate: 0.15, critDamage: 0.80 },
  };

  const growth: Record<Role, { hp: number; shield: number; speed: number; critRate: number; critDamage: number }> = {
    mage: { hp: 15, shield: 20, speed: 0, critRate: 0, critDamage: 0 },
    warrior: { hp: 25, shield: 10, speed: 0, critRate: 0, critDamage: 0 },
    assassin: { hp: 8, shield: 5, speed: 1, critRate: 0.01, critDamage: 0.05 },
  };

  const b = base[role];
  const g = growth[role];
  const lv = level - 1;

  const hp = b.hp + g.hp * lv;
  const shield = b.shield + g.shield * lv;
  const speed = b.speed + g.speed * lv;
  const critRate = b.critRate + g.critRate * lv;
  const critDamage = b.critDamage + g.critDamage * lv;

  return {
    hp,
    maxHp: hp,
    shield,
    maxShield: shield,
    speed,
    minDamage: minDmg,
    maxDamage: maxDmg,
    critRate,
    critDamage,
  };
}

/** 创建角色 */
export function createCharacter(role: Role, level: number, name?: string): GameCharacter {
  return {
    name: name || getRoleName(role),
    role,
    level,
    stats: getBaseStats(role, level),
  };
}

/** 创建敌人 */
export function createEnemy(floor: number, enemyType: EnemyType): GameCharacter {
  // 怪物等级跟随楼层
  const level = Math.min(10, Math.ceil(floor / 2));
  const isEasy = floor <= 3; // 前三层怪物血量-25%

  let baseChar: GameCharacter;
  const prefix = enemyType === 'boss' ? '💀 BOSS ' : enemyType === 'elite' ? '👹 精英 ' : '👾 ';
  const name = `${prefix}战士 Lv.${level}`;

  switch (enemyType) {
    case 'boss':
      baseChar = createCharacter('warrior', level, name);
      // Boss: 2倍血量和护盾，1.5倍攻击
      baseChar.stats.maxHp = Math.floor(baseChar.stats.maxHp * 2);
      baseChar.stats.hp = baseChar.stats.maxHp;
      baseChar.stats.maxShield = Math.floor(baseChar.stats.maxShield * 2);
      baseChar.stats.shield = baseChar.stats.maxShield;
      baseChar.stats.maxDamage = Math.floor(baseChar.stats.maxDamage * 1.5);
      break;
    case 'elite':
      baseChar = createCharacter('warrior', level, name);
      // 精英: 1.5倍血量和护盾，1.2倍攻击
      baseChar.stats.maxHp = Math.floor(baseChar.stats.maxHp * 1.5);
      baseChar.stats.hp = baseChar.stats.maxHp;
      baseChar.stats.maxShield = Math.floor(baseChar.stats.maxShield * 1.5);
      baseChar.stats.shield = baseChar.stats.maxShield;
      baseChar.stats.maxDamage = Math.floor(baseChar.stats.maxDamage * 1.2);
      break;
    default:
      baseChar = createCharacter('warrior', level, name);
      break;
  }

  // 前三层怪物血量-25%
  if (isEasy) {
    baseChar.stats.maxHp = Math.floor(baseChar.stats.maxHp * 0.75);
    baseChar.stats.hp = baseChar.stats.maxHp;
  }

  return baseChar;
}

/** 获取当前楼层的敌人类型 */
export function getEnemyType(floor: number): EnemyType {
  if (floor % 10 === 0) return 'boss';
  if (floor % 3 === 0) return 'elite';
  return 'normal';
}

/** 获取角色中文名 */
export function getRoleName(role: Role): string {
  const names: Record<Role, string> = { mage: '法师', warrior: '战士', assassin: '刺客' };
  return names[role];
}

/** 展示用属性面板数据 */
export function getStatsDisplay(stats: CharacterStats, role: Role) {
  return [
    { label: '❤️ 生命', value: `${stats.hp}/${stats.maxHp}` },
    { label: '🛡️ 护盾', value: `${stats.shield}/${stats.maxShield}` },
    { label: '💨 速度', value: String(stats.speed) },
    { label: '⚔️ 攻击', value: `${stats.minDamage}~${stats.maxDamage}` },
    { label: '🎯 暴击率', value: `${(stats.critRate * 100).toFixed(0)}%` },
    { label: '💥 暴伤', value: `+${(stats.critDamage * 100).toFixed(0)}%` },
  ];
}

/** 获取角色特殊能力描述 */
export function getPassiveDescription(role: Role): string {
  switch (role) {
    case 'mage':
      return '攻击对护盾目标增伤（最高+50%）';
    case 'warrior':
      return '高血量成长，每级+25HP';
    case 'assassin':
      return '高速度高暴击，属性全面提升';
  }
}

/** 升级后更新角色属性 */
export function levelUpCharacter(char: GameCharacter): GameCharacter {
  const newLevel = Math.min(10, char.level + 1);
  const stats = getBaseStats(char.role, newLevel);
  return {
    ...char,
    level: newLevel,
    stats,
  };
}

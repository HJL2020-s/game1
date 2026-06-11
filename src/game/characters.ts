import { Role, GameCharacter, CharacterStats } from './types';

/**
 * 根据等级计算法师伤害范围
 * lv1: 1-10, lv2: 1-15, ... lvN: 1 ~ (5+5N)
 */
function mageDamageRange(level: number): [number, number] {
  return [1, 5 + 5 * level];
}

/**
 * 根据等级计算战士/刺客伤害范围
 * lv1: 1-15, lv2: 1-20, ... lvN: 1 ~ (10+5N)
 */
function warriorDamageRange(level: number): [number, number] {
  return [1, 10 + 5 * level];
}

/** 获取角色基础属性（不依赖等级） */
function getBaseStats(role: Role, level: number): CharacterStats {
  const [minDmg, maxDmg] =
    role === 'mage' ? mageDamageRange(level) : warriorDamageRange(level);

  const base: Record<Role, { hp: number; shield: number; speed: number; critRate: number; critDamage: number }> = {
    mage: { hp: 100, shield: level * 8, speed: 7, critRate: 0.05, critDamage: 0.5 },
    warrior: { hp: 150, shield: level * 12, speed: 5, critRate: 0.05, critDamage: 0.5 },
    assassin: { hp: 100, shield: level * 6, speed: 10, critRate: 0.5, critDamage: 1.0 },
  };

  const b = base[role];
  return {
    hp: b.hp,
    maxHp: b.hp,
    shield: b.shield,
    maxShield: b.shield,
    speed: b.speed,
    minDamage: minDmg,
    maxDamage: maxDmg,
    critRate: b.critRate,
    critDamage: b.critDamage,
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

/** 创建敌人（战士模板，与玩家同等级） */
export function createEnemy(level: number): GameCharacter {
  return createCharacter('warrior', level, `敌军·战士 Lv.${level}`);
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
      return '对护盾造成伤害 +50%';
    case 'warrior':
      return '生命值 +50%（150HP）';
    case 'assassin':
      return '暴击率 50%，暴击伤害 +100%';
  }
}

/** 升级后重置/更新角色属性 */
export function levelUpCharacter(char: GameCharacter): GameCharacter {
  const newLevel = char.level + 1;
  const stats = getBaseStats(char.role, newLevel);
  // 恢复满血满盾
  return {
    ...char,
    level: newLevel,
    stats,
  };
}
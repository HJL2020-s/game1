import { Role, GameCharacter, CharacterStats, MonsterType, MonsterDef, EquipDef, PotionDef, ShopItem } from './types';

// ============================================================
// 法师属性 (速度8, lv1: HP80/盾100/攻1~5, 每级: HP+15/盾+20/攻min+1 max+4)
// lv10: HP215/盾280/攻10~41
// ============================================================
function mageDamageRange(level: number): [number, number] {
  return [1 + (level - 1), 5 + 4 * (level - 1)];
}

// ============================================================
// 战士属性 (速度3, lv1: HP150/盾100/攻1~15, 每级: HP+20/盾+0/攻min+1 max+5)
// lv10: HP330/盾100/攻10~60
// ============================================================
function warriorDamageRange(level: number): [number, number] {
  return [1 + (level - 1), 15 + 5 * (level - 1)];
}

// ============================================================
// 刺客属性 (速度4, lv1: HP100/盾100/攻1~5, 每级: HP+10/盾+0/攻min+1 max+5)
// lv10: HP190/盾100/攻10~50, 暴击60%/暴伤+200%
// ============================================================
function assassinDamageRange(level: number): [number, number] {
  return [1 + (level - 1), 5 + 5 * (level - 1)];
}

/** 获取角色属性（按等级成长） */
function getBaseStats(role: Role, level: number): CharacterStats {
  const [minDmg, maxDmg] =
    role === 'mage' ? mageDamageRange(level) : 
    role === 'assassin' ? assassinDamageRange(level) : 
    warriorDamageRange(level);

  const base: Record<Role, { hp: number; shield: number; speed: number; critRate: number; critDamage: number }> = {
    mage: { hp: 80, shield: 100, speed: 8, critRate: 0.05, critDamage: 0.5 },
    warrior: { hp: 150, shield: 100, speed: 3, critRate: 0.05, critDamage: 0.5 },
    assassin: { hp: 100, shield: 100, speed: 4, critRate: 0.60, critDamage: 2.0 },
  };

  const growth: Record<Role, { hp: number; shield: number; speed: number; critRate: number; critDamage: number }> = {
    mage: { hp: 15, shield: 20, speed: 0, critRate: 0, critDamage: 0 },
    warrior: { hp: 20, shield: 0, speed: 0, critRate: 0, critDamage: 0 },
    assassin: { hp: 10, shield: 0, speed: 0, critRate: 0, critDamage: 0 },
  };

  const b = base[role];
  const g = growth[role];
  const lv = level - 1;

  const hp = b.hp + g.hp * lv;
  const shield = b.shield + g.shield * lv;

  return {
    hp,
    maxHp: hp,
    shield,
    maxShield: shield,
    speed: b.speed + g.speed * lv,
    minDamage: minDmg,
    maxDamage: maxDmg,
    critRate: b.critRate + g.critRate * lv,
    critDamage: b.critDamage + g.critDamage * lv,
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
export function createEnemy(level: number, monsterType: MonsterType = 'normal'): GameCharacter {
  const hpMultiplier = monsterType === 'boss' ? 2.0 : monsterType === 'elite' ? 1.25 : 1.0;
  const base = createCharacter('warrior', level, getMonsterName(monsterType, level));
  base.stats.maxHp = Math.floor(base.stats.maxHp * hpMultiplier);
  base.stats.hp = base.stats.maxHp;
  return base;
}

function getMonsterName(type: MonsterType, level: number): string {
  switch (type) {
    case 'boss': return `💀 暗影之主 Lv.${level}`;
    case 'elite': return `⚔️ 精英战士 Lv.${level}`;
    case 'normal': return `敌军·战士 Lv.${level}`;
  }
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
      return '对护盾目标增伤(最高+75%)';
    case 'warrior':
      return '高血量成长，每级+20HP';
    case 'assassin':
      return '60%暴击率，暴伤+200%';
  }
}

/** 升级后重置/更新角色属性 */
export function levelUpCharacter(char: GameCharacter): GameCharacter {
  const newLevel = char.level + 1;
  const stats = getBaseStats(char.role, newLevel);
  return { ...char, level: newLevel, stats };
}

/** 计算金币奖励 */
export function calcGoldReward(monsterType: MonsterType): number {
  const base = Math.floor(Math.random() * 11) + 10; // 10~20
  return monsterType === 'elite' ? base + 10 : monsterType === 'boss' ? base + 30 : base;
}

// ============================================================
// 商店系统
// ============================================================

const ALL_EQUIPS: EquipDef[] = [
  { id: 'iron_sword', name: '铁剑', type: 'weapon', price: 30, description: '攻击力+5', effect: { minDamage: 2, maxDamage: 5 } },
  { id: 'steel_sword', name: '钢剑', type: 'weapon', price: 60, description: '攻击力+10', effect: { minDamage: 4, maxDamage: 10 } },
  { id: 'flame_sword', name: '烈焰剑', type: 'weapon', price: 100, description: '攻击力+18', effect: { minDamage: 6, maxDamage: 18 } },
  { id: 'leather_armor', name: '皮甲', type: 'armor', price: 25, description: '生命+30', effect: { hp: 30, maxHp: 30 } },
  { id: 'chain_mail', name: '锁子甲', type: 'armor', price: 55, description: '生命+60 护盾+20', effect: { hp: 60, maxHp: 60, shield: 20, maxShield: 20 } },
  { id: 'plate_armor', name: '板甲', type: 'armor', price: 90, description: '生命+100 护盾+40', effect: { hp: 100, maxHp: 100, shield: 40, maxShield: 40 } },
  { id: 'speed_ring', name: '疾风戒', type: 'accessory', price: 40, description: '速度+3', effect: { speed: 3 } },
  { id: 'crit_ring', name: '暴击戒', type: 'accessory', price: 50, description: '暴击率+15%', effect: { critRate: 0.15 } },
  { id: 'power_ring', name: '力量戒', type: 'accessory', price: 70, description: '暴击伤害+50%', effect: { critDamage: 0.5 } },
];

const ALL_POTIONS: PotionDef[] = [
  { id: 'small_hp', name: '小回复药', price: 15, description: '恢复40HP', healHp: 40, healShield: 0 },
  { id: 'large_hp', name: '大回复药', price: 30, description: '恢复80HP', healHp: 80, healShield: 0 },
  { id: 'shield_potion', name: '护盾药', price: 20, description: '恢复50护盾', healHp: 0, healShield: 50 },
  { id: 'full_restore', name: '全能药', price: 50, description: '恢复全部HP和护盾', healHp: 9999, healShield: 9999 },
];

/** 生成商店物品 */
export function generateShopItems(floor: number): ShopItem[] {
  const items: ShopItem[] = [];

  // 根据楼层选择装备等级
  const equipTier = floor <= 3 ? 0 : floor <= 6 ? 1 : 2;
  const weaponEquips = ALL_EQUIPS.filter(e => e.type === 'weapon');
  const armorEquips = ALL_EQUIPS.filter(e => e.type === 'armor');
  const accEquips = ALL_EQUIPS.filter(e => e.type === 'accessory');

  // 每种装备选一个对应等级的
  items.push({ kind: 'equip', def: weaponEquips[equipTier] });
  items.push({ kind: 'equip', def: armorEquips[equipTier] });
  items.push({ kind: 'equip', def: accEquips[Math.min(equipTier, accEquips.length - 1)] });

  // 药水选择
  items.push({ kind: 'potion', def: ALL_POTIONS[0] }); // 小回复
  if (floor >= 3) items.push({ kind: 'potion', def: ALL_POTIONS[2] }); // 护盾
  if (floor >= 5) items.push({ kind: 'potion', def: ALL_POTIONS[1] }); // 大回复
  if (floor >= 7) items.push({ kind: 'potion', def: ALL_POTIONS[3] }); // 全能

  return items;
}

/** 应用装备效果到角色 */
export function applyEquipToCharacter(char: GameCharacter, equip: EquipDef): GameCharacter {
  const stats = { ...char.stats };
  const eff = equip.effect;
  if (eff.maxHp) { stats.maxHp += eff.maxHp; stats.hp += eff.maxHp; }
  if (eff.hp) { stats.hp = Math.min(stats.hp + eff.hp, stats.maxHp); }
  if (eff.maxShield) { stats.maxShield += eff.maxShield; stats.shield += eff.maxShield; }
  if (eff.shield) { stats.shield = Math.min(stats.shield + eff.shield, stats.maxShield); }
  if (eff.speed) stats.speed += eff.speed;
  if (eff.minDamage) stats.minDamage += eff.minDamage;
  if (eff.maxDamage) stats.maxDamage += eff.maxDamage;
  if (eff.critRate) stats.critRate += eff.critRate;
  if (eff.critDamage) stats.critDamage += eff.critDamage;
  return { ...char, stats };
}

/** 应用药水效果到角色 */
export function applyPotionToCharacter(char: GameCharacter, potion: PotionDef): GameCharacter {
  const stats = { ...char.stats };
  if (potion.healHp > 0) stats.hp = Math.min(stats.hp + potion.healHp, stats.maxHp);
  if (potion.healShield > 0) stats.shield = Math.min(stats.shield + potion.healShield, stats.maxShield);
  return { ...char, stats };
}

/** 重新应用所有装备效果 */
export function reapplyAllEquips(char: GameCharacter, equips: EquipDef[]): GameCharacter {
  // 先获取基础属性（不含装备）
  const baseStats = getBaseStats(char.role, char.level);
  let result: GameCharacter = { ...char, stats: { ...baseStats } };
  for (const eq of equips) {
    result = applyEquipToCharacter(result, eq);
  }
  return result;
}

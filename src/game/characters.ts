import {
  Role, GameCharacter, CharacterStats, MonsterType, MonsterDef,
  ItemId, ItemDef, OwnedItem, ShopEntry, TowerFloor, FloorNode, FloorNodeType
} from './types';

// ============================================================
// 法师属性 (速度8, lv1: HP80/盾100/攻1~5, 每级: HP+15/盾+20/攻min+1 max+4)
// lv10: HP215/盾280/攻10~41
// ============================================================
function mageDamageRange(level: number): [number, number] {
  return [1 + (level - 1), 5 + 4 * (level - 1)];
}

// ============================================================
// 战士属性 (速度6, lv1: HP120/盾50/攻1~6, 每级: HP+25/盾+10/攻min+1 max+2)
// lv10: HP345/盾140/攻10~24
// ============================================================
function warriorDamageRange(level: number): [number, number] {
  return [1 + (level - 1), 6 + 2 * (level - 1)];
}

// ============================================================
// 刺客属性 (速度12, lv1: HP60/盾20/攻1~4, 每级: HP+8/盾+5/攻min+1 max+2/速+1/暴率+1%/暴伤+5%)
// lv10: HP132/盾65/攻10~22/速21/暴24%/暴伤125%
// ============================================================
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
    assassin: { hp: 60, shield: 20, speed: 12, critRate: 0.65, critDamage: 0.8 },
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
export function createEnemy(level: number, monsterType: MonsterType = 'normal', floor: number = 1): GameCharacter {
  const hpMultiplier = monsterType === 'boss' ? 2.0 : monsterType === 'elite' ? 1.25 : 1.0;
  // 前3层普通怪血量-25%
  const floorPenalty = (floor <= 3 && monsterType === 'normal') ? 0.75 : 1.0;
  const base = createCharacter('warrior', level, getMonsterName(monsterType, level));
  base.stats.maxHp = Math.floor(base.stats.maxHp * hpMultiplier * floorPenalty);
  base.stats.hp = base.stats.maxHp;
  // 精英和BOSS额外护盾
  if (monsterType === 'elite') {
    base.stats.shield += 20;
    base.stats.maxShield += 20;
  }
  if (monsterType === 'boss') {
    base.stats.shield += 50;
    base.stats.maxShield += 50;
  }
  return base;
}

function getMonsterName(type: MonsterType, level: number): string {
  switch (type) {
    case 'boss': return `💀 暗影领主 Lv.${level}`;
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
      return '对护盾目标增伤(最高+50%)';
    case 'warrior':
      return '高血量成长，每级+25HP';
    case 'assassin':
      return '高速高暴，全属性成长';
  }
}

/** 升级后重置/更新角色属性 */
export function levelUpCharacter(char: GameCharacter): GameCharacter {
  const newLevel = char.level + 1;
  const stats = getBaseStats(char.role, newLevel);
  return { ...char, level: newLevel, stats };
}

/** 计算金币奖励 */
export function calcGoldReward(monsterType: MonsterType, floor: number): number {
  const base = Math.floor(Math.random() * 11) + 10 + floor * 2; // 随楼层增长
  return monsterType === 'elite' ? base + 15 : monsterType === 'boss' ? base + 50 : base;
}

// ============================================================
// 道具系统
// ============================================================

/** 所有道具定义 */
export const ALL_ITEMS: ItemDef[] = [
  {
    id: 'healPotion',
    name: '恢复药',
    description: '战斗中使用，恢复25%生命',
    priceRange: [15, 30],
    useType: 'battle',
    stackable: true,
  },
  {
    id: 'shieldPotion',
    name: '护盾药',
    description: '战斗中使用，恢复25%护盾',
    priceRange: [15, 30],
    useType: 'battle',
    stackable: true,
  },
  {
    id: 'comboBlade',
    name: '连击刀',
    description: '30%概率多进攻一次',
    priceRange: [40, 70],
    useType: 'onAttack',
    stackable: false,
  },
  {
    id: 'vampDagger',
    name: '吸血匕首',
    description: '每次进攻返还伤害20%血量',
    priceRange: [50, 80],
    useType: 'onAttack',
    stackable: false,
  },
  {
    id: 'greatShield',
    name: '大盾',
    description: '增加100点护甲',
    priceRange: [60, 100],
    useType: 'passive',
    stackable: false,
  },
  {
    id: 'luckDice',
    name: '概率筛子',
    description: '进攻时两次判定，选较高伤害',
    priceRange: [50, 90],
    useType: 'onAttack',
    stackable: false,
  },
  {
    id: 'greedBlade',
    name: '贪婪刀',
    description: '伤害=对方剩余血量，可选择规避获等额金币',
    priceRange: [40, 70],
    useType: 'onAttack',
    stackable: false,
  },
  {
    id: 'kamikaze',
    name: '自爆卡车',
    description: '战斗中使用，敌我双方受100伤害',
    priceRange: [25, 45],
    useType: 'battle',
    stackable: true,
  },
  {
    id: 'spikeShield',
    name: '尖刺护盾',
    description: '有护盾时敌方对护盾伤害30%概率返还双倍',
    priceRange: [50, 85],
    useType: 'onDefend',
    stackable: false,
  },
  {
    id: 'russianRoulette',
    name: '赌枪无弹',
    description: '跳过攻击，若对方伤害<10则规避;触发3次击杀对手',
    priceRange: [60, 100],
    useType: 'battle',
    stackable: false,
  },
  {
    id: 'fury',
    name: '愤怒',
    description: '失去血量越多攻击上限越高，最高+50',
    priceRange: [40, 70],
    useType: 'passive',
    stackable: false,
  },
];

/** 根据ID获取道具定义 */
export function getItemDef(id: ItemId): ItemDef {
  return ALL_ITEMS.find(i => i.id === id)!;
}

/** 随机价格 */
export function randomPrice(priceRange: [number, number]): number {
  return Math.floor(Math.random() * (priceRange[1] - priceRange[0] + 1)) + priceRange[0];
}

/** 生成商店4件商品 */
export function generateShopItems(floor: number): ShopEntry[] {
  const entries: ShopEntry[] = [];
  // 根据楼层权重选择道具
  const pool = [...ALL_ITEMS];
  const selected: ItemDef[] = [];

  // 随机选4个不重复道具
  for (let i = 0; i < 4 && pool.length > 0; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    selected.push(pool.splice(idx, 1)[0]);
  }

  for (const item of selected) {
    entries.push({
      item,
      price: randomPrice(item.priceRange),
      sold: false,
    });
  }

  return entries;
}

/** 应用大盾效果（增加100护甲） */
export function applyGreatShield(char: GameCharacter): GameCharacter {
  const stats = { ...char.stats };
  stats.maxShield += 100;
  stats.shield += 100;
  return { ...char, stats };
}

/** 应用愤怒效果（根据已失去血量增加攻击上限） */
export function applyFuryBonus(char: GameCharacter): GameCharacter {
  const stats = { ...char.stats };
  const hpLost = stats.maxHp - stats.hp;
  const hpLostRatio = hpLost / stats.maxHp;
  // 最多+50攻击上限
  const bonus = Math.floor(hpLostRatio * 50);
  stats.maxDamage += bonus;
  return { ...char, stats };
}

/** 应用恢复药 */
export function applyHealPotion(char: GameCharacter): GameCharacter {
  const stats = { ...char.stats };
  stats.hp = Math.min(stats.hp + Math.floor(stats.maxHp * 0.25), stats.maxHp);
  return { ...char, stats };
}

/** 应用护盾药 */
export function applyShieldPotion(char: GameCharacter): GameCharacter {
  const stats = { ...char.stats };
  stats.shield = Math.min(stats.shield + Math.floor(stats.maxShield * 0.25), stats.maxShield);
  return { ...char, stats };
}

/** 应用自爆卡车 */
export function applyKamikaze(player: GameCharacter, enemy: GameCharacter): { player: GameCharacter; enemy: GameCharacter } {
  let pStats = { ...player.stats };
  let eStats = { ...enemy.stats };

  // 敌方受100伤害
  let dmg = 100;
  if (eStats.shield > 0) {
    const shieldDmg = Math.min(eStats.shield, dmg);
    eStats.shield -= shieldDmg;
    dmg -= shieldDmg;
  }
  eStats.hp = Math.max(0, eStats.hp - dmg);

  // 我方受100伤害
  dmg = 100;
  if (pStats.shield > 0) {
    const shieldDmg = Math.min(pStats.shield, dmg);
    pStats.shield -= shieldDmg;
    dmg -= shieldDmg;
  }
  pStats.hp = Math.max(0, pStats.hp - dmg);

  return {
    player: { ...player, stats: pStats },
    enemy: { ...enemy, stats: eStats },
  };
}

/** 检查玩家是否拥有某道具 */
export function hasItem(items: OwnedItem[], id: ItemId): boolean {
  return items.some(i => i.id === id && i.count > 0);
}

/** 消耗一个道具 */
export function consumeItem(items: OwnedItem[], id: ItemId): OwnedItem[] {
  return items.map(i =>
    i.id === id ? { ...i, count: i.count - 1 } : i
  ).filter(i => i.count > 0);
}

/** 添加道具到背包 */
export function addItem(items: OwnedItem[], id: ItemId, count: number = 1): OwnedItem[] {
  const existing = items.find(i => i.id === id);
  if (existing) {
    return items.map(i =>
      i.id === id ? { ...i, count: i.count + count } : i
    );
  }
  return [...items, { id, count }];
}

/** 获取道具名称 */
export function getItemName(id: ItemId): string {
  return getItemDef(id).name;
}

// ============================================================
// 塔层系统
// ============================================================

/** 生成20层塔，每层3个选项 */
export function generateTower(): TowerFloor[] {
  const tower: TowerFloor[] = [];

  for (let floor = 1; floor <= 20; floor++) {
    const nodes: FloorNode[] = [];

    // BOSS层只有1个BOSS节点 + 2个辅助选项（商店/战斗）
    if (floor === 10 || floor === 20) {
      const bossNode: FloorNode = {
        type: 'boss',
        visited: false,
        cleared: false,
      };
      // BOSS层另外2个选项是商店或普通战斗
      for (let i = 0; i < 2; i++) {
        const auxType: FloorNodeType = Math.random() < 0.5 ? 'battle' : 'shop';
        const auxNode: FloorNode = {
          type: auxType,
          visited: false,
          cleared: false,
        };
        if (auxType === 'shop') {
          auxNode.shopItems = generateShopItems(floor);
        }
        nodes.push(auxNode);
      }
      nodes.push(bossNode);
    } else if (floor % 3 === 0) {
      // 精英层：保证至少1个精英战，其余随机
      const eliteNode: FloorNode = {
        type: 'elite',
        visited: false,
        cleared: false,
      };
      nodes.push(eliteNode);
      for (let i = 0; i < 2; i++) {
        const nt: FloorNodeType = Math.random() < 0.5 ? 'battle' : 'shop';
        const node: FloorNode = {
          type: nt,
          visited: false,
          cleared: false,
        };
        if (nt === 'shop') {
          node.shopItems = generateShopItems(floor);
        }
        nodes.push(node);
      }
    } else {
      // 普通层：3个选项完全随机（战斗/商店），前3层不会出现精英
      for (let i = 0; i < 3; i++) {
        const nt: FloorNodeType = Math.random() < 0.5 ? 'battle' : 'shop';
        const node: FloorNode = {
          type: nt,
          visited: false,
          cleared: false,
        };
        if (nt === 'shop') {
          node.shopItems = generateShopItems(floor);
        }
        nodes.push(node);
      }
    }

    tower.push({ floor, nodes });
  }

  return tower;
}

/** 获取节点类型的中文名 */
export function getNodeTypeName(type: FloorNodeType): string {
  switch (type) {
    case 'battle': return '⚔️ 战斗';
    case 'elite': return '💀 精英战';
    case 'boss': return '👹 BOSS';
    case 'shop': return '🏪 商店';
  }
}

/** 获取节点类型的描述 */
export function getNodeTypeDesc(type: FloorNodeType): string {
  switch (type) {
    case 'battle': return '击败敌人获取经验和金币';
    case 'elite': return '强力敌人，奖励更丰厚';
    case 'boss': return '击败BOSS获取大量金币和装备';
    case 'shop': return '购买道具和装备';
  }
}

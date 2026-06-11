import { GameCharacter, BattleLogEntry, OwnedItem, ItemId } from './types';
import { hasItem, applyFuryBonus, getItemName } from './characters';

/** 在范围内随机整数 [min, max] */
function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** 执行一次攻击，返回造成的伤害（含暴击、被动、道具效果） */
function calcDamage(
  attacker: GameCharacter,
  defender: GameCharacter,
  playerItems: OwnedItem[],
  isPlayerAttacker: boolean,
): { damage: number; isCrit: boolean; special: string } {
  // 愤怒效果：攻击方是玩家且有愤怒道具时
  let effectiveAttacker = attacker;
  if (isPlayerAttacker && hasItem(playerItems, 'fury')) {
    effectiveAttacker = applyFuryBonus(attacker);
  }

  let rawDamage = randInt(effectiveAttacker.stats.minDamage, effectiveAttacker.stats.maxDamage);
  let isCrit = Math.random() < effectiveAttacker.stats.critRate;
  let finalDamage = rawDamage;
  let special = '';

  // 概率筛子：两次判定取较高
  if (isPlayerAttacker && hasItem(playerItems, 'luckDice')) {
    const roll2 = randInt(effectiveAttacker.stats.minDamage, effectiveAttacker.stats.maxDamage);
    if (roll2 > rawDamage) {
      finalDamage = roll2;
      special = '🎲概率筛子生效!';
    }
  }

  // 暴击计算
  if (isCrit) {
    finalDamage = Math.floor(finalDamage * (1 + effectiveAttacker.stats.critDamage));
  }

  // 法师被动：目标有护盾时，根据护盾剩余百分比增伤，最高+50%
  if (effectiveAttacker.role === 'mage' && defender.stats.shield > 0 && defender.stats.maxShield > 0) {
    const shieldPercent = defender.stats.shield / defender.stats.maxShield;
    const bonus = 0.5 * shieldPercent;
    finalDamage = Math.floor(finalDamage * (1 + bonus));
  }

  return { damage: Math.max(1, finalDamage), isCrit, special };
}

/** 应用伤害到目标，返回伤害分解 */
function applyDamage(
  target: GameCharacter,
  damage: number,
  playerItems: OwnedItem[],
  isPlayerDefender: boolean,
): {
  shieldDamage: number;
  hpDamage: number;
  shieldBroken: boolean;
  reflected: number;
} {
  let remaining = damage;
  let shieldDamage = 0;
  let hpDamage = 0;
  let shieldBroken = false;
  let reflected = 0;

  if (target.stats.shield > 0) {
    // 尖刺护盾：30%概率返还双倍护盾伤害
    if (isPlayerDefender && hasItem(playerItems, 'spikeShield') && Math.random() < 0.3) {
      reflected = Math.floor(damage * 2);
    }

    if (remaining <= target.stats.shield) {
      shieldDamage = remaining;
      target.stats.shield -= remaining;
      remaining = 0;
    } else {
      shieldDamage = target.stats.shield;
      remaining -= target.stats.shield;
      target.stats.shield = 0;
      shieldBroken = true;
    }
  }

  if (remaining > 0) {
    hpDamage = Math.min(remaining, target.stats.hp);
    target.stats.hp -= hpDamage;
  }

  return { shieldDamage, hpDamage, shieldBroken, reflected };
}

/** 单次攻击流程 */
function executeSingleAttack(
  attacker: GameCharacter,
  defender: GameCharacter,
  round: number,
  playerItems: OwnedItem[],
  isPlayerAttacker: boolean,
): BattleLogEntry[] {
  const logs: BattleLogEntry[] = [];
  const { damage, isCrit, special } = calcDamage(attacker, defender, playerItems, isPlayerAttacker);
  const isPlayerDefender = !isPlayerAttacker;
  const { shieldDamage, hpDamage, shieldBroken, reflected } = applyDamage(defender, damage, playerItems, isPlayerDefender);

  let specialText = special;

  // 吸血匕首：返还20%伤害血量
  if (isPlayerAttacker && hasItem(playerItems, 'vampDagger')) {
    const heal = Math.floor(damage * 0.2);
    attacker.stats.hp = Math.min(attacker.stats.hp + heal, attacker.stats.maxHp);
    specialText += (specialText ? ' ' : '') + `🩸吸血+${heal}`;
  }

  // 尖刺护盾反射
  if (reflected > 0) {
    let refRemaining = reflected;
    if (attacker.stats.shield > 0) {
      const sRef = Math.min(attacker.stats.shield, refRemaining);
      attacker.stats.shield -= sRef;
      refRemaining -= sRef;
    }
    if (refRemaining > 0) {
      attacker.stats.hp = Math.max(0, attacker.stats.hp - refRemaining);
    }
    specialText += (specialText ? ' ' : '') + `🔱尖刺反射${reflected}!`;
  }

  logs.push({
    round,
    attacker: attacker.name,
    target: defender.name,
    damage,
    isCrit,
    shieldDamage,
    hpDamage,
    shieldBroken,
    targetHpAfter: defender.stats.hp,
    targetShieldAfter: defender.stats.shield,
    special: specialText || undefined,
  });

  // 连击刀：30%概率再攻击一次
  if (isPlayerAttacker && hasItem(playerItems, 'comboBlade') && Math.random() < 0.3) {
    if (defender.stats.hp > 0) {
      const { damage: dmg2, isCrit: crit2, special: sp2 } = calcDamage(attacker, defender, playerItems, true);
      const { shieldDamage: sd2, hpDamage: hd2, shieldBroken: sb2 } = applyDamage(defender, dmg2, playerItems, false);

      let specialText2 = '⚡连击! ' + (sp2 || '');

      if (hasItem(playerItems, 'vampDagger')) {
        const heal = Math.floor(dmg2 * 0.2);
        attacker.stats.hp = Math.min(attacker.stats.hp + heal, attacker.stats.maxHp);
        specialText2 += ` 🩸吸血+${heal}`;
      }

      logs.push({
        round,
        attacker: attacker.name,
        target: defender.name,
        damage: dmg2,
        isCrit: crit2,
        shieldDamage: sd2,
        hpDamage: hd2,
        shieldBroken: sb2,
        targetHpAfter: defender.stats.hp,
        targetShieldAfter: defender.stats.shield,
        special: specialText2 || undefined,
      });
    }
  }

  return logs;
}

/** 贪婪刀逻辑 */
export function executeGreedBladeAttack(
  player: GameCharacter,
  enemy: GameCharacter,
  round: number,
  choice: 'damage' | 'gold',
): { logs: BattleLogEntry[]; goldGained: number } {
  const logs: BattleLogEntry[] = [];
  let goldGained = 0;

  if (choice === 'damage') {
    // 伤害等于对方剩余血量
    const damage = enemy.stats.hp;
    enemy.stats.hp = 0;
    logs.push({
      round,
      attacker: player.name,
      target: enemy.name,
      damage,
      isCrit: false,
      shieldDamage: 0,
      hpDamage: damage,
      shieldBroken: false,
      targetHpAfter: 0,
      targetShieldAfter: enemy.stats.shield,
      special: `🗡️贪婪刀! 直接斩杀!`,
    });
  } else {
    // 规避伤害，获得等额金币
    goldGained = enemy.stats.hp;
    logs.push({
      round,
      attacker: player.name,
      target: enemy.name,
      damage: 0,
      isCrit: false,
      shieldDamage: 0,
      hpDamage: 0,
      shieldBroken: false,
      targetHpAfter: enemy.stats.hp,
      targetShieldAfter: enemy.stats.shield,
      special: `💰贪婪刀! 获得${goldGained}金币!`,
    });
  }

  return { logs, goldGained };
}

/** 执行一个回合：按速度决定顺序，双方各攻击一次 */
export function executeRound(
  player: GameCharacter,
  enemy: GameCharacter,
  round: number,
  playerItems: OwnedItem[],
): BattleLogEntry[] {
  const logs: BattleLogEntry[] = [];

  const first = player.stats.speed >= enemy.stats.speed ? player : enemy;
  const second = first === player ? enemy : player;
  const firstIsPlayer = first === player;
  const secondIsPlayer = second === player;

  const logs1 = executeSingleAttack(first, second, round, playerItems, firstIsPlayer);
  logs.push(...logs1);

  if (second.stats.hp <= 0) {
    return logs;
  }

  const logs2 = executeSingleAttack(second, first, round, playerItems, secondIsPlayer);
  logs.push(...logs2);

  return logs;
}

/** 俄罗斯轮盘判定 */
export function checkRussianRoulette(
  enemyDamage: number,
  currentCount: number,
): { dodged: boolean; killTrigger: boolean } {
  const dodged = enemyDamage < 10;
  const newCount = dodged ? currentCount + 1 : currentCount;
  const killTrigger = newCount >= 3;
  return { dodged, killTrigger };
}

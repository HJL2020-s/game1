import { GameCharacter, BattleLogEntry } from './types';

/** 在范围内随机整数 [min, max] */
function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** 执行一次攻击，返回造成的伤害（含暴击和被动效果） */
function calcDamage(
  attacker: GameCharacter,
  defender: GameCharacter,
): { damage: number; isCrit: boolean } {
  const rawDamage = randInt(attacker.stats.minDamage, attacker.stats.maxDamage);
  const isCrit = Math.random() < attacker.stats.critRate;
  let finalDamage = rawDamage;

  // 暴击计算
  if (isCrit) {
    finalDamage = Math.floor(finalDamage * (1 + attacker.stats.critDamage));
  }

  // 法师被动：目标有护盾时，根据护盾剩余百分比增伤，最高+50%
  if (attacker.role === 'mage' && defender.stats.shield > 0 && defender.stats.maxShield > 0) {
    const shieldPercent = defender.stats.shield / defender.stats.maxShield;
    const bonus = 0.5 * shieldPercent; // 护盾满时+50%，护盾耗尽时+0%
    finalDamage = Math.floor(finalDamage * (1 + bonus));
  }

  return { damage: Math.max(1, finalDamage), isCrit };
}

/** 应用伤害到目标，返回伤害分解 */
function applyDamage(
  target: GameCharacter,
  damage: number,
): {
  shieldDamage: number;
  hpDamage: number;
  shieldBroken: boolean;
} {
  let remaining = damage;
  let shieldDamage = 0;
  let hpDamage = 0;
  let shieldBroken = false;

  // 先扣护盾
  if (target.stats.shield > 0) {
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

  // 再扣生命
  if (remaining > 0) {
    hpDamage = Math.min(remaining, target.stats.hp);
    target.stats.hp -= hpDamage;
  }

  return { shieldDamage, hpDamage, shieldBroken };
}

/** 单次攻击流程 */
function executeSingleAttack(
  attacker: GameCharacter,
  defender: GameCharacter,
  round: number,
): BattleLogEntry {
  const { damage, isCrit } = calcDamage(attacker, defender);
  const { shieldDamage, hpDamage, shieldBroken } = applyDamage(defender, damage);

  return {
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
  };
}

/** 执行一个回合：按速度决定顺序，双方各攻击一次。返回本轮日志 */
export function executeRound(
  player: GameCharacter,
  enemy: GameCharacter,
  round: number,
): BattleLogEntry[] {
  const logs: BattleLogEntry[] = [];

  // 速度高的先攻击
  const first = player.stats.speed >= enemy.stats.speed ? player : enemy;
  const second = first === player ? enemy : player;

  // 先手攻击
  const log1 = executeSingleAttack(first, second, round);
  logs.push(log1);

  // 检查后手是否阵亡
  if (second.stats.hp <= 0) {
    return logs;
  }

  // 后手反击
  const log2 = executeSingleAttack(second, first, round);
  logs.push(log2);

  return logs;
}
import { GameCharacter, BattleLogEntry, BattleResult } from './types';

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

  // 法师被动：对护盾造成伤害 +50%
  if (attacker.role === 'mage' && defender.stats.shield > 0) {
    finalDamage = Math.floor(finalDamage * 1.5);
  }

  return { damage: Math.max(1, finalDamage), isCrit };
}

/** 应用伤害到目标，返回伤害分解 */
function applyDamage(
  target: GameCharacter,
  damage: number,
  isCrit: boolean,
): {
  shieldDamage: number;
  hpDamage: number;
  shieldBroken: boolean;
  hpAfter: number;
  shieldAfter: number;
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

  return {
    shieldDamage,
    hpDamage,
    shieldBroken,
    hpAfter: target.stats.hp,
    shieldAfter: target.stats.shield,
  };
}

/** 执行一场完整的战斗，返回结果 */
export function executeBattle(
  player: GameCharacter,
  enemy: GameCharacter,
  battleNumber: number,
): BattleResult {
  // 深拷贝角色，避免修改原始数据
  const p = JSON.parse(JSON.stringify(player)) as GameCharacter;
  const e = JSON.parse(JSON.stringify(enemy)) as GameCharacter;

  const logs: BattleLogEntry[] = [];
  let round = 0;

  while (p.stats.hp > 0 && e.stats.hp > 0 && round < 100) {
    round++;

    // 按速度决定攻击顺序
    const first = p.stats.speed >= e.stats.speed ? p : e;
    const second = first === p ? e : p;

    // 第一次攻击
    const atk1 = calcDamage(first, second);
    const result1 = applyDamage(second, atk1.damage, atk1.isCrit);
    logs.push({
      round,
      attacker: first.name,
      target: second.name,
      damage: atk1.damage,
      isCrit: atk1.isCrit,
      shieldDamage: result1.shieldDamage,
      hpDamage: result1.hpDamage,
      shieldBroken: result1.shieldBroken,
      targetHpAfter: result1.hpAfter,
      targetShieldAfter: result1.shieldAfter,
    });

    // 检查目标是否被击败
    if (second.stats.hp <= 0) break;

    // 第二次攻击
    const atk2 = calcDamage(second, first);
    const result2 = applyDamage(first, atk2.damage, atk2.isCrit);
    logs.push({
      round,
      attacker: second.name,
      target: first.name,
      damage: atk2.damage,
      isCrit: atk2.isCrit,
      shieldDamage: result2.shieldDamage,
      hpDamage: result2.hpDamage,
      shieldBroken: result2.shieldBroken,
      targetHpAfter: result2.hpAfter,
      targetShieldAfter: result2.shieldAfter,
    });

    if (first.stats.hp <= 0) break;
  }

  const playerWon = e.stats.hp <= 0;

  return {
    winner: playerWon ? 'player' : 'enemy',
    rounds: round,
    logs,
    playerFinalHp: p.stats.hp,
    playerFinalShield: p.stats.shield,
    enemyFinalHp: e.stats.hp,
    enemyFinalShield: e.stats.shield,
  };
}
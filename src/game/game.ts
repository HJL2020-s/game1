import {
  Role, GameState, TurnBasedBattle, BattleLogEntry,
  FloorNode, MonsterType, ShopEntry, ItemId, ItemDef, OwnedItem,
} from './types';
import {
  createCharacter, createEnemy, getRoleName, getStatsDisplay,
  getPassiveDescription, levelUpCharacter, calcGoldReward,
  generateShopItems, generateTower, getNodeTypeName, getNodeTypeDesc,
  applyGreatShield, applyHealPotion, applyShieldPotion, applyKamikaze,
  hasItem, consumeItem, addItem, getItemName, getItemDef,
  applyFuryBonus, ALL_ITEMS,
} from './characters';
import { executeRound, executeGreedBladeAttack, checkRussianRoulette } from './battle';
import { drawSprite, getSpriteByRole, mageSprite, warriorSprite, assassinSprite, enemySprite } from './sprites';

// ============================================================
// 像素画风 · 爬塔对决
// ============================================================

let state: GameState = createInitialState();

function createInitialState(): GameState {
  return {
    phase: 'title',
    playerRole: null,
    playerLevel: 1,
    player: null,
    inventory: { items: [], gold: 50 },
    currentFloor: 1,
    selectedNodeIndex: 0,
    tower: [],
    turnBattle: null,
    battleGoldReward: 0,
    battleItemReward: null,
    message: '',
  };
}

let appEl: HTMLElement | null = null;
let gameCanvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;

const CANVAS_W = 800;
const CANVAS_H = 640;

let animFrameId = 0;
let animTick = 0;

// ============================================================
// 初始化
// ============================================================

export function initGame(container: HTMLElement) {
  appEl = container;
  appEl.innerHTML = `
    <div class="game-wrapper">
      <canvas id="gameCanvas" width="${CANVAS_W}" height="${CANVAS_H}"></canvas>
    </div>
  `;

  gameCanvas = document.getElementById('gameCanvas') as HTMLCanvasElement;
  ctx = gameCanvas.getContext('2d')!;

  gameCanvas.addEventListener('click', handleCanvasClick);
  gameCanvas.addEventListener('touchstart', handleTouchStart, { passive: false });
  gameCanvas.addEventListener('mousemove', handleMouseMove);

  resetToTitle();
  gameLoop();
}

// ============================================================
// 游戏循环
// ============================================================

function gameLoop() {
  animTick++;
  render();
  animFrameId = requestAnimationFrame(gameLoop);
}

// ============================================================
// 状态管理
// ============================================================

function resetToTitle() {
  state = createInitialState();
}

function startCharacterSelect() {
  state.phase = 'select';
  state.message = '选择你的角色';
}

function selectRole(role: Role) {
  state.playerRole = role;
  state.playerLevel = 1;
  state.player = createCharacter(role, 1);
  state.inventory = { items: [], gold: 50 };
  state.tower = generateTower();
  state.currentFloor = 1;
  state.selectedNodeIndex = 0;
  state.phase = 'tower';
  state.message = '第 1 层 · 选择一个节点';
}

// ============================================================
// 爬塔逻辑
// ============================================================

function enterFloorNode(nodeIndex: number) {
  const floor = state.tower[state.currentFloor - 1];
  if (!floor) return;
  const node = floor.nodes[nodeIndex];
  if (!node || node.cleared) return;

  state.selectedNodeIndex = nodeIndex;

  if (node.type === 'shop') {
    if (!node.shopItems) {
      node.shopItems = generateShopItems(state.currentFloor);
    }
    state.phase = 'shop';
    state.message = '欢迎光临！选购商品';
  } else {
    // battle, elite, boss
    const mType: MonsterType = node.type === 'boss' ? 'boss' : node.type === 'elite' ? 'elite' : 'normal';
    startBattle(mType);
  }
}

// ============================================================
// 战斗系统
// ============================================================

function startBattle(monsterType: MonsterType) {
  if (!state.player) return;
  state.phase = 'battle';
  state.battleGoldReward = 0;
  state.battleItemReward = null;

  const enemy = createEnemy(state.playerLevel, monsterType, state.currentFloor);

  // 应用大盾
  let player = { ...state.player, stats: { ...state.player.stats } };
  if (hasItem(state.inventory.items, 'greatShield')) {
    player = applyGreatShield(player);
  }

  state.turnBattle = {
    player,
    enemy,
    round: 0,
    logs: [],
    roundLogs: [],
    finished: false,
    winner: null,
    russianRouletteCount: 0,
    playerUsedItems: new Set(),
    greedBladeChoice: null,
    kamikazeUsed: false,
  };

  const monsterName = monsterType === 'boss' ? 'BOSS' : monsterType === 'elite' ? '精英' : '普通';
  state.message = `第 ${state.currentFloor} 层 · ${monsterName}战 · 点击攻击！`;
}

function executeNextRound() {
  const tb = state.turnBattle;
  if (!tb || tb.finished) return;

  // 应用愤怒效果
  if (hasItem(state.inventory.items, 'fury')) {
    tb.player = applyFuryBonus(tb.player);
  }

  tb.round++;
  const logs = executeRound(tb.player, tb.enemy, tb.round, state.inventory.items);
  tb.roundLogs = logs;
  tb.logs.push(...logs);

  checkBattleEnd();
}

function useBattleItem(itemId: ItemId) {
  const tb = state.turnBattle;
  if (!tb || tb.finished) return;
  if (!hasItem(state.inventory.items, itemId)) return;

  switch (itemId) {
    case 'healPotion': {
      tb.player = applyHealPotion(tb.player);
      state.inventory.items = consumeItem(state.inventory.items, 'healPotion');
      state.message = '💊 使用恢复药！恢复25%生命';
      break;
    }
    case 'shieldPotion': {
      tb.player = applyShieldPotion(tb.player);
      state.inventory.items = consumeItem(state.inventory.items, 'shieldPotion');
      state.message = '🛡️ 使用护盾药！恢复25%护盾';
      break;
    }
    case 'kamikaze': {
      const result = applyKamikaze(tb.player, tb.enemy);
      tb.player = result.player;
      tb.enemy = result.enemy;
      state.inventory.items = consumeItem(state.inventory.items, 'kamikaze');
      state.message = '💥 自爆卡车！双方各受100伤害！';
      tb.kamikazeUsed = true;
      break;
    }
    case 'russianRoulette': {
      // 跳过攻击，对方回合后判定
      tb.round++;
      // 敌方攻击
      const enemyLogs = executeSingleEnemyAttack(tb);
      tb.roundLogs = enemyLogs;
      tb.logs.push(...enemyLogs);

      // 检查俄罗斯轮盘
      const lastLog = enemyLogs[enemyLogs.length - 1];
      if (lastLog) {
        const { dodged, killTrigger } = checkRussianRoulette(lastLog.damage, tb.russianRouletteCount);
        if (dodged) {
          tb.russianRouletteCount++;
          state.message = `🎲 赌枪生效！规避伤害 (${tb.russianRouletteCount}/3)`;
          // 回复玩家刚才受到的伤害
          tb.player.stats.hp = Math.min(tb.player.stats.hp + lastLog.hpDamage, tb.player.stats.maxHp);
          tb.player.stats.shield = Math.min(tb.player.stats.shield + lastLog.shieldDamage, tb.player.stats.maxShield);
        } else {
          state.message = `💀 赌枪失败！伤害>=10 (${tb.russianRouletteCount}/3)`;
        }
        if (killTrigger) {
          tb.enemy.stats.hp = 0;
          state.message = '🎲🎰 三次赌枪成功！直接击杀！';
        }
      }
      state.inventory.items = consumeItem(state.inventory.items, 'russianRoulette');
      break;
    }
    case 'greedBlade': {
      // 先展示选择提示，由UI处理
      state.message = '🗡️ 贪婪刀：选择直接斩杀或获取等额金币';
      // 简化：自动选择造成伤害
      const result = executeGreedBladeAttack(tb.player, tb.enemy, tb.round, 'damage');
      tb.roundLogs = result.logs;
      tb.logs.push(...result.logs);
      state.inventory.items = consumeItem(state.inventory.items, 'greedBlade');
      state.message = '🗡️ 贪婪刀！直接斩杀！';
      break;
    }
    default:
      return;
  }

  checkBattleEnd();
}

function executeSingleEnemyAttack(tb: TurnBasedBattle): BattleLogEntry[] {
  const logs: BattleLogEntry[] = [];
  const enemy = tb.enemy;
  const player = tb.player;

  // 敌方攻击
  let rawDamage = Math.floor(Math.random() * (enemy.stats.maxDamage - enemy.stats.minDamage + 1)) + enemy.stats.minDamage;
  const isCrit = Math.random() < enemy.stats.critRate;
  if (isCrit) rawDamage = Math.floor(rawDamage * (1 + enemy.stats.critDamage));
  const damage = Math.max(1, rawDamage);

  // 应用伤害
  let remaining = damage;
  let shieldDamage = 0;
  let hpDamage = 0;
  let shieldBroken = false;

  if (player.stats.shield > 0) {
    if (remaining <= player.stats.shield) {
      shieldDamage = remaining;
      player.stats.shield -= remaining;
      remaining = 0;
    } else {
      shieldDamage = player.stats.shield;
      remaining -= player.stats.shield;
      player.stats.shield = 0;
      shieldBroken = true;
    }
  }
  if (remaining > 0) {
    hpDamage = Math.min(remaining, player.stats.hp);
    player.stats.hp -= hpDamage;
  }

  logs.push({
    round: tb.round,
    attacker: enemy.name,
    target: player.name,
    damage,
    isCrit,
    shieldDamage,
    hpDamage,
    shieldBroken,
    targetHpAfter: player.stats.hp,
    targetShieldAfter: player.stats.shield,
  });

  return logs;
}

function checkBattleEnd() {
  const tb = state.turnBattle;
  if (!tb) return;

  if (tb.player.stats.hp <= 0) {
    tb.finished = true;
    tb.winner = 'enemy';
    state.phase = 'battleLose';
    state.message = `第 ${state.currentFloor} 层 · 败北...`;
  } else if (tb.enemy.stats.hp <= 0) {
    tb.finished = true;
    tb.winner = 'player';
    const floor = state.tower[state.currentFloor - 1];
    const mType: MonsterType = floor?.nodes[state.selectedNodeIndex]?.type === 'boss' ? 'boss' :
      floor?.nodes[state.selectedNodeIndex]?.type === 'elite' ? 'elite' : 'normal';
    state.battleGoldReward = calcGoldReward(mType, state.currentFloor);
    state.inventory.gold += state.battleGoldReward;

    // BOSS掉落装备
    if (mType === 'boss') {
      const randomItem = ALL_ITEMS[Math.floor(Math.random() * ALL_ITEMS.length)];
      state.battleItemReward = randomItem;
      state.inventory.items = addItem(state.inventory.items, randomItem.id);
    }

    // 升级
    if (state.playerLevel < 20) {
      state.playerLevel++;
      state.player = levelUpCharacter(state.player!);
    }

    // 更新战斗后HP到全局
    state.player!.stats.hp = tb.player.stats.hp;
    state.player!.stats.shield = tb.player.stats.shield;

    // 标记节点已完成
    if (floor) floor.nodes[state.selectedNodeIndex].cleared = true;

    if (state.currentFloor >= 20) {
      state.phase = 'victory';
      state.message = '🏆 恭喜通关！你征服了20层塔！';
    } else {
      state.phase = 'battleWin';
      let rewardText = `升到 Lv.${state.playerLevel}，获得 ${state.battleGoldReward} 金币`;
      if (state.battleItemReward) {
        rewardText += `，获得 ${state.battleItemReward.name}！`;
      }
      state.message = `🎉 胜利！${rewardText}`;
    }
  } else {
    state.message = `回合 ${tb.round} 结束 · 点击下一回合`;
  }
}

function proceedAfterBattleWin() {
  state.currentFloor++;
  if (state.currentFloor > 20) {
    state.phase = 'victory';
    state.message = '🏆 恭喜通关！';
    return;
  }
  state.selectedNodeIndex = 0;
  state.phase = 'tower';
  state.message = `第 ${state.currentFloor} 层 · 选择一个节点`;
}

function buyShopItem(entry: ShopEntry, floor: number) {
  if (entry.sold) return;
  if (state.inventory.gold < entry.price) {
    state.message = '金币不足！';
    return;
  }

  state.inventory.gold -= entry.price;
  entry.sold = true;
  state.inventory.items = addItem(state.inventory.items, entry.item.id);
  state.message = `购买了 ${entry.item.name}！`;

  // 如果是大盾，立即应用
  if (entry.item.id === 'greatShield' && state.player) {
    state.player = applyGreatShield(state.player);
  }
}

function leaveShop() {
  const floor = state.tower[state.currentFloor - 1];
  if (floor) floor.nodes[state.selectedNodeIndex].cleared = true;
  state.currentFloor++;
  if (state.currentFloor > 20) {
    state.phase = 'victory';
    return;
  }
  state.selectedNodeIndex = 0;
  state.phase = 'tower';
  state.message = `第 ${state.currentFloor} 层 · 选择一个节点`;
}

function skipFloor() {
  state.currentFloor++;
  if (state.currentFloor > 20) {
    state.phase = 'victory';
    return;
  }
  state.selectedNodeIndex = 0;
  state.phase = 'tower';
  state.message = `第 ${state.currentFloor} 层 · 选择一个节点`;
}

function restartGame() {
  resetToTitle();
}

// ============================================================
// 鼠标交互
// ============================================================

let hoveredBtn: string | null = null;

function handleMouseMove(e: MouseEvent) {
  const rect = gameCanvas!.getBoundingClientRect();
  const scaleX = CANVAS_W / rect.width;
  const scaleY = CANVAS_H / rect.height;
  const mx = (e.clientX - rect.left) * scaleX;
  const my = (e.clientY - rect.top) * scaleY;

  hoveredBtn = getButtonAt(mx, my);
  gameCanvas!.style.cursor = hoveredBtn ? 'pointer' : 'default';
}

function handleCanvasClick(e: MouseEvent) {
  const rect = gameCanvas!.getBoundingClientRect();
  const scaleX = CANVAS_W / rect.width;
  const scaleY = CANVAS_H / rect.height;
  const cx = (e.clientX - rect.left) * scaleX;
  const cy = (e.clientY - rect.top) * scaleY;
  processClick(cx, cy);
}

function handleTouchStart(e: TouchEvent) {
  e.preventDefault();
  const rect = gameCanvas!.getBoundingClientRect();
  const scaleX = CANVAS_W / rect.width;
  const scaleY = CANVAS_H / rect.height;
  const touch = e.touches[0];
  const cx = (touch.clientX - rect.left) * scaleX;
  const cy = (touch.clientY - rect.top) * scaleY;
  processClick(cx, cy);
}

function processClick(cx: number, cy: number) {
  const btn = getButtonAt(cx, cy);
  if (!btn) return;

  switch (state.phase) {
    case 'title':
      if (btn === 'start') startCharacterSelect();
      break;
    case 'select':
      if (btn.startsWith('char_')) selectRole(btn.replace('char_', '') as Role);
      break;
    case 'tower':
      if (btn.startsWith('node_')) {
        const idx = parseInt(btn.replace('node_', ''));
        enterFloorNode(idx);
      }
      if (btn === 'skip') skipFloor();
      break;
    case 'battle':
      if (btn === 'attack') executeNextRound();
      if (btn.startsWith('use_')) useBattleItem(btn.replace('use_', '') as ItemId);
      break;
    case 'battleWin':
      if (btn === 'next') proceedAfterBattleWin();
      break;
    case 'battleLose':
      if (btn === 'restart') restartGame();
      break;
    case 'shop':
      if (btn.startsWith('buy_')) {
        const idx = parseInt(btn.replace('buy_', ''));
        const floor = state.tower[state.currentFloor - 1];
        const shopItems = floor?.nodes[state.selectedNodeIndex]?.shopItems;
        if (shopItems && shopItems[idx]) {
          buyShopItem(shopItems[idx], state.currentFloor);
        }
      }
      if (btn === 'leave') leaveShop();
      break;
    case 'victory':
      if (btn === 'restart') restartGame();
      break;
  }
}

// ============================================================
// 按钮系统
// ============================================================

interface ButtonDef { id: string; x: number; y: number; w: number; h: number; }
let buttons: ButtonDef[] = [];

function getButtonAt(x: number, y: number): string | null {
  for (const btn of buttons) {
    if (x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h) return btn.id;
  }
  return null;
}

// ============================================================
// 绘制工具
// ============================================================

function clearCanvas() {
  if (!ctx) return;
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

function drawPanel(x: number, y: number, w: number, h: number, color = '#2a2a4e') {
  if (!ctx) return;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#4a4a8e';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = '#6a6aae';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
}

function drawText(text: string, x: number, y: number, color = '#f0f0f0', size = 16, align: CanvasTextAlign = 'left') {
  if (!ctx) return;
  ctx.font = `${size}px "Press Start 2P", monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawBar(x: number, y: number, w: number, h: number, value: number, max: number, fgColor: string, bgColor: string) {
  if (!ctx) return;
  const ratio = Math.max(0, Math.min(1, value / max));
  ctx.fillStyle = bgColor;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fgColor;
  ctx.fillRect(x + 1, y + 1, (w - 2) * ratio, h - 2);
  ctx.strokeStyle = '#4a4a8e';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
}

function drawBtn(id: string, x: number, y: number, w: number, h: number, text: string, bgColor: string, hoverColor: string, borderColor: string, textColor = '#f0f0f0', textSize = 12) {
  const c = ctx!;
  const isHover = hoveredBtn === id;
  buttons.push({ id, x, y, w, h });
  c.fillStyle = isHover ? hoverColor : bgColor;
  c.fillRect(x, y, w, h);
  c.strokeStyle = borderColor;
  c.lineWidth = 2;
  c.strokeRect(x, y, w, h);
  drawText(text, x + w / 2, y + (h - textSize) / 2, textColor, textSize, 'center');
}

// ============================================================
// 渲染调度
// ============================================================

function render() {
  if (!ctx || !gameCanvas) return;
  clearCanvas();
  buttons = [];

  if (state.phase !== 'title' && state.phase !== 'select') {
    drawHud();
  }

  switch (state.phase) {
    case 'title': renderTitle(); break;
    case 'select': renderSelect(); break;
    case 'tower': renderTower(); break;
    case 'battle': renderBattle(); break;
    case 'battleWin': renderBattleWin(); break;
    case 'battleLose': renderBattleLose(); break;
    case 'shop': renderShop(); break;
    case 'victory': renderVictory(); break;
  }
}

// ============================================================
// 顶栏 HUD
// ============================================================

function drawHud() {
  drawPanel(0, 0, CANVAS_W, 36, '#12122a');
  drawText(`💰 ${state.inventory.gold}`, 15, 8, '#ffd700', 12, 'left');
  drawText(`🏰 ${state.currentFloor}/20 层`, 300, 8, '#a855f7', 12, 'center');
  if (state.player) {
    drawText(`Lv.${state.playerLevel} ${getRoleName(state.playerRole!)}`, 550, 8, '#4caf50', 12, 'center');
  }
  drawText(`❤️ ${state.player?.stats.hp ?? 0}/${state.player?.stats.maxHp ?? 0}`, 750, 8, '#ff6666', 10, 'right');
}

// ============================================================
// 标题画面
// ============================================================

function renderTitle() {
  const c = ctx!;

  c.fillStyle = '#ffffff';
  const stars = [
    [100, 80], [200, 50], [350, 30], [500, 70], [650, 40],
    [150, 130], [300, 100], [450, 120], [600, 90], [700, 110],
  ];
  for (const [sx, sy] of stars) {
    const sz = (Math.sin(animTick * 0.05 + sx) * 0.5 + 0.5) * 3 + 1;
    c.fillRect(sx, sy, sz, sz);
  }

  drawSprite(c, mageSprite, 120, 180, 6);
  drawSprite(c, warriorSprite, 350, 180, 6);
  drawSprite(c, assassinSprite, 580, 180, 6);

  drawText('爬 塔 对 决', 400, 50, '#ffd700', 36, 'center');
  drawText('TOWER CLIMB', 400, 90, '#a855f7', 14, 'center');
  drawText('⚔️ 法师 · 战士 · 刺客 ⚔️', 400, 130, '#f0f0f0', 12, 'center');

  drawText('法师', 100, 320, '#a855f7', 12, 'center');
  drawText('护盾特攻', 100, 338, '#ccc', 8, 'center');
  drawText('战士', 340, 320, '#ff4444', 12, 'center');
  drawText('钢铁之躯', 340, 338, '#ccc', 8, 'center');
  drawText('刺客', 570, 320, '#4caf50', 12, 'center');
  drawText('致命暴击', 570, 338, '#ccc', 8, 'center');

  drawBtn('start', 290, 420, 220, 50, '开 始 爬 塔', '#5b21b6', '#7c3aed', '#8b5cf6', '#f0f0f0', 14);

  drawText('20层塔 · 战斗/购物 · 击败暗影领主', 400, 530, '#666', 10, 'center');
  drawText('开局50金币 · 装备道具系统 · 每3层精英战', 400, 550, '#555', 8, 'center');
}

// ============================================================
// 角色选择画面
// ============================================================

function renderSelect() {
  const c = ctx!;
  drawText('选 择 你 的 角 色', 400, 20, '#ffd700', 22, 'center');

  const roles: { role: Role; sprite: typeof mageSprite; color: string; desc: string }[] = [
    { role: 'mage', sprite: mageSprite, color: '#a855f7', desc: '魔能爆裂' },
    { role: 'warrior', sprite: warriorSprite, color: '#ff4444', desc: '钢铁之躯' },
    { role: 'assassin', sprite: assassinSprite, color: '#4caf50', desc: '暗影突袭' },
  ];

  const cardW = 220, cardH = 400, startX = 35, gap = 35, startY = 65;

  roles.forEach(({ role, sprite, color, desc }, i) => {
    const cx = startX + i * (cardW + gap);
    const cy = startY;
    const isHover = hoveredBtn === `char_${role}`;
    drawPanel(cx, cy, cardW, cardH, isHover ? '#2a2a4e' : '#1e1e3a');

    drawText(getRoleName(role), cx + cardW / 2, cy + 10, color, 16, 'center');
    drawSprite(c, sprite, cx + (cardW - 16 * 4) / 2, cy + 40, 4);
    drawText(desc, cx + cardW / 2, cy + 120, '#aaa', 10, 'center');

    const tempChar = createCharacter(role, 1);
    const stats = getStatsDisplay(tempChar.stats, role);
    stats.forEach((s, si) => {
      drawText(`${s.label} ${s.value}`, cx + 15, cy + 140 + si * 24, '#ccc', 9, 'left');
    });

    drawText('【被动】', cx + 15, cy + 290, color, 9, 'left');
    drawText(getPassiveDescription(role), cx + 15, cy + 310, '#aaa', 8, 'left');

    // 升级成长信息
    const lv10Char = createCharacter(role, 10);
    drawText(`Lv10:`, cx + 15, cy + 340, '#888', 7, 'left');
    drawText(`HP${lv10Char.stats.maxHp} 盾${lv10Char.stats.maxShield}`, cx + 15, cy + 355, '#666', 7, 'left');
    drawText(`攻${lv10Char.stats.minDamage}~${lv10Char.stats.maxDamage}`, cx + 15, cy + 370, '#666', 7, 'left');

    const btnY = cy + cardH - 40;
    drawBtn(`char_${role}`, cx + 15, btnY, cardW - 30, 30, '选 择', '#5b21b6', '#7c3aed', '#8b5cf6', '#fff', 11);
  });
}

// ============================================================
// 爬塔路线选择画面
// ============================================================

function renderTower() {
  const c = ctx!;
  const floor = state.tower[state.currentFloor - 1];
  if (!floor) return;

  drawText(`第 ${state.currentFloor} 层 · 选择一个节点`, 400, 55, '#ffd700', 18, 'center');

  // 3个选项卡片
  const cardW = 230, cardH = 380, gap = 15;
  const totalW = cardW * 3 + gap * 2;
  const startX = (CANVAS_W - totalW) / 2;
  const startY = 85;

  floor.nodes.forEach((node, ni) => {
    const cx = startX + ni * (cardW + gap);
    const cy = startY;
    const nodeType = node.type;
    const isHover = hoveredBtn === `node_${ni}`;
    const isCleared = node.cleared;

    drawPanel(cx, cy, cardW, cardH, isCleared ? '#111' : isHover ? '#2a2a4e' : '#1e1e3a');

    if (isCleared) {
      drawText('✅ 已完成', cx + cardW / 2, cy + cardH / 2, '#44cc66', 14, 'center');
      return;
    }

    // 节点类型图标和标题
    if (nodeType === 'boss') {
      drawText('💀 BOSS战', cx + cardW / 2, cy + 15, '#ff4444', 16, 'center');
      drawSprite(c, enemySprite, cx + (cardW - 16 * 4) / 2, cy + 45, 4);
      drawText('暗影领主', cx + cardW / 2, cy + 120, '#ff6666', 11, 'center');
      drawText('血量×2', cx + cardW / 2, cy + 145, '#ff9999', 8, 'center');
      drawText('大量金币', cx + cardW / 2, cy + 165, '#ffd700', 8, 'center');
      drawText('+装备掉落', cx + cardW / 2, cy + 185, '#a855f7', 8, 'center');
    } else if (nodeType === 'elite') {
      drawText('⚔️ 精英战', cx + cardW / 2, cy + 15, '#ffd700', 16, 'center');
      drawSprite(c, enemySprite, cx + (cardW - 16 * 4) / 2, cy + 45, 4);
      drawText('精英战士', cx + cardW / 2, cy + 120, '#ffd700', 11, 'center');
      drawText('血量+25%', cx + cardW / 2, cy + 145, '#ffcc66', 8, 'center');
      drawText('金币+15', cx + cardW / 2, cy + 165, '#ffd700', 8, 'center');
      drawText('胜利后升级', cx + cardW / 2, cy + 185, '#aaa', 8, 'center');
    } else if (nodeType === 'battle') {
      drawText('🗡️ 普通战', cx + cardW / 2, cy + 15, '#ff8844', 16, 'center');
      drawSprite(c, enemySprite, cx + (cardW - 16 * 4) / 2, cy + 45, 4);
      drawText(`战士 Lv.${state.playerLevel}`, cx + cardW / 2, cy + 120, '#ff8844', 11, 'center');
      if (state.currentFloor <= 3) {
        drawText('前3层血量-25%', cx + cardW / 2, cy + 145, '#88ff88', 8, 'center');
      }
      drawText('胜利后升级+金币', cx + cardW / 2, cy + 165, '#aaa', 8, 'center');
    } else if (nodeType === 'shop') {
      drawText('🏪 商店', cx + cardW / 2, cy + 15, '#44cc66', 16, 'center');
      // 商店图标
      c.fillStyle = '#8b4513';
      c.fillRect(cx + (cardW - 60) / 2, cy + 55, 60, 40);
      c.fillStyle = '#ff4444';
      c.beginPath();
      c.moveTo(cx + (cardW - 70) / 2, cy + 55);
      c.lineTo(cx + cardW / 2, cy + 30);
      c.lineTo(cx + (cardW + 70) / 2, cy + 55);
      c.fill();
      c.fillStyle = '#ffd700';
      c.fillRect(cx + (cardW - 20) / 2, cy + 70, 20, 20);

      drawText('购买道具和装备', cx + cardW / 2, cy + 120, '#44cc66', 9, 'center');

      // 预览商品
      if (node.shopItems) {
        node.shopItems.forEach((entry, si) => {
          const sold = entry.sold;
          drawText(`${sold ? '✅' : '🛒'} ${entry.item.name}`, cx + 15, cy + 150 + si * 20, sold ? '#555' : '#ccc', 7, 'left');
          drawText(`${entry.price}💰`, cx + cardW - 15, cy + 150 + si * 20, sold ? '#444' : '#ffd700', 7, 'right');
        });
      }
    }

    // 进入按钮
    const btnY = cy + cardH - 50;
    const bgColor = nodeType === 'boss' ? '#991b1b' : nodeType === 'elite' ? '#92400e' : nodeType === 'shop' ? '#065f46' : '#5b21b6';
    const hoverBg = nodeType === 'boss' ? '#dc2626' : nodeType === 'elite' ? '#b45309' : nodeType === 'shop' ? '#059669' : '#7c3aed';
    const borderColor = nodeType === 'boss' ? '#ff4444' : nodeType === 'elite' ? '#ffd700' : nodeType === 'shop' ? '#44cc66' : '#8b5cf6';
    const btnLabel = nodeType === 'shop' ? '进入商店' : '进入战斗';
    drawBtn(`node_${ni}`, cx + 15, btnY, cardW - 30, 35, btnLabel, bgColor, hoverBg, borderColor, '#fff', 10);
  });

  // 跳过按钮
  drawBtn('skip', 350, startY + cardH + 15, 100, 30, '跳过 ⏭️', '#333', '#555', '#666', '#aaa', 9);

  // 右侧背包（简化）
  drawPanel(760, 85, 120, 200, '#1a1a30');
  drawText('🎒 背包', 820, 95, '#ffd700', 8, 'center');
  if (state.inventory.items.length === 0) {
    drawText('空', 820, 120, '#555', 8, 'center');
  } else {
    state.inventory.items.slice(0, 8).forEach((item, i) => {
      drawText(`${getItemName(item.id)}${item.count > 1 ? `×${item.count}` : ''}`, 768, 120 + i * 18, '#ccc', 6, 'left');
    });
  }

  // 楼层进度条
  drawText('塔层进度', 400, 530, '#666', 8, 'center');
  for (let f = 1; f <= 20; f++) {
    const px = 100 + (f - 1) * 30;
    const py = 548;
    const isCurrent = f === state.currentFloor;
    const isCleared = state.tower[f - 1]?.nodes.some(n => n.cleared);
    c!.fillStyle = isCurrent ? '#ffd700' : isCleared ? '#44cc66' : '#333';
    c!.fillRect(px, py, 24, 12);
    if (f % 3 === 0 || f === 10 || f === 20) {
      c!.fillStyle = isCurrent ? '#ffd700' : '#555';
      c!.fillRect(px, py - 3, 24, 2);
    }
  }
}

// ============================================================
// 战斗画面
// ============================================================

function renderBattle() {
  const c = ctx!;
  const tb = state.turnBattle;
  if (!tb || !state.player) return;

  const isFinished = tb.finished;

  drawText(`第 ${state.currentFloor} 层`, 400, 44, '#ffd700', 14, 'center');
  drawText(`回合 ${tb.round}`, 400, 62, '#aaa', 10, 'center');

  // ============ 敌人区域 ============
  const enemy = tb.enemy;
  drawPanel(50, 80, 700, 90, '#2a1a1a');
  drawSprite(c, enemySprite, 60, 88, 3);
  drawText(enemy.name, 130, 88, '#ff6666', 11, 'left');

  drawText('HP', 130, 108, '#ff6666', 8, 'left');
  drawBar(170, 106, 380, 12, Math.max(0, enemy.stats.hp), enemy.stats.maxHp, '#ff4444', '#4a0000');
  drawText(`${Math.max(0, enemy.stats.hp)}/${enemy.stats.maxHp}`, 560, 106, '#fff', 8, 'left');

  if (enemy.stats.maxShield > 0) {
    drawText('盾', 130, 124, '#66aaff', 8, 'left');
    drawBar(170, 122, 380, 10, Math.max(0, enemy.stats.shield), enemy.stats.maxShield, '#4488ff', '#002266');
    drawText(`${Math.max(0, enemy.stats.shield)}/${enemy.stats.maxShield}`, 560, 122, '#fff', 8, 'left');
  }

  // ============ 战斗日志 ============
  drawPanel(50, 180, 700, 160, '#0d0d20');

  const roundLogs = tb.roundLogs;
  if (roundLogs.length > 0) {
    roundLogs.forEach((log, i) => {
      const ly = 188 + i * 50;
      if (ly > 320) return;
      const isPlayerAtk = log.attacker === tb.player.name;
      drawSprite(c, isPlayerAtk ? getSpriteByRole(state.playerRole!) : enemySprite, isPlayerAtk ? 60 : 680, ly, 2, !isPlayerAtk);

      const atkColor = log.isCrit ? '#ffd700' : '#f0f0f0';
      drawText(isPlayerAtk ? '⚔️ 我方攻击!' : '💢 敌方攻击!', 110, ly, atkColor, 9, 'left');

      let detail = `伤害 ${log.damage}`;
      if (log.shieldDamage > 0) detail += ` 盾-${log.shieldDamage}`;
      if (log.hpDamage > 0) detail += ` HP-${log.hpDamage}`;
      if (log.isCrit) detail += ' 💥暴击';
      if (log.shieldBroken) detail += ' ⛓️破盾';
      if (log.special) detail += ` ${log.special}`;
      drawText(detail, 110, ly + 16, '#aaa', 7, 'left');

      const targetName = isPlayerAtk ? '敌方' : '我方';
      drawText(`${targetName} HP:${Math.max(0, log.targetHpAfter)} 盾:${Math.max(0, log.targetShieldAfter)}`,
        110, ly + 30, '#888', 7, 'left');
    });
  } else {
    drawText('点击「攻击」开始回合', 400, 250, '#666', 12, 'center');
  }

  // ============ 玩家区域 ============
  const player = tb.player;
  drawPanel(50, 350, 500, 90, '#1a1a2e');
  drawSprite(c, getSpriteByRole(state.playerRole!), 60, 358, 3);
  drawText(`${getRoleName(state.playerRole!)} Lv.${player.level}`, 130, 358, '#a8e6cf', 11, 'left');

  drawText('HP', 130, 378, '#a8e6cf', 8, 'left');
  drawBar(170, 376, 280, 12, Math.max(0, player.stats.hp), player.stats.maxHp, '#44cc66', '#003300');
  drawText(`${Math.max(0, player.stats.hp)}/${player.stats.maxHp}`, 460, 376, '#fff', 8, 'left');

  if (player.stats.maxShield > 0) {
    drawText('盾', 130, 394, '#66aaff', 8, 'left');
    drawBar(170, 392, 280, 10, Math.max(0, player.stats.shield), player.stats.maxShield, '#4488ff', '#002266');
    drawText(`${Math.max(0, player.stats.shield)}/${player.stats.maxShield}`, 460, 392, '#fff', 8, 'left');
  }

  // ============ 战斗道具面板 ============
  drawPanel(560, 350, 190, 90, '#1a1a30');
  drawText('🎒 道具', 655, 356, '#ffd700', 8, 'center');

  const battleItems = state.inventory.items.filter(it => {
    const def = getItemDef(it.id);
    return def.useType === 'battle' && it.count > 0;
  });

  if (battleItems.length > 0 && !isFinished) {
    battleItems.forEach((item, i) => {
      const by = 372 + i * 18;
      if (by > 420) return;
      drawBtn(`use_${item.id}`, 568, by, 175, 16, `${getItemName(item.id)}${item.count > 1 ? `×${item.count}` : ''}`, '#1a3a1a', '#2a5a2a', '#44cc66', '#a8e6cf', 7);
    });
  } else {
    drawText('无可用道具', 655, 385, '#555', 7, 'center');
  }

  // ============ 操作按钮 ============
  drawText(state.message, 400, 455, '#ffd700', 9, 'center');

  if (!isFinished) {
    if (tb.round === 0) {
      drawBtn('attack', 300, 475, 200, 36, '⚔️ 攻 击 ⚔️', '#c62828', '#e94560', '#ff6666', '#f0f0f0', 12);
    } else {
      drawBtn('attack', 280, 475, 240, 36, '下一回合 ⏭️', '#5b21b6', '#7c3aed', '#a855f7', '#f0f0f0', 12);
    }
  }

  // 被动道具状态提示
  const passiveItems = state.inventory.items.filter(it => {
    const def = getItemDef(it.id);
    return (def.useType === 'passive' || def.useType === 'onAttack' || def.useType === 'onDefend') && it.count > 0;
  });
  if (passiveItems.length > 0) {
    let px = 50;
    drawText('已装备:', px, 520, '#888', 7, 'left');
    px += 65;
    passiveItems.forEach(item => {
      drawText(`${getItemName(item.id)}`, px, 520, '#a8e6cf', 7, 'left');
      px += getItemName(item.id).length * 9 + 10;
    });
  }

  // 底部
  drawText(`💰 ${state.inventory.gold}`, 400, 545, '#ffd700', 9, 'center');
}

// ============================================================
// 战斗胜利
// ============================================================

function renderBattleWin() {
  const c = ctx!;

  const colors = ['#ffd700', '#44cc66', '#4488ff'];
  for (let i = 0; i < 15; i++) {
    const px = ((i * 137 + animTick * 2) % CANVAS_W);
    const py = ((i * 89 + animTick * 3) % 400) + 100;
    c.fillStyle = colors[i % colors.length];
    c.fillRect(px, py, 4, 4);
  }

  drawText('🎉 战 斗 胜 利 🎉', 400, 80, '#ffd700', 24, 'center');
  drawText(state.message, 400, 130, '#f0f0f0', 11, 'center');

  if (state.player) {
    drawPanel(150, 170, 500, 240, '#1e1e3a');
    drawSprite(c, getSpriteByRole(state.playerRole!), 170, 185, 5);
    drawText(`${getRoleName(state.playerRole!)} Lv.${state.playerLevel}`, 260, 190, '#a8e6cf', 12, 'left');

    const stats = getStatsDisplay(state.player.stats, state.playerRole!);
    stats.forEach((s, si) => {
      drawText(`${s.label} ${s.value}`, 260, 220 + si * 24, '#ccc', 9, 'left');
    });

    // 背包
    drawText('🎒 背包:', 170, 360, '#ffd700', 9, 'left');
    if (state.inventory.items.length > 0) {
      state.inventory.items.slice(0, 5).forEach((item, i) => {
        drawText(`${getItemName(item.id)}${item.count > 1 ? `×${item.count}` : ''}`, 260 + (i % 3) * 130, 360 + Math.floor(i / 3) * 18, '#ccc', 8, 'left');
      });
    } else {
      drawText('空', 260, 360, '#555', 8, 'left');
    }
  }

  drawBtn('next', 280, 450, 240, 40, '继续爬塔 ⏭️', '#5b21b6', '#7c3aed', '#8b5cf6', '#fff', 12);

  drawText(`💰 ${state.inventory.gold}`, 400, 510, '#ffd700', 10, 'center');
}

// ============================================================
// 战斗失败
// ============================================================

function renderBattleLose() {
  drawText('💀 败 北 💀', 400, 150, '#ff4444', 28, 'center');
  drawText(state.message, 400, 220, '#aaa', 14, 'center');
  drawText(`最终到达: 第 ${state.currentFloor} 层`, 400, 280, '#888', 12, 'center');
  drawText(`等级: Lv.${state.playerLevel}`, 400, 310, '#888', 12, 'center');
  drawBtn('restart', 300, 380, 200, 40, '重新开始', '#5b21b6', '#7c3aed', '#8b5cf6', '#fff', 12);
}

// ============================================================
// 商店画面
// ============================================================

function renderShop() {
  const c = ctx!;
  const floor = state.tower[state.currentFloor - 1];
  const shopItems = floor?.nodes[state.selectedNodeIndex]?.shopItems || [];

  drawText(`🏪 第 ${state.currentFloor} 层 · 商店`, 400, 55, '#44cc66', 18, 'center');
  drawText(`💰 ${state.inventory.gold} 金币`, 400, 80, '#ffd700', 12, 'center');

  // 商品列表
  const cardW = 170, cardH = 280, startX = 30, gap = 15, startY = 105;

  shopItems.forEach((entry, i) => {
    const cx = startX + i * (cardW + gap);
    const cy = startY;
    const isHover = hoveredBtn === `buy_${i}`;
    const canBuy = !entry.sold && state.inventory.gold >= entry.price;

    drawPanel(cx, cy, cardW, cardH, isHover && canBuy ? '#2a2a4e' : entry.sold ? '#111' : '#1e1e3a');

    drawText(entry.item.name, cx + cardW / 2, cy + 10, entry.sold ? '#555' : '#ffd700', 10, 'center');

    // 道具描述（自动换行）
    const desc = entry.item.description;
    const maxCharsPerLine = 12;
    for (let li = 0; li < Math.ceil(desc.length / maxCharsPerLine); li++) {
      const line = desc.slice(li * maxCharsPerLine, (li + 1) * maxCharsPerLine);
      drawText(line, cx + cardW / 2, cy + 35 + li * 14, entry.sold ? '#333' : '#aaa', 7, 'center');
    }

    // 使用类型标签
    const typeLabels: Record<string, string> = {
      battle: '⚔️战斗使用',
      passive: '🛡️被动生效',
      onAttack: '⚔️攻击触发',
      onDefend: '🛡️受击触发',
      onRoundStart: '⏰回合开始',
    };
    drawText(typeLabels[entry.item.useType] || '', cx + cardW / 2, cy + 100, '#888', 7, 'center');

    // 价格
    drawText(`${entry.price} 💰`, cx + cardW / 2, cy + 130, canBuy ? '#ffd700' : '#666', 12, 'center');

    // 购买按钮
    if (entry.sold) {
      drawText('✅ 已购买', cx + cardW / 2, cy + 180, '#44cc66', 10, 'center');
    } else if (canBuy) {
      drawBtn(`buy_${i}`, cx + 15, cy + 165, cardW - 30, 30, '购 买', '#065f46', '#059669', '#44cc66', '#fff', 10);
    } else {
      drawText('💰不足', cx + cardW / 2, cy + 175, '#ff4444', 10, 'center');
    }

    // 是否可叠加
    if (entry.item.stackable) {
      drawText('可叠加', cx + cardW / 2, cy + 210, '#666', 7, 'center');
    }
  });

  // 右侧背包
  drawPanel(620, 105, 170, 280, '#1a1a30');
  drawText('🎒 背包', 705, 115, '#ffd700', 10, 'center');
  if (state.inventory.items.length === 0) {
    drawText('空空如也', 705, 145, '#555', 8, 'center');
  } else {
    state.inventory.items.forEach((item, i) => {
      drawText(`${getItemName(item.id)}${item.count > 1 ? `×${item.count}` : ''}`, 630, 145 + i * 22, '#ccc', 8, 'left');
    });
  }

  drawText(state.message, 400, 410, '#ffd700', 9, 'center');
  drawBtn('leave', 280, 440, 240, 36, '离开商店 ⏭️', '#5b21b6', '#7c3aed', '#8b5cf6', '#fff', 12);
}

// ============================================================
// 通关画面
// ============================================================

function renderVictory() {
  const c = ctx!;

  const colors = ['#ffd700', '#ff4444', '#44cc66', '#4488ff', '#a855f7'];
  for (let i = 0; i < 30; i++) {
    const px = ((i * 97 + animTick * 3) % CANVAS_W);
    const py = ((i * 67 + animTick * 2) % 500) + 50;
    c.fillStyle = colors[i % colors.length];
    c.fillRect(px, py, 5, 5);
  }

  drawText('🏆 恭 喜 通 关 🏆', 400, 120, '#ffd700', 28, 'center');
  drawText('你征服了20层暗影之塔！', 400, 180, '#f0f0f0', 14, 'center');
  drawText(`${getRoleName(state.playerRole!)} Lv.${state.playerLevel}`, 400, 220, '#a8e6cf', 14, 'center');
  drawText(`💰 剩余金币: ${state.inventory.gold}`, 400, 260, '#ffd700', 12, 'center');

  if (state.inventory.items.length > 0) {
    drawText('🎒 收集道具:', 400, 300, '#888', 10, 'center');
    state.inventory.items.forEach((item, i) => {
      drawText(`${getItemName(item.id)}${item.count > 1 ? `×${item.count}` : ''}`, 300 + (i % 4) * 100, 325 + Math.floor(i / 4) * 18, '#ccc', 8, 'left');
    });
  }

  drawBtn('restart', 280, 420, 240, 40, '重新挑战', '#5b21b6', '#7c3aed', '#8b5cf6', '#fff', 14);
}

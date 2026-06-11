import {
  Role,
  GameState,
  TurnBasedBattle,
  BattleLogEntry,
  FloorNode,
  TowerFloor,
  MonsterType,
  ShopItem,
} from './types';
import {
  createCharacter, createEnemy, getRoleName, getStatsDisplay,
  getPassiveDescription, levelUpCharacter, calcGoldReward,
  generateShopItems, applyEquipToCharacter, applyPotionToCharacter,
  reapplyAllEquips,
} from './characters';
import { executeRound } from './battle';
import { PixelSprite, drawSprite, getSpriteByRole, mageSprite, warriorSprite, assassinSprite, enemySprite } from './sprites';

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
    inventory: { equips: [], gold: 50 },
    currentFloor: 1,
    tower: [],
    turnBattle: null,
    battleGoldReward: 0,
    message: '',
  };
}

let appEl: HTMLElement | null = null;
let gameCanvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;

const CANVAS_W = 800;
const CANVAS_H = 600;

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
  state.inventory = { equips: [], gold: 50 };
  generateTower();
  state.currentFloor = 1;
  state.phase = 'tower';
  state.message = '第 1 层 · 选择你的路线';
}

// ============================================================
// 爬塔生成
// ============================================================

function generateTower() {
  state.tower = [];
  for (let f = 1; f <= 10; f++) {
    const nodes: FloorNode[] = [];

    if (f === 10) {
      // Boss 层
      nodes.push({
        type: 'boss',
        monsterType: 'boss',
        visited: false,
      });
    } else {
      // 普通层：2~3个节点
      const nodeCount = f <= 2 ? 2 : (Math.random() < 0.5 ? 2 : 3);
      for (let n = 0; n < nodeCount; n++) {
        // 至少一个战斗节点
        if (n === 0) {
          const mType: MonsterType = (!nodes.some(nd => nd.type === 'battle') && Math.random() < 0.3) ? 'elite' : 'normal';
          nodes.push({ type: 'battle', monsterType: mType, visited: false });
        } else {
          // 其余节点随机战斗/商店
          if (Math.random() < 0.45) {
            nodes.push({ type: 'shop', visited: false, shopItems: generateShopItems(f) });
          } else {
            const mType: MonsterType = Math.random() < 0.25 ? 'elite' : 'normal';
            nodes.push({ type: 'battle', monsterType: mType, visited: false });
          }
        }
      }
      // 保证至少一个精英出可能在3层+
      if (f >= 3 && !nodes.some(n => n.monsterType === 'elite') && nodeCount >= 2) {
        const battleNodes = nodes.filter(n => n.type === 'battle' && n.monsterType === 'normal');
        if (battleNodes.length > 0) {
          battleNodes[Math.floor(Math.random() * battleNodes.length)].monsterType = 'elite';
        }
      }
    }

    state.tower.push({ floor: f, nodes });
  }
}

// ============================================================
// 战斗系统
// ============================================================

function startBattle(monsterType: MonsterType) {
  if (!state.player) return;
  state.phase = 'battle';
  state.battleGoldReward = 0;

  const enemy = createEnemy(state.playerLevel, monsterType);
  state.turnBattle = {
    player: JSON.parse(JSON.stringify(state.player)) as typeof state.player,
    enemy,
    round: 0,
    logs: [],
    roundLogs: [],
    finished: false,
    winner: null,
  };

  const monsterName = monsterType === 'boss' ? 'BOSS' : monsterType === 'elite' ? '精英' : '普通';
  state.message = `第 ${state.currentFloor} 层 · ${monsterName}战 · 点击攻击！`;
}

function executeNextRound() {
  const tb = state.turnBattle;
  if (!tb || tb.finished) return;

  tb.round++;
  const logs = executeRound(tb.player, tb.enemy, tb.round);
  tb.roundLogs = logs;
  tb.logs.push(...logs);

  if (tb.player.stats.hp <= 0) {
    tb.finished = true;
    tb.winner = 'enemy';
    state.phase = 'battleLose';
    state.message = `第 ${state.currentFloor} 层 · 败北...`;
  } else if (tb.enemy.stats.hp <= 0) {
    tb.finished = true;
    tb.winner = 'player';
    // 计算金币奖励
    const monsterType: MonsterType = state.currentFloor === 10 ? 'boss' :
      (tb.enemy.stats.maxHp > createEnemy(state.playerLevel, 'normal').stats.maxHp ? 'elite' : 'normal');
    state.battleGoldReward = calcGoldReward(monsterType);
    state.inventory.gold += state.battleGoldReward;

    // 升级
    state.playerLevel++;
    state.player = levelUpCharacter(state.player!);
    state.player = reapplyAllEquips(state.player, state.inventory.equips);
    state.playerLevel = state.player.level;

    // 检查通关
    if (state.currentFloor >= 10) {
      state.phase = 'victory';
      state.message = '🏆 恭喜通关！你击败了暗影之主！';
    } else {
      state.phase = 'battleWin';
      state.message = `🎉 胜利！升到 Lv.${state.playerLevel}，获得 ${state.battleGoldReward} 金币`;
    }
  } else {
    state.message = `回合 ${tb.round} 结束 · 点击下一回合`;
  }
}

function proceedAfterBattleWin() {
  state.currentFloor++;
  if (state.currentFloor > 10) {
    state.phase = 'victory';
    state.message = '🏆 恭喜通关！';
    return;
  }
  state.phase = 'tower';
  state.message = `第 ${state.currentFloor} 层 · 选择你的路线`;
}

function enterShop(node: FloorNode) {
  if (!node.shopItems) {
    node.shopItems = generateShopItems(state.currentFloor);
  }
  state.phase = 'shop';
  state.message = '欢迎光临！选择商品购买';
}

function buyShopItem(item: ShopItem) {
  const price = item.kind === 'equip' ? item.def.price : item.def.price;
  if (state.inventory.gold < price) {
    state.message = '金币不足！';
    return;
  }

  state.inventory.gold -= price;

  if (item.kind === 'equip') {
    state.inventory.equips.push(item.def);
    state.player = applyEquipToCharacter(state.player!, item.def);
    state.message = `购买了 ${item.def.name}！`;
  } else {
    state.player = applyPotionToCharacter(state.player!, item.def);
    state.message = `使用了 ${item.def.name}！`;
  }
}

function leaveShop() {
  state.currentFloor++;
  if (state.currentFloor > 10) {
    state.phase = 'victory';
    return;
  }
  state.phase = 'tower';
  state.message = `第 ${state.currentFloor} 层 · 选择你的路线`;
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
        const floor = state.tower[state.currentFloor - 1];
        if (floor && floor.nodes[idx]) {
          const node = floor.nodes[idx];
          if (node.type === 'battle' || node.type === 'boss') {
            startBattle(node.monsterType || 'normal');
          } else if (node.type === 'shop') {
            enterShop(node);
          }
        }
      }
      break;
    case 'battle':
      if (btn === 'attack') executeNextRound();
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
        const shopNode = floor.nodes.find(n => n.type === 'shop');
        if (shopNode?.shopItems && shopNode.shopItems[idx]) {
          buyShopItem(shopNode.shopItems[idx]);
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

  // 顶栏：金币 + 楼层 + 等级（非标题/选择页面）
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
  drawText(`🏰 第 ${state.currentFloor}/10 层`, 250, 8, '#a855f7', 12, 'center');
  if (state.player) {
    drawText(`Lv.${state.playerLevel} ${getRoleName(state.playerRole!)}`, 600, 8, '#4caf50', 12, 'center');
  }
  drawText(`❤️ ${state.player?.stats.hp ?? 0}/${state.player?.stats.maxHp ?? 0}`, 750, 8, '#ff6666', 10, 'right');
}

// ============================================================
// 标题画面
// ============================================================

function renderTitle() {
  const c = ctx!;

  // 星星闪烁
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

  drawText('10层塔 · 战斗/购物 · 击败暗影之主', 400, 530, '#666', 10, 'center');
  drawText('开局50金币 · 每场战斗获得10~20金币', 400, 550, '#555', 8, 'center');
}

// ============================================================
// 角色选择画面
// ============================================================

function renderSelect() {
  const c = ctx!;
  drawText('选 择 你 的 角 色', 400, 20, '#ffd700', 22, 'center');

  const roles: { role: Role; sprite: PixelSprite; color: string; desc: string }[] = [
    { role: 'mage', sprite: mageSprite, color: '#a855f7', desc: '魔能爆裂' },
    { role: 'warrior', sprite: warriorSprite, color: '#ff4444', desc: '钢铁之躯' },
    { role: 'assassin', sprite: assassinSprite, color: '#4caf50', desc: '暗影突袭' },
  ];

  const cardW = 220, cardH = 380, startX = 35, gap = 35, startY = 65;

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

    const btnY = cy + cardH - 40;
    drawBtn(`char_${role}`, cx + 15, btnY, cardW - 30, 30, '选 择', '#5b21b6', '#7c3aed', '#8b5cf6', '#fff', 11);
  });

  drawText('爬塔对决 · 角色选择', 400, 565, '#555', 9, 'center');
}

// ============================================================
// 爬塔路线选择画面
// ============================================================

function renderTower() {
  const c = ctx!;
  const floor = state.tower[state.currentFloor - 1];
  if (!floor) return;

  drawText(`第 ${state.currentFloor} 层 · 选择路线`, 400, 55, '#ffd700', 18, 'center');

  const nodes = floor.nodes;
  const nodeW = 200, nodeH = 360;
  const totalW = nodes.length * nodeW + (nodes.length - 1) * 30;
  const startX = (CANVAS_W - totalW) / 2;
  const startY = 90;

  nodes.forEach((node, i) => {
    const nx = startX + i * (nodeW + 30);
    const ny = startY;
    const isHover = hoveredBtn === `node_${i}`;
    const isSelected = node.visited;

    // 卡片背景色
    let bgColor = '#1e1e3a';
    if (isHover) bgColor = '#2a2a4e';
    if (isSelected) bgColor = '#1a1a1a';
    drawPanel(nx, ny, nodeW, nodeH, bgColor);

    // 节点类型标题与图标
    if (node.type === 'boss') {
      drawText('💀 BOSS', nx + nodeW / 2, ny + 15, '#ff4444', 16, 'center');
      drawSprite(c, enemySprite, nx + (nodeW - 16 * 6) / 2, ny + 50, 6);
      drawText('暗影之主', nx + nodeW / 2, ny + 160, '#ff6666', 11, 'center');
      drawText('血量×2', nx + nodeW / 2, ny + 180, '#ff9999', 9, 'center');
    } else if (node.type === 'battle') {
      const isElite = node.monsterType === 'elite';
      drawText(isElite ? '⚔️ 精英战' : '🗡️ 普通战', nx + nodeW / 2, ny + 15, isElite ? '#ffd700' : '#ff8844', 14, 'center');
      drawSprite(c, enemySprite, nx + (nodeW - 16 * 5) / 2, ny + 50, 5);
      drawText(isElite ? '精英战士' : '战士', nx + nodeW / 2, ny + 150, isElite ? '#ffd700' : '#ff8844', 11, 'center');
      if (isElite) {
        drawText('血量+25%', nx + nodeW / 2, ny + 170, '#ff9999', 9, 'center');
        drawText('金币+10', nx + nodeW / 2, ny + 188, '#ffd700', 9, 'center');
      }
      drawText(`金币: 10~20`, nx + nodeW / 2, ny + 210, '#aaa', 8, 'center');
    } else if (node.type === 'shop') {
      drawText('🏪 商店', nx + nodeW / 2, ny + 15, '#44cc66', 14, 'center');
      // 商店图标 - 画一个简单像素房子
      c.fillStyle = '#8b4513';
      c.fillRect(nx + 65, ny + 100, 70, 50);
      c.fillStyle = '#ff4444';
      c.beginPath();
      c.moveTo(nx + 55, ny + 100);
      c.lineTo(nx + 100, ny + 65);
      c.lineTo(nx + 145, ny + 100);
      c.fill();
      c.fillStyle = '#ffd700';
      c.fillRect(nx + 90, ny + 125, 20, 25);

      drawText('装备 & 药水', nx + nodeW / 2, ny + 170, '#44cc66', 9, 'center');
      drawText('恢复 & 强化', nx + nodeW / 2, ny + 190, '#aaa', 8, 'center');
    }

    // 选择按钮
    const btnY = ny + nodeH - 50;
    let btnLabel = '选 择';
    let btnBg = '#5b21b6';
    let btnHover = '#7c3aed';
    let btnBorder = '#8b5cf6';

    if (node.type === 'boss') {
      btnBg = '#991b1b'; btnHover = '#dc2626'; btnBorder = '#ff4444';
      btnLabel = '挑 战 BOSS';
    } else if (node.type === 'battle' && node.monsterType === 'elite') {
      btnBg = '#92400e'; btnHover = '#b45309'; btnBorder = '#ffd700';
      btnLabel = '⚔️ 挑 战';
    }

    drawBtn(`node_${i}`, nx + 15, btnY, nodeW - 30, 35, btnLabel, btnBg, btnHover, btnBorder, '#fff', 10);
  });

  // 消息
  drawText(state.message, 400, 565, '#ffd700', 10, 'center');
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
  drawPanel(50, 80, 700, 100, '#2a1a1a');
  drawSprite(c, enemySprite, 60, 88, 4);
  drawText(enemy.name, 140, 88, '#ff6666', 11, 'left');

  drawText('HP', 140, 110, '#ff6666', 8, 'left');
  drawBar(180, 108, 400, 12, Math.max(0, enemy.stats.hp), enemy.stats.maxHp, '#ff4444', '#4a0000');
  drawText(`${Math.max(0, enemy.stats.hp)}/${enemy.stats.maxHp}`, 590, 108, '#fff', 8, 'left');

  if (enemy.stats.maxShield > 0) {
    drawText('盾', 140, 126, '#66aaff', 8, 'left');
    drawBar(180, 124, 400, 10, Math.max(0, enemy.stats.shield), enemy.stats.maxShield, '#4488ff', '#002266');
    drawText(`${Math.max(0, enemy.stats.shield)}/${enemy.stats.maxShield}`, 590, 124, '#fff', 8, 'left');
  }

  // ============ 本轮战斗日志 ============
  drawPanel(50, 192, 700, 160, '#0d0d20');

  const roundLogs = tb.roundLogs;
  if (roundLogs.length > 0) {
    roundLogs.forEach((log, i) => {
      const ly = 200 + i * 70;
      const isPlayerAtk = log.attacker === tb.player.name || log.attacker.includes(getRoleName(state.playerRole!));
      const atkRole = isPlayerAtk ? state.playerRole! : 'warrior';
      drawSprite(c, getSpriteByRole(atkRole), isPlayerAtk ? 60 : 680, ly, 3, !isPlayerAtk);

      const atkColor = log.isCrit ? '#ffd700' : '#f0f0f0';
      const atkLabel = isPlayerAtk ? '⚔️ 我方攻击!' : '💢 敌方攻击!';
      drawText(atkLabel, 120, ly, atkColor, 10, 'left');

      let detail = `伤害 ${log.damage}`;
      if (log.shieldDamage > 0) detail += ` | 盾-${log.shieldDamage}`;
      if (log.hpDamage > 0) detail += ` | HP-${log.hpDamage}`;
      if (log.isCrit) detail += ' 💥暴击!';
      if (log.shieldBroken) detail += ' ⛓️破盾!';
      drawText(detail, 120, ly + 20, '#aaa', 8, 'left');

      const targetName = isPlayerAtk ? '敌方' : '我方';
      drawText(`${targetName} HP:${Math.max(0, log.targetHpAfter)} 盾:${Math.max(0, log.targetShieldAfter)}`,
        120, ly + 38, '#888', 7, 'left');
    });
  } else {
    drawText('点击「攻击」开始回合', 400, 260, '#666', 12, 'center');
  }

  // ============ 玩家区域 ============
  const player = tb.player;
  drawPanel(50, 364, 700, 100, '#1a1a2e');
  drawSprite(c, getSpriteByRole(state.playerRole!), 60, 372, 4);
  drawText(`${getRoleName(state.playerRole!)} Lv.${player.level}`, 140, 372, '#a8e6cf', 11, 'left');

  drawText('HP', 140, 394, '#a8e6cf', 8, 'left');
  drawBar(180, 392, 400, 12, Math.max(0, player.stats.hp), player.stats.maxHp, '#44cc66', '#003300');
  drawText(`${Math.max(0, player.stats.hp)}/${player.stats.maxHp}`, 590, 392, '#fff', 8, 'left');

  if (player.stats.maxShield > 0) {
    drawText('盾', 140, 410, '#66aaff', 8, 'left');
    drawBar(180, 408, 400, 10, Math.max(0, player.stats.shield), player.stats.maxShield, '#4488ff', '#002266');
    drawText(`${Math.max(0, player.stats.shield)}/${player.stats.maxShield}`, 590, 408, '#fff', 8, 'left');
  }

  // ============ 操作按钮 ============
  drawText(state.message, 400, 478, '#ffd700', 9, 'center');

  if (!isFinished) {
    if (tb.round === 0) {
      drawBtn('attack', 300, 500, 200, 36, '⚔️ 攻 击 ⚔️', '#c62828', '#e94560', '#ff6666', '#f0f0f0', 12);
    } else {
      drawBtn('attack', 280, 500, 240, 36, '下一回合 ⏭️', '#5b21b6', '#7c3aed', '#a855f7', '#f0f0f0', 12);
    }
  }

  // 底部提示
  drawText(`💰 ${state.inventory.gold} 金币`, 400, 550, '#ffd700', 9, 'center');
}

// ============================================================
// 战斗胜利
// ============================================================

function renderBattleWin() {
  const c = ctx!;

  // 胜利粒子
  const colors = ['#ffd700', '#44cc66', '#4488ff'];
  for (let i = 0; i < 15; i++) {
    const px = ((i * 137 + animTick * 2) % CANVAS_W);
    const py = ((i * 89 + animTick * 3) % 400) + 100;
    c.fillStyle = colors[i % colors.length];
    c.fillRect(px, py, 4, 4);
  }

  drawText('🎉 战 斗 胜 利 🎉', 400, 80, '#ffd700', 24, 'center');
  drawText(state.message, 400, 130, '#f0f0f0', 12, 'center');

  // 角色当前状态
  if (state.player) {
    drawPanel(200, 170, 400, 220, '#1e1e3a');
    drawSprite(c, getSpriteByRole(state.playerRole!), 220, 185, 5);
    drawText(`${getRoleName(state.playerRole!)} Lv.${state.playerLevel}`, 310, 190, '#a8e6cf', 12, 'left');

    const stats = getStatsDisplay(state.player.stats, state.playerRole!);
    stats.forEach((s, si) => {
      drawText(`${s.label} ${s.value}`, 230, 230 + si * 22, '#ccc', 9, 'left');
    });
  }

  drawText(`💰 当前金币: ${state.inventory.gold}`, 400, 410, '#ffd700', 12, 'center');

  drawBtn('next', 260, 450, 280, 45, '继续前进 ⏭️', '#5b21b6', '#7c3aed', '#8b5cf6', '#f0f0f0', 13);

  drawText(`第 ${state.currentFloor} 层完成 → 第 ${state.currentFloor + 1} 层`, 400, 520, '#aaa', 10, 'center');
}

// ============================================================
// 战斗失败
// ============================================================

function renderBattleLose() {
  drawText('💀 战 败 💀', 400, 120, '#ff4444', 28, 'center');
  drawText(state.message, 400, 170, '#f0f0f0', 14, 'center');
  drawText(`你倒在了第 ${state.currentFloor} 层`, 400, 210, '#aaa', 12, 'center');

  if (state.player) {
    drawText(`${getRoleName(state.playerRole!)} 最终等级: Lv.${state.playerLevel}`, 400, 260, '#a855f7', 12, 'center');
  }

  drawBtn('restart', 260, 340, 280, 50, '重 新 开 始', '#991b1b', '#dc2626', '#ff4444', '#f0f0f0', 14);
}

// ============================================================
// 商店画面
// ============================================================

function renderShop() {
  const c = ctx!;
  const floor = state.tower[state.currentFloor - 1];
  const shopNode = floor?.nodes.find(n => n.type === 'shop');
  if (!shopNode?.shopItems) return;

  const items = shopNode.shopItems;

  drawText('🏪 商 店 🏪', 400, 50, '#44cc66', 20, 'center');
  drawText(`💰 金币: ${state.inventory.gold}`, 400, 80, '#ffd700', 12, 'center');

  // 物品列表
  const itemW = 350, itemH = 50;
  const colCount = 2;
  const startX = 50, startY = 110, gapX = 20, gapY = 8;

  items.forEach((item, i) => {
    const col = i % colCount;
    const row = Math.floor(i / colCount);
    const ix = startX + col * (itemW + gapX);
    const iy = startY + row * (itemH + gapY);
    const isHover = hoveredBtn === `buy_${i}`;
    const canAfford = state.inventory.gold >= (item.kind === 'equip' ? item.def.price : item.def.price);

    drawPanel(ix, iy, itemW, itemH, isHover ? '#2a3a2e' : '#1e2e1e');

    const name = item.kind === 'equip' ? item.def.name : item.def.name;
    const desc = item.kind === 'equip' ? item.def.description : item.def.description;
    const price = item.kind === 'equip' ? item.def.price : item.def.price;
    const icon = item.kind === 'equip' ? (item.def.type === 'weapon' ? '⚔️' : item.def.type === 'armor' ? '🛡️' : '💍') : '🧪';

    drawText(`${icon} ${name}`, ix + 10, iy + 6, canAfford ? '#f0f0f0' : '#666', 10, 'left');
    drawText(desc, ix + 10, iy + 28, '#aaa', 8, 'left');
    drawText(`${price}💰`, ix + itemW - 10, iy + 14, canAfford ? '#ffd700' : '#664400', 10, 'right');

    drawBtn(`buy_${i}`, ix + itemW - 60, iy + 8, 50, 34, '购买', canAfford ? '#2d6a2d' : '#333', canAfford ? '#4caf50' : '#444', canAfford ? '#44cc66' : '#555', canAfford ? '#fff' : '#666', 8);
  });

  // 已有装备
  const equipY = 360;
  drawPanel(50, equipY, 700, 100, '#1e1e3a');
  drawText('已装备:', 65, equipY + 8, '#a855f7', 10, 'left');
  if (state.inventory.equips.length === 0) {
    drawText('暂无装备', 65, equipY + 32, '#666', 9, 'left');
  } else {
    state.inventory.equips.forEach((eq, i) => {
      drawText(`${eq.name}(${eq.description})`, 65 + (i % 3) * 230, equipY + 28 + Math.floor(i / 3) * 20, '#ccc', 8, 'left');
    });
  }

  // 消息
  drawText(state.message, 400, 478, '#ffd700', 10, 'center');

  // 离开按钮
  drawBtn('leave', 280, 500, 240, 40, '离开商店 ⏭️', '#5b21b6', '#7c3aed', '#8b5cf6', '#f0f0f0', 12);

  // 离开提示
  drawText('离开后前往下一层', 400, 555, '#888', 9, 'center');
}

// ============================================================
// 通关画面
// ============================================================

function renderVictory() {
  const c = ctx!;

  const colors = ['#ffd700', '#ff4444', '#44cc66', '#4488ff', '#a855f7', '#ff69b4'];
  for (let i = 0; i < 30; i++) {
    const px = ((i * 137 + animTick * 2) % CANVAS_W);
    const py = ((i * 89 + animTick * 3) % CANVAS_H);
    c.fillStyle = colors[i % colors.length];
    const sz = 4 + Math.sin(animTick * 0.1 + i) * 2;
    c.fillRect(px, py, sz, sz);
  }

  drawText('🏆 通 关 成 功 🏆', 400, 80, '#ffd700', 28, 'center');
  drawText('击败了暗影之主！', 400, 120, '#f0f0f0', 16, 'center');

  if (state.playerRole) {
    drawSprite(c, getSpriteByRole(state.playerRole), 370, 160, 8);
    drawText(`${getRoleName(state.playerRole!)} Lv.${state.playerLevel}`, 400, 300, '#a855f7', 14, 'center');
  }

  drawText(`💰 剩余金币: ${state.inventory.gold}`, 400, 340, '#ffd700', 12, 'center');

  if (state.inventory.equips.length > 0) {
    drawText('装备:', 400, 370, '#a855f7', 10, 'center');
    state.inventory.equips.forEach((eq, i) => {
      drawText(`${eq.name}`, 400, 392 + i * 18, '#ccc', 9, 'center');
    });
  }

  drawBtn('restart', 260, 470, 280, 50, '再 玩 一 次', '#5b21b6', '#7c3aed', '#8b5cf6', '#f0f0f0', 14);
}

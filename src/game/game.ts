import {
  Role,
  GameState,
  TurnBasedBattle,
  BattleLogEntry,
} from './types';
import { createCharacter, createEnemy, getRoleName, getStatsDisplay, getPassiveDescription, levelUpCharacter } from './characters';
import { executeRound } from './battle';
import { PixelSprite, drawSprite, getSpriteByRole, mageSprite, warriorSprite, assassinSprite, enemySprite } from './sprites';

// ============================================================
// 像素画风 斗士对决 · 回合制战斗
// ============================================================

/** 游戏状态 */
let state: GameState = {
  phase: 'title',
  playerRole: null,
  playerLevel: 1,
  player: null,
  currentBattle: 1,
  battleResult: null,
  turnBattle: null,
  message: '',
};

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
  state = {
    phase: 'title',
    playerRole: null,
    playerLevel: 1,
    player: null,
    currentBattle: 1,
    battleResult: null,
    turnBattle: null,
    message: '',
  };
}

function startCharacterSelect() {
  state.phase = 'select';
  state.message = '选择你的角色';
}

function selectRole(role: Role) {
  state.playerRole = role;
  state.playerLevel = 1;
  state.currentBattle = 1;
  state.player = createCharacter(role, 1);
  startBattle();
}

/** 开始一场战斗，初始化回合制状态 */
function startBattle() {
  if (!state.player) return;
  state.battleResult = null;
  state.phase = 'battle';

  const enemy = createEnemy(state.playerLevel);
  state.turnBattle = {
    player: JSON.parse(JSON.stringify(state.player)) as typeof state.player,
    enemy,
    round: 0,
    logs: [],
    roundLogs: [],
    finished: false,
    winner: null,
  };

  state.message = `第 ${state.currentBattle} 战 · 点击攻击！`;
}

/** 执行下一回合 */
function executeNextRound() {
  const tb = state.turnBattle;
  if (!tb || tb.finished) return;

  tb.round++;
  const logs = executeRound(tb.player, tb.enemy, tb.round);
  tb.roundLogs = logs;
  tb.logs.push(...logs);

  // 检查战斗是否结束
  if (tb.player.stats.hp <= 0) {
    tb.finished = true;
    tb.winner = 'enemy';
    onBattleEnd('lose');
  } else if (tb.enemy.stats.hp <= 0) {
    tb.finished = true;
    tb.winner = 'player';
    onBattleEnd('win');
  } else {
    state.message = `回合 ${tb.round} 结束 · 点击下一回合！`;
  }
}

/** 战斗结束处理 */
function onBattleEnd(result: 'win' | 'lose') {
  if (!state.player || !state.turnBattle) return;

  if (result === 'lose') {
    state.phase = 'result';
    state.message = `第 ${state.currentBattle} 战 · 败北...`;
    return;
  }

  // 胜利！
  state.currentBattle++;
  state.battleResult = null;

  if (state.currentBattle > 10) {
    // 通关！
    state.phase = 'victory';
    state.message = '🏆 恭喜通关！你击败了全部10个对手！';
    return;
  }

  // 升级
  state.player = levelUpCharacter(state.player);
  state.playerLevel = state.player.level;
  state.message = `🎉 第 ${state.currentBattle - 1} 战胜利！升到 Lv.${state.playerLevel}`;
}

/** 进行下一场战斗（从胜利消息状态触发） */
function proceedToNextBattle() {
  if (!state.player) return;
  startBattle();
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
      if (btn.startsWith('char_')) {
        selectRole(btn.replace('char_', '') as Role);
      }
      break;
    case 'battle':
      if (btn === 'attack') executeNextRound();
      if (btn === 'next') proceedToNextBattle();
      break;
    case 'result':
      if (btn === 'restart') restartGame();
      break;
    case 'victory':
      if (btn === 'restart') restartGame();
      break;
  }
}

// ============================================================
// 按钮系统
// ============================================================

interface ButtonDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

let buttons: ButtonDef[] = [];

function getButtonAt(x: number, y: number): string | null {
  for (const btn of buttons) {
    if (x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h) {
      return btn.id;
    }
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

function drawText(
  text: string, x: number, y: number,
  color = '#f0f0f0', size = 16, align: CanvasTextAlign = 'left',
) {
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

function drawCharacterSprite(role: string, cx: number, cy: number, scale: number, flipX = false) {
  if (!ctx) return;
  drawSprite(ctx, getSpriteByRole(role), cx, cy, scale, flipX);
}

// ============================================================
// 渲染调度
// ============================================================

function render() {
  if (!ctx || !gameCanvas) return;
  clearCanvas();
  buttons = [];

  switch (state.phase) {
    case 'title': renderTitle(); break;
    case 'select': renderSelect(); break;
    case 'battle': renderBattle(); break;
    case 'result': renderResult(); break;
    case 'victory': renderVictory(); break;
  }
}

// ============================================================
// 标题画面
// ============================================================

function renderTitle() {
  const c = ctx!;

  // 像素星星闪烁
  c.fillStyle = '#ffffff';
  const stars = [
    [100, 80], [200, 50], [350, 30], [500, 70], [650, 40],
    [150, 130], [300, 100], [450, 120], [600, 90], [700, 110],
    [80, 200], [720, 180], [50, 300], [750, 350],
  ];
  for (const [sx, sy] of stars) {
    const sz = (Math.sin(animTick * 0.05 + sx) * 0.5 + 0.5) * 3 + 1;
    c.fillRect(sx, sy, sz, sz);
  }

  drawSprite(c, mageSprite, 120, 180, 6);
  drawSprite(c, warriorSprite, 350, 180, 6);
  drawSprite(c, assassinSprite, 580, 180, 6);

  drawText('像素斗士', 400, 50, '#ffd700', 36, 'center');
  drawText('PIXEL FIGHTERS', 400, 90, '#a855f7', 14, 'center');
  drawText('⚔️ 法师 · 战士 · 刺客 ⚔️', 400, 130, '#f0f0f0', 12, 'center');

  drawText('法师', 100, 320, '#a855f7', 12, 'center');
  drawText('对护盾特攻', 100, 338, '#ccc', 8, 'center');
  drawText('战士', 340, 320, '#ff4444', 12, 'center');
  drawText('高生命之躯', 340, 338, '#ccc', 8, 'center');
  drawText('刺客', 570, 320, '#4caf50', 12, 'center');
  drawText('致命暴击', 570, 338, '#ccc', 8, 'center');

  const btnX = 290, btnY = 420, btnW = 220, btnH = 50;
  buttons.push({ id: 'start', x: btnX, y: btnY, w: btnW, h: btnH });
  const isHover = hoveredBtn === 'start';
  c.fillStyle = isHover ? '#7c3aed' : '#5b21b6';
  c.fillRect(btnX, btnY, btnW, btnH);
  c.strokeStyle = isHover ? '#a855f7' : '#8b5cf6';
  c.lineWidth = 3;
  c.strokeRect(btnX, btnY, btnW, btnH);
  drawText('开 始 游 戏', 400, btnY + 16, '#f0f0f0', 14, 'center');

  drawText('10 场战斗 · 每次胜利升级 · 全部通关即获胜', 400, 530, '#666', 10, 'center');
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
    const bgColor = isHover ? '#2a2a4e' : '#1e1e3a';
    drawPanel(cx, cy, cardW, cardH, bgColor);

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
    buttons.push({ id: `char_${role}`, x: cx + 15, y: btnY, w: cardW - 30, h: 30 });
    c.fillStyle = isHover ? '#7c3aed' : '#5b21b6';
    c.fillRect(cx + 15, btnY, cardW - 30, 30);
    drawText('选 择', cx + cardW / 2, btnY + 8, '#fff', 11, 'center');
  });

  drawText('像素斗士 · 角色选择', 400, 565, '#555', 9, 'center');
}

// ============================================================
// 战斗画面（回合制）
// ============================================================

function renderBattle() {
  const c = ctx!;
  const tb = state.turnBattle;
  if (!tb || !state.player) return;

  // 顶部信息
  const isFinished = tb.finished;
  const canProceed = isFinished && state.phase === 'battle';

  drawText(`第 ${state.currentBattle} / 10 战`, 400, 8, '#ffd700', 14, 'center');
  drawText(`回合 ${tb.round}`, 400, 28, '#aaa', 10, 'center');

  // ============ 敌人区域 ============
  const enemy = tb.enemy;
  drawPanel(50, 48, 700, 165, '#2a1a1a');

  // 敌人 sprite
  drawSprite(c, enemySprite, 60, 58, 5);
  drawText(`敌军·战士 Lv.${enemy.level}`, 155, 58, '#ff6666', 11, 'left');

  // 敌人 HP
  drawText('HP', 155, 82, '#ff6666', 9, 'left');
  drawBar(200, 80, 380, 14, Math.max(0, enemy.stats.hp), enemy.stats.maxHp, '#ff4444', '#4a0000');
  drawText(`${Math.max(0, enemy.stats.hp)}/${enemy.stats.maxHp}`, 590, 80, '#fff', 9, 'left');

  // 敌人护盾
  if (enemy.stats.maxShield > 0) {
    drawText('护盾', 155, 103, '#66aaff', 9, 'left');
    drawBar(200, 101, 380, 12, Math.max(0, enemy.stats.shield), enemy.stats.maxShield, '#4488ff', '#002266');
    drawText(`${Math.max(0, enemy.stats.shield)}/${enemy.stats.maxShield}`, 590, 101, '#fff', 9, 'left');
  }

  // ============ 本轮战斗动画区 ============
  drawPanel(50, 222, 700, 144, '#0d0d20');

  const roundLogs = tb.roundLogs;
  if (roundLogs.length > 0) {
    roundLogs.forEach((log, i) => {
      const ly = 230 + i * 64;

      // 攻击者朝向
      const isPlayerAtk = log.attacker === tb.player.name || log.attacker.includes(getRoleName(state.playerRole!));
      const atkRole = isPlayerAtk ? state.playerRole! : 'warrior';
      drawSprite(c, getSpriteByRole(atkRole), isPlayerAtk ? 70 : 640, ly, 3, !isPlayerAtk);

      // 攻击描述
      const atkColor = log.isCrit ? '#ffd700' : '#f0f0f0';
      const atkLabel = isPlayerAtk ? '⚔️ 我方攻击!' : '💢 敌方攻击!';
      drawText(atkLabel, 135, ly, atkColor, 10, 'left');

      let detail = `造成 ${log.damage} 点伤害`;
      if (log.shieldDamage > 0) detail += ` | 护盾 -${log.shieldDamage}`;
      if (log.hpDamage > 0) detail += ` | HP -${log.hpDamage}`;
      if (log.isCrit) detail += ' 💥暴击!';
      if (log.shieldBroken) detail += ' ⛓️护盾破碎!';
      drawText(detail, 135, ly + 20, '#aaa', 8, 'left');

      // 目标剩余
      const targetName = isPlayerAtk ? '敌军' : '我方';
      drawText(`${targetName} HP:${Math.max(0, log.targetHpAfter)} 护盾:${Math.max(0, log.targetShieldAfter)}`,
        135, ly + 38, '#888', 7, 'left');
    });
  } else {
    drawText('点击「攻击」开始回合', 400, 280, '#666', 12, 'center');
  }

  // ============ 玩家区域 ============
  const player = tb.player;
  drawPanel(50, 378, 700, 165, '#1a1a2e');

  drawSprite(c, getSpriteByRole(state.playerRole!), 60, 388, 5);
  drawText(`${getRoleName(state.playerRole!)} Lv.${player.level}`, 155, 388, '#a8e6cf', 11, 'left');

  drawText('HP', 155, 412, '#a8e6cf', 9, 'left');
  drawBar(200, 410, 380, 14, Math.max(0, player.stats.hp), player.stats.maxHp, '#44cc66', '#003300');
  drawText(`${Math.max(0, player.stats.hp)}/${player.stats.maxHp}`, 590, 410, '#fff', 9, 'left');

  if (player.stats.maxShield > 0) {
    drawText('护盾', 155, 433, '#66aaff', 9, 'left');
    drawBar(200, 431, 380, 12, Math.max(0, player.stats.shield), player.stats.maxShield, '#4488ff', '#002266');
    drawText(`${Math.max(0, player.stats.shield)}/${player.stats.maxShield}`, 590, 431, '#fff', 9, 'left');
  }

  // ============ 操作按钮区 ============
  // 消息
  drawText(state.message, 400, 558, '#ffd700', 9, 'center');

  if (isFinished) {
    // 战斗结束，显示下一战 / 重开按钮
    const btnX = 260, btnY = 568, btnW = 280, btnH = 30;
    const btnId = state.currentBattle > 10 ? 'restart' : 'next';
    const isHover = hoveredBtn === btnId;
    buttons.push({ id: btnId, x: btnX, y: btnY, w: btnW, h: btnH });
    c.fillStyle = isHover ? '#7c3aed' : '#5b21b6';
    c.fillRect(btnX, btnY, btnW, btnH);
    const btnText = tb.winner === 'player'
      ? (state.currentBattle > 10 ? '🏆 恭喜通关！' : '🎉 胜利！下一战')
      : '💀 败北... 重新开始';
    drawText(btnText, 400, btnY + 6, '#fff', 10, 'center');
  } else if (tb.round === 0) {
    // 首次攻击
    const btnX = 300, btnY = 568, btnW = 200, btnH = 30;
    const isHover = hoveredBtn === 'attack';
    buttons.push({ id: 'attack', x: btnX, y: btnY, w: btnW, h: btnH });
    c.fillStyle = isHover ? '#e94560' : '#c62828';
    c.fillRect(btnX, btnY, btnW, btnH);
    c.strokeStyle = '#ff6666';
    c.lineWidth = 2;
    c.strokeRect(btnX, btnY, btnW, btnH);
    drawText('⚔️ 攻 击 ⚔️', 400, btnY + 6, '#f0f0f0', 12, 'center');
  } else {
    // 下一回合
    const btnX = 280, btnY = 568, btnW = 240, btnH = 30;
    const isHover = hoveredBtn === 'attack';
    buttons.push({ id: 'attack', x: btnX, y: btnY, w: btnW, h: btnH });
    c.fillStyle = isHover ? '#7c3aed' : '#5b21b6';
    c.fillRect(btnX, btnY, btnW, btnH);
    c.strokeStyle = '#a855f7';
    c.lineWidth = 2;
    c.strokeRect(btnX, btnY, btnW, btnH);
    drawText('下一回合 ⏭️', 400, btnY + 6, '#f0f0f0', 12, 'center');
  }
}

// ============================================================
// 结果画面
// ============================================================

function renderResult() {
  const c = ctx!;
  drawText('💀 战 败 💀', 400, 100, '#ff4444', 28, 'center');
  drawText(state.message, 400, 150, '#f0f0f0', 14, 'center');
  drawText(`战斗至第 ${state.currentBattle} 场`, 400, 180, '#aaa', 12, 'center');

  const btnX = 260, btnY = 300, btnW = 280, btnH = 50;
  buttons.push({ id: 'restart', x: btnX, y: btnY, w: btnW, h: btnH });
  const isHover = hoveredBtn === 'restart';
  c.fillStyle = isHover ? '#dc2626' : '#991b1b';
  c.fillRect(btnX, btnY, btnW, btnH);
  c.strokeStyle = isHover ? '#ff6666' : '#cc3333';
  c.lineWidth = 3;
  c.strokeRect(btnX, btnY, btnW, btnH);
  drawText('重 新 开 始', 400, btnY + 16, '#f0f0f0', 14, 'center');
}

// ============================================================
// 胜利画面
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

  drawText('🏆 通 关 成 功 🏆', 400, 100, '#ffd700', 32, 'center');
  drawText('全 部 10 场 战 斗 胜 利 ！', 400, 150, '#f0f0f0', 16, 'center');
  drawText(`你的 ${getRoleName(state.playerRole!)} 达到了 Lv.10`, 400, 190, '#a855f7', 12, 'center');

  if (state.playerRole) {
    drawCharacterSprite(state.playerRole, 370, 240, 8);
  }

  const btnX = 260, btnY = 410, btnW = 280, btnH = 50;
  buttons.push({ id: 'restart', x: btnX, y: btnY, w: btnW, h: btnH });
  const isHover = hoveredBtn === 'restart';
  c.fillStyle = isHover ? '#7c3aed' : '#5b21b6';
  c.fillRect(btnX, btnY, btnW, btnH);
  c.strokeStyle = isHover ? '#a855f7' : '#8b5cf6';
  c.lineWidth = 3;
  c.strokeRect(btnX, btnY, btnW, btnH);
  drawText('再 玩 一 次', 400, btnY + 16, '#f0f0f0', 14, 'center');
}
import {
  Role,
  GamePhase,
  GameState,
  BattleResult,
  BattleLogEntry,
} from './types';
import { createCharacter, createEnemy, getRoleName, getStatsDisplay, getPassiveDescription, levelUpCharacter } from './characters';
import { executeBattle } from './battle';
import { PixelSprite, drawSprite, getSpriteByRole, mageSprite, warriorSprite, assassinSprite, enemySprite } from './sprites';

// ============================================================
// 像素画风 斗士对决 游戏引擎
// ============================================================

/** 游戏状态 */
let state: GameState = {
  phase: 'title',
  playerRole: null,
  playerLevel: 1,
  player: null,
  currentBattle: 1,
  battleResult: null,
  message: '',
};

/** DOM 元素引用 */
let appEl: HTMLElement | null = null;
let gameCanvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;

/** Canvas 尺寸 */
const CANVAS_W = 800;
const CANVAS_H = 600;
const PIXEL_SCALE = 3;

/** 动画帧 */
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
      <div id="uiOverlay" class="ui-overlay"></div>
    </div>
  `;

  gameCanvas = document.getElementById('gameCanvas') as HTMLCanvasElement;
  ctx = gameCanvas.getContext('2d')!;

  // 监听点击
  gameCanvas.addEventListener('click', handleCanvasClick);
  gameCanvas.addEventListener('mousemove', handleMouseMove);

  // 启动游戏循环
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

function startBattle() {
  if (!state.player) return;
  state.battleResult = null;
  state.phase = 'battle';

  const enemy = createEnemy(state.playerLevel);
  const result = executeBattle(state.player, enemy, state.currentBattle);
  state.battleResult = result;

  // 更新玩家状态（战斗修改了副本，需要同步）
  // 战斗内部深拷贝了，我们要取回最终状态
  state.player.stats.hp = result.playerFinalHp;
  state.player.stats.shield = result.playerFinalShield;

  // 延迟显示结果
  setTimeout(() => {
    if (result.winner === 'player') {
      onBattleWin();
    } else {
      state.phase = 'result';
      state.message = `第 ${state.currentBattle} 战 - 败北...`;
    }
  }, 1500);
}

function onBattleWin() {
  if (!state.player) return;
  state.currentBattle++;

  if (state.currentBattle > 10) {
    // 通关！
    state.phase = 'victory';
    state.message = '🏆 恭喜通关！你击败了所有对手！';
    return;
  }

  // 升级
  state.player = levelUpCharacter(state.player);
  state.playerLevel = state.player.level;
  state.message = `第 ${state.currentBattle - 1} 战胜利！升到 Lv.${state.playerLevel}`;

  // 短暂停留后进入下一战
  setTimeout(() => {
    startBattle();
  }, 2000);
}

function restartGame() {
  resetToTitle();
}

// ============================================================
// 鼠标交互
// ============================================================

let mouseX = 0, mouseY = 0;
let hoveredBtn: string | null = null;

function handleMouseMove(e: MouseEvent) {
  const rect = gameCanvas!.getBoundingClientRect();
  const scaleX = CANVAS_W / rect.width;
  const scaleY = CANVAS_H / rect.height;
  mouseX = (e.clientX - rect.left) * scaleX;
  mouseY = (e.clientY - rect.top) * scaleY;

  // 检测按钮悬停
  hoveredBtn = getButtonAt(mouseX, mouseY);
  // 更新光标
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
    case 'result':
      if (btn === 'restart') restartGame();
      break;
    case 'victory':
      if (btn === 'restart') restartGame();
      break;
  }
}

// ============================================================
// 按钮命中检测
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

/** 绘制像素风格边框 */
function drawPanel(x: number, y: number, w: number, h: number, color: string = '#2a2a4e') {
  if (!ctx) return;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#4a4a8e';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  // 内部高光
  ctx.strokeStyle = '#6a6aae';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
}

/** 绘制像素文字（使用 8x8 像素字体模拟） */
function drawText(
  text: string,
  x: number,
  y: number,
  color: string = '#f0f0f0',
  size: number = 16,
  align: CanvasTextAlign = 'left',
) {
  if (!ctx) return;
  ctx.font = `${size}px "Press Start 2P", monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** 绘制进度条 */
function drawBar(x: number, y: number, w: number, h: number, value: number, max: number, fgColor: string, bgColor: string) {
  if (!ctx) return;
  const ratio = Math.max(0, Math.min(1, value / max));
  // 背景
  ctx.fillStyle = bgColor;
  ctx.fillRect(x, y, w, h);
  // 前景
  ctx.fillStyle = fgColor;
  ctx.fillRect(x + 1, y + 1, (w - 2) * ratio, h - 2);
  // 边框
  ctx.strokeStyle = '#4a4a8e';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
}

/** 绘制角色大图 */
function drawCharacterSprite(role: string, cx: number, cy: number, scale: number, flipX = false) {
  if (!ctx) return;
  const sprite = getSpriteByRole(role);
  drawSprite(ctx, sprite, cx, cy, scale, flipX);
}

/** 绘制小图 */
function drawSmallSprite(role: string, cx: number, cy: number, scale: number) {
  if (!ctx) return;
  const sprite = getSpriteByRole(role);
  drawSprite(ctx, sprite, cx, cy, scale);
}

// ============================================================
// 场景渲染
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
  const c = ctx;
  if (!c) return;

  // 背景装饰 - 像素星星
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

  // 三个角色展示
  drawSprite(c, mageSprite, 120, 180, 6);
  drawSprite(c, warriorSprite, 350, 180, 6);
  drawSprite(c, assassinSprite, 580, 180, 6);

  // 标题
  drawText('像素斗士', 400, 50, '#ffd700', 36, 'center');
  drawText('PIXEL FIGHTERS', 400, 90, '#a855f7', 14, 'center');

  // 版本/说明
  drawText('⚔️ 法师 · 战士 · 刺客 ⚔️', 400, 130, '#f0f0f0', 12, 'center');

  // 角色说明
  drawText('法师', 100, 320, '#a855f7', 12, 'center');
  drawText('对护盾特攻', 100, 338, '#ccc', 8, 'center');

  drawText('战士', 340, 320, '#ff4444', 12, 'center');
  drawText('高生命之躯', 340, 338, '#ccc', 8, 'center');

  drawText('刺客', 570, 320, '#4caf50', 12, 'center');
  drawText('致命暴击', 570, 338, '#ccc', 8, 'center');

  // 开始按钮
  const btnX = 290, btnY = 420, btnW = 220, btnH = 50;
  buttons.push({ id: 'start', x: btnX, y: btnY, w: btnW, h: btnH });
  const isHover = hoveredBtn === 'start';
  c.fillStyle = isHover ? '#7c3aed' : '#5b21b6';
  c.fillRect(btnX, btnY, btnW, btnH);
  c.strokeStyle = isHover ? '#a855f7' : '#8b5cf6';
  c.lineWidth = 3;
  c.strokeRect(btnX, btnY, btnW, btnH);
  drawText('开 始 游 戏', 400, btnY + 16, '#f0f0f0', 14, 'center');

  // 底部说明
  drawText('10 场战斗 · 每次胜利升级 · 全部通关即获胜', 400, 530, '#666', 10, 'center');
}

// ============================================================
// 角色选择画面
// ============================================================

function renderSelect() {
  const c = ctx;
  if (!c) return;

  drawText('选 择 你 的 角 色', 400, 20, '#ffd700', 22, 'center');

  const roles: { role: Role; sprite: PixelSprite; color: string; desc: string }[] = [
    { role: 'mage', sprite: mageSprite, color: '#a855f7', desc: '魔能爆裂' },
    { role: 'warrior', sprite: warriorSprite, color: '#ff4444', desc: '钢铁之躯' },
    { role: 'assassin', sprite: assassinSprite, color: '#4caf50', desc: '暗影突袭' },
  ];

  const cardW = 220;
  const cardH = 380;
  const startX = 35;
  const gap = 35;
  const startY = 65;

  roles.forEach(({ role, sprite, color, desc }, i) => {
    const cx = startX + i * (cardW + gap);
    const cy = startY;

    // 卡片背景
    const isHover = hoveredBtn === `char_${role}`;
    const bgColor = isHover ? '#2a2a4e' : '#1e1e3a';
    drawPanel(cx, cy, cardW, cardH, bgColor);

    // 角色名
    drawText(getRoleName(role), cx + cardW / 2, cy + 10, color, 16, 'center');

    // 像素角色
    drawSprite(c, sprite, cx + (cardW - 16 * 4) / 2, cy + 40, 4);

    // 标签
    drawText(desc, cx + cardW / 2, cy + 120, '#aaa', 10, 'center');

    // 属性
    const tempChar = createCharacter(role, 1);
    const stats = getStatsDisplay(tempChar.stats, role);
    stats.forEach((s, si) => {
      drawText(`${s.label} ${s.value}`, cx + 15, cy + 140 + si * 24, '#ccc', 9, 'left');
    });

    // 被动
    drawText('【被动】', cx + 15, cy + 290, color, 9, 'left');
    drawText(getPassiveDescription(role), cx + 15, cy + 310, '#aaa', 8, 'left');

    // 按钮
    const btnY = cy + cardH - 40;
    buttons.push({ id: `char_${role}`, x: cx + 15, y: btnY, w: cardW - 30, h: 30 });
    c.fillStyle = isHover ? '#7c3aed' : '#5b21b6';
    c.fillRect(cx + 15, btnY, cardW - 30, 30);
    drawText('选 择', cx + cardW / 2, btnY + 8, '#fff', 11, 'center');
  });

  drawText('像素斗士 · 角色选择', 400, 565, '#555', 9, 'center');
}

// ============================================================
// 战斗画面
// ============================================================

function renderBattle() {
  if (!ctx || !state.player || !state.battleResult) return;

  // 顶部信息 - 第几战
  drawText(`第 ${state.currentBattle} / 10 战`, 400, 10, '#ffd700', 14, 'center');
  drawText(`玩家 Lv.${state.playerLevel}`, 400, 30, '#a855f7', 10, 'center');

  // --- 敌人区域 (顶部) ---
  const enemyLevel = state.playerLevel;
  const enemy = createEnemy(enemyLevel);

  // 使用战斗结果中的敌人最终HP
  const enemyHp = state.battleResult.enemyFinalHp;
  const enemyMaxHp = enemy.stats.maxHp;

  drawPanel(50, 55, 700, 140, '#2a1a1a');

  // 敌人像素角色
  drawSprite(ctx, enemySprite, 70, 70, 5);
  drawText(`敌军·战士 Lv.${enemyLevel}`, 170, 70, '#ff6666', 12, 'left');

  // 敌人HP条
  drawText('HP', 170, 95, '#ff6666', 10, 'left');
  drawBar(210, 93, 400, 16, enemyHp, enemyMaxHp, '#ff4444', '#4a0000');
  drawText(`${Math.max(0, enemyHp)}/${enemyMaxHp}`, 620, 93, '#fff', 10, 'left');

  // 敌人护盾
  const enemyShieldMax = enemy.stats.maxShield;
  const enemyShield = state.battleResult.enemyFinalShield;
  if (enemyShieldMax > 0) {
    drawText('护盾', 170, 118, '#66aaff', 10, 'left');
    drawBar(210, 116, 400, 10, Math.max(0, enemyShield), enemyShieldMax, '#4488ff', '#002266');
  }

  // --- 战斗日志 ---
  const logs = state.battleResult.logs;
  const showLogs = logs.slice(-6);
  drawPanel(50, 210, 700, 180, '#0a0a1a');
  drawText('⚔️ 战 斗 日 志 ⚔️', 400, 216, '#ffd700', 10, 'center');
  showLogs.forEach((log, i) => {
    const ly = 235 + i * 28;
    let logText = `回合 ${log.round} | `;
    logText += `${log.attacker} → ${log.target}`;
    logText += ` | ${log.damage} 伤害`;
    if (log.shieldDamage > 0) logText += ` (护盾-${log.shieldDamage})`;
    if (log.hpDamage > 0) logText += ` (HP-${log.hpDamage})`;
    if (log.isCrit) logText += ' 💥暴击!';
    if (log.shieldBroken) logText += ' ⛓️护盾破碎!';
    const lcolor = log.attacker.includes('玩家') || log.attacker.includes('法师') || log.attacker.includes('战士') || log.attacker.includes('刺客')
      ? (log.isCrit ? '#ffd700' : '#a8e6cf')
      : (log.isCrit ? '#ff6b6b' : '#ffaaaa');
    drawText(logText, 65, ly, lcolor, 8, 'left');
  });

  // --- 玩家区域 (底部) ---
  const playerHp = state.player.stats.hp;
  const playerMaxHp = state.player.stats.maxHp;

  drawPanel(50, 405, 700, 160, '#1a1a2e');

  // 玩家像素角色
  drawSprite(ctx, getSpriteByRole(state.playerRole!), 70, 415, 5);
  drawText(`${getRoleName(state.playerRole!)} Lv.${state.playerLevel}`, 170, 415, '#a8e6cf', 12, 'left');

  // 玩家HP条
  drawText('HP', 170, 440, '#a8e6cf', 10, 'left');
  drawBar(210, 438, 400, 16, Math.max(0, playerHp), playerMaxHp, '#44cc66', '#003300');
  drawText(`${Math.max(0, playerHp)}/${playerMaxHp}`, 620, 438, '#fff', 10, 'left');

  // 玩家护盾
  const playerShield = state.player.stats.maxShield;
  if (playerShield > 0) {
    drawText('护盾', 170, 463, '#66aaff', 10, 'left');
    drawBar(210, 461, 400, 10, Math.max(0, state.player.stats.shield), playerShield, '#4488ff', '#002266');
  }

  // 等待消息
  const lastLog = logs[logs.length - 1];
  if (lastLog) {
    const defeated = lastLog.targetHpAfter <= 0;
    if (defeated) {
      const msg = lastLog.target.includes('敌军') ? '🎉 你赢了！' : '💀 你输了...';
      drawText(msg, 400, 530, '#ffd700', 18, 'center');
    }
  }
}

// ============================================================
// 结果画面
// ============================================================

function renderResult() {
  const c = ctx;
  if (!c) return;
  drawText('💀 战 败 💀', 400, 100, '#ff4444', 28, 'center');
  drawText(state.message, 400, 150, '#f0f0f0', 14, 'center');
  drawText(`战斗至第 ${state.currentBattle} 场`, 400, 180, '#aaa', 12, 'center');

  // 重新开始按钮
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
  const c = ctx;
  if (!c) return;

  // 五彩纸屑效果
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

  // 展示角色
  if (state.playerRole) {
    drawCharacterSprite(state.playerRole, 370, 240, 8);
  }

  // 重新开始按钮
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
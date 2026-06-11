import { initGame } from './game/game';

export function initApp() {
  const app = document.getElementById('app');
  if (!app) return;
  initGame(app);
}
import { GameApp } from '../game/GameApp';
import { WebPlatform } from '../platform/webPlatform';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
if (!canvas) {
  throw new Error('Missing #game-canvas element in index.html');
}

const platform = new WebPlatform(canvas);
const app = new GameApp(platform);
app.start();

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');

const requiredFiles = [
  'package.json',
  'tsconfig.json',
  'index.html',
  'vite.config.ts',
  'vite.config.wechat.ts',
  'AGENTS.md',
  'README.md',
  'docs/PRODUCT_PLAYBOOK.md',
  '.cursor/rules/wechat-threejs-game.mdc',
  'wechat/game.json',
  'wechat/project.config.json',
  'wechat/game.entry.js',
  'scripts/build-wechat.mjs',
  'src/env.d.ts',
  'src/config/gameConfig.ts',
  'src/platform/types.ts',
  'src/platform/webPlatform.ts',
  'src/platform/wechatAdapter.ts',
  'src/platform/wechatPlatform.ts',
  'src/graphics/GraphicsEngine.ts',
  'src/graphics/AtmospherePresets.ts',
  'src/graphics/ProceduralTextures.ts',
  'src/graphics/shaders/skyDomeShader.ts',
  'src/graphics/shaders/waterShader.ts',
  'src/audio/ProceduralAudio.ts',
  'src/ui/CanvasHud.ts',
  'src/game/OrbitCameraRig.ts',
  'src/game/DemoScene.ts',
  'src/game/GameApp.ts',
  'src/entry/web.ts',
  'src/entry/wechatAdapterEntry.ts',
  'src/entry/wechatMainEntry.ts',
];

const jsonFiles = ['package.json', 'tsconfig.json', 'wechat/game.json', 'wechat/project.config.json'];

let failed = false;

for (const rel of requiredFiles) {
  const fullPath = resolve(rootDir, rel);
  if (!existsSync(fullPath)) {
    console.error(`[verify] Missing required file: ${rel}`);
    failed = true;
  }
}

for (const rel of jsonFiles) {
  const fullPath = resolve(rootDir, rel);
  if (!existsSync(fullPath)) continue;
  try {
    JSON.parse(readFileSync(fullPath, 'utf8'));
  } catch (err) {
    console.error(`[verify] Invalid JSON in ${rel}:`, err);
    failed = true;
  }
}

// Check platform isolation rule: src/game, src/graphics, src/audio, src/ui must not reference platform globals directly
const isolatedDirs = ['src/game', 'src/graphics', 'src/audio', 'src/ui'];
const forbiddenPatterns = [/\bwx\./, /\bwindow\./, /\bdocument\./, /\blocalStorage\b/];
for (const dir of isolatedDirs) {
  for (const rel of requiredFiles.filter((f) => f.startsWith(`${dir}/`))) {
    const raw = readFileSync(resolve(rootDir, rel), 'utf8');
    const codeOnly = raw
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    for (const pattern of forbiddenPatterns) {
      if (pattern.test(codeOnly)) {
        console.error(`[verify] Platform leakage (${pattern}) detected in ${rel}`);
        failed = true;
      }
    }
  }
}

// Check wechat entry executes adapter before main
const entryContent = readFileSync(resolve(rootDir, 'wechat/game.entry.js'), 'utf8');
const adapterIdx = entryContent.indexOf("require('./adapter.js')");
const mainIdx = entryContent.indexOf("require('./main.js')");
if (adapterIdx === -1 || mainIdx === -1 || adapterIdx > mainIdx) {
  console.error('[verify] wechat/game.entry.js must require ./adapter.js before ./main.js');
  failed = true;
}

if (failed) {
  process.exit(1);
}

console.log(`[verify] All ${requiredFiles.length} template files, JSON manifests, and isolation rules passed.`);

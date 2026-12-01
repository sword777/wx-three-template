import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const outDir = resolve(rootDir, 'dist-wechat');
const wechatTemplateDir = resolve(rootDir, 'wechat');

const MAIN_PACKAGE_LIMIT_BYTES = 4 * 1024 * 1024;
const RECOMMENDED_CODE_LIMIT_BYTES = 2.5 * 1024 * 1024;

function runViteBuild(entryTarget) {
  const viteCli = resolve(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');
  const result = spawnSync(process.execPath, [viteCli, 'build', '--config', 'vite.config.wechat.ts'], {
    cwd: rootDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      WX_ENTRY: entryTarget,
    },
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function walkFiles(dir) {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(fullPath));
    } else {
      files.push(fullPath);
    }
  }
  return files;
}

function formatKB(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

console.log('[build-wechat] 1/3 Building adapter.js ...');
runViteBuild('adapter');

console.log('[build-wechat] 2/3 Building main.js ...');
runViteBuild('main');

console.log('[build-wechat] 3/3 Copying WeChat Mini Game manifests ...');
copyFileSync(resolve(wechatTemplateDir, 'game.entry.js'), resolve(outDir, 'game.js'));
copyFileSync(resolve(wechatTemplateDir, 'game.json'), resolve(outDir, 'game.json'));
copyFileSync(resolve(wechatTemplateDir, 'project.config.json'), resolve(outDir, 'project.config.json'));

const files = walkFiles(outDir);
let totalBytes = 0;

console.log('\n[build-wechat] Package Budget Report (dist-wechat/):');
for (const file of files) {
  const size = statSync(file).size;
  totalBytes += size;
  const rel = file.slice(outDir.length + 1);
  console.log(`  - ${rel.padEnd(24)} ${formatKB(size)}`);
}

console.log(`  Total: ${formatKB(totalBytes)} / 4096.0 KB (4 MB WeChat Main Package Limit)`);

if (totalBytes > MAIN_PACKAGE_LIMIT_BYTES) {
  console.error('\n[build-wechat] ERROR: dist-wechat exceeds the 4 MB WeChat Mini Game main package limit!');
  process.exit(1);
}

if (totalBytes > RECOMMENDED_CODE_LIMIT_BYTES) {
  console.warn(
    '\n[build-wechat] WARNING: Package exceeds 2.5 MB. Consider tree-shaking Three.js addons or moving assets to subpackages/CDN.'
  );
} else {
  console.log('\n[build-wechat] OK: Open dist-wechat/ in WeChat DevTools to preview.');
}

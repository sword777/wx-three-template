import { defineConfig } from 'vite';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = dirname(fileURLToPath(import.meta.url));
const target = process.env.WX_ENTRY === 'adapter' ? 'adapter' : 'main';

const entryMap = {
  adapter: resolve(rootDir, 'src/entry/wechatAdapterEntry.ts'),
  main: resolve(rootDir, 'src/entry/wechatMainEntry.ts'),
} as const;

export default defineConfig({
  base: './',
  define: {
    __WX_MINIGAME__: true,
  },
  build: {
    outDir: 'dist-wechat',
    emptyOutDir: false,
    target: 'es2018',
    minify: 'esbuild',
    sourcemap: false,
    assetsInlineLimit: 0,
    rollupOptions: {
      input: entryMap[target],
      output: {
        format: 'cjs',
        entryFileNames: `${target}.js`,
        inlineDynamicImports: true,
        exports: 'auto',
      },
    },
  },
});
